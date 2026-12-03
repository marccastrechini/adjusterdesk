"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { PolicyFields } from "@/components/policy-fields";
import { Card, Field, inputClassName, selectClassName, textareaClassName } from "@/components/ui";
import {
  claimIntakeField,
  intakeFieldDomId,
  optionalClaimIntakeSections,
  policyUploadFieldKey,
  type OptionalClaimIntakeSectionId,
} from "@/lib/claim-intake-manifest";
import { visibleIntakeError } from "@/lib/claim-intake-schema";
import {
  evidenceNoteForField,
  officeSectionSummary,
  policySectionSummary,
  populatedIntakeCount,
  reviewSummaryLabel,
  shouldRevealCompany,
  shouldRevealUnit,
  type ClaimIntakeReview,
} from "@/lib/claim-intake-state";
import { claimStatusOptions, usStateOptions } from "@/lib/options";
import type { PolicyExtractionClient } from "@/lib/policy-details";
import { cn } from "@/lib/utils";

const controlClassName = "min-h-11 scroll-mb-28 text-base";

export type ClaimIntakeViewProps = {
  values: Record<string, string>;
  defaults: Record<string, string>;
  users: { id: string; name: string }[];
  filledKeys: string[];
  review: ClaimIntakeReview;
  extraction: PolicyExtractionClient | null;
  errors: Record<string, string>;
  submitted: boolean;
  touched: string[];
  showAll: boolean;
  openSections: Record<OptionalClaimIntakeSectionId, boolean>;
  companyOpen: boolean;
  unitOpen: boolean;
  extracting: boolean;
  extractError: string | null;
  fileName: string;
  hasStagedFile: boolean;
  isPdf: boolean;
  pageRange: string;
  showPageRange: boolean;
  pageCount: number | null;
  pending: boolean;
  recoveryNotice: boolean;
  savedClaim: { path: string } | null;
  summaryMessage: string | null;
  summaryFocus: number;
  onValue: (name: string, value: string) => void;
  onBlur: (name: string) => void;
  onToggleSection: (section: OptionalClaimIntakeSectionId) => void;
  onToggleShowAll: () => void;
  onOpenCompany: () => void;
  onOpenUnit: () => void;
  onChooseFile: (file: File) => void;
  onRemoveFile: () => void;
  onTogglePageRange: () => void;
  onPageRange: (value: string) => void;
  onScanPages: () => void;
  onRetry: () => void;
  onDiscardRecovery: () => void;
  onReveal: (key: string) => void;
};

export function ClaimIntakeView(props: ClaimIntakeViewProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const moreId = useId();
  const [moreOpen, setMoreOpen] = useState(false);
  const touched = new Set(props.touched);
  const busy = props.extracting || props.pending;
  const showCompany = shouldRevealCompany(props.values, props.companyOpen);
  const showUnit = shouldRevealUnit(props.values, props.unitOpen);
  const open = optionalClaimIntakeSections.reduce(
    (result, section) => {
      result[section] = props.showAll || props.openSections[section];
      return result;
    },
    {} as Record<OptionalClaimIntakeSectionId, boolean>,
  );
  const errorRows = errorSummaryRows(props.errors, touched, props.submitted);
  const visibleErrors = Object.fromEntries(
    Object.keys(props.errors).map((key) => [key, visibleIntakeError(key, props.errors, touched, props.submitted) ?? ""]),
  );

  useEffect(() => {
    if (props.summaryFocus > 0) summaryRef.current?.focus();
  }, [props.summaryFocus]);

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) props.onChooseFile(file);
  }

  return (
    <div className="grid gap-6 pb-28">
      {props.recoveryNotice ? (
        <div role="status" className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700 sm:flex-row sm:items-center sm:justify-between">
          <p>Unsaved details were restored in this tab. This is temporary recovery, not a saved draft.</p>
          <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700" onClick={props.onDiscardRecovery}>
            Discard
          </button>
        </div>
      ) : null}
      {props.savedClaim ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <p className="font-semibold">Claim saved</p>
          <p className="mt-1 leading-6">
            The form is clear for another claim.{" "}
            <a className="font-medium underline" href={props.savedClaim.path}>Open the claim</a>
          </p>
        </div>
      ) : null}
      {props.submitted && (errorRows.length > 0 || props.summaryMessage) ? (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-950 outline-none">
          <p className="font-semibold">Please fix this before saving</p>
          {props.summaryMessage ? <p className="mt-1 leading-6">{props.summaryMessage}</p> : null}
          {errorRows.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {errorRows.map((row) => (
                <li key={row.key}>
                  <a className="font-medium underline" href={`#${row.fieldId}`} onClick={(event) => { event.preventDefault(); props.onReveal(row.key); }}>
                    {row.label}: {row.message}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <Card className="grid gap-4" data-intake-section="upload">
        <div
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
        >
          <div>
            <h2 className="text-base font-semibold text-slate-950">Have a policy or declarations page?</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Upload a PDF or photo to copy printed details into this form. This copies printed values into the form. It does not decide coverage.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-md bg-teal-700 px-3 text-sm font-medium text-white" onClick={() => fileRef.current?.click()}>
              Upload policy
            </button>
            <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 sm:hidden" onClick={() => cameraRef.current?.click()}>
              Take photo
            </button>
          </div>
          <input
            ref={fileRef}
            id="claim-intake-policy-file"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
            aria-label="Policy or declarations file"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) props.onChooseFile(file);
            }}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Take a photo of the policy"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) props.onChooseFile(file);
            }}
          />
        </div>
        {props.fileName ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm text-slate-600">{props.fileName}</p>
            {props.hasStagedFile ? (
              <>
                <button type="button" className="inline-flex min-h-11 items-center text-sm font-medium text-slate-700 underline" onClick={props.onRemoveFile}>
                  Remove file
                </button>
                <p className="text-sm text-slate-600">Details already copied into the form stay here.</p>
              </>
            ) : null}
          </div>
        ) : null}
        {props.fileName && props.isPdf && (!props.extracting || props.showPageRange) ? (
          <div className="grid gap-2">
            {props.pageCount && props.pageCount > 10 ? (
              <p className="text-sm text-slate-600">
                This PDF has {props.pageCount} pages. {props.extraction?.sourcePages ? `Pages ${props.extraction.sourcePages} were read.` : "The first 10 pages are read automatically."}
              </p>
            ) : null}
            <button type="button" className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-slate-700 underline" onClick={props.onTogglePageRange}>
              Scan different pages
            </button>
            {props.showPageRange ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-full max-w-xs">
                  <Field label="Pages to scan" hint="Up to 10 pages at a time, such as 1-4 or 11-20.">
                    <input
                      id="claim-intake-page-range"
                      value={props.pageRange}
                      onChange={(event) => props.onPageRange(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.preventDefault();
                      }}
                      className={cn(inputClassName, controlClassName)}
                      placeholder="11-20"
                      aria-label="Pages to scan"
                    />
                  </Field>
                </div>
                <button type="button" disabled={props.extracting || !props.fileName} onClick={props.onScanPages} className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-60">
                  {props.extracting ? "Reading policy…" : "Scan these pages"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <p aria-live="polite" className="text-sm text-slate-600">
          {props.extracting ? "Reading the policy. You can keep entering details. Saving stays paused until this finishes." : ""}
        </p>
        {props.extractError ? (
          <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm leading-6 text-rose-900">
            <p>{props.extractError}</p>
            {props.fileName ? (
              <button type="button" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium underline" onClick={props.onRetry}>
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
        {props.review.copiedCount > 0 || props.review.items.length > 0 || props.review.notes.length > 0 ? (
          <div className={cn("rounded-md border p-3 text-sm", props.review.items.length > 0 ? "border-amber-300 bg-amber-50 text-amber-950" : "border-slate-200 bg-slate-50 text-slate-700")}>
            <p className="font-medium">{reviewSummaryLabel(props.review.items.length)}</p>
            <p className="mt-1 text-xs leading-5">Saving does not mark copied details as checked. Printed values are copied into the form and do not decide coverage.</p>
            {props.review.items.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {props.review.items.map((item) => (
                  <li key={item.id}>
                    <a className="font-medium underline" href={`#${intakeFieldDomId(item.field)}`} onClick={(event) => { event.preventDefault(); props.onReveal(item.field); }}>
                      {item.message}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            {props.review.notes.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">
                {props.review.notes.map((note) => <li key={note}>{note}</li>)}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Card>

      <section className="grid gap-4" data-intake-section="client">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Client</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Use the person the office should contact.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <IntakeText name="firstName" label="First name" required {...fieldProps(props, visibleErrors)} />
          <IntakeText name="lastName" label="Last name" required {...fieldProps(props, visibleErrors)} />
          <IntakeText name="phone" label="Phone" type="tel" inputMode="tel" hint="Optional." {...fieldProps(props, visibleErrors)} />
        </div>
        {showCompany ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <IntakeText name="company" label="Company" hint="Use this for an LLC, trust, or estate." {...fieldProps(props, visibleErrors)} />
            <IntakeText name="email" label="Email" type="email" inputMode="email" {...fieldProps(props, visibleErrors)} />
          </div>
        ) : (
          <button type="button" className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-teal-800 underline" onClick={props.onOpenCompany}>
            Add company or email
          </button>
        )}
      </section>

      <section className="grid gap-4" data-intake-section="property">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Property</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Use the damaged property address.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <IntakeText name="address1" label="Address" required {...fieldProps(props, visibleErrors)} />
          <IntakeText name="city" label="City" required {...fieldProps(props, visibleErrors)} />
          <StateField {...fieldProps(props, visibleErrors)} />
          <IntakeText name="postalCode" label="ZIP" required inputMode="numeric" {...fieldProps(props, visibleErrors)} />
        </div>
        {showUnit ? (
          <IntakeText name="address2" label="Apt, suite, or unit" {...fieldProps(props, visibleErrors)} />
        ) : (
          <button type="button" className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-teal-800 underline" onClick={props.onOpenUnit}>
            Add unit
          </button>
        )}
      </section>

      <section className="grid gap-4" data-intake-section="loss">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Loss and next step</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Leave the date blank if you do not know it yet.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <IntakeText name="lossType" label="Loss type" required hint="Example: water, wind, or fire." {...fieldProps(props, visibleErrors)} />
          <IntakeText name="dateOfLoss" label="Date of loss" type="date" {...fieldProps(props, visibleErrors)} />
        </div>
        <IntakeText name="nextStep" label="Next step" hint="One plain action, such as call the carrier or request the policy." {...fieldProps(props, visibleErrors)} />
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700"
          aria-pressed={props.showAll}
          onClick={props.onToggleShowAll}
        >
          {props.showAll ? "Hide extra details" : "Show all details"}
        </button>
      </div>

      <IntakeSection
        id="carrier"
        title="Carrier and policy numbers"
        summary={(props.values.carrierName ?? "").trim()}
        open={open.carrier}
        onToggle={() => props.onToggleSection("carrier")}
      >
        <p className="text-sm leading-6 text-slate-600">Enter the insurance company, not the agent.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <IntakeText name="carrierName" label="Carrier" {...fieldProps(props, visibleErrors)} />
          <IntakeText name="policyNumber" label="Policy number" {...fieldProps(props, visibleErrors)} />
          <IntakeText name="claimNumber" label="Carrier claim number" {...fieldProps(props, visibleErrors)} />
        </div>
      </IntakeSection>

      <IntakeSection
        id="policy"
        title="Policy details"
        summary={policySectionSummary(
          populatedIntakeCount("policy", props.values, props.defaults),
          props.review.items.filter((item) => item.section === "policy").length,
        )}
        open={open.policy}
        onToggle={() => props.onToggleSection("policy")}
      >
        <p className="text-sm leading-6 text-slate-600">Leave a dollar field blank when the page says excluded, included, or not found. Keep percentage deductibles as percents.</p>
        <PolicyFields
          values={props.values}
          copiedKeys={props.filledKeys}
          attentionKeys={props.review.attentionFields}
          attentionMessages={props.review.messages}
          evidenceNotes={evidenceNotes(props.extraction, props.filledKeys)}
          fieldErrors={visibleErrors}
          idPrefix="claim-intake"
          controlClassName={controlClassName}
          controlled
          onChange={props.onValue}
          onBlur={props.onBlur}
        />
      </IntakeSection>

      <IntakeSection id="dates" title="Other dates" open={open.dates} onToggle={() => props.onToggleSection("dates")}>
        <div className="grid gap-4 lg:grid-cols-2">
          <IntakeText name="reportedDate" label="Date reported to carrier" type="date" hint="The date the claim was reported to the carrier." {...fieldProps(props, visibleErrors)} />
          <IntakeText name="inspectionDate" label="Inspection date" type="date" hint="Leave blank until it is scheduled." {...fieldProps(props, visibleErrors)} />
          <IntakeText name="deadlineDate" label="Deadline" type="date" {...fieldProps(props, visibleErrors)} />
        </div>
      </IntakeSection>

      <IntakeSection
        id="office"
        title="Office details and notes"
        summary={officeSectionSummary(props.values.status || "NEW", props.values.assignedUserId ?? "", props.users)}
        open={open.office}
        onToggle={() => props.onToggleSection("office")}
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="Status">
            <select
              id={intakeFieldDomId("status")}
              name="status"
              value={props.values.status || "NEW"}
              onChange={(event) => props.onValue("status", event.target.value)}
              onBlur={() => props.onBlur("status")}
              className={cn(selectClassName, controlClassName)}
            >
              {claimStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Assigned adjuster">
            <select
              id={intakeFieldDomId("assignedUserId")}
              name="assignedUserId"
              value={props.values.assignedUserId ?? ""}
              onChange={(event) => props.onValue("assignedUserId", event.target.value)}
              onBlur={() => props.onBlur("assignedUserId")}
              className={cn(selectClassName, controlClassName)}
            >
              <option value="">Unassigned</option>
              {props.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea
            id={intakeFieldDomId("notes")}
            name="notes"
            value={props.values.notes ?? ""}
            onChange={(event) => props.onValue("notes", event.target.value)}
            onBlur={() => props.onBlur("notes")}
            className={cn(textareaClassName, controlClassName)}
            aria-invalid={visibleErrors.notes ? true : undefined}
          />
          <FieldNote name="notes" {...fieldProps(props, visibleErrors)} />
        </Field>
      </IntakeSection>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:left-64 lg:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2">
          <button
            type="submit"
            name="intakeIntent"
            value="save"
            disabled={busy}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-teal-700 px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {props.extracting ? "Reading policy…" : props.pending ? "Saving…" : "Save claim"}
          </button>
          <button
            type="submit"
            name="intakeIntent"
            value="add-another"
            disabled={busy}
            className="hidden min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex"
          >
            Save and add another
          </button>
          <div className="relative sm:hidden">
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700"
              aria-expanded={moreOpen}
              aria-controls={moreId}
              onClick={() => setMoreOpen((current) => !current)}
            >
              More
            </button>
            {moreOpen ? (
              <div id={moreId} className="absolute bottom-12 right-0 z-40 w-56 rounded-md border border-slate-200 bg-white p-2 shadow-lg">
                <button type="submit" name="intakeIntent" value="add-another" disabled={busy} className="inline-flex min-h-11 w-full items-center rounded-md px-2 text-left text-sm font-medium text-slate-700 disabled:opacity-60">
                  Save and add another
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function IntakeSection({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: OptionalClaimIntakeSectionId;
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const reactId = useId();
  const panelId = `claim-intake-section-${id}-${reactId}`;
  return (
    <section data-intake-section={id} className="grid gap-3">
      <h2 className="text-base font-semibold">
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left shadow-sm"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span>
            <span className="block text-slate-950">{title}</span>
            {summary ? <span className="mt-0.5 block text-sm font-normal text-slate-600">{summary}</span> : null}
          </span>
          <span className="text-sm font-medium text-teal-800">{open ? "Hide" : "Show"}</span>
        </button>
      </h2>
      <div id={panelId} hidden={!open} className="grid gap-4">
        {children}
      </div>
    </section>
  );
}

function fieldProps(props: ClaimIntakeViewProps, visibleErrors: Record<string, string>) {
  return {
    values: props.values,
    filledKeys: props.filledKeys,
    review: props.review,
    extraction: props.extraction,
    errors: visibleErrors,
    onValue: props.onValue,
    onBlur: props.onBlur,
  };
}

function IntakeText({
  name,
  label,
  hint,
  required = false,
  type = "text",
  inputMode,
  values,
  filledKeys,
  review,
  extraction,
  errors,
  onValue,
  onBlur,
}: {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  type?: string;
  inputMode?: "tel" | "email" | "numeric" | "decimal";
  values: Record<string, string>;
  filledKeys: string[];
  review: ClaimIntakeReview;
  extraction: PolicyExtractionClient | null;
  errors: Record<string, string>;
  onValue: (name: string, value: string) => void;
  onBlur: (name: string) => void;
}) {
  const error = errors[name] || "";
  const attention = review.attentionFields.includes(name);
  const describedBy = [error ? `${intakeFieldDomId(name)}-error` : "", hint ? `${intakeFieldDomId(name)}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <Field label={label} required={required}>
      {filledKeys.includes(name) ? <span className="text-xs font-normal text-slate-500">Copied from policy</span> : null}
      <input
        id={intakeFieldDomId(name)}
        name={name}
        type={type}
        inputMode={inputMode}
        required={required}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        value={values[name] ?? ""}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onValue(name, event.target.value)}
        onBlur={() => onBlur(name)}
        className={cn(inputClassName, controlClassName, attention && "border-amber-400 bg-amber-50")}
      />
      <FieldNote name={name} error={error} hint={hint} attention={attention ? review.messages[name] : ""} evidence={evidenceNoteForField(name, extraction)} />
    </Field>
  );
}

function StateField({
  values,
  filledKeys,
  review,
  extraction,
  errors,
  onValue,
  onBlur,
}: {
  values: Record<string, string>;
  filledKeys: string[];
  review: ClaimIntakeReview;
  extraction: PolicyExtractionClient | null;
  errors: Record<string, string>;
  onValue: (name: string, value: string) => void;
  onBlur: (name: string) => void;
}) {
  const error = errors.state || "";
  const attention = review.attentionFields.includes("state");
  const known = new Set<string>(usStateOptions.map(([value]) => value));
  const current = values.state ?? "";
  return (
    <Field label="State" required>
      {filledKeys.includes("state") ? <span className="text-xs font-normal text-slate-500">Copied from policy</span> : null}
      <select
        id={intakeFieldDomId("state")}
        name="state"
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${intakeFieldDomId("state")}-error` : undefined}
        value={current}
        onChange={(event) => onValue("state", event.target.value)}
        onBlur={() => onBlur("state")}
        className={cn(selectClassName, controlClassName, attention && "border-amber-400 bg-amber-50")}
      >
        <option value="">Select a state</option>
        {current && !known.has(current) ? <option value={current}>{current}</option> : null}
        {usStateOptions.map(([value]) => <option key={value} value={value}>{value}</option>)}
      </select>
      <FieldNote name="state" error={error} attention={attention ? review.messages.state : ""} evidence={evidenceNoteForField("state", extraction)} />
    </Field>
  );
}

function FieldNote({ name, error, hint, attention, evidence }: { name: string; error?: string; hint?: string; attention?: string; evidence?: string }) {
  return (
    <>
      {error ? <span id={`${intakeFieldDomId(name)}-error`} className="text-xs font-medium leading-5 text-rose-700">{error}</span> : null}
      {!error && attention ? <span className="text-xs font-medium leading-5 text-amber-900">{attention}</span> : null}
      {hint ? <span id={`${intakeFieldDomId(name)}-hint`} className="text-xs font-normal leading-5 text-slate-500">{hint}</span> : null}
      {evidence ? <span className="text-xs font-normal leading-5 text-slate-500">{evidence}</span> : null}
    </>
  );
}

function evidenceNotes(extraction: PolicyExtractionClient | null, filledKeys: string[]) {
  return Object.fromEntries(filledKeys.map((key) => [key, evidenceNoteForField(key, extraction)]));
}

function errorSummaryRows(errors: Record<string, string>, touched: Set<string>, submitted: boolean) {
  if (!submitted) return [];
  const rows = Object.entries(errors).flatMap(([key, message]) => {
    if (!message || !visibleIntakeError(key, errors, touched, submitted)) return [];
    return [{ key, label: labelForError(key), message, fieldId: intakeFieldDomId(key) }];
  });
  if (errors[policyUploadFieldKey]) {
    rows.unshift({
      key: policyUploadFieldKey,
      label: "Policy file",
      message: errors[policyUploadFieldKey],
      fieldId: intakeFieldDomId(policyUploadFieldKey),
    });
  }
  return rows.filter((row, index, all) => all.findIndex((item) => item.key === row.key) === index);
}

function labelForError(key: string) {
  if (key === policyUploadFieldKey) return "Policy file";
  return claimIntakeField(key)?.label ?? "Field";
}
