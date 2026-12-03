import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { claimIntakeAnalyticsParams } from "./claim-intake-analytics";
import {
  claimIntakeFieldKeys,
  claimIntakeFields,
  deductibleIntakePrefixes,
  intakeRevealTarget,
} from "./claim-intake-manifest";
import {
  claimIntakeFailureMessage,
  validateClaimIntakeSubmission,
  visibleIntakeError,
} from "./claim-intake-schema";
import {
  buildClaimIntakeFormData,
  buildPolicyReview,
  claimIntakeDefaults,
  claimIntakeRecoveryLabel,
  clearStoredClaimIntakeRecovery,
  createRecoverySnapshot,
  evidenceNoteForField,
  parseRecoverySnapshot,
  optionalSectionForError,
  policySectionSummary,
  resetClaimIntakeForAnother,
  reviewSummaryLabel,
  sectionOwnsError,
  sectionsToReveal,
  serializeRecoverySnapshot,
} from "./claim-intake-state";
import { policyFormDefaults, policyWriteFromFields } from "./policy-details";

const requiredKeys = ["firstName", "lastName", "address1", "city", "state", "postalCode", "lossType"];

function completeValues(overrides: Record<string, string> = {}) {
  return {
    ...claimIntakeDefaults({ assignedUserId: "adjuster-1" }),
    firstName: "Jordan",
    lastName: "Ellis",
    address1: "10 Oak Street",
    city: "Tampa",
    state: "FL",
    postalCode: "01234",
    lossType: "Wind",
    ...overrides,
  };
}

describe("claim intake manifest", () => {
  it("lists every saved field once, including the 16 deductible inputs", () => {
    assert.equal(new Set(claimIntakeFieldKeys).size, claimIntakeFieldKeys.length);
    const deductibleKeys = claimIntakeFields.filter((field) => deductibleIntakePrefixes.some((prefix) => field.key.startsWith(prefix)));
    assert.equal(deductibleKeys.length, 16);
    assert.equal(claimIntakeFields.some((field) => field.key === "additionalInsureds"), true);
    assert.equal(claimIntakeFields.some((field) => field.key === "mortgagees"), true);
    assert.deepEqual(
      claimIntakeFields.filter((field) => field.required).map((field) => field.key),
      requiredKeys,
    );
    for (const key of Object.keys(policyFormDefaults(null))) {
      assert.equal(claimIntakeFields.some((field) => field.key === key), true, key);
    }
  });

  it("routes each error to the section that owns the field", () => {
    assert.equal(sectionOwnsError("firstName"), "client");
    assert.equal(sectionOwnsError("address1"), "property");
    assert.equal(sectionOwnsError("lossType"), "loss");
    assert.equal(optionalSectionForError("carrierName"), "carrier");
    assert.equal(optionalSectionForError("hurricanePercent"), "policy");
    assert.equal(optionalSectionForError("reportedDate"), "dates");
    assert.equal(optionalSectionForError("notes"), "office");
    assert.equal(optionalSectionForError("firstName"), null);
    assert.equal(sectionOwnsError("policyUploadPath"), "upload");
    assert.equal(intakeRevealTarget("email").openCompany, true);
    assert.equal(intakeRevealTarget("address2").openUnit, true);
    assert.equal(intakeRevealTarget("hurricanePercent").section, "policy");
    assert.equal(intakeRevealTarget("policyUploadPath").fieldId, "claim-intake-policy-file");
  });
});

describe("claim intake schema", () => {
  it("keeps a blank limit empty and a typed zero as zero", () => {
    const blank = validateClaimIntakeSubmission(completeValues({ coverageAPrinted: "Not found" }));
    assert.equal(blank.ok, true);
    assert.equal(blank.data?.postalCode, "01234");
    const blankPolicy = policyWriteFromFields(completeValues({ coverageAPrinted: "Not found" }));
    assert.equal(blankPolicy.write?.coverageACents, null);

    const zero = policyWriteFromFields({ coverageAAmount: "0", policyNumber: "HO-1" });
    assert.equal(zero.errors.coverageAAmount, undefined);
    assert.equal(zero.write?.coverageACents, 0);

    const percent = policyWriteFromFields({
      policyNumber: "HO-1",
      hurricanePercent: "2",
      hurricaneBasis: "% of Coverage A",
      hurricanePrinted: "2% of Coverage A",
    });
    const details = JSON.parse(percent.write?.detailsJson ?? "{}") as {
      deductibles: Array<{ peril: string; percent: number | null; amountCents: number | null }>;
    };
    assert.equal(details.deductibles.find((item) => item.peril === "HURRICANE")?.percent, 2);
    assert.equal(details.deductibles.find((item) => item.peril === "HURRICANE")?.amountCents, null);
  });

  it("rejects an excluded amount and preserves ZIP+4 without dropping leading zeros", () => {
    const excluded = validateClaimIntakeSubmission(completeValues({ coverageAAmount: "Excluded" }));
    assert.match(excluded.errors.coverageAAmount ?? "", /dollar amount/);
    const zip = validateClaimIntakeSubmission(completeValues({ postalCode: "01234-6789" }));
    assert.equal(zip.ok, true);
    assert.equal(zip.data?.postalCode, "01234-6789");
    const email = validateClaimIntakeSubmission(completeValues({ email: "not-an-email" }));
    assert.match(email.errors.email ?? "", /valid email/);
    assert.equal(visibleIntakeError("firstName", validateClaimIntakeSubmission(claimIntakeDefaults()).errors, new Set(), false), undefined);
    assert.match(visibleIntakeError("firstName", validateClaimIntakeSubmission(claimIntakeDefaults()).errors, new Set(["firstName"]), false) ?? "", /first name/);
    assert.match(claimIntakeFailureMessage({ firstName: "Add the client's first name." }), /client name/);
  });
});

describe("claim intake serialization and review", () => {
  it("submits canonical values from collapsed sections and keeps the staged file", () => {
    const values = completeValues({
      notes: "Follow up with the carrier",
      hurricanePercent: "2",
      reportedDate: "2026-04-15",
    });
    const formData = buildClaimIntakeFormData({
      values,
      intent: "add-another",
      staged: { filePath: "uploads/policy.pdf", fileName: "policy.pdf", mimeType: "application/pdf", sizeBytes: 12 },
      extraction: null,
      extractionStorePath: "uploads/policy.pdf",
    });

    assert.equal(formData.get("notes"), "Follow up with the carrier");
    assert.equal(formData.get("hurricanePercent"), "2");
    assert.equal(formData.get("reportedDate"), "2026-04-15");
    assert.equal(formData.get("postalCode"), "01234");
    assert.equal(formData.get("intakeIntent"), "add-another");
    assert.equal(formData.get("policyUploadPath"), "uploads/policy.pdf");
    assert.equal(formData.get("status"), "NEW");
    for (const key of claimIntakeFieldKeys) assert.equal(formData.has(key), true, key);
  });

  it("counts only real review warnings and leaves copied phone out of the count", () => {
    const extraction = {
      reviewStatus: "pending_review" as const,
      extractedAt: "2026-04-15T00:00:00.000Z",
      sourcePages: "1-4",
      warnings: [
        { code: "MAILING_VS_PREMISES", message: "The mailing address differs from the insured premises. The form uses the premises address." },
        { code: "AGENT_VS_CARRIER", message: "An agent is listed separately from the carrier. The carrier field uses the insurance company." },
        { code: "PERCENTAGE_DEDUCTIBLE", message: "A percentage deductible was kept as a percent and was not folded into the flat dollar deductible." },
        { code: "NONNUMERIC_LIMIT", message: "At least one limit was not a dollar amount. It was left blank instead of being saved as $0." },
      ],
      evidence: [{ field: "Hurricane deductible", page: 2, raw: "2% of Coverage A" }],
    };
    const values = completeValues({
      hurricanePercent: "2",
      carrierName: "Harbor Mutual",
      phone: "8135550100",
    });
    const filled = ["firstName", "lastName", "address1", "city", "state", "postalCode", "hurricanePercent", "carrierName", "phone"];
    const review = buildPolicyReview(extraction, filled, values);

    assert.equal(review.items.length, 4);
    assert.equal(reviewSummaryLabel(review.items.length), "Check copied details · 4 need attention");
    assert.equal(review.attentionFields.includes("phone"), false);
    assert.equal(review.attentionFields.includes("hurricanePercent"), true);
    assert.equal(review.notes.length, 1);
    assert.equal(evidenceNoteForField("hurricanePercent", extraction), "Page 2: 2% of Coverage A");
    assert.equal(sectionsToReveal(values, review, claimIntakeDefaults()).includes("policy"), true);
    assert.equal(policySectionSummary(1, 1), "1 entered · 1 needs attention");
  });

  it("resets claim data for another entry and keeps recovery separate from layout", () => {
    const reset = resetClaimIntakeForAnother({ assignedUserId: "adjuster-1", state: "" });
    assert.equal(reset.values.firstName, "");
    assert.equal(reset.values.hurricanePercent, "");
    assert.equal(reset.values.status, "NEW");
    assert.equal(reset.values.assignedUserId, "adjuster-1");
    assert.deepEqual(reset.filledKeys, []);
    assert.deepEqual(reset.editedKeys, []);
    assert.equal(reset.staged, null);
    assert.equal(reset.extraction, null);
    assert.equal(Object.hasOwn(reset, "showAll"), false);

    const snapshot = createRecoverySnapshot({
      attemptId: "attempt-1",
      values: completeValues({ notes: "Temporary note" }),
      touched: ["notes"],
      filledKeys: ["carrierName"],
      editedKeys: ["notes"],
      extraction: {
        reviewStatus: "pending_review",
        extractedAt: "2026-04-15T00:00:00.000Z",
        sourcePages: "1-2",
        warnings: [],
        evidence: [],
      },
      staged: { filePath: "uploads/policy.pdf", fileName: "policy.pdf", mimeType: "application/pdf", sizeBytes: 4 },
      extractionStorePath: "uploads/policy.pdf",
      pageRange: "1-2",
      pageCount: 12,
      showPageRange: true,
    });
    const raw = serializeRecoverySnapshot(snapshot);
    assert.equal(raw.includes("gpt"), false);
    assert.match(raw, new RegExp(claimIntakeRecoveryLabel));
    assert.equal(parseRecoverySnapshot(raw)?.values.notes, "Temporary note");
    assert.equal(parseRecoverySnapshot(raw)?.values.postalCode, "01234");
    assert.equal(parseRecoverySnapshot("{\"version\":0}"), null);

    const keys = ["pa-claimboard-claim-intake-recovery:v1:firm:user", "other-key"];
    const storage = {
      length: keys.length,
      key: (index: number) => keys[index] ?? null,
      removeItem: (key: string) => {
        const index = keys.indexOf(key);
        if (index >= 0) keys.splice(index, 1);
      },
    };
    clearStoredClaimIntakeRecovery(storage);
    assert.deepEqual(keys, ["other-key"]);
  });
});

describe("claim intake analytics", () => {
  it("keeps names, addresses, and file names out of the event payload", () => {
    assert.deepEqual(
      claimIntakeAnalyticsParams({
        attempt_id: "attempt-1",
        field_key: "firstName",
        stage: "client",
        attention_count: 2,
        email: "person@example.com",
        address1: "10 Oak Street",
        fileName: "policy.pdf",
        notes: "Call the carrier",
      }),
      { attempt_id: "attempt-1", field_key: "firstName", stage: "client", attention_count: 2 },
    );
  });
});
