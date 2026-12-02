import { JsonLd } from "@/components/json-ld";
import { FoundingOfferSummary } from "@/components/founding-offer-summary";
import { CtaBand, PublicButtonLink, PublicPageHeader, PublicSection } from "@/components/public-site";
import { resolvePublicStartHref, resolvePublicStartLabel, type PublicPlanSlug } from "@/lib/billing";
import { CHECKOUT_CARD_LINE, FOUNDING_HONESTY_NOTE, FOUNDING_PRICE_LINE, FOUNDING_STANDARD_COMPARE, FOUNDING_TRIAL_DUE_LINE } from "@/lib/founding-offer";
import { publicPageMetadata } from "@/lib/public-metadata";
import { softwareApplicationJsonLd } from "@/lib/structured-data";
import { brandName } from "@/lib/brand";

export const metadata = publicPageMetadata({
  title: `Public Adjuster Software Pricing | ${brandName}`,
  description: "Public adjuster software pricing: Solo $49/month, Small Office $99/month, Team $199/month after a 14-day trial. Founding offices: $29 or $49/month after 90 days. Checkout collects a card.",
  path: "/pricing",
});

const plans: Array<{
  name: string;
  slug: PublicPlanSlug;
  price: string;
  description: string;
  features: string[];
  cta: string;
  recommended: boolean;
}> = [
  {
    name: "Solo",
    slug: "solo",
    price: "$49/month",
    description: "For independent public adjusters who want one simple place to manage claims, follow-ups, documents, client updates, and money.",
    features: [
      "1 active user",
      "Unlimited claims",
      "Today dashboard",
      "Leads and claims",
      "Declarations page intake",
      "Documents",
      "Client status links",
      "Settlement, fee, and invoice tracking",
      "Client fee payments through your own Stripe account",
      "Templates & Checklists",
      "CSV import and export",
      "Email support",
    ],
    cta: "Start Solo free trial",
    recommended: false,
  },
  {
    name: "Small Office",
    slug: "small-office",
    price: "$99/month",
    description: "For small public adjusting offices with an owner, admin, spouse, partner, or part-time helper.",
    features: [
      "Up to 3 active users",
      "Unlimited claims",
      "Everything in Solo",
      "Shared office workspace",
      "Team task ownership",
      "Office templates",
      "Priority email support during the early customer phase",
    ],
    cta: "Start Small Office free trial",
    recommended: true,
  },
  {
    name: "Team",
    slug: "team",
    price: "$199/month",
    description: "For growing offices with more adjusters or admin help.",
    features: [
      "Up to 7 active users",
      "Unlimited claims",
      "Everything in Small Office",
      "Team reporting",
      "Role permissions as they mature",
      "Workflow templates",
      "Accounting export help as it matures",
      "Additional setup support",
    ],
    cta: "Start Team free trial",
    recommended: false,
  },
];

const faqs = [
  {
    question: "How do I start?",
    answer: "Choose Solo, Small Office, or Team, then continue to Stripe Checkout. A card is collected at signup. $0 is due during the 14-day trial.",
  },
  {
    question: "When does billing begin?",
    answer: "Stripe Checkout collects a card at signup. On the standard path, $0 is due during the 14-day trial, then Solo $49/month, Small Office $99/month, or Team $199/month. Founding Solo and Small Office charge $0 during a 90-day trial, then a founding price of $29/month or $49/month for 12 months, then the standard price.",
  },
  {
    question: "Can I change plans later?",
    answer: "Yes. You can start with the plan that fits your office now and move as your user count or setup needs change.",
  },
  {
    question: "How are users counted?",
    answer: "Plans use active-user limits. Inactive users stay in your office history and do not count. Pending invited users count when they are active because they are provisioned seats.",
  },
  {
    question: "What if I need more users?",
    answer: "Small Office includes up to 3 active users and Team includes up to 7 active users. Larger teams or custom limits can contact support for Professional/custom setup.",
  },
  {
    question: "Do you help import spreadsheets or older data?",
    answer: "Every plan can import lead and claim spreadsheets and download leads, claims, and invoices as CSV. Your office's data is yours, and we'll provide a full export of your workspace on request. Professional/custom setup can include migration help for offices moving older data.",
  },
  {
    question: "Is billing automated in-app right now?",
    answer: "Yes. Signup opens Stripe Checkout and collects a card. The standard path starts a 14-day trial with $0 due, then Solo $49/month, Small Office $99/month, or Team $199/month. Founding Solo and Small Office start a 90-day trial with $0 due, then $29/month or $49/month for 12 months, then the standard price.",
  },
  {
    question: "Is there a founding office price?",
    answer: FOUNDING_HONESTY_NOTE,
  },
];

export default function PricingPage() {
  const defaultCtaHref = resolvePublicStartHref();
  const defaultCtaLabel = resolvePublicStartLabel();

  return (
    <>
      <JsonLd data={softwareApplicationJsonLd()} />
      <PublicPageHeader
        eyebrow="Pricing"
        title="Public adjuster software pricing"
        description="Choose the package that matches how your office works today."
      />
      <PublicSection title="Standard prices" description="Solo $49/month, Small Office $99/month, and Team $199/month are the standard prices. Founding offices pay a lower rate for 12 months, then these standard prices. Professional/custom setup remains available by request.">
        <div className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={plan.recommended ? "relative rounded-lg border-2 border-teal-700 bg-white p-5 shadow-sm" : "rounded-lg border border-slate-200 bg-white p-5 shadow-sm"}
            >
              {plan.recommended ? (
                <div className="absolute right-4 top-4 rounded-full bg-teal-700 px-3 py-1 text-xs font-semibold uppercase tracking-normal text-white">Recommended</div>
              ) : null}
              <div className="grid min-h-full gap-5">
                <div>
                  <h2 className="pr-28 text-lg font-semibold text-slate-950 lg:pr-0">{plan.name}</h2>
                  <p className="mt-3 text-xs font-semibold uppercase tracking-normal text-slate-500">Standard price</p>
                  <p className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">{plan.price}</p>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{plan.description}</p>
                </div>
                <ul className="grid gap-3 text-sm leading-6 text-slate-700">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-3">
                      <span className="mt-2 h-2 w-2 flex-none rounded-full bg-teal-700" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <div className="self-end">
                  <PublicButtonLink href={resolvePublicStartHref(plan.slug)} variant={plan.recommended ? "primary" : "secondary"} eventName="trial_start_click">{plan.cta}</PublicButtonLink>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-8 rounded-lg border border-teal-200 bg-teal-50 p-5">
          <h2 className="text-base font-semibold text-slate-950">14-day trial — card collected in Checkout</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">
            {CHECKOUT_CARD_LINE} The standard plan price begins when that trial ends.
          </p>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-slate-600">
            {FOUNDING_PRICE_LINE} {FOUNDING_STANDARD_COMPARE} {FOUNDING_TRIAL_DUE_LINE}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <PublicButtonLink href={defaultCtaHref} variant="primary" eventName="trial_start_click">
              {defaultCtaLabel}
            </PublicButtonLink>
          </div>
        </div>
      </PublicSection>
      <PublicSection title="Founding office offer" description="First 10 offices. Founding Checkout charges $0 for 90 days, then the founding monthly rate." tone="slate">
        <FoundingOfferSummary heading="Founding seats" headingLevel="h3" />
      </PublicSection>
      <PublicSection title="Pricing FAQ" tone="slate">
        <div className="grid gap-4 md:grid-cols-2">
          {faqs.map((faq) => (
            <div key={faq.question} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-950">{faq.question}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{faq.answer}</p>
            </div>
          ))}
        </div>
      </PublicSection>
      <CtaBand
        title="Start the founding desk."
        description={`${FOUNDING_PRICE_LINE} ${FOUNDING_TRIAL_DUE_LINE}`}
      />
    </>
  );
}