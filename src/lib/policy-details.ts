import { formatMoney } from "@/lib/format";

export const modelWarningCodes = [
  "MAILING_VS_PREMISES",
  "AGENT_VS_CARRIER",
  "MULTIPLE_INSUREDS",
  "PERCENTAGE_DEDUCTIBLE",
  "NONNUMERIC_LIMIT",
  "AMBIGUOUS_VALUE",
] as const;

export const policyWarningCodes = [...modelWarningCodes, "PAGE_RANGE_CAPPED"] as const;

export const modelCoverageStatuses = ["amount", "not_found", "excluded", "nonnumeric", "included"] as const;
export const deductiblePerils = ["AOP", "WIND_HAIL", "HURRICANE", "OTHER"] as const;

export type PolicyWarningCode = (typeof policyWarningCodes)[number] | string;
export type ModelCoverageStatus = (typeof modelCoverageStatuses)[number];
export type CoverageStatus = ModelCoverageStatus | "unset";
export type DeductiblePeril = (typeof deductiblePerils)[number];

export type PolicyWarning = {
  code: PolicyWarningCode;
  message: string;
};

export type PolicyEvidence = {
  field: string;
  page: number | null;
  raw: string | null;
};

export type CoverageEntry = {
  cents: number | null;
  printed: string | null;
  status: CoverageStatus;
};

export type PolicyDeductible = {
  peril: DeductiblePeril;
  amountCents: number | null;
  percent: number | null;
  basis: string | null;
  printed: string | null;
};

export type PolicyParty = {
  name: string;
  loanNumber: string | null;
  address: string | null;
};

export type PolicyExtractionMeta = {
  model: string;
  reviewStatus: "pending_review" | "reviewed";
  extractedAt: string;
  sourcePages: string | null;
  warnings: PolicyWarning[];
  evidence: PolicyEvidence[];
};

/** Policy reading shown on the form and claim page. The model name stays in stored metadata. */
export type PolicyExtractionClient = Omit<PolicyExtractionMeta, "model">;

export type PolicyDetails = {
  coverages: Record<"A" | "B" | "C" | "D", CoverageEntry>;
  deductibles: PolicyDeductible[];
  additionalInsureds: { name: string }[];
  mortgagees: PolicyParty[];
  extraction: PolicyExtractionMeta | null;
};

export type PolicyColumns = {
  policyNumber?: string | null;
  claimNumber?: string | null;
  effectiveDate?: Date | null;
  expirationDate?: Date | null;
  deductibleCents?: number | null;
  coverageACents?: number | null;
  coverageBCents?: number | null;
  coverageCCents?: number | null;
  coverageDCents?: number | null;
  detailsJson?: string | null;
};

export type PolicyWrite = {
  shouldSave: boolean;
  policyNumber: string;
  claimNumber: string | null;
  effectiveDate: Date | null;
  expirationDate: Date | null;
  deductibleCents: number | null;
  coverageACents: number | null;
  coverageBCents: number | null;
  coverageCCents: number | null;
  coverageDCents: number | null;
  detailsJson: string;
};

export const maxPolicyPagesPerRead = 10;
export const defaultPolicyPageEnd = 10;

const coverageKeys = ["A", "B", "C", "D"] as const;
const perilLabels: Record<DeductiblePeril, string> = {
  AOP: "All other perils",
  WIND_HAIL: "Wind / hail",
  HURRICANE: "Hurricane / named storm",
  OTHER: "Other",
};

const deductibleFieldPrefix: Record<DeductiblePeril, string> = {
  AOP: "aop",
  WIND_HAIL: "windHail",
  HURRICANE: "hurricane",
  OTHER: "other",
};

const policyMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function emptyCoverage(): CoverageEntry {
  return { cents: null, printed: null, status: "unset" };
}

export function emptyPolicyDetails(): PolicyDetails {
  return {
    coverages: { A: emptyCoverage(), B: emptyCoverage(), C: emptyCoverage(), D: emptyCoverage() },
    deductibles: [],
    additionalInsureds: [],
    mortgagees: [],
    extraction: null,
  };
}

export function dollarsToCentsFromInput(value: string): number | null {
  const cleaned = value.trim().replace(/[$,\s]/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

export function centsToDollarInput(cents: number): string {
  const dollars = Math.trunc(cents / 100);
  const remainder = Math.abs(cents % 100);
  if (remainder === 0) return String(dollars);
  return `${dollars}.${String(remainder).padStart(2, "0")}`;
}

export const maxPolicyCents = 2_000_000_000;

export function parseDollarField(value: string): { ok: true; cents: number | null } | { ok: false; reason: "invalid" | "too_large" } {
  if (!value.trim()) return { ok: true, cents: null };
  const cents = dollarsToCentsFromInput(value);
  if (cents === null) return { ok: false, reason: "invalid" };
  if (cents > maxPolicyCents) return { ok: false, reason: "too_large" };
  return { ok: true, cents };
}

export function parsePercentField(value: string): { ok: true; percent: number | null } | { ok: false } {
  const cleaned = value.trim().replace(/%/g, "").trim();
  if (!cleaned) return { ok: true, percent: null };
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return { ok: false };
  const percent = Number(cleaned);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return { ok: false };
  return { ok: true, percent };
}

export function parsePolicyPageRange(input: string | null | undefined):
  | { ok: true; start: number; end: number; capped: boolean }
  | { ok: false; error: string } {
  const raw = input?.trim() ?? "";
  if (!raw) return { ok: true, start: 1, end: defaultPolicyPageEnd, capped: false };

  const rangeMatch = raw.match(/^(\d+)\s*[-–]\s*(\d+)$/);
  const singleMatch = raw.match(/^(\d+)$/);
  const start = Number(rangeMatch?.[1] ?? singleMatch?.[1]);
  const end = Number(rangeMatch?.[2] ?? singleMatch?.[1]);
  if (!rangeMatch && !singleMatch || !Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1 || end < start) {
    return { ok: false, error: "Enter a page range like 1-4, or leave it blank to read the first 10 pages." };
  }

  const capped = end - start + 1 > maxPolicyPagesPerRead;
  return { ok: true, start, end: capped ? start + maxPolicyPagesPerRead - 1 : end, capped };
}

export function policyMimeType(fileName: string, reportedType: string): string | null {
  const extension = fileName.trim().toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  const mimeByExtension: Record<string, string> = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  };
  const fromName = mimeByExtension[extension] ?? null;
  const reported = reportedType.split(";")[0]?.trim().toLowerCase() ?? "";
  const allowed = new Set(Object.values(mimeByExtension));
  if (reported && allowed.has(reported) && (!fromName || fromName === reported)) return reported;
  if (fromName && (!reported || reported === "application/octet-stream")) return fromName;
  return null;
}

export function isNotFoundWording(value: string | null | undefined) {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return (
    normalized.includes("not found") ||
    normalized.includes("not shown") ||
    normalized.includes("not listed") ||
    normalized === "n/a" ||
    normalized === "na" ||
    normalized === "unknown" ||
    normalized === "none shown"
  );
}

export function isExcludedWording(value: string | null | undefined) {
  return Boolean(value && value.toLowerCase().includes("exclud"));
}

export function isIncludedWording(value: string | null | undefined) {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "included" || normalized.startsWith("included ") || normalized.includes("included in");
}

export function formatPolicyMoney(cents: number) {
  const dollars = cents / 100;
  if (Number.isInteger(dollars)) return formatMoney(cents);
  return policyMoney.format(dollars);
}

export function formatCoverageLimit(entry: CoverageEntry | null | undefined) {
  if (!entry || entry.status === "unset") return "Not set";
  if (entry.status === "amount" && entry.cents !== null) return formatPolicyMoney(entry.cents);
  if (entry.printed?.trim()) return entry.printed.trim();
  if (entry.status === "excluded") return "Excluded";
  if (entry.status === "included") return "Included";
  if (entry.status === "nonnumeric") return "See printed wording";
  if (entry.status === "not_found") return "Not found";
  return "Not set";
}

export function formatPercentNumber(percent: number) {
  const rounded = Math.round(percent * 100) / 100;
  return `${rounded}%`;
}

export function formatDeductible(deductible: PolicyDeductible) {
  const parts: string[] = [];
  if (deductible.percent !== null) parts.push(formatPercentNumber(deductible.percent));
  if (deductible.amountCents !== null) parts.push(formatPolicyMoney(deductible.amountCents));
  if (deductible.basis?.trim()) parts.push(deductible.basis.trim());
  const value = parts.join(" · ");
  const label = perilLabels[deductible.peril];
  if (!value) return `${label}: ${deductible.printed?.trim() || "See printed wording"}`;
  return `${label}: ${value}`;
}

export function formatDeductibleSummary(details: PolicyDetails, legacyDeductibleCents?: number | null) {
  if (details.deductibles.length > 0) return details.deductibles.map(formatDeductible).join("; ");
  if (legacyDeductibleCents !== null && legacyDeductibleCents !== undefined) {
    return `All other perils: ${formatPolicyMoney(legacyDeductibleCents)}`;
  }
  return "Not set";
}

export function coverageFromFields(amount: string, printed: string): { error?: string; entry: CoverageEntry } {
  const parsed = parseDollarField(amount);
  if (!parsed.ok) {
    return {
      error: parsed.reason === "too_large"
        ? "Enter an amount up to $20,000,000, or leave it blank and keep the printed wording."
        : "Enter a dollar amount, or leave it blank and put the printed wording beside it.",
      entry: emptyCoverage(),
    };
  }

  const wording = printed.trim() || null;
  const printedStatus = wording?.trim().toLowerCase() ?? "";
  const printedIsStatusOnly = /^(excluded|not found|not shown|not listed|n\/a|na|unknown|none shown|included)$/.test(printedStatus);
  if (printedIsStatusOnly) {
    return {
      entry: {
        cents: null,
        printed: wording,
        status: isExcludedWording(wording) ? "excluded" : isIncludedWording(wording) ? "included" : "not_found",
      },
    };
  }

  if (parsed.cents !== null) return { entry: { cents: parsed.cents, printed: wording, status: "amount" } };
  if (!wording) return { entry: emptyCoverage() };
  if (isIncludedWording(wording)) return { entry: { cents: null, printed: wording, status: "included" } };
  return { entry: { cents: null, printed: wording, status: "nonnumeric" } };
}

export function deductibleFromFields(
  peril: DeductiblePeril,
  amount: string,
  percent: string,
  basis: string,
  printed: string,
): { error?: string; deductible: PolicyDeductible | null } {
  const parsedAmount = parseDollarField(amount);
  if (!parsedAmount.ok) {
    return {
      error: parsedAmount.reason === "too_large" ? "Enter an amount up to $20,000,000, or leave it blank." : "Enter a dollar amount or leave it blank.",
      deductible: null,
    };
  }
  const parsedPercent = parsePercentField(percent);
  if (!parsedPercent.ok) return { error: "Enter a percent like 2, or leave it blank.", deductible: null };

  const wording = printed.trim() || null;
  const basisText = basis.trim() || null;
  let amountCents = parsedAmount.cents;
  const percentValue = parsedPercent.percent;
  if (percentValue !== null && amountCents === 0 && !wording?.includes("$")) amountCents = null;
  if (amountCents === null && percentValue === null && !wording && !basisText) return { deductible: null };
  return { deductible: { peril, amountCents, percent: percentValue, basis: basisText, printed: wording } };
}

export function aopFlatDeductibleCents(deductibles: PolicyDeductible[]) {
  const aop = deductibles.find((deductible) => deductible.peril === "AOP" && deductible.percent === null && deductible.amountCents !== null);
  return aop?.amountCents ?? null;
}

export function formatMortgageeLine(party: PolicyParty) {
  const parts = [party.name.trim()];
  if (party.loanNumber?.trim()) parts.push(`Loan ${party.loanNumber.trim()}`);
  if (party.address?.trim()) parts.push(party.address.trim());
  return parts.join(" — ");
}

export function parseMortgageeLine(line: string): PolicyParty | null {
  const parts = line.split(" — ").map((part) => part.trim()).filter(Boolean);
  if (!parts[0]) return null;
  let loanNumber: string | null = null;
  const addressParts: string[] = [];
  for (const part of parts.slice(1)) {
    const loan = part.match(/^loan\s*#?\s*(.+)$/i);
    if (loan && !loanNumber) loanNumber = loan[1].trim();
    else addressParts.push(part);
  }
  return { name: parts[0], loanNumber, address: addressParts.join(" — ") || null };
}

export function parsePartyLines(value: string) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function clip(value: string | null | undefined, max: number) {
  const trimmed = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown, max: number) {
  return typeof value === "string" ? clip(value, max) : null;
}

function asCents(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function asPercent(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asStatus(value: unknown): CoverageStatus {
  return typeof value === "string" && ["amount", "not_found", "excluded", "nonnumeric", "included", "unset"].includes(value)
    ? (value as CoverageStatus)
    : "unset";
}

function asPeril(value: unknown): DeductiblePeril | null {
  return typeof value === "string" && deductiblePerils.includes(value as DeductiblePeril) ? (value as DeductiblePeril) : null;
}

function parseCoverageEntry(value: unknown): CoverageEntry {
  const record = asRecord(value);
  if (!record) return emptyCoverage();
  const status = asStatus(record.status);
  const cents = status === "amount" ? asCents(record.cents) : null;
  return { cents, printed: asString(record.printed, 500), status: status === "amount" && cents === null ? "unset" : status };
}

function parseDeductibleEntry(value: unknown): PolicyDeductible | null {
  const record = asRecord(value);
  const peril = asPeril(record?.peril);
  if (!record || !peril) return null;
  const deductible = {
    peril,
    amountCents: asCents(record.amountCents),
    percent: asPercent(record.percent),
    basis: asString(record.basis, 200),
    printed: asString(record.printed, 500),
  };
  if (deductible.amountCents === null && deductible.percent === null && !deductible.basis && !deductible.printed) return null;
  return deductible;
}

function parseExtractionFields(record: Record<string, unknown>): PolicyExtractionClient {
  const warnings = Array.isArray(record.warnings)
    ? record.warnings.slice(0, 12).flatMap((warning) => {
        const item = asRecord(warning);
        const message = asString(item?.message, 400);
        const code = asString(item?.code, 80);
        return message && code ? [{ code, message }] : [];
      })
    : [];
  const evidence = Array.isArray(record.evidence)
    ? record.evidence.slice(0, 20).flatMap((item) => {
        const entry = asRecord(item);
        const field = asString(entry?.field, 80);
        if (!field) return [];
        const page = typeof entry?.page === "number" && Number.isInteger(entry.page) ? entry.page : null;
        return [{ field, page, raw: asString(entry?.raw, 300) }];
      })
    : [];
  const reviewStatus = record.reviewStatus === "reviewed" ? "reviewed" : "pending_review";
  return {
    reviewStatus,
    extractedAt: asString(record.extractedAt, 40) ?? new Date(0).toISOString(),
    sourcePages: asString(record.sourcePages, 40),
    warnings,
    evidence,
  };
}

function parseExtraction(value: unknown): PolicyExtractionMeta | null {
  const record = asRecord(value);
  if (!record || typeof record.model !== "string" || !record.model.trim()) return null;
  return { ...parseExtractionFields(record), model: record.model.trim().slice(0, 80) };
}

export function policyExtractionForClient(extraction: PolicyExtractionMeta): PolicyExtractionClient {
  return {
    reviewStatus: extraction.reviewStatus,
    extractedAt: extraction.extractedAt,
    sourcePages: extraction.sourcePages,
    warnings: extraction.warnings,
    evidence: extraction.evidence,
  };
}

export function parseClientExtraction(json: string | null | undefined): PolicyExtractionClient | null {
  if (!json?.trim()) return null;
  try {
    const record = asRecord(JSON.parse(json));
    if (!record) return null;
    const hasReading = ["reviewStatus", "warnings", "evidence", "sourcePages", "extractedAt"].some((key) => key in record);
    if (!hasReading) return null;
    return parseExtractionFields(record);
  } catch {
    return null;
  }
}

export function parsePolicyDetails(json: string | null | undefined): PolicyDetails {
  if (!json || json.length > 50_000) return emptyPolicyDetails();
  try {
    const parsed = asRecord(JSON.parse(json));
    if (!parsed) return emptyPolicyDetails();
    const coverages = asRecord(parsed.coverages);
    const details = emptyPolicyDetails();
    for (const key of coverageKeys) details.coverages[key] = parseCoverageEntry(coverages?.[key]);
    details.deductibles = Array.isArray(parsed.deductibles)
      ? parsed.deductibles.slice(0, 8).flatMap((item) => {
          const deductible = parseDeductibleEntry(item);
          return deductible ? [deductible] : [];
        })
      : [];
    details.additionalInsureds = Array.isArray(parsed.additionalInsureds)
      ? parsed.additionalInsureds.slice(0, 12).flatMap((item) => {
          const name = asString(asRecord(item)?.name, 200);
          return name ? [{ name }] : [];
        })
      : [];
    details.mortgagees = Array.isArray(parsed.mortgagees)
      ? parsed.mortgagees.slice(0, 8).flatMap((item) => {
          const record = asRecord(item);
          const name = asString(record?.name, 200);
          if (!name) return [];
          return [{ name, loanNumber: asString(record?.loanNumber, 80), address: asString(record?.address, 300) }];
        })
      : [];
    details.extraction = parseExtraction(parsed.extraction);
    return details;
  } catch {
    return emptyPolicyDetails();
  }
}

export function parseStoredExtraction(json: string | null | undefined) {
  if (!json?.trim()) return null;
  try {
    return parseExtraction(JSON.parse(json));
  } catch {
    return null;
  }
}

export function loadPolicyDetails(policy: PolicyColumns | null | undefined): PolicyDetails {
  const details = parsePolicyDetails(policy?.detailsJson);
  const columns = {
    A: policy?.coverageACents ?? null,
    B: policy?.coverageBCents ?? null,
    C: policy?.coverageCCents ?? null,
    D: policy?.coverageDCents ?? null,
  };
  for (const key of coverageKeys) {
    if (details.coverages[key].status === "unset" && columns[key] !== null) {
      details.coverages[key] = { cents: columns[key], printed: null, status: "amount" };
    }
  }
  if (policy?.deductibleCents !== null && policy?.deductibleCents !== undefined && !details.deductibles.some((item) => item.peril === "AOP")) {
    details.deductibles.unshift({
      peril: "AOP",
      amountCents: policy.deductibleCents,
      percent: null,
      basis: null,
      printed: null,
    });
  }
  return details;
}

function dateOrNull(value: string | undefined) {
  const match = value?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

function textList(value: string | undefined) {
  return parsePartyLines(value ?? "").slice(0, 12);
}

export function policyWriteFromFields(
  fields: Record<string, string | undefined>,
  options?: { extraction?: PolicyExtractionMeta | null; markReviewed?: boolean; fallbackPolicyNumber?: string | null },
): { errors: Record<string, string>; write: PolicyWrite | null } {
  const errors: Record<string, string> = {};
  const coverages = {} as PolicyDetails["coverages"];
  for (const key of coverageKeys) {
    const prefix = `coverage${key}`;
    const parsed = coverageFromFields(fields[`${prefix}Amount`] ?? "", fields[`${prefix}Printed`] ?? "");
    if (parsed.error) errors[`${prefix}Amount`] = parsed.error;
    coverages[key] = parsed.entry;
  }

  const deductibles: PolicyDeductible[] = [];
  for (const peril of deductiblePerils) {
    const prefix = deductibleFieldPrefix[peril];
    const amount = fields[`${prefix}Amount`] ?? "";
    const percent = fields[`${prefix}Percent`] ?? "";
    const parsedAmount = parseDollarField(amount);
    if (!parsedAmount.ok) {
      errors[`${prefix}Amount`] = parsedAmount.reason === "too_large"
        ? "Enter an amount up to $20,000,000, or leave it blank."
        : "Enter a dollar amount or leave it blank.";
    }
    if (!parsePercentField(percent).ok) errors[`${prefix}Percent`] = "Enter a percent like 2, or leave it blank.";
    if (errors[`${prefix}Amount`] || errors[`${prefix}Percent`]) continue;
    const parsed = deductibleFromFields(peril, amount, percent, fields[`${prefix}Basis`] ?? "", fields[`${prefix}Printed`] ?? "");
    if (parsed.deductible) deductibles.push(parsed.deductible);
  }

  const effectiveDate = dateOrNull(fields.effectiveDate);
  const expirationDate = dateOrNull(fields.expirationDate);
  if ((fields.effectiveDate ?? "").trim() && !effectiveDate) errors.effectiveDate = "Enter a valid effective date.";
  if ((fields.expirationDate ?? "").trim() && !expirationDate) errors.expirationDate = "Enter a valid expiration date.";

  if (Object.keys(errors).length > 0) return { errors, write: null };

  const additionalInsureds = textList(fields.additionalInsureds).map((name) => ({ name }));
  const mortgagees = textList(fields.mortgagees).flatMap((line) => {
    const party = parseMortgageeLine(line);
    return party ? [party] : [];
  });
  const extraction = options?.extraction ? { ...options.extraction, reviewStatus: options.markReviewed ? "reviewed" as const : options.extraction.reviewStatus } : null;
  const details: PolicyDetails = { coverages, deductibles, additionalInsureds, mortgagees, extraction };
  const enteredPolicyNumber = fields.policyNumber?.trim() ?? "";
  const hasContent = Boolean(
    enteredPolicyNumber ||
      effectiveDate ||
      expirationDate ||
      coverageKeys.some((key) => coverages[key].status !== "unset") ||
      deductibles.length > 0 ||
      additionalInsureds.length > 0 ||
      mortgagees.length > 0 ||
      extraction,
  );

  return {
    errors,
    write: {
      shouldSave: hasContent,
      policyNumber: enteredPolicyNumber || options?.fallbackPolicyNumber?.trim() || "Policy to confirm",
      claimNumber: fields.claimNumber?.trim() || null,
      effectiveDate,
      expirationDate,
      deductibleCents: aopFlatDeductibleCents(deductibles),
      coverageACents: coverages.A.status === "amount" ? coverages.A.cents : null,
      coverageBCents: coverages.B.status === "amount" ? coverages.B.cents : null,
      coverageCCents: coverages.C.status === "amount" ? coverages.C.cents : null,
      coverageDCents: coverages.D.status === "amount" ? coverages.D.cents : null,
      detailsJson: JSON.stringify(details),
    },
  };
}

export function toDateInputValue(date?: Date | null) {
  if (!date || Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function coveragePrintedInput(entry: CoverageEntry) {
  if (entry.printed) return entry.printed;
  if (entry.status === "not_found") return "Not found";
  if (entry.status === "excluded") return "Excluded";
  if (entry.status === "included") return "Included";
  return "";
}

export function policyFormDefaults(policy: PolicyColumns | null | undefined, extras?: { carrierName?: string | null }) {
  const details = loadPolicyDetails(policy);
  const values: Record<string, string> = {
    carrierName: extras?.carrierName ?? "",
    policyNumber: policy?.policyNumber ?? "",
    claimNumber: policy?.claimNumber ?? "",
    effectiveDate: toDateInputValue(policy?.effectiveDate),
    expirationDate: toDateInputValue(policy?.expirationDate),
    additionalInsureds: details.additionalInsureds.map((party) => party.name).join("\n"),
    mortgagees: details.mortgagees.map(formatMortgageeLine).join("\n"),
  };

  for (const key of coverageKeys) {
    const entry = details.coverages[key];
    values[`coverage${key}Amount`] = entry.status === "amount" && entry.cents !== null ? centsToDollarInput(entry.cents) : "";
    values[`coverage${key}Printed`] = coveragePrintedInput(entry);
  }

  for (const peril of deductiblePerils) {
    const prefix = deductibleFieldPrefix[peril];
    const deductible = details.deductibles.find((item) => item.peril === peril);
    values[`${prefix}Amount`] = deductible?.amountCents !== null && deductible?.amountCents !== undefined ? centsToDollarInput(deductible.amountCents) : "";
    values[`${prefix}Percent`] = deductible?.percent !== null && deductible?.percent !== undefined ? String(deductible.percent) : "";
    values[`${prefix}Basis`] = deductible?.basis ?? "";
    values[`${prefix}Printed`] = deductible?.printed ?? "";
  }

  return values;
}

export function textFields(formData: FormData) {
  const fields: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") fields[key] = value;
  }
  return fields;
}

export function mergeProposedFormValues(
  current: Record<string, string>,
  proposed: Record<string, string>,
  options?: { editedKeys?: string[]; defaults?: Record<string, string> },
) {
  const edited = new Set(options?.editedKeys ?? []);
  const defaults = options?.defaults ?? {};
  const values = { ...current };
  const filledKeys: string[] = [];

  for (const [key, proposedValue] of Object.entries(proposed)) {
    const nextValue = proposedValue.trim();
    if (!nextValue) continue;
    const existing = (current[key] ?? "").trim();
    if (existing === nextValue) continue;
    const defaultValue = (defaults[key] ?? "").trim();
    const untouchedDefault = defaultValue.length > 0 && existing === defaultValue && !edited.has(key);
    if (existing && !untouchedDefault) continue;
    values[key] = nextValue;
    filledKeys.push(key);
  }

  return { values, filledKeys };
}

export function separateOrganizationName(input: { firstName: string | null; lastName: string | null; organizationName: string | null }) {
  const organization = input.organizationName?.trim() || null;
  const firstName = input.firstName?.trim() || null;
  const lastName = input.lastName?.trim() || null;
  const combined = [firstName, lastName].filter(Boolean).join(" ");
  const organizationLike = /\b(l\.?l\.?c\.?|inc\.?|corp\.?|corporation|trust|estate|l\.?p\.?|l\.?l\.?p\.?|company|co\.)\b/i;
  const combinedIsOrganization = organizationLike.test(combined);
  const splitFromOrganization = Boolean(organization && combined && organization.toLowerCase().includes(combined.toLowerCase()));

  if ((combinedIsOrganization && !organization) || splitFromOrganization) {
    return { firstName: null, lastName: null, organizationName: organization || combined };
  }

  return { firstName, lastName, organizationName: organization };
}
