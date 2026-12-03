import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ClaimIntakeView, type ClaimIntakeViewProps } from "./claim-intake-view";
import { claimIntakeDefaults } from "@/lib/claim-intake-state";

const noop = () => undefined;

function renderIntake(overrides: Partial<ClaimIntakeViewProps> = {}) {
  const values = claimIntakeDefaults({ assignedUserId: "adjuster-1" });
  const props: ClaimIntakeViewProps = {
    values,
    defaults: values,
    users: [{ id: "adjuster-1", name: "Office adjuster" }],
    filledKeys: [],
    review: { copiedCount: 0, items: [], attentionFields: [], messages: {}, notes: [] },
    extraction: null,
    errors: {},
    submitted: false,
    touched: [],
    showAll: false,
    openSections: { carrier: false, policy: false, dates: false, office: false },
    companyOpen: false,
    unitOpen: false,
    extracting: false,
    extractError: null,
    fileName: "",
    hasStagedFile: false,
    isPdf: false,
    pageRange: "",
    showPageRange: false,
    pageCount: null,
    pending: false,
    recoveryNotice: false,
    savedClaim: null,
    summaryMessage: null,
    summaryFocus: 0,
    onValue: noop,
    onBlur: noop,
    onToggleSection: noop,
    onToggleShowAll: noop,
    onOpenCompany: noop,
    onOpenUnit: noop,
    onChooseFile: noop,
    onRemoveFile: noop,
    onTogglePageRange: noop,
    onPageRange: noop,
    onScanPages: noop,
    onRetry: noop,
    onDiscardRecovery: noop,
    onReveal: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<ClaimIntakeView {...props} />);
}

describe("claim intake view", () => {
  it("starts compact, keeps the save actions, and does not name a model", () => {
    const html = renderIntake();
    const upload = html.indexOf("data-intake-section=\"upload\"");
    const client = html.indexOf("data-intake-section=\"client\"");
    const property = html.indexOf("data-intake-section=\"property\"");
    const loss = html.indexOf("data-intake-section=\"loss\"");
    const carrier = html.indexOf("data-intake-section=\"carrier\"");
    const policy = html.indexOf("data-intake-section=\"policy\"");
    const dates = html.indexOf("data-intake-section=\"dates\"");
    const office = html.indexOf("data-intake-section=\"office\"");

    assert.deepEqual([upload, client, property, loss, carrier, policy, dates, office].every((index, position, all) => position === 0 || index > all[position - 1]), true);
    assert.match(html, /Have a policy or declarations page\?/);
    assert.match(html, /Upload a PDF or photo to copy printed details into this form/);
    assert.match(html, /does not decide coverage/);
    assert.match(html, /Use the person the office should contact/);
    assert.match(html, /Use the damaged property address/);
    assert.match(html, /Leave the date blank if you do not know it yet/);
    assert.match(html, /Add company or email/);
    assert.match(html, /Add unit/);
    assert.doesNotMatch(html, /name="company"/);
    assert.doesNotMatch(html, /name="address2"/);
    assert.match(html, /type="tel"/);
    assert.match(html, /inputMode="numeric"/);
    assert.match(html, /Save claim/);
    assert.match(html, /Save and add another/);
    assert.match(html, />More</);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /Show all details/);
    assert.match(html, /New · Office adjuster/);
    assert.doesNotMatch(html, /gpt-|openai|claude|gemini/i);
  });

  it("marks copied fields quietly and uses attention styling only for the review warning", () => {
    const html = renderIntake({
      filledKeys: ["firstName", "phone"],
      values: { ...claimIntakeDefaults(), firstName: "Jordan", phone: "8135550100" },
      review: {
        copiedCount: 2,
        items: [{
          id: "named-insured",
          field: "firstName",
          section: "client",
          message: "Check that this is the person the office should contact.",
          fields: ["firstName"],
        }],
        attentionFields: ["firstName"],
        messages: { firstName: "Check that this is the person the office should contact." },
        notes: [],
      },
    });

    assert.match(html, /Check copied details · 1 needs attention/);
    assert.equal(html.match(/Copied from policy/g)?.length, 2);
    assert.match(html, /Saving does not mark copied details as checked/);
    const firstName = html.match(/<input[^>]*name="firstName"[^>]*>/)?.[0] ?? "";
    const phone = html.match(/<input[^>]*name="phone"[^>]*>/)?.[0] ?? "";
    assert.match(firstName, /border-amber-400/);
    assert.doesNotMatch(phone, /border-amber-400/);
  });
});
