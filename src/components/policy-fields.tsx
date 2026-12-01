"use client";

import type { ChangeEvent } from "react";
import { FieldError } from "@/components/action-form";
import { Field, inputClassName, textareaClassName } from "@/components/ui";
import { cn } from "@/lib/utils";

const coverages = [
  ["A", "Coverage A — Dwelling"],
  ["B", "Coverage B — Other structures"],
  ["C", "Coverage C — Personal property"],
  ["D", "Coverage D — Loss of use / ALE"],
] as const;

const deductibles = [
  ["aop", "All other perils"],
  ["windHail", "Wind / hail"],
  ["hurricane", "Hurricane / named storm"],
  ["other", "Other"],
] as const;

export function PolicyFields({
  values,
  filledKeys = [],
  controlled = false,
  includeIdentity = false,
  onChange,
}: {
  values: Record<string, string>;
  filledKeys?: string[];
  controlled?: boolean;
  includeIdentity?: boolean;
  onChange?: (name: string, value: string) => void;
}) {
  const filled = new Set(filledKeys);

  function bind(name: string, className: string) {
    const shared = { name, autoComplete: "off" as const, className: cn(className, filled.has(name) && "border-amber-400 bg-amber-50") };
    if (!controlled) return { ...shared, defaultValue: values[name] ?? "" };
    return {
      ...shared,
      value: values[name] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange?.(name, event.target.value),
    };
  }

  return (
    <div className="grid gap-4">
      {includeIdentity ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Carrier" hint="The insurance company, not the agent.">
            <input {...bind("carrierName", inputClassName)} />
          </Field>
          <Field label="Policy number">
            <input {...bind("policyNumber", inputClassName)} />
            <FieldError name="policyNumber" />
          </Field>
          <Field label="Carrier claim number">
            <input {...bind("claimNumber", inputClassName)} />
          </Field>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Effective date">
          <input type="date" {...bind("effectiveDate", inputClassName)} />
          <FieldError name="effectiveDate" />
        </Field>
        <Field label="Expiration date">
          <input type="date" {...bind("expirationDate", inputClassName)} />
          <FieldError name="expirationDate" />
        </Field>
      </div>

      <div className="grid gap-4">
        {coverages.map(([key, label]) => (
          <div key={key} className="grid gap-4 md:grid-cols-2">
            <Field label={`${label} ($)`} hint="Leave blank for excluded, included, or not found. Do not enter 0 for those.">
              <input inputMode="decimal" {...bind(`coverage${key}Amount`, inputClassName)} />
              <FieldError name={`coverage${key}Amount`} />
            </Field>
            <Field label={`${label} printed wording`} hint="Keep the words from the page when there is no dollar limit.">
              <input {...bind(`coverage${key}Printed`, inputClassName)} />
            </Field>
          </div>
        ))}
      </div>

      <div className="grid gap-4">
        {deductibles.map(([prefix, label]) => (
          <div key={prefix} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label={`${label} ($)`} hint="Leave blank when this deductible is a percentage.">
              <input inputMode="decimal" {...bind(`${prefix}Amount`, inputClassName)} />
              <FieldError name={`${prefix}Amount`} />
            </Field>
            <Field label={`${label} percent`} hint="2 means 2%. Leave blank for a flat dollar deductible.">
              <input inputMode="decimal" {...bind(`${prefix}Percent`, inputClassName)} />
              <FieldError name={`${prefix}Percent`} />
            </Field>
            <Field label={`${label} basis`} hint="Example: % of Coverage A.">
              <input {...bind(`${prefix}Basis`, inputClassName)} />
            </Field>
            <Field label={`${label} printed wording`}>
              <input {...bind(`${prefix}Printed`, inputClassName)} />
            </Field>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Additional insureds" hint="One person or business per line. Do not combine several names into the client first and last name.">
          <textarea {...bind("additionalInsureds", textareaClassName)} />
        </Field>
        <Field label="Mortgagee or lender" hint="One lender per line. Use Name — Loan 12345 — address when a loan number is printed.">
          <textarea {...bind("mortgagees", textareaClassName)} />
        </Field>
      </div>
    </div>
  );
}
