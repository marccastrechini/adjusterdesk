import { trackAnalyticsEvent, type DiagnosticEventName } from "@/lib/analytics";

export type ClaimIntakeAnalyticsName = Extract<
  DiagnosticEventName,
  | "claim_intake_started"
  | "claim_validation_failed"
  | "policy_upload_started"
  | "policy_extraction_completed"
  | "policy_extraction_failed"
  | "claim_intake_saved"
>;

const allowedKeys = new Set(["attempt_id", "field_key", "stage", "attention_count", "intent"]);

/** Intake analytics carry field keys and counts only. Names, addresses, policy numbers, and file text stay out. */
export function claimIntakeAnalyticsParams(data?: Record<string, unknown>) {
  const params: Record<string, string | number> = {};
  if (!data) return params;

  for (const [key, value] of Object.entries(data)) {
    if (!allowedKeys.has(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) {
      params[key] = value;
      continue;
    }
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 80 || trimmed.includes("@") || /\s/.test(trimmed)) continue;
    params[key] = trimmed;
  }

  return params;
}

export function trackClaimIntakeEvent(name: ClaimIntakeAnalyticsName, data?: Record<string, unknown>) {
  return trackAnalyticsEvent(name, claimIntakeAnalyticsParams(data));
}
