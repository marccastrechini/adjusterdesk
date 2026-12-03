/**
 * Ordered claim-intake fields and the section that owns each one.
 * Client and server validation, error links, and serialization all use this list.
 */

export const claimIntakeSectionOrder = [
  "upload",
  "client",
  "property",
  "loss",
  "carrier",
  "policy",
  "dates",
  "office",
] as const;

export type ClaimIntakeSectionId = (typeof claimIntakeSectionOrder)[number];

export const optionalClaimIntakeSections = ["carrier", "policy", "dates", "office"] as const;

export type OptionalClaimIntakeSectionId = (typeof optionalClaimIntakeSections)[number];

export type ClaimIntakeVisibility = "core" | "disclosure" | "section";

export type ClaimIntakeField = {
  key: string;
  label: string;
  section: Exclude<ClaimIntakeSectionId, "upload">;
  required: boolean;
  visibility: ClaimIntakeVisibility;
};

const deductibleGroups = [
  ["aop", "All other perils"],
  ["windHail", "Wind / hail"],
  ["hurricane", "Hurricane / named storm"],
  ["other", "Other"],
] as const;

const coverageGroups = [
  ["A", "Coverage A"],
  ["B", "Coverage B"],
  ["C", "Coverage C"],
  ["D", "Coverage D"],
] as const;

function deductibleFields(): ClaimIntakeField[] {
  return deductibleGroups.flatMap(([prefix, label]) => [
    { key: `${prefix}Amount`, label: `${label} amount`, section: "policy", required: false, visibility: "section" },
    { key: `${prefix}Percent`, label: `${label} percent`, section: "policy", required: false, visibility: "section" },
    { key: `${prefix}Basis`, label: `${label} basis`, section: "policy", required: false, visibility: "section" },
    { key: `${prefix}Printed`, label: `${label} printed wording`, section: "policy", required: false, visibility: "section" },
  ]);
}

function coverageFields(): ClaimIntakeField[] {
  return coverageGroups.flatMap(([key, label]) => [
    { key: `coverage${key}Amount`, label: `${label} amount`, section: "policy", required: false, visibility: "section" },
    { key: `coverage${key}Printed`, label: `${label} printed wording`, section: "policy", required: false, visibility: "section" },
  ]);
}

export const claimIntakeFields = [
  { key: "firstName", label: "First name", section: "client", required: true, visibility: "core" },
  { key: "lastName", label: "Last name", section: "client", required: true, visibility: "core" },
  { key: "phone", label: "Phone", section: "client", required: false, visibility: "core" },
  { key: "company", label: "Company", section: "client", required: false, visibility: "disclosure" },
  { key: "email", label: "Email", section: "client", required: false, visibility: "disclosure" },
  { key: "address1", label: "Address", section: "property", required: true, visibility: "core" },
  { key: "city", label: "City", section: "property", required: true, visibility: "core" },
  { key: "state", label: "State", section: "property", required: true, visibility: "core" },
  { key: "postalCode", label: "ZIP", section: "property", required: true, visibility: "core" },
  { key: "address2", label: "Apt, suite, or unit", section: "property", required: false, visibility: "disclosure" },
  { key: "lossType", label: "Loss type", section: "loss", required: true, visibility: "core" },
  { key: "dateOfLoss", label: "Date of loss", section: "loss", required: false, visibility: "core" },
  { key: "nextStep", label: "Next step", section: "loss", required: false, visibility: "core" },
  { key: "carrierName", label: "Carrier", section: "carrier", required: false, visibility: "section" },
  { key: "policyNumber", label: "Policy number", section: "carrier", required: false, visibility: "section" },
  { key: "claimNumber", label: "Carrier claim number", section: "carrier", required: false, visibility: "section" },
  { key: "effectiveDate", label: "Effective date", section: "policy", required: false, visibility: "section" },
  { key: "expirationDate", label: "Expiration date", section: "policy", required: false, visibility: "section" },
  ...coverageFields(),
  ...deductibleFields(),
  { key: "additionalInsureds", label: "Additional insureds", section: "policy", required: false, visibility: "section" },
  { key: "mortgagees", label: "Mortgagee or lender", section: "policy", required: false, visibility: "section" },
  { key: "reportedDate", label: "Date reported to carrier", section: "dates", required: false, visibility: "section" },
  { key: "inspectionDate", label: "Inspection date", section: "dates", required: false, visibility: "section" },
  { key: "deadlineDate", label: "Deadline", section: "dates", required: false, visibility: "section" },
  { key: "status", label: "Status", section: "office", required: false, visibility: "section" },
  { key: "assignedUserId", label: "Assigned adjuster", section: "office", required: false, visibility: "section" },
  { key: "notes", label: "Notes", section: "office", required: false, visibility: "section" },
] as const satisfies readonly ClaimIntakeField[];

export type ClaimIntakeFieldKey = (typeof claimIntakeFields)[number]["key"];

export const claimIntakeFieldKeys = claimIntakeFields.map((field) => field.key);

const fieldByKey = new Map<string, ClaimIntakeField>(claimIntakeFields.map((field) => [field.key, field]));

export function claimIntakeField(key: string) {
  return fieldByKey.get(key);
}

export function sectionForIntakeField(key: string): ClaimIntakeSectionId | null {
  return fieldByKey.get(key)?.section ?? null;
}

export function fieldsInSection(section: Exclude<ClaimIntakeSectionId, "upload">) {
  return claimIntakeFields.filter((field) => field.section === section);
}

export function isOptionalIntakeSection(section: string): section is OptionalClaimIntakeSectionId {
  return (optionalClaimIntakeSections as readonly string[]).includes(section);
}

export const deductibleIntakePrefixes = deductibleGroups.map(([prefix]) => prefix);

export const policyUploadFieldKey = "policyUploadPath";

export function intakeFieldDomId(key: string) {
  return key === policyUploadFieldKey ? "claim-intake-policy-file" : `claim-intake-${key}`;
}

export function intakeRevealTarget(key: string) {
  const field = fieldByKey.get(key);
  return {
    section: field?.section ?? (key === policyUploadFieldKey ? "upload" : null),
    fieldId: intakeFieldDomId(key),
    openCompany: key === "company" || key === "email",
    openUnit: key === "address2",
  };
}
