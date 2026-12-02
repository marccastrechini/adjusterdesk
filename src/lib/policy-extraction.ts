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

function nullableDescribed(type: "string" | "number" | "integer", description: string) {
  return { description, ...nullableSchema(type) };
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
  insuredFirstName: nullableDescribed("string", "Primary named insured given name when the named insured is a person. Keep a middle initial here, such as Jordan M. Null for a business, trust, or estate."),
  insuredLastName: nullableDescribed("string", "Primary named insured family name when the named insured is a person, such as Ellis. Null for a business, trust, or estate."),
  insuredOrganizationName: nullableDescribed("string", "Business, LLC, trust, or estate named insured. Null when the named insured is a person."),
  insuredEmail: nullableDescribed("string", "Email printed for the named insured, if any."),
  insuredPhone: nullableDescribed("string", "Phone printed for the named insured, if any. Not the carrier claims number."),
  additionalInsuredNames: {
    description: "Other named insureds and co-insureds. Do not repeat the primary named insured.",
    type: "array",
    items: { type: "string" },
  },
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
  effectiveDate: nullableDescribed("string", "Policy start date as YYYY-MM-DD. For a Policy Period, Policy Term, Coverage Period, Effective Period, or From/To range, use the first date."),
  expirationDate: nullableDescribed("string", "Policy end date as YYYY-MM-DD. For a Policy Period, Policy Term, Coverage Period, Effective Period, or From/To range, use the second date."),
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

const policyMonthNumbers: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const policyMonthPattern = Object.keys(policyMonthNumbers).sort((a, b) => b.length - a.length).join("|");

type FoundPolicyDate = { iso: string; start: number; end: number };

function isoDateFromParts(year: number, month: number, day: number) {
  let fullYear = year;
  if (fullYear < 100) fullYear += fullYear >= 70 ? 1900 : 2000;
  if (fullYear < 1900 || fullYear > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(fullYear, month - 1, day));
  if (date.getUTCFullYear() !== fullYear || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(fullYear).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function usDateFromParts(month: number, day: number, year: number) {
  if (month > 12 && day >= 1 && day <= 12) return isoDateFromParts(year, day, month);
  return isoDateFromParts(year, month, day);
}

function findPolicyDates(text: string) {
  const found: FoundPolicyDate[] = [];
  const add = (iso: string | null, start: number, end: number) => {
    if (!iso || found.some((item) => start < item.end && end > item.start)) return;
    found.push({ iso, start, end });
  };

  const patterns: Array<{ re: RegExp; map: (match: RegExpExecArray) => string | null }> = [
    { re: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, map: (match) => isoDateFromParts(Number(match[1]), Number(match[2]), Number(match[3])) },
    { re: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g, map: (match) => usDateFromParts(Number(match[1]), Number(match[2]), Number(match[3])) },
    {
      re: new RegExp(`\\b(${policyMonthPattern})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi"),
      map: (match) => isoDateFromParts(Number(match[3]), policyMonthNumbers[match[1].toLowerCase()] ?? 0, Number(match[2])),
    },
    {
      re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${policyMonthPattern})\\.?,?\\s+(\\d{4})\\b`, "gi"),
      map: (match) => isoDateFromParts(Number(match[3]), policyMonthNumbers[match[2].toLowerCase()] ?? 0, Number(match[1])),
    },
  ];

  for (const pattern of patterns) {
    pattern.re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.re.exec(text))) add(pattern.map(match), match.index, match.index + match[0].length);
  }

  return found.sort((left, right) => left.start - right.start);
}

function isPolicyDateRangeGap(value: string) {
  const gap = value.trim().toLowerCase().replace(/[.:]/g, "");
  return /^(?:to|through|thru|until|and|ending|expires|expiration|exp|expiry|[-–—])$/.test(gap);
}

export function parsePolicyDateText(value: string | null | undefined) {
  const text = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!text) return { start: null, end: null };
  const dates = findPolicyDates(text);
  if (dates.length === 0) return { start: null, end: null };
  if (dates.length === 1) return { start: dates[0].iso, end: null };

  for (let index = 0; index < dates.length - 1; index += 1) {
    const current = dates[index];
    const next = dates[index + 1];
    if (current && next && isPolicyDateRangeGap(text.slice(current.end, next.start))) {
      return { start: current.iso, end: next.iso };
    }
  }

  const labelAt = text.search(/policy\s*(period|term)|coverage\s*period|effective\s*period|\bfrom\b/i);
  if (labelAt >= 0) {
    const afterLabel = dates.filter((item) => item.start >= labelAt);
    if (afterLabel.length >= 2 && afterLabel[0] && afterLabel[1]) return { start: afterLabel[0].iso, end: afterLabel[1].iso };
    if (afterLabel.length === 1 && afterLabel[0]) return { start: afterLabel[0].iso, end: null };
  }

  return { start: dates[0]?.iso ?? null, end: null };
}

function evidenceRaw(evidence: { field: string; raw: string | null }[], pattern: RegExp) {
  return evidence.find((item) => item.raw?.trim() && pattern.test(item.field))?.raw ?? null;
}

export function normalizePolicyDates(
  effective: string | null | undefined,
  expiration: string | null | undefined,
  evidence: { field: string; raw: string | null }[] = [],
) {
  const startParsed = parsePolicyDateText(effective);
  const endParsed = parsePolicyDateText(expiration);
  let effectiveDate = startParsed.start;
  let expirationDate = startParsed.end;

  if (endParsed.start && endParsed.end) {
    if (!effectiveDate) effectiveDate = endParsed.start;
    expirationDate = endParsed.end;
  } else if (endParsed.start && (endParsed.start !== effectiveDate || !expirationDate)) {
    expirationDate = endParsed.start;
  }

  if (!effectiveDate || !expirationDate) {
    const period = parsePolicyDateText(evidenceRaw(evidence, /policy\s*(period|term)|coverage\s*period|effective\s*period|term of (?:insurance|policy)/i));
    if (!effectiveDate && period.start) effectiveDate = period.start;
    if (!expirationDate && period.end) expirationDate = period.end;
    if (!effectiveDate) {
      const parsed = parsePolicyDateText(evidenceRaw(evidence, /effective\s*date|policy\s*start|inception/i));
      if (parsed.start) effectiveDate = parsed.start;
    }
    if (!expirationDate) {
      const parsed = parsePolicyDateText(evidenceRaw(evidence, /expir|policy\s*end/i));
      if (parsed.end || parsed.start) expirationDate = parsed.end ?? parsed.start;
    }
  }

  return { effectiveDate, expirationDate };
}

const organizationNamePattern = /\b(?:l\.?l\.?c\.?|inc\.?|incorporated|corp\.?|corporation|trust|estate|l\.?l\.?p\.?|l\.?p\.?|company|co\.|association|assoc\.?|holdings|partnership|foundation)\b/i;
const nameSuffixPattern = /^(jr|sr|ii|iii|iv|v|esq)\.?$/i;
const lastNameParticlePattern = /^(van|von|de|da|del|della|di|la|le|st)\.?$/i;

function normalizeNameInitial(token: string) {
  const letters = token.replace(/\./g, "");
  if (/^[A-Za-z]$/.test(letters)) return `${letters.toUpperCase()}.`;
  return token;
}

function formatNameSuffix(token: string) {
  const bare = token.replace(/\./g, "").toLowerCase();
  if (bare === "jr" || bare === "sr") return `${bare[0]?.toUpperCase() ?? ""}${bare.slice(1)}.`;
  if (bare === "esq") return "Esq.";
  return bare.toUpperCase();
}

function splitPersonName(value: string) {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned || organizationNamePattern.test(cleaned)) return null;

  let tokens: string[];
  if (cleaned.includes(",")) {
    const [familyPart, givenPart] = cleaned.split(",").map((part) => part.trim());
    if (!familyPart || !givenPart || givenPart.includes(",")) return null;
    tokens = [...givenPart.split(/\s+/), ...familyPart.split(/\s+/)];
  } else {
    tokens = cleaned.split(/\s+/);
  }

  const suffixes: string[] = [];
  while (tokens.length > 2 && nameSuffixPattern.test(tokens[tokens.length - 1] ?? "")) {
    suffixes.unshift(formatNameSuffix(tokens.pop() ?? ""));
  }
  if (tokens.length < 2) return null;

  let family = tokens.pop() ?? "";
  if (family.replace(/\./g, "").length < 2) return null;
  while (tokens.length > 1 && lastNameParticlePattern.test(tokens[tokens.length - 1] ?? "")) {
    family = `${tokens.pop()} ${family}`;
  }

  return { firstName: tokens.map(normalizeNameInitial).join(" "), lastName: [family, ...suffixes].join(" ") };
}

function splitInsuredParties(value: string) {
  return value
    .replace(/^(named insured|insured name|primary insured|insured)\s*:\s*/i, "")
    .split(/\s+(?:and|&)\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function resolveNamedInsured(input: {
  firstName: string | null;
  lastName: string | null;
  organizationName: string | null;
  additionalInsuredNames: string[];
  evidence?: { field: string; raw: string | null }[];
}) {
  const evidence = input.evidence ?? [];
  let first = input.firstName?.replace(/\s+/g, " ").trim() ?? "";
  const last = input.lastName?.replace(/\s+/g, " ").trim() ?? "";
  let organization = input.organizationName?.replace(/\s+/g, " ").trim() ?? "";

  if (!first && !last && !organization) {
    const namedField = evidence.find((item) => item.raw?.trim() && /named insured/i.test(item.field) && !/additional|mortgagee|loss payee/i.test(item.field));
    const raw = namedField?.raw?.replace(/\s+/g, " ").trim() ?? "";
    if (raw && organizationNamePattern.test(raw)) organization = raw;
    else if (raw) first = raw;
  }

  const joined = [first, last].filter(Boolean).join(" ");
  if (organizationNamePattern.test(joined)) organization = organization || joined;
  const personSource = organizationNamePattern.test(joined)
    ? ""
    : joined || (organization && !organizationNamePattern.test(organization) ? organization : "");

  let primary: { firstName: string; lastName: string } | null = null;
  const extras: string[] = [];
  if (personSource) {
    const parties = splitInsuredParties(personSource);
    primary = splitPersonName(parties[0] ?? "");
    extras.push(...parties.slice(1));
    if (!primary && parties.length === 1 && !parties[0]?.includes(" ")) primary = null;
    if (organization && !organizationNamePattern.test(organization)) organization = "";
    if (!primary && parties[0] && !parties[0].includes(" ") && !organizationNamePattern.test(parties[0])) {
      first = parties[0];
    }
  }

  const evidenceExtras = evidence
    .filter((item) => item.raw?.trim() && /additional named insured|co-?insured|additional insured/i.test(item.field))
    .map((item) => item.raw?.replace(/\s+/g, " ").trim() ?? "");

  const separated = separateOrganizationName({
    firstName: primary?.firstName ?? null,
    lastName: primary?.lastName ?? null,
    organizationName: organization || null,
  });

  const singleGiven = !separated.firstName && !separated.lastName && !separated.organizationName && first && !first.includes(" ") && !organizationNamePattern.test(first)
    ? first
    : null;
  const primaryFull = [separated.firstName, separated.lastName].filter(Boolean).join(" ").toLowerCase();
  const seen = new Set<string>();
  const additionalInsuredNames: string[] = [];
  for (const name of [...extras, ...input.additionalInsuredNames, ...evidenceExtras]) {
    const cleaned = name.replace(/\s+/g, " ").trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || key === primaryFull || key === (separated.organizationName ?? "").toLowerCase() || seen.has(key)) continue;
    seen.add(key);
    additionalInsuredNames.push(cleaned);
  }

  return {
    firstName: separated.firstName ?? singleGiven,
    lastName: separated.lastName,
    organizationName: separated.organizationName,
    additionalInsuredNames: additionalInsuredNames.slice(0, 12),
  };
}

export function normalizeInsuredEmail(value: string | null | undefined) {
  const match = value?.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0].toLowerCase() : null;
}

export function normalizeInsuredPhone(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const match = value.match(/(?:\+?1[\s.-]*)?(?:\(\s*\d{3}\s*\)|\d{3})[\s.-]*\d{3}[\s.-]*\d{4}/);
  if (!match) return null;
  const digits = match[0].replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (national.length !== 10) return null;
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
}

function insuredContactBlob(phone: string | null, email: string | null, evidence: { field: string; raw: string | null }[]) {
  const contact = evidence
    .filter((item) => item.raw?.trim() && /phone|e-?mail|contact/i.test(item.field) && !/claim/i.test(item.field))
    .map((item) => item.raw)
    .join(" ");
  return [phone, email, contact].filter(Boolean).join(" ");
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
  const resolvedNames = resolveNamedInsured({
    firstName: clip(model.insuredFirstName, 200),
    lastName: clip(model.insuredLastName, 200),
    organizationName: clip(model.insuredOrganizationName, 200),
    additionalInsuredNames: model.additionalInsuredNames,
    evidence: model.evidence,
  });
  const names = {
    firstName: clip(resolvedNames.firstName, 80),
    lastName: clip(resolvedNames.lastName, 80),
    organizationName: clip(resolvedNames.organizationName, 200),
  };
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

  const additionalInsureds = resolvedNames.additionalInsuredNames
    .map((name) => clip(name, 200))
    .filter((name): name is string => Boolean(name))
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

  const contactBlob = insuredContactBlob(model.insuredPhone, model.insuredEmail, model.evidence);
  const dates = normalizePolicyDates(model.effectiveDate, model.expirationDate, model.evidence);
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
      email: normalizeInsuredEmail(model.insuredEmail) ?? normalizeInsuredEmail(contactBlob),
      phone: normalizeInsuredPhone(model.insuredPhone) ?? normalizeInsuredPhone(contactBlob),
      carrierName: clip(model.carrierName, 160),
      policyNumber: clip(model.policyNumber, 80),
      claimNumber: clip(model.claimNumber, 80),
      effectiveDate: dates.effectiveDate,
      expirationDate: dates.expirationDate,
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
    "effectiveDate is the policy start date and expirationDate is the policy end date. Return both as YYYY-MM-DD.",
    "A printed range labeled Policy Period, Policy Term, Coverage Period, Effective Period, or From/To is both dates. Policy Period: 04/15/2026 to 04/15/2027 means effectiveDate 2026-04-15 and expirationDate 2027-04-15.",
    "Do not leave those dates null when a start and end are printed, and do not put the whole range in only one field. Ignore the issued date and the time of day.",
    "When the Named Insured is a person, that person is the primary contact. Put the given name and any middle initial in insuredFirstName and the family name in insuredLastName. Jordan M. Ellis becomes insuredFirstName Jordan M. and insuredLastName Ellis.",
    "Put a phone number or email printed for the named insured in insuredPhone and insuredEmail. Do not use the carrier claims phone as the insured phone.",
    "Do not convert Excluded, Included, Not found, N/A, or other nonnumeric limits into 0.",
    "amountDollars is a dollar amount, not cents. 250000 means $250,000. Use null when the page has no numeric limit.",
    "Set coverage status to amount only when a numeric dollar limit is printed. Otherwise use not_found, excluded, nonnumeric, or included.",
    "Deductible percent is the printed number: 2 means 2%, not 0.02. Leave amountDollars null for a percentage deductible unless a separate dollar amount is also printed.",
    "Never replace a percentage hurricane, named-storm, or wind deductible with only a flat dollar amount.",
    "If one deductible has no peril, use AOP.",
    "carrierName is the insurance company. agentName is the agent or agency. Never copy the agent into carrierName.",
    "Use the insured premises, not the mailing address. Set mailingDiffersFromPremises true when both are printed and they differ.",
    "Put an LLC, trust, estate, or other business in insuredOrganizationName. Do not split a business into insuredFirstName and insuredLastName.",
    "Put additional named insureds and co-insureds in additionalInsuredNames. Do not join several people into the primary first or last name.",
    "warnings should flag mailing versus premises, agent versus carrier, multiple insureds, percentage deductibles, nonnumeric limits, and other ambiguities.",
    "evidence.field is a short label such as Policy number, Coverage A, or Hurricane deductible. evidence.raw is the short printed text you used.",
  ].join("\n");
}
