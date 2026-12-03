import { z } from "zod";
import { claimIntakeFieldKeys, claimIntakeFields, type ClaimIntakeFieldKey } from "@/lib/claim-intake-manifest";
import { policyWriteFromFields } from "@/lib/policy-details";
import type { FieldErrors } from "@/lib/form-state";

export const claimIntakeStatusValues = [
  "NEW",
  "IN_REVIEW",
  "WAITING_ON_CLIENT",
  "WAITING_ON_CARRIER",
  "ESTIMATE_SENT",
  "NEGOTIATING",
  "SETTLED",
  "CLOSED",
] as const;

export type ClaimIntakeStatus = (typeof claimIntakeStatusValues)[number];

const requiredMessages = {
  firstName: "Add the client's first name.",
  lastName: "Add the client's last name.",
  address1: "Add the damaged property address.",
  city: "Add the property city.",
  state: "Add the property state.",
  postalCode: "Add the property ZIP code.",
  lossType: "Add a short loss type like water damage or roof leak.",
} as const;

const optionalText = z.string().trim().optional().transform((value) => value || undefined);

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => !value || isIsoDate(value), "Enter a valid date, or leave it blank.");

function requiredText(message: string) {
  return z.string().trim().min(1, message);
}

export const claimIntakeSchema = z.object({
  firstName: requiredText(requiredMessages.firstName),
  lastName: requiredText(requiredMessages.lastName),
  company: optionalText,
  email: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined)
    .refine((value) => !value || z.email().safeParse(value).success, "Enter a valid email address, or leave it blank."),
  phone: optionalText,
  address1: requiredText(requiredMessages.address1),
  address2: optionalText,
  city: requiredText(requiredMessages.city),
  state: requiredText(requiredMessages.state),
  postalCode: requiredText(requiredMessages.postalCode),
  carrierName: optionalText,
  policyNumber: optionalText,
  claimNumber: optionalText,
  lossType: requiredText(requiredMessages.lossType),
  dateOfLoss: optionalDate,
  reportedDate: optionalDate,
  inspectionDate: optionalDate,
  deadlineDate: optionalDate,
  status: z.enum(claimIntakeStatusValues, { error: "Choose a claim status." }),
  assignedUserId: optionalText,
  nextStep: optionalText,
  notes: optionalText,
});

export type ClaimIntakeParsed = z.infer<typeof claimIntakeSchema>;

export type ClaimIntakeSubmission = {
  ok: boolean;
  errors: FieldErrors;
  policyErrors: FieldErrors;
  data?: ClaimIntakeParsed;
};

function zodToFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export function claimIntakeFieldMap(fields: Record<string, string | undefined>) {
  const values: Record<ClaimIntakeFieldKey, string> = {} as Record<ClaimIntakeFieldKey, string>;
  for (const key of claimIntakeFieldKeys) {
    values[key as ClaimIntakeFieldKey] = fields[key]?.toString() ?? "";
  }
  return values;
}

export function validateClaimIntakeSubmission(fields: Record<string, string | undefined>): ClaimIntakeSubmission {
  const values = claimIntakeFieldMap(fields);
  const parsed = claimIntakeSchema.safeParse({
    ...values,
    status: values.status || undefined,
  });
  const errors = parsed.success ? {} : zodToFieldErrors(parsed.error);
  const policy = policyWriteFromFields(values);
  Object.assign(errors, policy.errors);

  return {
    ok: Object.keys(errors).length === 0 && policy.write !== null,
    errors,
    policyErrors: policy.errors,
    data: parsed.success ? parsed.data : undefined,
  };
}

export function claimIntakeFailureMessage(errors: FieldErrors, policyErrors: FieldErrors = {}) {
  if (errors.policyUploadPath) {
    return "The policy file could not be attached. Upload it again, or remove it and save the claim by hand.";
  }

  const policyFieldErrors = Object.keys(policyErrors).length > 0;
  const otherFieldErrors = Object.keys(errors).some((key) => !policyErrors[key] && key !== "policyUploadPath");
  if (policyFieldErrors && otherFieldErrors) {
    return "Add the required claim fields, and check the policy amounts before saving.";
  }
  if (policyFieldErrors) {
    return "Check the policy amounts before saving. Leave a limit blank when the page does not show a dollar amount.";
  }
  const onlyFormatErrors = Object.keys(errors).every((key) => !requiredMessages[key as keyof typeof requiredMessages]);
  if (onlyFormatErrors && Object.keys(errors).length > 0) {
    return "Check the highlighted fields before saving.";
  }
  return "Add the client name, damaged property address, and loss type before saving this claim.";
}

export function visibleIntakeError(key: string, errors: FieldErrors, touched: ReadonlySet<string>, submitted: boolean) {
  const message = errors[key];
  if (!message) return undefined;
  if (submitted || touched.has(key)) return message;
  return undefined;
}

export function intakeErrorsForDisplay(errors: FieldErrors, touched: ReadonlySet<string>, submitted: boolean) {
  return claimIntakeFields.flatMap((field) => {
    const message = visibleIntakeError(field.key, errors, touched, submitted);
    return message ? [{ key: field.key, label: field.label, message, section: field.section }] : [];
  });
}

function isIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
