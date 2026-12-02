import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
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
  normalizePolicyDates,
  normalizePolicyModel,
  parsePolicyDateText,
  policyExtractionJsonSchema,
  policyExtractionPrompt,
  policyModelSchema,
  resolveNamedInsured,
  type PolicyModelOutput,
} from "./policy-extraction";
import { resolvePolicyExtractionForSave } from "./policy-extraction-store";
import { buildPolicyResponseBody, resolvePolicyModel } from "./policy-openai";
import { slicePdfToPageRange } from "./policy-pdf";
import { policyExtractionForClient } from "./policy-details";
import { readPolicyModelSidecar, resolveStoredUploadPath, savePolicyModelSidecar, saveUploadBuffer } from "./storage";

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

describe("policy period and named insured", () => {
  it("describes date ranges and the named insured in the prompt and schema", () => {
    const prompt = policyExtractionPrompt("1-10");
    assert.match(prompt, /Policy Period/);
    assert.match(prompt, /Policy Term/);
    assert.match(prompt, /Coverage Period/);
    assert.match(prompt, /Effective Period/);
    assert.match(prompt, /YYYY-MM-DD/);
    assert.match(prompt, /Named Insured/);
    assert.match(prompt, /middle initial/i);

    const properties = policyExtractionJsonSchema.properties as Record<string, { description?: string }>;
    assert.match(properties.effectiveDate?.description ?? "", /Policy Period/);
    assert.match(properties.expirationDate?.description ?? "", /YYYY-MM-DD/);
    assert.match(properties.insuredFirstName?.description ?? "", /middle initial/i);
    assert.match(properties.insuredPhone?.description ?? "", /carrier claims number/i);
  });

  it("splits a policy period into effective and expiration dates", () => {
    assert.deepEqual(parsePolicyDateText("Policy Period: 04/15/2026 to 04/15/2027"), {
      start: "2026-04-15",
      end: "2027-04-15",
    });
    assert.deepEqual(parsePolicyDateText("From April 15, 2026 to April 15, 2027"), {
      start: "2026-04-15",
      end: "2027-04-15",
    });
    assert.deepEqual(normalizePolicyDates("04/15/2026", "04/15/2027"), {
      effectiveDate: "2026-04-15",
      expirationDate: "2027-04-15",
    });
    assert.deepEqual(normalizePolicyDates("2026-04-15", "2027-04-15"), {
      effectiveDate: "2026-04-15",
      expirationDate: "2027-04-15",
    });
    assert.deepEqual(parsePolicyDateText("Coverage Period 15 Apr 2026 through 15 Apr 2027"), {
      start: "2026-04-15",
      end: "2027-04-15",
    });
    assert.deepEqual(parsePolicyDateText("Issued: 03/28/2026 Policy Term: 04/15/2026 - 04/15/2027"), {
      start: "2026-04-15",
      end: "2027-04-15",
    });
    assert.deepEqual(normalizePolicyDates(null, null, [{ field: "Policy Period", raw: "04/15/26 to 04/15/27" }]), {
      effectiveDate: "2026-04-15",
      expirationDate: "2027-04-15",
    });
    assert.deepEqual(parsePolicyDateText("02/31/2026"), { start: null, end: null });
  });

  it("proposes the named insured, contact, and policy period without keeping the model on the client payload", () => {
    const names = resolveNamedInsured({
      firstName: "Jordan M. Ellis and Taylor R. Ellis",
      lastName: null,
      organizationName: null,
      additionalInsuredNames: [],
    });
    assert.deepEqual(names, {
      firstName: "Jordan M.",
      lastName: "Ellis",
      organizationName: null,
      additionalInsuredNames: ["Taylor R. Ellis"],
    });
    assert.deepEqual(resolveNamedInsured({
      firstName: null,
      lastName: "Ellis, Jordan M.",
      organizationName: null,
      additionalInsuredNames: [],
    }), {
      firstName: "Jordan M.",
      lastName: "Ellis",
      organizationName: null,
      additionalInsuredNames: [],
    });
    assert.equal(resolveNamedInsured({
      firstName: "Jordan M. Ellis Jr.",
      lastName: null,
      organizationName: null,
      additionalInsuredNames: [],
    }).lastName, "Ellis Jr.");
    assert.equal(resolveNamedInsured({
      firstName: null,
      lastName: null,
      organizationName: "Ellis Family Trust",
      additionalInsuredNames: ["Taylor R. Ellis"],
    }).organizationName, "Ellis Family Trust");

    const normalized = normalizePolicyModel(blankModel({
      insuredFirstName: "Jordan M. Ellis",
      insuredPhone: "(508) 555-0147 • jordan.ellis@example.com",
      additionalInsuredNames: ["Taylor R. Ellis"],
      effectiveDate: "Policy Period: 04/15/2026 to 04/15/2027",
      premisesAddress1: "418 Maple Ridge Drive",
      premisesCity: "Framingham",
      premisesState: "MA",
      premisesPostalCode: "01701",
    }), { model: "gpt-4o-mini", sourcePages: "1-1" });

    assert.equal(normalized.ok, true);
    if (!normalized.ok) return;
    assert.equal(normalized.proposed.firstName, "Jordan M.");
    assert.equal(normalized.proposed.lastName, "Ellis");
    assert.equal(normalized.proposed.company, undefined);
    assert.equal(normalized.proposed.phone, "(508) 555-0147");
    assert.equal(normalized.proposed.email, "jordan.ellis@example.com");
    assert.equal(normalized.proposed.effectiveDate, "2026-04-15");
    assert.equal(normalized.proposed.expirationDate, "2027-04-15");
    assert.equal(normalized.proposed.additionalInsureds, "Taylor R. Ellis");
    assert.equal(normalized.extraction.model, "gpt-4o-mini");
    const client = policyExtractionForClient(normalized.extraction);
    assert.equal("model" in client, false);
    assert.equal(JSON.stringify(client).includes("gpt-4o-mini"), false);
    assert.equal(JSON.stringify(client).includes("OPENAI_POLICY_MODEL"), false);
  });

  it("reads a named insured and policy period from evidence when the model leaves the fields empty", () => {
    const normalized = normalizePolicyModel(blankModel({
      evidence: [
        { field: "Named Insured", page: 1, raw: "Jordan M. Ellis" },
        { field: "Additional Named Insured", page: 1, raw: "Taylor R. Ellis" },
        { field: "Contact", page: 1, raw: "(508) 555-0147 • jordan.ellis@example.com" },
        { field: "Policy Period", page: 1, raw: "04/15/2026 to 04/15/2027" },
        { field: "Claims phone", page: 1, raw: "(800) 555-0199" },
      ],
    }), { model: "gpt-4o-mini", sourcePages: "1-1" });

    assert.equal(normalized.ok, true);
    if (!normalized.ok) return;
    assert.equal(normalized.proposed.firstName, "Jordan M.");
    assert.equal(normalized.proposed.lastName, "Ellis");
    assert.equal(normalized.proposed.phone, "(508) 555-0147");
    assert.equal(normalized.proposed.email, "jordan.ellis@example.com");
    assert.equal(normalized.proposed.effectiveDate, "2026-04-15");
    assert.equal(normalized.proposed.expirationDate, "2027-04-15");
    assert.equal(normalized.proposed.additionalInsureds, "Taylor R. Ellis");
    assert.equal(JSON.stringify(normalized.proposed).includes("800"), false);
  });

  it("keeps the model name for the saved policy and out of the client reading", async () => {
    const staged = await saveUploadBuffer({
      fileName: "declarations.pdf",
      mimeType: "application/pdf",
      bytes: new Uint8Array([37, 80, 68, 70]),
    });
    const absolute = resolveStoredUploadPath(staged.filePath);
    try {
      assert.equal(await savePolicyModelSidecar(staged.filePath, "gpt-4o-mini"), true);
      const client = {
        reviewStatus: "pending_review" as const,
        extractedAt: "2026-04-15T00:00:00.000Z",
        sourcePages: "1-10",
        warnings: [],
        evidence: [],
      };
      assert.equal(JSON.stringify(client).includes("gpt-4o-mini"), false);
      const saved = await resolvePolicyExtractionForSave(JSON.stringify(client), [null, staged.filePath]);
      assert.equal(saved?.model, "gpt-4o-mini");
      assert.equal(saved?.sourcePages, "1-10");
      assert.equal(await readPolicyModelSidecar(staged.filePath), "gpt-4o-mini");
      assert.equal(await readPolicyModelSidecar("../.env"), null);
    } finally {
      if (absolute) {
        await unlink(absolute).catch(() => undefined);
        await unlink(`${absolute}.extraction.json`).catch(() => undefined);
      }
    }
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
