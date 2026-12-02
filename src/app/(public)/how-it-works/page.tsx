import { CheckList, CtaBand, DeclarationsPageCallout, PublicPageHeader, PublicSection, StepList } from "@/components/public-site";
import { publicPageMetadata } from "@/lib/public-metadata";
import { brandName } from "@/lib/brand";

export const metadata = publicPageMetadata({
  title: `How Public Adjuster Claims Management Works | ${brandName}`,
  description: `How public adjuster claims management works in ${brandName}: bring in claims, keep the file together, and work follow-ups, settlements, and fees from one desk.`,
  path: "/how-it-works",
});

const steps = [
  {
    title: "Bring over the basics",
    description: "Start with current leads and claims from your spreadsheet or manual list. Add the client, property, carrier, claim number, dates, and next step.",
  },
  {
    title: "Open a claim from the declarations page",
    description: "On New Claim, drop in a policy or declarations page. Review the highlighted fields in one pass and save. The file attaches under Documents → Policy.",
  },
  {
    title: "Keep the claim file together",
    description: "Use the claim page for documents, photos, notes, requests, calls, texts, emails, deadlines, settlement offers, and payments.",
  },
  {
    title: "Work follow-ups before they slip",
    description: "Use tasks and due dates to keep up with client calls, carrier follow-ups, missing documents, inspections, and claim deadlines.",
  },
  {
    title: "Track the money",
    description: "Record settlement rounds, checks, fee invoices, payments, and balances so unpaid money does not hide in a note or email thread.",
  },
  {
    title: "Start each day from Today",
    description: "Review overdue work, due dates, missing client documents, carrier follow-ups, and receivables from one practical morning view.",
  },
];

const checklistItems = [
  "Works for one adjuster handling files alone.",
  "Works for a small office where several people need the same claim picture.",
  "Uses plain claim, client, carrier, document, deadline, payment, fee, and invoice language.",
  "Keeps public marketing pages separate from the signed-in office workspace.",
];

export default function HowItWorksPage() {
  return (
    <>
      <PublicPageHeader
        eyebrow="How it works"
        title="How public adjuster claims management works"
        description={`${brandName} is meant to fit into the daily rhythm of a small public adjusting office, not replace the judgment of the adjuster.`}
      />
      <PublicSection title="The office flow">
        <StepList steps={steps} />
      </PublicSection>
      <PublicSection title="Start a new claim from the declarations page" tone="slate">
        <DeclarationsPageCallout />
      </PublicSection>
      <PublicSection title="What stays simple">
        <CheckList items={checklistItems} />
      </PublicSection>
      <CtaBand title="Walk through the workflow with your current setup in mind." description={`Request a demo and compare ${brandName} to the spreadsheets, folders, reminders, and accounting notes your office uses now.`} />
    </>
  );
}