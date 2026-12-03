import { claimStatusOptions } from "@/lib/options";
import {
  claimIntakeFieldKeys,
  claimIntakeFields,
  deductibleIntakePrefixes,
  fieldsInSection,
  intakeRevealTarget,
  isOptionalIntakeSection,
  optionalClaimIntakeSections,
  policyUploadFieldKey,
  sectionForIntakeField,
  type ClaimIntakeFieldKey,
  type OptionalClaimIntakeSectionId,
} from "@/lib/claim-intake-manifest";
import type { PolicyExtractionClient, PolicyWarning } from "@/lib/policy-details";

export const claimIntakeRecoveryVersion = 1;
export const claimIntakeRecoveryLabel = "Temporary same-tab recovery. This is not a saved draft.";
export const claimIntakeRecoveryPrefix = "pa-claimboard-claim-intake-recovery:";

export type ClaimIntakeValues = Record<ClaimIntakeFieldKey, string>;

export type StagedPolicyFile = {
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type ClaimIntakeAttention = {
  id: string;
  field: string;
  section: string;
  message: string;
  fields: string[];
};

export type ClaimIntakeReview = {
  copiedCount: number;
  items: ClaimIntakeAttention[];
  attentionFields: string[];
  messages: Record<string, string>;
  notes: string[];
};

export type ClaimIntakeRecoverySnapshot = {
  version: number;
  label: string;
  savedAt: string;
  attemptId: string;
  values: Record<string, string>;
  touched: string[];
  filledKeys: string[];
  editedKeys: string[];
  extraction: PolicyExtractionClient | null;
  staged: StagedPolicyFile | null;
  extractionStorePath: string;
  pageRange: string;
  pageCount: number | null;
  showPageRange: boolean;
};

export type ClaimIntakeDefaults = {
  assignedUserId?: string;
  state?: string;
};

const attentionCodes = new Set(["MAILING_VS_PREMISES", "AGENT_VS_CARRIER", "PERCENTAGE_DEDUCTIBLE"]);

const addressFields = ["address1", "address2", "city", "state", "postalCode"];
const percentFields = deductibleIntakePrefixes.map((prefix) => `${prefix}Percent`);

export function claimIntakeDefaults(input: ClaimIntakeDefaults = {}): ClaimIntakeValues {
  const values = Object.fromEntries(claimIntakeFieldKeys.map((key) => [key, ""])) as ClaimIntakeValues;
  values.status = "NEW";
  values.assignedUserId = input.assignedUserId ?? "";
  values.state = input.state ?? "";
  return values;
}

export function claimIntakeLayoutKey(firmId: string, userId: string) {
  return `pa-claimboard-claim-intake-layout:v1:${firmId}:${userId}`;
}

export function claimIntakeRecoveryKey(firmId: string, userId: string) {
  return `${claimIntakeRecoveryPrefix}v${claimIntakeRecoveryVersion}:${firmId}:${userId}`;
}

export function readShowAllDetails(value: string | null) {
  return value === "all";
}

export function shouldRevealCompany(values: Record<string, string>, opened: boolean) {
  return opened || Boolean(values.company?.trim() || values.email?.trim());
}

export function shouldRevealUnit(values: Record<string, string>, opened: boolean) {
  return opened || Boolean(values.address2?.trim());
}

export function populatedIntakeCount(section: OptionalClaimIntakeSectionId, values: Record<string, string>, defaults: Record<string, string>) {
  return fieldsInSection(section).filter((field) => {
    const value = values[field.key] ?? "";
    return value.trim().length > 0 && value !== (defaults[field.key] ?? "");
  }).length;
}

export function officeSectionSummary(status: string, assignedUserId: string, users: { id: string; name: string }[]) {
  const statusLabel = claimStatusOptions.find(([value]) => value === status)?.[1] ?? "New";
  const assigned = users.find((user) => user.id === assignedUserId)?.name ?? "Unassigned";
  return `${statusLabel} · ${assigned}`;
}

export function policySectionSummary(enteredCount: number, attentionCount: number) {
  if (enteredCount <= 0 && attentionCount <= 0) return "";
  const entered = `${enteredCount} entered`;
  if (attentionCount <= 0) return entered;
  const attention = attentionCount === 1 ? "1 needs attention" : `${attentionCount} need attention`;
  return `${entered} · ${attention}`;
}

export function reviewSummaryLabel(attentionCount: number) {
  if (attentionCount <= 0) return "Check copied details";
  return attentionCount === 1 ? "Check copied details · 1 needs attention" : `Check copied details · ${attentionCount} need attention`;
}

export function buildPolicyReview(
  extraction: PolicyExtractionClient | null,
  filledKeys: string[],
  values: Record<string, string>,
): ClaimIntakeReview {
  const filled = new Set(filledKeys);
  const items: ClaimIntakeAttention[] = [];
  const codes = new Set((extraction?.warnings ?? []).map((warning) => warning.code));

  if (filled.has("firstName") || filled.has("lastName")) {
    const fields = ["firstName", "lastName"].filter((key) => filled.has(key));
    items.push({
      id: "named-insured",
      field: fields[0] ?? "firstName",
      section: "client",
      message: "Check that this is the person the office should contact.",
      fields,
    });
  }

  if (codes.has("MAILING_VS_PREMISES")) {
    const fields = addressFields.filter((key) => (values[key] ?? "").trim());
    items.push({
      id: "mailing-premises",
      field: "address1",
      section: "property",
      message: "Check that this is the damaged property address. The mailing address is different.",
      fields,
    });
  }

  if (codes.has("AGENT_VS_CARRIER")) {
    items.push({
      id: "agent-carrier",
      field: "carrierName",
      section: "carrier",
      message: "Enter the insurance company, not the agent.",
      fields: ["carrierName"],
    });
  }

  if (codes.has("PERCENTAGE_DEDUCTIBLE")) {
    const fields = percentFields.filter((key) => (values[key] ?? "").trim());
    const focus = fields[0] ?? "hurricanePercent";
    items.push({
      id: "percentage-deductible",
      field: focus,
      section: "policy",
      message: "A percentage deductible stays a percent. It was not turned into a dollar amount.",
      fields: fields.length > 0 ? fields : [focus],
    });
  }

  const messages: Record<string, string> = {};
  for (const item of items) {
    for (const field of item.fields) {
      if (!messages[field]) messages[field] = item.message;
    }
  }

  const notes = (extraction?.warnings ?? [])
    .filter((warning) => !attentionCodes.has(warning.code) && warning.code !== "PAGE_RANGE_CAPPED")
    .map((warning) => warning.message);

  return {
    copiedCount: filledKeys.length,
    items,
    attentionFields: Object.keys(messages),
    messages,
    notes,
  };
}

export function evidenceNoteForField(field: string, extraction: PolicyExtractionClient | null) {
  const evidence = extraction?.evidence ?? [];
  const match = evidence.find((item) => evidenceMatchesField(field, item.field));
  if (!match) return "";
  const page = match.page ? `Page ${match.page}` : "Page not included";
  const raw = match.raw?.trim();
  return raw ? `${page}: ${raw}` : `${page}. Printed source text was not included.`;
}

export function sectionsToReveal(values: Record<string, string>, review: ClaimIntakeReview, defaults: Record<string, string>) {
  return optionalClaimIntakeSections.filter((section) => {
    if (review.items.some((item) => item.section === section)) return true;
    return populatedIntakeCount(section, values, defaults) > 0;
  });
}

export function buildClaimIntakeFormData(input: {
  values: Record<string, string>;
  intent: "save" | "add-another";
  staged: StagedPolicyFile | null;
  extraction: PolicyExtractionClient | null;
  extractionStorePath: string;
}) {
  const formData = new FormData();
  for (const key of claimIntakeFieldKeys) {
    formData.set(key, input.values[key] ?? "");
  }
  formData.set("intakeIntent", input.intent);
  formData.set("policyUploadPath", input.staged?.filePath ?? "");
  formData.set("policyUploadFileName", input.staged?.fileName ?? "");
  formData.set("policyUploadMimeType", input.staged?.mimeType ?? "");
  formData.set("policyUploadSizeBytes", input.staged ? String(input.staged.sizeBytes) : "");
  formData.set("policyExtractionJson", input.extraction ? JSON.stringify(input.extraction) : "");
  formData.set("policyExtractionStorePath", input.extractionStorePath);
  return formData;
}

export function resetClaimIntakeForAnother(defaults: ClaimIntakeDefaults = {}) {
  return {
    values: claimIntakeDefaults(defaults),
    touched: [] as string[],
    filledKeys: [] as string[],
    editedKeys: [] as string[],
    extraction: null as PolicyExtractionClient | null,
    staged: null as StagedPolicyFile | null,
    extractionStorePath: "",
    pageRange: "",
    pageCount: null as number | null,
    showPageRange: false,
    fileName: "",
  };
}

export function claimIntakeIsDirty(values: Record<string, string>, defaults: Record<string, string>, extra: { touched: string[]; filledKeys: string[]; extraction: unknown; staged: unknown }) {
  if (extra.touched.length > 0 || extra.filledKeys.length > 0 || extra.extraction || extra.staged) return true;
  return claimIntakeFieldKeys.some((key) => (values[key] ?? "") !== (defaults[key] ?? ""));
}

export function createRecoverySnapshot(input: Omit<ClaimIntakeRecoverySnapshot, "version" | "label" | "savedAt"> & { savedAt?: string }): ClaimIntakeRecoverySnapshot {
  return {
    version: claimIntakeRecoveryVersion,
    label: claimIntakeRecoveryLabel,
    savedAt: input.savedAt ?? new Date().toISOString(),
    attemptId: input.attemptId,
    values: sanitizeRecoveryValues(input.values),
    touched: input.touched.filter((key) => typeof key === "string"),
    filledKeys: input.filledKeys.filter((key) => typeof key === "string"),
    editedKeys: input.editedKeys.filter((key) => typeof key === "string"),
    extraction: input.extraction ? clientExtraction(input.extraction) : null,
    staged: input.staged ? { ...input.staged } : null,
    extractionStorePath: input.extractionStorePath,
    pageRange: input.pageRange,
    pageCount: input.pageCount,
    showPageRange: input.showPageRange,
  };
}

export function serializeRecoverySnapshot(snapshot: ClaimIntakeRecoverySnapshot) {
  return JSON.stringify(snapshot);
}

export function parseRecoverySnapshot(raw: string | null): ClaimIntakeRecoverySnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ClaimIntakeRecoverySnapshot>;
    if (parsed.version !== claimIntakeRecoveryVersion || parsed.label !== claimIntakeRecoveryLabel) return null;
    if (!parsed.values || typeof parsed.values !== "object" || Array.isArray(parsed.values)) return null;
    return createRecoverySnapshot({
      attemptId: typeof parsed.attemptId === "string" ? parsed.attemptId : "",
      values: parsed.values,
      touched: Array.isArray(parsed.touched) ? parsed.touched.filter((key): key is string => typeof key === "string") : [],
      filledKeys: Array.isArray(parsed.filledKeys) ? parsed.filledKeys.filter((key): key is string => typeof key === "string") : [],
      editedKeys: Array.isArray(parsed.editedKeys) ? parsed.editedKeys.filter((key): key is string => typeof key === "string") : [],
      extraction: parsed.extraction ?? null,
      staged: isStagedFile(parsed.staged) ? parsed.staged : null,
      extractionStorePath: typeof parsed.extractionStorePath === "string" ? parsed.extractionStorePath : "",
      pageRange: typeof parsed.pageRange === "string" ? parsed.pageRange : "",
      pageCount: typeof parsed.pageCount === "number" ? parsed.pageCount : null,
      showPageRange: Boolean(parsed.showPageRange),
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : undefined,
    });
  } catch {
    return null;
  }
}

export function clearStoredClaimIntakeRecovery(storage: Pick<Storage, "length" | "key" | "removeItem">) {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(claimIntakeRecoveryPrefix)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}

export function linkedIntakeErrors(errors: Record<string, string>) {
  return Object.entries(errors).flatMap(([key, message]) => {
    if (!message) return [];
    const field = claimIntakeFields.find((item) => item.key === key);
    const target = intakeRevealTarget(key);
    return [{
      key,
      label: field?.label ?? (key === policyUploadFieldKey ? "Policy file" : "Field"),
      message,
      section: field?.section ?? target.section,
      fieldId: target.fieldId,
    }];
  });
}

export function sectionOwnsError(key: string) {
  if (key === policyUploadFieldKey) return "upload";
  return sectionForIntakeField(key);
}

export function optionalSectionForError(key: string): OptionalClaimIntakeSectionId | null {
  const section = sectionOwnsError(key);
  return section && isOptionalIntakeSection(section) ? section : null;
}

function sanitizeRecoveryValues(values: Record<string, string>) {
  const next: Record<string, string> = {};
  for (const key of claimIntakeFieldKeys) next[key] = typeof values[key] === "string" ? values[key] : "";
  return next;
}

function clientExtraction(extraction: PolicyExtractionClient): PolicyExtractionClient {
  const { reviewStatus, extractedAt, sourcePages, warnings, evidence } = extraction;
  return {
    reviewStatus,
    extractedAt,
    sourcePages,
    warnings: warnings.map((warning: PolicyWarning) => ({ code: warning.code, message: warning.message })),
    evidence: evidence.map((item) => ({ field: item.field, page: item.page, raw: item.raw })),
  };
}

function isStagedFile(value: unknown): value is StagedPolicyFile {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<StagedPolicyFile>;
  return typeof record.filePath === "string" && typeof record.fileName === "string" && typeof record.mimeType === "string" && typeof record.sizeBytes === "number";
}

function evidenceMatchesField(field: string, label: string) {
  const text = label.trim().toLowerCase();
  if (!text) return false;
  const rules: Record<string, RegExp> = {
    firstName: /named insured|insured name/,
    lastName: /named insured|insured name/,
    company: /organization|named insured/,
    address1: /premises|property address|risk address/,
    city: /premises|property address/,
    state: /premises|property address/,
    postalCode: /premises|property address|postal|zip/,
    carrierName: /carrier|insurance company/,
    policyNumber: /policy number/,
    claimNumber: /claim number/,
    coverageAAmount: /coverage a\b/,
    coverageAPrinted: /coverage a\b/,
    coverageBAmount: /coverage b\b/,
    coverageBPrinted: /coverage b\b/,
    coverageCAmount: /coverage c\b/,
    coverageCPrinted: /coverage c\b/,
    coverageDAmount: /coverage d\b/,
    coverageDPrinted: /coverage d\b/,
    aopAmount: /all other perils|aop/,
    aopPercent: /all other perils|aop/,
    windHailPercent: /wind|hail/,
    hurricanePercent: /hurricane|named storm/,
    hurricanePrinted: /hurricane|named storm/,
    additionalInsureds: /additional insured/,
    mortgagees: /mortgagee|lender/,
  };
  const rule = rules[field];
  return rule ? rule.test(text) : false;
}
