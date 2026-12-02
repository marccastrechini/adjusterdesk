import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NamedInsuredHint, namedInsuredContactHint } from "./named-insured-hint";
import { PolicyExtractionNote } from "./policy-extraction-note";

describe("policy reading UI", () => {
  it("does not show the model name", () => {
    const html = renderToStaticMarkup(
      <PolicyExtractionNote
        extraction={{
          reviewStatus: "pending_review",
          extractedAt: "2026-04-15T00:00:00.000Z",
          sourcePages: "1-10",
          warnings: [],
          evidence: [{ field: "Policy number", page: 1, raw: "HO3-8842190-04" }],
        }}
      />,
    );

    assert.match(html, /Review the policy reading/);
    assert.match(html, /Pages 1-10/);
    assert.match(html, /percentage deductible stays a percentage/);
    assert.doesNotMatch(html, /gpt-4o|OPENAI_POLICY_MODEL|Read with/);
  });

  it("asks the adjuster to verify a named insured used as the primary contact", () => {
    const shown = renderToStaticMarkup(<NamedInsuredHint filledKeys={["firstName", "lastName", "phone", "email"]} />);
    const contactOnly = renderToStaticMarkup(<NamedInsuredHint filledKeys={["phone", "email"]} />);

    assert.match(shown, new RegExp(namedInsuredContactHint));
    assert.equal(contactOnly, "");
  });
});
