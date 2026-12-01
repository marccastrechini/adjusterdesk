import type { PolicyExtractionMeta } from "@/lib/policy-details";

export function PolicyExtractionNote({ extraction }: { extraction: PolicyExtractionMeta | null }) {
  if (!extraction) return null;

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-medium">
        {extraction.reviewStatus === "reviewed" ? "Policy reading reviewed" : "Review the policy reading"}
        {extraction.sourcePages ? ` · Pages ${extraction.sourcePages}` : ""}
      </p>
      <p className="mt-1 text-xs leading-5 text-amber-900">Read with {extraction.model}. Dollar limits stay blank when the page does not show a number, and a percentage deductible stays a percentage.</p>
      {extraction.warnings.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {extraction.warnings.map((warning) => (
            <li key={`${warning.code}-${warning.message}`}>{warning.message}</li>
          ))}
        </ul>
      ) : null}
      {extraction.evidence.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs leading-5 text-amber-900">
          {extraction.evidence.slice(0, 8).map((item) => (
            <li key={`${item.field}-${item.page ?? "none"}-${item.raw ?? ""}`}>
              {item.field}
              {item.page ? ` · page ${item.page}` : ""}
              {item.raw ? `: ${item.raw}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
