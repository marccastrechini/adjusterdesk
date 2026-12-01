import { z } from "zod";
import {
  deductiblePerils,
  modelCoverageStatuses,
  modelWarningCodes,
  separateOrganizationName,
  type CoverageEntry,
  type PolicyDeductible,
  type PolicyDetails,
  type PolicyEvidence,
  type PolicyExtractionMeta,
  type PolicyWarning,
} from "@/lib/policy-details";

const nullableString = z.string().nullable();
const nullableNumber = z.number().finite().nullable();

const coverageSchema = z.object({
  amountDollars: nullableNumber,
  printed: nullableString,
  status: z.enum(modelCoverageStatuses),
});

const deductibleSchema = z.object({
  peril: z.enum(deductiblePerils),
  amountDollars: nullableNumber,
  percent: nullableNumber,
  basis: nullableString,
  printed: nullableString,
});

export const policyModelSchema = z.object({
  insuredFirstName: nullableString,
  insuredLastName: nullableString,
  insuredOrganizationName: nullableString,
  insuredEmail: nullableString,
  insuredPhone: nullableString,
  additionalInsuredNames: z.array(z.string()),
  mortgagees: z.array(
    z.object({
      name: z.string(),
      loanNumber: nullableString,
      address: nullableString,
    }),
  ),
  premisesAddress1: nullableString,
  premisesAddress2: nullableString,
  premisesCity: nullableString,
  premisesState: nullableString,
  premisesPostalCode: nullableString,
  mailingDiffersFromPremises: z.boolean(),
  carrierName: nullableString,
  agentName: nullableString,
  policyNumber: nullableString,
  claimNumber: nullableString,
  effectiveDate: nullableString,
  expirationDate: nullableString,
  coverageA: coverageSchema,
  coverageB: coverageSchema,
  coverageC: coverageSchema,
  coverageD: coverageSchema,
  deductibles: z.array(deductibleSchema),
  warnings: z.array(
    z.object({
      code: z.enum(modelWarningCodes),
      message: z.string(),
    }),
  ),
  evidence: z.array(
    z.object({
      field: z.string(),
      page: z.number().int().nullable(),
      raw: nullableString,
    }),
  ),
});

export type PolicyModelOutput = z.infer<typeof policyModelSchema>;

function nullableSchema(type: "string" | "number" | "integer") {
  return { anyOf: [{ type }, { type: "null" }] };
}

function strictObject(properties: Record<string, unknown>) {
  return {
    type: "object",
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
  };
}

const coverageJsonSchema = strictObject({
  amountDollars: nullableSchema("number"),
  printed: nullableSchema("string"),
  status: { type: "string", enum: [...modelCoverageStatuses] },
});

const deductibleJsonSchema = strictObject({
  peril: { type: "string", enum: [...deductiblePerils] },
  amountDollars: nullableSchema("number"),
  percent: nullableSchema("number"),
  basis: nullableSchema("string"),
  printed: nullableSchema("string"),
});

export const policyExtractionJsonSchema = strictObject({
  insuredFirstName: nullableSchema("string"),
  insuredLastName: nullableSchema("string"),
  insuredOrganizationName: nullableSchema("string"),
  insuredEmail: nullableSchema("string"),
  insuredPhone: nullableSchema("string"),
  additionalInsuredNames: { type: "array", items: { type: "string" } },
  mortgagees: {
    type: "array",
    items: strictObject({
      name: { type: "string" },
      loanNumber: nullableSchema("string"),
      address: nullableSchema("string"),
    }),
  },
  premisesAddress1: nullableSchema("string"),
  premisesAddress2: nullableSchema("string"),
  premisesCity: nullableSchema("string"),
  premisesState: nullableSchema("string"),
  premisesPostalCode: nullableSchema("string"),
  mailingDiffersFromPremises: { type: "boolean" },
  carrierName: nullableSchema("string"),
  agentName: nullableSchema("string"),
  policyNumber: nullableSchema("string"),
  claimNumber: nullableSchema("string"),
  effectiveDate: nullableSchema("string"),
  expirationDate: nullableSchema("string"),
  coverageA: coverageJsonSchema,
  coverageB: coverageJsonSchema,
  coverageC: coverageJsonSchema,
  coverageD: coverageJsonSchema,
  deductibles: { type: "array", items: deductibleJsonSchema },
  warnings: {
    type: "array",
    items: strictObject({
      code: { type: "string", enum: [...modelWarningCodes] },
      message: { type: "string" },
    }),
  },
  evidence: {
    type: "array",
    items: strictObject({
      field: { type: "string" },
      page: nullableSchema("integer"),
      raw: nullableSchema("string"),
    }),
  },
});

export function jsonSchemaIsStrict(schema: unknown): boolean {
  if (!schema || typeof schema !== "object") return false;
  const record = schema as { type?: unknown; properties?: Record<string, unknown>; required?: string[]; additionalProperties?: unknown; items?: unknown; anyOf?: unknown[] };
  if (Array.isArray(record.anyOf)) return record.anyOf.every((item) => jsonSchemaIsStrict(item) || (item && typeof item === "object" && (item as { type?: string }).type === "null"));
  if (record.type === "object") {
    if (record.additionalProperties !== false || !record.properties || !record.required) return false;
    const keys = Object.keys(record.properties);
    if (record.required.length !== keys.length || keys.some((key) => !record.required?.includes(key))) return false;
    return keys.every((key) => jsonSchemaIsStrict(record.properties?.[key]));
  }
  if (record.type === "array") return jsonSchemaIsStrict(record.items);
  return record.type === "string" || record.type === "number" || record.type === "integer" || record.type === "boolean" || record.type === "null";
}

function clip(value: string | null, max: number) {
  const trimmed = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function isoDateOrNull(value: string | null) {
  const trimmed = value?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [year, month, day] = trimmed.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return trimmed;
}

function addWarning(warnings: PolicyWarning[], warning: PolicyWarning) {
  if (warnings.some((item) => item.code === warning.code && item.message === warning.message)) return;
  if (warnings.length >= 12) return;
  warnings.push(warning);
}

export function normalizeCoverageModel(input: { amountDollars: number | null; printed: string | null; status: CoverageEntry["status"] }): CoverageEntry {
  const printed = clip(input.printed, 500);
  const nonAmount = printed ? coverageStatusFromPrinted(printed) : null;
  if (input.status !== "amount" || nonAmount) {
    return { cents: null, printed, status: nonAmount ?? (input.status === "amount" ? "not_found" : input.status) };
  }
  if (input.amountDollars === null || !Number.isFinite(input.amountDollars) || input.amountDollars < 0) {
    return { cents: null, printed, status: printed ? "nonnumeric" : "not_found" };
  }
  const cents = Math.round(input.amountDollars * 100);
  if (cents > 2_000_000_000) return { cents: null, printed: printed ?? String(input.amountDollars), status: "nonnumeric" };
  return { cents, printed, status: "amount" };
}

function coverageStatusFromPrinted(printed: string): CoverageEntry["status"] | null {
  const normalized = printed.trim().toLowerCase();
  if (normalized === "excluded" || normalized.startsWith("excluded")) return "excluded";
  if (normalized === "included" || normalized.startsWith("included ")) return "included";
  if (/^(not found|not shown|not listed|n\/a|na|unknown|none shown)$/.test(normalized)) return "not_found";
  return null;
}

export function normalizeDeductibleModel(input: {
  peril: PolicyDeductible["peril"];
  amountDollars: number | null;
  percent: number | null;
  basis: string | null;
  printed: string | null;
}): PolicyDeductible | null {
  const printed = clip(input.printed, 500);
  const basis = clip(input.basis, 200);
  let percent = input.percent;
  if (percent !== null && percent > 0 && percent < 1) percent = Math.round(percent * 10000) / 100;
  if (percent !== null && (!Number.isFinite(percent) || percent < 0 || percent > 100)) percent = null;

  let amountCents: number | null = null;
  const printedHasDollars = Boolean(printed && /\$\s*\d/.test(printed));
  if (input.amountDollars !== null && Number.isFinite(input.amountDollars) && input.amountDollars > 0) {
    amountCents = Math.round(input.amountDollars * 100);
  } else if (input.amountDollars === 0 && percent === null && printedHasDollars) {
    amountCents = 0;
  }

  if (percent !== null && (input.amountDollars === null || input.amountDollars === 0) && !printedHasDollars) {
    amountCents = null;
  }

  if (amountCents === null && percent === null && !basis && !printed) return null;
  return { peril: input.peril, amountCents, percent, basis, printed };
}

function centsToInput(cents: number | null) {
  if (cents === null) return "";
  const dollars = Math.trunc(cents / 100);
  const remainder = Math.abs(cents % 100);
  return remainder === 0 ? String(dollars) : `${dollars}.${String(remainder).padStart(2, "0")}`;
}

function proposedCoverage(entry: CoverageEntry) {
  if (entry.status === "amount" && entry.cents !== null) {
    return { amount: centsToInput(entry.cents), printed: entry.printed ?? "" };
  }
  const printed = entry.printed || (entry.status === "excluded" ? "Excluded" : entry.status === "included" ? "Included" : entry.status === "not_found" ? "Not found" : "");
  return { amount: "", printed };
}

function proposedDeductible(deductible: PolicyDeductible | undefined) {
  return {
    amount: deductible?.amountCents !== null && deductible?.amountCents !== undefined ? centsToInput(deductible.amountCents) : "",
    percent: deductible?.percent !== null && deductible?.percent !== undefined ? String(deductible.percent) : "",
    basis: deductible?.basis ?? "",
    printed: deductible?.printed ?? "",
  };
}

function formatMortgagee(name: string, loanNumber: string | null, address: string | null) {
  const parts = [name];
  if (loanNumber) parts.push(`Loan ${loanNumber}`);
  if (address) parts.push(address);
  return parts.join(" — ");
}

export function proposedFormValues(details: PolicyDetails, names: { firstName: string | null; lastName: string | null; organizationName: string | null }, contact: { email: string | null; phone: string | null; carrierName: string | null; policyNumber: string | null; claimNumber: string | null; effectiveDate: string | null; expirationDate: string | null; address1: string | null; address2: string | null; city: string | null; state: string | null; postalCode: string | null }) {
  const proposed: Record<string, string> = {};
  const assign = (key: string, value: string | null | undefined) => {
    const trimmed = value?.trim() ?? "";
    if (trimmed) proposed[key] = trimmed;
  };

  assign("firstName", names.firstName);
  assign("lastName", names.lastName);
  assign("company", names.organizationName);
  assign("email", contact.email);
  assign("phone", contact.phone);
  assign("address1", contact.address1);
  assign("address2", contact.address2);
  assign("city", contact.city);
  assign("state", contact.state?.toUpperCase());
  assign("postalCode", contact.postalCode);
  assign("carrierName", contact.carrierName);
  assign("policyNumber", contact.policyNumber);
  assign("claimNumber", contact.claimNumber);
  assign("effectiveDate", contact.effectiveDate);
  assign("expirationDate", contact.expirationDate);

  for (const key of ["A", "B", "C", "D"] as const) {
    const coverage = proposedCoverage(details.coverages[key]);
    assign(`coverage${key}Amount`, coverage.amount);
    assign(`coverage${key}Printed`, coverage.printed);
  }

  const prefixes = { AOP: "aop", WIND_HAIL: "windHail", HURRICANE: "hurricane", OTHER: "other" } as const;
  for (const peril of deductiblePerils) {
    const proposedDeductibleValues = proposedDeductible(details.deductibles.find((item) => item.peril === peril));
    const prefix = prefixes[peril];
    assign(`${prefix}Amount`, proposedDeductibleValues.amount);
    assign(`${prefix}Percent`, proposedDeductibleValues.percent);
    assign(`${prefix}Basis`, proposedDeductibleValues.basis);
    assign(`${prefix}Printed`, proposedDeductibleValues.printed);
  }

  if (details.additionalInsureds.length > 0) proposed.additionalInsureds = details.additionalInsureds.map((party) => party.name).join("\n");
  if (details.mortgagees.length > 0) {
    proposed.mortgagees = details.mortgagees.map((party) => formatMortgagee(party.name, party.loanNumber, party.address)).join("\n");
  }
  return proposed;
}

export function normalizePolicyModel(
  input: unknown,
  meta: { model: string; sourcePages: string | null; extractedAt?: string; pageOffset?: number },
): { ok: true; proposed: Record<string, string>; extraction: PolicyExtractionMeta } | { ok: false; error: string } {
  const parsed = policyModelSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "The policy reading did not come back in a usable shape. Enter the claim details by hand." };
  }

  const model = parsed.data;
  const names = separateOrganizationName({
    firstName: clip(model.insuredFirstName, 80),
    lastName: clip(model.insuredLastName, 80),
    organizationName: clip(model.insuredOrganizationName, 200),
  });
  const warnings: PolicyWarning[] = model.warnings.slice(0, 12).flatMap((warning) => {
    const message = clip(warning.message, 400);
    return message ? [{ code: warning.code, message }] : [];
  });

  if (model.mailingDiffersFromPremises) {
    addWarning(warnings, { code: "MAILING_VS_PREMISES", message: "The mailing address differs from the insured premises. The form uses the premises address." });
  }
  if (model.agentName?.trim() && model.carrierName?.trim()) {
    addWarning(warnings, { code: "AGENT_VS_CARRIER", message: "An agent is listed separately from the carrier. The carrier field uses the insurance company." });
  } else if (model.agentName?.trim() && !model.carrierName?.trim()) {
    addWarning(warnings, { code: "AGENT_VS_CARRIER", message: "An agent or agency was printed, and the carrier name was not. The carrier field was left blank." });
  }

  const additionalInsureds = model.additionalInsuredNames
    .map((name) => clip(name, 200))
    .filter((name): name is string => Boolean(name))
    .filter((name) => name.toLowerCase() !== [names.firstName, names.lastName].filter(Boolean).join(" ").toLowerCase())
    .slice(0, 12)
    .map((name) => ({ name }));
  if (additionalInsureds.length > 0) {
    addWarning(warnings, { code: "MULTIPLE_INSUREDS", message: "More than one insured is printed. Additional names are listed separately from the client first and last name." });
  }

  const coverages = {
    A: normalizeCoverageModel(model.coverageA),
    B: normalizeCoverageModel(model.coverageB),
    C: normalizeCoverageModel(model.coverageC),
    D: normalizeCoverageModel(model.coverageD),
  };
  if (Object.values(coverages).some((coverage) => coverage.status === "nonnumeric" || coverage.status === "excluded" || coverage.status === "not_found" || coverage.status === "included")) {
    addWarning(warnings, { code: "NONNUMERIC_LIMIT", message: "At least one limit was not a dollar amount. It was left blank instead of being saved as $0." });
  }

  const seenPerils = new Set<string>();
  const deductibles: PolicyDeductible[] = [];
  for (const deductible of model.deductibles) {
    const normalized = normalizeDeductibleModel(deductible);
    if (!normalized) continue;
    if (seenPerils.has(normalized.peril)) {
      addWarning(warnings, { code: "AMBIGUOUS_VALUE", message: "More than one deductible used the same peril. The first one was kept for that peril." });
      continue;
    }
    seenPerils.add(normalized.peril);
    deductibles.push(normalized);
    if (normalized.percent !== null) {
      addWarning(warnings, { code: "PERCENTAGE_DEDUCTIBLE", message: "A percentage deductible was kept as a percent and was not folded into the flat dollar deductible." });
    }
  }

  const pageOffset = meta.pageOffset ?? 0;
  const evidence: PolicyEvidence[] = model.evidence.slice(0, 20).flatMap((item) => {
    const field = clip(item.field, 80);
    if (!field) return [];
    const page = item.page === null ? null : item.page + pageOffset;
    return [{ field, page, raw: clip(item.raw, 300) }];
  });

  const email = model.insuredEmail?.trim().toLowerCase() ?? "";
  const extraction: PolicyExtractionMeta = {
    model: meta.model.slice(0, 80),
    reviewStatus: "pending_review",
    extractedAt: meta.extractedAt ?? new Date().toISOString(),
    sourcePages: meta.sourcePages,
    warnings,
    evidence,
  };
  const details: PolicyDetails = {
    coverages,
    deductibles,
    additionalInsureds,
    mortgagees: model.mortgagees
      .map((party) => ({ name: clip(party.name, 200), loanNumber: clip(party.loanNumber, 80), address: clip(party.address, 300) }))
      .filter((party): party is { name: string; loanNumber: string | null; address: string | null } => Boolean(party.name))
      .slice(0, 8),
    extraction,
  };

  return {
    ok: true,
    extraction,
    proposed: proposedFormValues(details, names, {
      email: email.includes("@") ? email : null,
      phone: clip(model.insuredPhone, 40),
      carrierName: clip(model.carrierName, 160),
      policyNumber: clip(model.policyNumber, 80),
      claimNumber: clip(model.claimNumber, 80),
      effectiveDate: isoDateOrNull(model.effectiveDate),
      expirationDate: isoDateOrNull(model.expirationDate),
      address1: clip(model.premisesAddress1, 160),
      address2: clip(model.premisesAddress2, 160),
      city: clip(model.premisesCity, 80),
      state: clip(model.premisesState, 40),
      postalCode: clip(model.premisesPostalCode, 20),
    }),
  };
}

export function policyExtractionPrompt(sourcePages: string) {
  return [
    "Extract homeowners policy declarations for an office intake form.",
    `The attached file contains original pages ${sourcePages} only. For evidence.page, use the 1-based index in this attached file. The first page of the file is page 1.`,
    "Use null when a value is not printed. Do not invent names, dates, limits, deductibles, phone numbers, emails, or addresses.",
    "Do not convert Excluded, Included, Not found, N/A, or other nonnumeric limits into 0.",
    "amountDollars is a dollar amount, not cents. 250000 means $250,000. Use null when the page has no numeric limit.",
    "Set coverage status to amount only when a numeric dollar limit is printed. Otherwise use not_found, excluded, nonnumeric, or included.",
    "Deductible percent is the printed number: 2 means 2%, not 0.02. Leave amountDollars null for a percentage deductible unless a separate dollar amount is also printed.",
    "Never replace a percentage hurricane, named-storm, or wind deductible with only a flat dollar amount.",
    "If one deductible has no peril, use AOP.",
    "carrierName is the insurance company. agentName is the agent or agency. Never copy the agent into carrierName.",
    "Use the insured premises, not the mailing address. Set mailingDiffersFromPremises true when both are printed and they differ.",
    "Put an LLC, trust, estate, or other business in insuredOrganizationName. Do not split it into insuredFirstName and insuredLastName.",
    "When more than one insured is printed, put the others in additionalInsuredNames. Do not join several people into one first or last name.",
    "warnings should flag mailing versus premises, agent versus carrier, multiple insureds, percentage deductibles, nonnumeric limits, and other ambiguities.",
    "evidence.field is a short label such as Policy number, Coverage A, or Hurricane deductible. evidence.raw is the short printed text you used.",
  ].join("\n");
}
