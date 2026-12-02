"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { ActionForm, FieldError } from "@/components/action-form";
import { NamedInsuredHint } from "@/components/named-insured-hint";
import { PolicyExtractionNote } from "@/components/policy-extraction-note";
import { PolicyFields } from "@/components/policy-fields";
import { Card, Field, inputClassName, selectClassName, SubmitButton, textareaClassName } from "@/components/ui";
import { createClaimWithState } from "@/lib/actions";
import { claimStatusOptions } from "@/lib/options";
import { extractPolicyForNewClaim } from "@/lib/policy-actions";
import { mergeProposedFormValues, type PolicyExtractionClient } from "@/lib/policy-details";
import { cn } from "@/lib/utils";

type StagedPolicyFile = {
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export function NewClaimForm({ users }: { users: { id: string; name: string }[] }) {
  const [values, setValues] = useState<Record<string, string>>({
    state: "FL",
    status: "NEW",
    assignedUserId: users[0]?.id ?? "",
  });
  const [filledKeys, setFilledKeys] = useState<string[]>([]);
  const [editedKeys, setEditedKeys] = useState<string[]>([]);
  const [pageRange, setPageRange] = useState("");
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [showPageRange, setShowPageRange] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [staged, setStaged] = useState<StagedPolicyFile | null>(null);
  const [extractionStorePath, setExtractionStorePath] = useState("");
  const [extraction, setExtraction] = useState<PolicyExtractionClient | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const valuesRef = useRef(values);
  const editedRef = useRef(editedKeys);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function updateValue(name: string, value: string) {
    const next = { ...valuesRef.current, [name]: value };
    valuesRef.current = next;
    setValues(next);
    if (!editedRef.current.includes(name)) {
      const edited = [...editedRef.current, name];
      editedRef.current = edited;
      setEditedKeys(edited);
    }
    setFilledKeys((current) => current.filter((key) => key !== name));
  }

  async function readFile(nextFile: File, range = "") {
    setFile(nextFile);
    setExtracting(true);
    setExtractError(null);
    if (!range.trim()) setShowPageRange(false);
    const body = new FormData();
    body.set("file", nextFile);
    if (range.trim()) body.set("pageRange", range.trim());

    try {
      const result = await extractPolicyForNewClaim(body);
      if ("staged" in result && result.staged) setStaged(result.staged);
      if ("pageCount" in result && typeof result.pageCount === "number") setPageCount(result.pageCount);
      if (!result.ok) {
        setExtractError(result.error);
        return;
      }

      const merged = mergeProposedFormValues(valuesRef.current, result.proposed, {
        editedKeys: editedRef.current,
        defaults: { state: "FL" },
      });
      valuesRef.current = merged.values;
      setValues(merged.values);
      setFilledKeys(merged.filledKeys);
      setExtraction(result.extraction);
      if (result.staged) setExtractionStorePath(result.staged.filePath);
    } catch {
      setExtractError("The policy could not be read. The manual form is still available.");
    } finally {
      setExtracting(false);
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const nextFile = event.dataTransfer.files?.[0];
    if (nextFile) void readFile(nextFile);
  }

  return (
    <ActionForm action={createClaimWithState} className="grid gap-6">
      <Card className="grid gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Fill from policy or declarations (optional)</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Drop a declarations page or policy PDF and review the filled fields before saving. This copies printed values into the form. It does not decide coverage.
          </p>
        </div>
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "grid cursor-pointer gap-1 rounded-lg border border-dashed p-5",
            dragging ? "border-teal-600 bg-teal-50" : "border-slate-300 bg-slate-50",
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
            aria-label="Policy or declarations file"
            className="sr-only"
            onChange={(event) => {
              const nextFile = event.target.files?.[0];
              if (nextFile) void readFile(nextFile);
            }}
          />
          <span className="text-sm font-medium text-slate-950">Drop a declarations PDF or image, or click to choose a file</span>
          <span className="text-sm leading-6 text-slate-600">PDF or image up to 25 MB. Multi-page PDFs automatically read the first 10 pages.</span>
        </label>
        {file ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-slate-600">{file.name}</p>
            {staged ? (
              <button
                type="button"
                className="text-sm font-medium text-slate-600 underline"
                onClick={() => {
                  setFile(null);
                  setStaged(null);
                  setPageCount(null);
                  setShowPageRange(false);
                  setExtractError(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                Remove file
              </button>
            ) : null}
          </div>
        ) : null}
        {file && isPdfFile(file) && (!extracting || showPageRange) ? (
          <div className="grid gap-2">
            {pageCount && pageCount > 10 ? (
              <p className="text-sm text-slate-600">
                This PDF has {pageCount} pages. {extraction?.sourcePages ? `Pages ${extraction.sourcePages} were read.` : "The first 10 pages are read automatically."}
              </p>
            ) : null}
            <button
              type="button"
              className="w-fit text-sm font-medium text-slate-600 underline"
              onClick={() => setShowPageRange((current) => !current)}
            >
              Scan different pages
            </button>
            {showPageRange ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-full max-w-xs">
                  <Field label="Pages to scan" hint="Up to 10 pages at a time, such as 1-4 or 11-20.">
                    <input
                      value={pageRange}
                      onChange={(event) => setPageRange(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.preventDefault();
                      }}
                      className={inputClassName}
                      placeholder="11-20"
                      aria-label="Pages to scan"
                    />
                  </Field>
                </div>
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => void readFile(file, pageRange)}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {extracting ? "Reading policy…" : "Scan these pages"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        {extracting ? <p className="text-sm text-slate-600">Reading the policy. You can still edit the form, and saving stays paused until this finishes.</p> : null}
        {extractError ? (
          <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm leading-6 text-rose-900">
            {extractError}
          </div>
        ) : null}
        {filledKeys.length > 0 ? (
          <p className="text-sm leading-6 text-amber-900">Highlighted fields were filled from the policy. Anything you already typed was left as-is. Review and edit before saving.</p>
        ) : null}
        <PolicyExtractionNote extraction={extraction} />
        <input type="hidden" name="policyUploadPath" value={staged?.filePath ?? ""} />
        <input type="hidden" name="policyUploadFileName" value={staged?.fileName ?? ""} />
        <input type="hidden" name="policyUploadMimeType" value={staged?.mimeType ?? ""} />
        <input type="hidden" name="policyUploadSizeBytes" value={staged ? String(staged.sizeBytes) : ""} />
        <input type="hidden" name="policyExtractionJson" value={extraction ? JSON.stringify(extraction) : ""} />
        <input type="hidden" name="policyExtractionStorePath" value={extractionStorePath} />
      </Card>

      <Card className="grid gap-4">
        <h2 className="text-base font-semibold text-slate-950">Client</h2>
        <p className="text-sm leading-6 text-slate-600">Add the policyholder or main contact for the claim. Put an LLC, trust, or estate in Company instead of splitting it into first and last name.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <NamedInsuredHint filledKeys={filledKeys} />
          <TextField name="firstName" label="First name" required values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="lastName" label="Last name" required values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="company" label="Company" hint="Optional. Use this for an LLC, trust, or estate." values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="email" label="Email" hint="Optional. Useful for summaries and document requests." type="email" values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="phone" label="Phone" hint="Optional. Add the best call or text number when known." values={values} filledKeys={filledKeys} onChange={updateValue} />
        </div>
      </Card>

      <Card className="grid gap-4">
        <h2 className="text-base font-semibold text-slate-950">Property</h2>
        <p className="text-sm leading-6 text-slate-600">Use the damaged property address, not the mailing address unless they are the same.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField name="address1" label="Address" required values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="address2" label="Apt, suite, or unit" values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="city" label="City" required values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="state" label="State" required values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="postalCode" label="ZIP" required values={values} filledKeys={filledKeys} onChange={updateValue} />
        </div>
      </Card>

      <Card className="grid gap-4">
        <h2 className="text-base font-semibold text-slate-950">Claim details</h2>
        <p className="text-sm leading-6 text-slate-600">It is okay to save the claim before every carrier field is known. Use Next step to keep the next office action visible.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField name="carrierName" label="Carrier" hint="Optional. The insurance company, not the agent." values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="policyNumber" label="Policy number" hint="Optional until the policy is collected." values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="claimNumber" label="Carrier claim number" hint="Optional until the carrier assigns one." values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="lossType" label="Loss type" hint="Example: Water damage, wind / roof leak, fire smoke damage." required values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="dateOfLoss" label="Date of loss" hint="Optional if still being confirmed." type="date" values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="reportedDate" label="Reported date" hint="When the claim was reported to the carrier." type="date" values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="inspectionDate" label="Inspection date" hint="Leave blank until scheduled or completed." type="date" values={values} filledKeys={filledKeys} onChange={updateValue} />
          <TextField name="deadlineDate" label="Deadline" hint="Use the next known claim deadline or carrier follow-up date." type="date" values={values} filledKeys={filledKeys} onChange={updateValue} />
          <Field label="Status" hint="Choose the closest current claim stage.">
            <select name="status" value={values.status ?? "NEW"} onChange={(event) => updateValue("status", event.target.value)} className={selectClassName}>
              {claimStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Assigned adjuster" hint="Choose who owns the claim work right now.">
            <select name="assignedUserId" value={values.assignedUserId ?? ""} onChange={(event) => updateValue("assignedUserId", event.target.value)} className={selectClassName}>
              <option value="">Unassigned</option>
              {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </Field>
        </div>
        <TextField name="nextStep" label="Next step" hint="One plain action, like call carrier, request policy, schedule inspection, or send estimate." values={values} filledKeys={filledKeys} onChange={updateValue} />
        <Field label="Notes" hint="Add the short claim story, important contacts, or office reminders.">
          <textarea name="notes" value={values.notes ?? ""} onChange={(event) => updateValue("notes", event.target.value)} className={textareaClassName} />
        </Field>
      </Card>

      <Card className="grid gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Policy limits and deductibles</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Leave a dollar field blank when the page says excluded, included, or not found. Keep percentage deductibles as percents.</p>
        </div>
        <PolicyFields values={values} filledKeys={filledKeys} controlled onChange={updateValue} />
      </Card>

      <div className="flex justify-end">
        <SubmitButton disabled={extracting}>{extracting ? "Reading policy…" : "Save claim and open overview"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function isPdfFile(file: File) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function TextField({
  name,
  label,
  hint,
  required = false,
  type = "text",
  values,
  filledKeys,
  onChange,
}: {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  type?: string;
  values: Record<string, string>;
  filledKeys: string[];
  onChange: (name: string, value: string) => void;
}) {
  return (
    <Field label={label} hint={hint} required={required}>
      <input
        name={name}
        type={type}
        required={required}
        autoComplete="off"
        value={values[name] ?? ""}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(name, event.target.value)}
        className={cn(inputClassName, filledKeys.includes(name) && "border-amber-400 bg-amber-50")}
      />
      <FieldError name={name} />
    </Field>
  );
}
