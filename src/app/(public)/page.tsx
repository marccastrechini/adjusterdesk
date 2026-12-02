import { JsonLd } from "@/components/json-ld";
import { FoundingOfferSummary } from "@/components/founding-offer-summary";
import { CheckList, CtaBand, DeclarationsPageCallout, FeatureGrid, PublicButtonLink, PublicHero, PublicSection, StepList, WorkspacePreview, clientPaymentsPoints, featureHighlights } from "@/components/public-site";
import { TrackedLink } from "@/components/tracked-link";
import { FOUNDING_PAGE_HREF, FOUNDING_PRICE_LINE, FOUNDING_TRIAL_DUE_LINE } from "@/lib/founding-offer";
import { publicPageMetadata } from "@/lib/public-metadata";
import { softwareApplicationJsonLd } from "@/lib/structured-data";
import { brandName, brandNameTM } from "@/lib/brand";

export const metadata = publicPageMetadata({
  title: `Public Adjuster CRM & Claims Management Software | ${brandName}`,
  description: `${brandName} is public adjuster CRM and claims management software for small offices. Track claims, follow-ups, settlements, and fee invoices. Client fees can be paid by Stripe card or ACH.`,
  path: "/",
});

const scatteredItems = ["Spreadsheets", "Email folders", "Text messages", "Scattered documents", "Calendar reminders", "QuickBooks notes"];

const heroPoints = [
  "See what's due today and what's overdue, without digging through email or a spreadsheet.",
  "Keep everyone in the office working from the same claim information.",
  "Track settlement checks, PA fees, and the money still owed on every claim.",
];

const howItWorksSteps = [
  {
    title: "Start with a lead or client",
    description: "Capture the basic contact, property, loss, and follow-up details without building a complicated file first.",
  },
  {
    title: "Open the claim file",
    description: "Drop in a declarations page to pre-fill the carrier, policy, and property details, then review and save. Deadlines, documents, notes, and the assigned office user stay on the same file.",
  },
  {
    title: "Work from Today",
    description: "See overdue tasks, due dates, carrier follow-ups, missing client documents, and receivables before the day gets noisy.",
  },
  {
    title: "Close the money loop",
    description: "Record offers, settlements, checks, fee invoices, partial payments, and balances due from the same workspace.",
  },
];

export default function HomePage() {
  return (
    <>
      <JsonLd data={softwareApplicationJsonLd()} />
      <PublicHero
        eyebrow="For 1–5 person public adjusting offices"
        title="Public adjuster CRM and claims management software"
        description="A straightforward office workspace for small public adjusting firms. Track claims, follow-ups, settlements, invoices, and unpaid fees—all in one place."
        points={heroPoints}
        primaryHref={FOUNDING_PAGE_HREF}
        primaryLabel="See founding desk offer"
        assurance={
          <>
            {FOUNDING_PRICE_LINE} {FOUNDING_TRIAL_DUE_LINE} Already using {brandName}?{" "}
            <TrackedLink href="/login" eventName="login_click" className="font-semibold text-teal-800 hover:text-teal-900">
              Log in.
            </TrackedLink>
          </>
        }
      >
        <WorkspacePreview />
      </PublicHero>

      <PublicSection title="Start with the desk" description="The founding offer is for the first 10 offices. The sheet stays available if you want a file first." tone="white">
        <FoundingOfferSummary heading="Founding desk offer" headingLevel="h3" showPageLink />
        <p className="mt-4 text-sm leading-6 text-slate-600">
          <PublicButtonLink href="/public-adjuster-software" variant="secondary">
            View public adjuster software
          </PublicButtonLink>
        </p>
      </PublicSection>

      <PublicSection title="When the office is spread across too many places" tone="slate">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-start">
          <div>
            <p className="text-base leading-7 text-slate-600">
              Small public adjusting offices often run on a mix of spreadsheets, inboxes, paper templates, reminders, accounting tools, and memory. That can work for a while, until follow-ups, deadlines, missing documents, settlement checks, and fee invoices all need attention at once.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {scatteredItems.map((item) => (
              <div key={item} className="rounded-lg border border-slate-200 bg-white p-4 text-sm font-medium text-slate-700 shadow-sm">
                {item}
              </div>
            ))}
          </div>
        </div>
      </PublicSection>

      <PublicSection
        title="One workspace for the daily claim work"
        description={`${brandNameTM} is a simple office workspace for tracking the pieces a small public adjusting firm already works with every day.`}
      >
        <FeatureGrid features={featureHighlights} />
      </PublicSection>

      <PublicSection title="Start a new claim from the declarations page" tone="slate">
        <DeclarationsPageCallout />
      </PublicSection>

      <PublicSection
        title="Get paid without changing how you work"
        description="PA fees come in as checks land, often in pieces. Track each one against the claim, and send the client a payment link when the fee is due."
      >
        <CheckList items={clientPaymentsPoints} />
      </PublicSection>

      <PublicSection title="Built for solo adjusters and small offices" tone="slate">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["Solo adjusters", "Keep client files, claim dates, follow-up notes, and payments organized without running the office from your inbox."],
            ["Two to five-person offices", "Give each person a shared view of open leads, active claims, assigned tasks, and money still outstanding."],
            ["Spreadsheet-heavy firms", "Move toward a cleaner system while keeping the practical claim language your office already uses."],
          ].map(([title, description]) => (
            <div key={title} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-semibold text-slate-950">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            </div>
          ))}
        </div>
      </PublicSection>

      <PublicSection title="How it works" description="A straightforward flow from first call to settlement and fee tracking.">
        <StepList steps={howItWorksSteps} />
      </PublicSection>

      <CtaBand
        title="Put the slipping claims on one desk."
        description={`${FOUNDING_PRICE_LINE} ${FOUNDING_TRIAL_DUE_LINE}`}
        primaryHref={FOUNDING_PAGE_HREF}
        primaryLabel="See founding desk offer"
      />
    </>
  );
}