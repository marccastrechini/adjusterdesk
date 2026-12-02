import { ActionForm } from "@/components/action-form";
import { PolicyExtractionNote } from "@/components/policy-extraction-note";
import { PolicyFields } from "@/components/policy-fields";
import { Card, DetailItem, SubmitButton } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { updateClaimPolicyWithState } from "@/lib/policy-actions";
import { formatCoverageLimit, formatDeductibleSummary, formatMortgageeLine, loadPolicyDetails, policyExtractionForClient, policyFormDefaults, type PolicyColumns } from "@/lib/policy-details";

const coverageLabels = {
  A: "Coverage A — Dwelling",
  B: "Coverage B — Other structures",
  C: "Coverage C — Personal property",
  D: "Coverage D — Loss of use / ALE",
} as const;

export function ClaimPolicySection({
  claimId,
  policy,
  carrierName,
}: {
  claimId: string;
  policy: PolicyColumns | null;
  carrierName: string | null;
}) {
  const details = loadPolicyDetails(policy);
  const defaults = policyFormDefaults(policy, { carrierName });

  return (
    <Card className="grid gap-5">
      <div>
        <h2 className="text-base font-semibold text-slate-950">Policy</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Dates, limits, deductibles, additional insureds, and the mortgagee. Blank limits were not on the page as a dollar amount.</p>
      </div>
      <PolicyExtractionNote extraction={details.extraction ? policyExtractionForClient(details.extraction) : null} />
      <dl className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <DetailItem label="Policy number" value={policy?.policyNumber || "Not set"} />
        <DetailItem label="Effective date" value={formatDate(policy?.effectiveDate)} />
        <DetailItem label="Expiration date" value={formatDate(policy?.expirationDate)} />
        {(Object.keys(coverageLabels) as Array<keyof typeof coverageLabels>).map((key) => (
          <DetailItem key={key} label={coverageLabels[key]} value={formatCoverageLimit(details.coverages[key])} />
        ))}
        <DetailItem label="Deductibles" value={formatDeductibleSummary(details, policy?.deductibleCents)} />
        <DetailItem label="Additional insureds" value={details.additionalInsureds.length > 0 ? details.additionalInsureds.map((party) => party.name).join(", ") : "Not set"} />
        <DetailItem label="Mortgagee" value={details.mortgagees.length > 0 ? details.mortgagees.map(formatMortgageeLine).join("; ") : "Not set"} />
      </dl>

      <div className="border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold text-slate-950">Edit policy details</h3>
        <p className="mt-1 text-sm leading-6 text-slate-600">Saving here marks a policy reading as reviewed. The source notes stay on the claim.</p>
        <ActionForm action={updateClaimPolicyWithState.bind(null, claimId)} className="mt-4 grid gap-4">
          <PolicyFields values={defaults} includeIdentity />
          <div className="flex justify-end">
            <SubmitButton>Save policy details</SubmitButton>
          </div>
        </ActionForm>
      </div>
    </Card>
  );
}
