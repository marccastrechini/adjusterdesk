export const namedInsuredContactHint = "Pre-filled from Named Insured — verify this is your primary contact.";

export function namedInsuredContactWasProposed(filledKeys: string[]) {
  return filledKeys.includes("firstName") || filledKeys.includes("lastName");
}

export function NamedInsuredHint({ filledKeys }: { filledKeys: string[] }) {
  if (!namedInsuredContactWasProposed(filledKeys)) return null;
  return <p className="text-xs font-normal leading-5 text-slate-500 md:col-span-2">{namedInsuredContactHint}</p>;
}
