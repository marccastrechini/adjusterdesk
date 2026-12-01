import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  formatCoverageLimit,
  formatDeductible,
  mergeProposedFormValues,
  parsePolicyPageRange,
  policyWriteFromFields,
  separateOrganizationName,
} from "./policy-details";
import {
  jsonSchemaIsStrict,
  normalizeCoverageModel,
  normalizeDeductibleModel,
  normalizePolicyModel,
  policyExtractionJsonSchema,
  policyModelSchema,
  type PolicyModelOutput,
} from "./policy-extraction";
import { buildPolicyResponseBody, resolvePolicyModel } from "./policy-openai";
import { slicePdfToPageRange } from "./policy-pdf";

function blankCoverage() {
  return { amountDollars: null, printed: null, status: "not_found" as const };
}

function blankModel(overrides: Partial<PolicyModelOutput> = {}): PolicyModelOutput {
  return {
    insuredFirstName: null,
    insuredLastName: null,
    insuredOrganizationName: null,
    insuredEmail: null,
    insuredPhone: null,
    additionalInsuredNames: [],
    mortgagees: [],
    premisesAddress1: null,
    premisesAddress2: null,
    premisesCity: null,
    premisesState: null,
    premisesPostalCode: null,
    mailingDiffersFromPremises: false,
    carrierName: null,
    agentName: null,
    policyNumber: null,
    claimNumber: null,
    effectiveDate: null,
    expirationDate: null,
    coverageA: blankCoverage(),
    coverageB: blankCoverage(),
    coverageC: blankCoverage(),
    coverageD: blankCoverage(),
    deductibles: [],
    warnings: [],
    evidence: [],
    ...overrides,
  };
}

describe("policy extraction schema", () => {
  it("accepts nulls and rejects a payload that omits required fields", () => {
    assert.equal(policyModelSchema.safeParse(blankModel()).success, true);
    assert.equal(policyModelSchema.safeParse({ insuredFirstName: null }).success, false);
    assert.equal(jsonSchemaIsStrict(policyExtractionJsonSchema), true);
  });

  it("keeps the responses request server-side and unstructured storage off", () => {
    const pdf = buildPolicyResponseBody({
      model: "gpt-4o-mini",
      fileId: "file_123",
      mimeType: "application/pdf",
      prompt: "Extract",
    });
    const image = buildPolicyResponseBody({
      model: "gpt-4o-mini",
      fileId: "file_456",
      mimeType: "image/jpeg",
      prompt: "Extract",
    });

    assert.equal(pdf.store, false);
    assert.equal(pdf.text.format.strict, true);
    assert.equal(pdf.input[0]?.content[1]?.type, "input_file");
    assert.equal(image.input[0]?.content[1]?.type, "input_image");
    assert.equal(resolvePolicyModel({}), "gpt-4o-mini");
    assert.equal(resolvePolicyModel({ OPENAI_POLICY_MODEL: "gpt-4o" }), "gpt-4o");
  });

  it("caps the declarations page range", () => {
    assert.deepEqual(parsePolicyPageRange(""), { ok: true, start: 1, end: 10, capped: false });
    assert.deepEqual(parsePolicyPageRange("1-4"), { ok: true, start: 1, end: 4, capped: false });
    assert.deepEqual(parsePolicyPageRange("1-30"), { ok: true, start: 1, end: 10, capped: true });
    assert.equal(parsePolicyPageRange("later").ok, false);
  });
});

describe("policy limits and deductibles", () => {
  it("does not turn not found, excluded, or nonnumeric limits into $0", () => {
    const notFound = normalizeCoverageModel({ amountDollars: 0, printed: "Not found", status: "not_found" });
    const excluded = normalizeCoverageModel({ amountDollars: 0, printed: "Excluded", status: "amount" });
    const nonnumeric = normalizeCoverageModel({ amountDollars: null, printed: "100% of Coverage A", status: "nonnumeric" });
    const dwelling = normalizeCoverageModel({ amountDollars: 250000, printed: "$250,000", status: "amount" });

    assert.equal(notFound.cents, null);
    assert.equal(excluded.cents, null);
    assert.equal(nonnumeric.cents, null);
    assert.equal(dwelling.cents, 25_000_000);
    assert.equal(formatCoverageLimit(notFound), "Not found");
    assert.equal(formatCoverageLimit(excluded), "Excluded");
    assert.equal(formatCoverageLimit(nonnumeric), "100% of Coverage A");
    assert.equal(formatCoverageLimit({ cents: 0, printed: "Not found", status: "not_found" }), "Not found");
    assert.notEqual(formatCoverageLimit(notFound), "$0");
    assert.notEqual(formatCoverageLimit(excluded), "$0");
    assert.notEqual(formatCoverageLimit(nonnumeric), "$0");
  });

  it("keeps a percentage hurricane deductible out of the flat dollar field", () => {
    const hurricane = normalizeDeductibleModel({
      peril: "HURRICANE",
      amountDollars: 0,
      percent: 2,
      basis: "% of Coverage A",
      printed: "2% of Coverage A",
    });
    const fractional = normalizeDeductibleModel({
      peril: "HURRICANE",
      amountDollars: null,
      percent: 0.02,
      basis: "% of Coverage A",
      printed: "2%",
    });
    const aop = normalizeDeductibleModel({
      peril: "AOP",
      amountDollars: 1000,
      percent: null,
      basis: null,
      printed: "$1,000",
    });

    assert.equal(hurricane?.percent, 2);
    assert.equal(hurricane?.amountCents, null);
    assert.equal(fractional?.percent, 2);
    assert.equal(fractional?.amountCents, null);
    assert.equal(aop?.amountCents, 100_000);
    assert.equal(formatDeductible(hurricane!), "Hurricane / named storm: 2% · % of Coverage A");
    assert.equal(formatDeductible(hurricane!).includes("$0"), false);

    const saved = policyWriteFromFields({
      policyNumber: "HO-123",
      coverageAPrinted: "Not found",
      aopAmount: "1,000",
      hurricanePercent: "2",
      hurricaneBasis: "% of Coverage A",
      hurricanePrinted: "2% of Coverage A",
    });
    assert.equal(saved.errors.coverageAAmount, undefined);
    assert.equal(saved.write?.coverageACents, null);
    assert.equal(saved.write?.deductibleCents, 100_000);
    const details = JSON.parse(saved.write?.detailsJson ?? "{}") as { deductibles: Array<{ peril: string; percent: number | null; amountCents: number | null }>; coverages: { A: { cents: number | null; status: string } } };
    assert.equal(details.coverages.A.cents, null);
    assert.equal(details.coverages.A.status, "not_found");
    assert.equal(details.deductibles.find((item) => item.peril === "HURRICANE")?.percent, 2);
    assert.equal(details.deductibles.find((item) => item.peril === "HURRICANE")?.amountCents, null);
  });

  it("rejects a nonnumeric amount instead of storing zero", () => {
    const saved = policyWriteFromFields({ coverageAAmount: "Excluded", policyNumber: "HO-9" });
    assert.equal(saved.write, null);
    assert.match(saved.errors.coverageAAmount ?? "", /dollar amount/);
  });
});

describe("policy form merge", () => {
  it("fills empty fields and leaves user-entered fields in place", () => {
    const merged = mergeProposedFormValues(
      { firstName: "Ada", lastName: "", city: "Miami", state: "FL" },
      { firstName: "Grace", lastName: "Hopper", city: "Austin", state: "TX", company: "Oak Street LLC" },
      { defaults: { state: "FL" } },
    );
    const edited = mergeProposedFormValues(
      { state: "FL" },
      { state: "TX" },
      { editedKeys: ["state"], defaults: { state: "FL" } },
    );

    assert.equal(merged.values.firstName, "Ada");
    assert.equal(merged.values.lastName, "Hopper");
    assert.equal(merged.values.city, "Miami");
    assert.equal(merged.values.state, "TX");
    assert.equal(merged.values.company, "Oak Street LLC");
    assert.deepEqual(merged.filledKeys.sort(), ["company", "lastName", "state"]);
    assert.equal(edited.values.state, "FL");
    assert.deepEqual(edited.filledKeys, []);
  });

  it("keeps an LLC and additional insureds out of the client first and last name", () => {
    const names = separateOrganizationName({ firstName: "Oak", lastName: "Street LLC", organizationName: null });
    assert.deepEqual(names, { firstName: null, lastName: null, organizationName: "Oak Street LLC" });

    const normalized = normalizePolicyModel(blankModel({
      insuredFirstName: "Oak",
      insuredLastName: "Street LLC",
      additionalInsuredNames: ["John Doe"],
      carrierName: null,
      agentName: "Pat Agent",
      coverageA: { amountDollars: 0, printed: "Not found", status: "not_found" },
      deductibles: [{ peril: "HURRICANE", amountDollars: 0, percent: 2, basis: "% of Coverage A", printed: "2% of Coverage A" }],
    }), { model: "gpt-4o-mini", sourcePages: "1-4" });

    assert.equal(normalized.ok, true);
    if (!normalized.ok) return;
    assert.equal(normalized.proposed.firstName, undefined);
    assert.equal(normalized.proposed.lastName, undefined);
    assert.equal(normalized.proposed.company, "Oak Street LLC");
    assert.equal(normalized.proposed.additionalInsureds, "John Doe");
    assert.equal(normalized.proposed.carrierName, undefined);
    assert.equal(normalized.proposed.coverageAAmount, undefined);
    assert.equal(normalized.proposed.coverageAPrinted, "Not found");
    assert.equal(normalized.proposed.hurricanePercent, "2");
    assert.equal(normalized.proposed.hurricaneAmount, undefined);
    assert.equal(normalized.extraction.warnings.some((warning) => warning.code === "AGENT_VS_CARRIER"), true);
    assert.equal(normalized.extraction.warnings.some((warning) => warning.code === "MULTIPLE_INSUREDS"), true);
    assert.equal(normalized.extraction.warnings.some((warning) => warning.code === "PERCENTAGE_DEDUCTIBLE"), true);
  });
});

describe("policy pdf page slice", () => {
  it("sends only the requested pages", async () => {
    const source = await PDFDocument.create();
    source.addPage();
    source.addPage();
    source.addPage();
    const sliced = await slicePdfToPageRange(new Uint8Array(await source.save()), 1, 2);
    const reloaded = await PDFDocument.load(sliced.bytes);
    assert.equal(sliced.pageCount, 3);
    assert.equal(sliced.usedStart, 1);
    assert.equal(sliced.usedEnd, 2);
    assert.equal(reloaded.getPageCount(), 2);
  });
});
