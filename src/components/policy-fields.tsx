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
  copiedKeys = [],
  attentionKeys = [],
  attentionMessages = {},
  evidenceNotes = {},
  fieldErrors = {},
  idPrefix,
  controlClassName,
  controlled = false,
  includeIdentity = false,
  onChange,
  onBlur,
}: {
  values: Record<string, string>;
  filledKeys?: string[];
  copiedKeys?: string[];
  attentionKeys?: string[];
  attentionMessages?: Record<string, string>;
  evidenceNotes?: Record<string, string>;
  fieldErrors?: Record<string, string>;
  idPrefix?: string;
  controlClassName?: string;
  controlled?: boolean;
  includeIdentity?: boolean;
  onChange?: (name: string, value: string) => void;
  onBlur?: (name: string) => void;
}) {
  const filled = new Set(filledKeys);
  const copied = new Set(copiedKeys);
  const attention = new Set(attentionKeys);

  function bind(name: string, className: string) {
    const shared = {
      id: idPrefix ? `${idPrefix}-${name}` : undefined,
      name,
      autoComplete: "off" as const,
      "aria-invalid": fieldErrors[name] ? true : undefined,
      className: cn(className, controlClassName, (filled.has(name) || attention.has(name)) && "border-amber-400 bg-amber-50"),
      onBlur: () => onBlur?.(name),
    };
    if (!controlled) return { ...shared, defaultValue: values[name] ?? "" };
    return {
      ...shared,
      value: values[name] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange?.(name, event.target.value),
    };
  }

  function markers(name: string) {
    const error = fieldErrors[name];
    const note = attentionMessages[name];
    const evidence = evidenceNotes[name];
    return (
      <>
        {copied.has(name) ? <span className="text-xs font-normal text-slate-500">Copied from policy</span> : null}
        {error ? <span className="text-xs font-medium leading-5 text-rose-700">{error}</span> : <FieldError name={name} />}
        {!error && note ? <span className="text-xs font-medium leading-5 text-amber-900">{note}</span> : null}
        {evidence ? <span className="text-xs font-normal leading-5 text-slate-500">{evidence}</span> : null}
      </>
    );
  }

  return (
    <div className="grid gap-4">
      {includeIdentity ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Carrier" hint="The insurance company, not the agent.">
            <input {...bind("carrierName", inputClassName)} />
            {markers("carrierName")}
          </Field>
          <Field label="Policy number">
            <input {...bind("policyNumber", inputClassName)} />
            {markers("policyNumber")}
          </Field>
          <Field label="Carrier claim number">
            <input {...bind("claimNumber", inputClassName)} />
            {markers("claimNumber")}
          </Field>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Effective date">
          <input type="date" {...bind("effectiveDate", inputClassName)} />
          {markers("effectiveDate")}
        </Field>
        <Field label="Expiration date">
          <input type="date" {...bind("expirationDate", inputClassName)} />
          {markers("expirationDate")}
        </Field>
      </div>

      <div className="grid gap-4">
        {coverages.map(([key, label]) => (
          <div key={key} className="grid gap-4 md:grid-cols-2">
            <Field label={`${label} ($)`} hint="Leave blank for excluded, included, or not found. Do not enter 0 for those.">
              <input inputMode="decimal" {...bind(`coverage${key}Amount`, inputClassName)} />
              {markers(`coverage${key}Amount`)}
            </Field>
            <Field label={`${label} printed wording`} hint="Keep the words from the page when there is no dollar limit.">
              <input {...bind(`coverage${key}Printed`, inputClassName)} />
              {markers(`coverage${key}Printed`)}
            </Field>
          </div>
        ))}
      </div>

      <div className="grid gap-4">
        {deductibles.map(([prefix, label]) => (
          <div key={prefix} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label={`${label} ($)`} hint="Leave blank when this deductible is a percentage.">
              <input inputMode="decimal" {...bind(`${prefix}Amount`, inputClassName)} />
              {markers(`${prefix}Amount`)}
            </Field>
            <Field label={`${label} percent`} hint="2 means 2%. Leave blank for a flat dollar deductible.">
              <input inputMode="decimal" {...bind(`${prefix}Percent`, inputClassName)} />
              {markers(`${prefix}Percent`)}
            </Field>
            <Field label={`${label} basis`} hint="Example: % of Coverage A.">
              <input {...bind(`${prefix}Basis`, inputClassName)} />
              {markers(`${prefix}Basis`)}
            </Field>
            <Field label={`${label} printed wording`}>
              <input {...bind(`${prefix}Printed`, inputClassName)} />
              {markers(`${prefix}Printed`)}
            </Field>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Additional insureds" hint="One person or business per line. Do not combine several names into the client first and last name.">
          <textarea {...bind("additionalInsureds", textareaClassName)} />
          {markers("additionalInsureds")}
        </Field>
        <Field label="Mortgagee or lender" hint="One lender per line. Use Name — Loan 12345 — address when a loan number is printed.">
          <textarea {...bind("mortgagees", textareaClassName)} />
          {markers("mortgagees")}
        </Field>
      </div>
    </div>
  );
}
