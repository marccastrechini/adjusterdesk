"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ActionForm, useActionFormPending, useActionFormState } from "@/components/action-form";
import { ClaimIntakeView } from "@/components/claim-intake-view";
import { createClaimWithState } from "@/lib/actions";
import { trackClaimIntakeEvent } from "@/lib/claim-intake-analytics";
import { claimIntakeFailureMessage, validateClaimIntakeSubmission } from "@/lib/claim-intake-schema";
import {
  buildClaimIntakeFormData,
  buildPolicyReview,
  claimIntakeDefaults,
  claimIntakeIsDirty,
  claimIntakeLayoutKey,
  claimIntakeRecoveryKey,
  createRecoverySnapshot,
  optionalSectionForError,
  parseRecoverySnapshot,
  readShowAllDetails,
  resetClaimIntakeForAnother,
  sectionsToReveal,
  serializeRecoverySnapshot,
  type ClaimIntakeValues,
  type StagedPolicyFile,
} from "@/lib/claim-intake-state";
import type { OptionalClaimIntakeSectionId } from "@/lib/claim-intake-manifest";
import { mergeProposedFormValues, type PolicyExtractionClient } from "@/lib/policy-details";
import { extractPolicyForNewClaim } from "@/lib/policy-actions";

const closedSections: Record<OptionalClaimIntakeSectionId, boolean> = {
  carrier: false,
  policy: false,
  dates: false,
  office: false,
};

export function NewClaimForm({
  firmId,
  userId,
  users,
  defaultAssignedUserId = "",
  defaultState = "",
}: {
  firmId: string;
  userId: string;
  users: { id: string; name: string }[];
  defaultAssignedUserId?: string;
  defaultState?: string;
}) {
  const defaults = useMemo(
    () => claimIntakeDefaults({ assignedUserId: defaultAssignedUserId, state: defaultState }),
    [defaultAssignedUserId, defaultState],
  );
  const [values, setValues] = useState<ClaimIntakeValues>(defaults);
  const [touched, setTouched] = useState<string[]>([]);
  const [filledKeys, setFilledKeys] = useState<string[]>([]);
  const [editedKeys, setEditedKeys] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [openSections, setOpenSections] = useState(closedSections);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);
  const [pageRange, setPageRange] = useState("");
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [showPageRange, setShowPageRange] = useState(false);
  const [fileName, setFileName] = useState("");
  const [isPdf, setIsPdf] = useState(false);
  const [staged, setStaged] = useState<StagedPolicyFile | null>(null);
  const [extractionStorePath, setExtractionStorePath] = useState("");
  const [extraction, setExtraction] = useState<PolicyExtractionClient | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [summaryFocus, setSummaryFocus] = useState(0);
  const [recoveryNotice, setRecoveryNotice] = useState(false);
  const [savedClaim, setSavedClaim] = useState<{ path: string } | null>(null);
  const [ready, setReady] = useState(false);
  const valuesRef = useRef(values);
  const editedRef = useRef(editedKeys);
  const fileRef = useRef<File | null>(null);
  const attemptRef = useRef("");
  const startedRef = useRef(false);
  const requestRef = useRef(0);

  const recoveryKey = claimIntakeRecoveryKey(firmId, userId);
  const layoutKey = claimIntakeLayoutKey(firmId, userId);

  function attemptId() {
    if (!attemptRef.current) attemptRef.current = crypto.randomUUID();
    return attemptRef.current;
  }

  function remember(next: ClaimIntakeValues) {
    valuesRef.current = next;
    setValues(next);
  }

  function markStarted() {
    if (startedRef.current) return;
    startedRef.current = true;
    trackClaimIntakeEvent("claim_intake_started", { attempt_id: attemptId() });
  }

  function writeSnapshot(nextValues = valuesRef.current) {
    try {
      if (!claimIntakeIsDirty(nextValues, defaults, { touched, filledKeys, extraction, staged })) {
        window.sessionStorage.removeItem(recoveryKey);
        return;
      }
      const snapshot = createRecoverySnapshot({
        attemptId: attemptId(),
        values: nextValues,
        touched,
        filledKeys,
        editedKeys: editedRef.current,
        extraction,
        staged,
        extractionStorePath,
        pageRange,
        pageCount,
        showPageRange,
      });
      window.sessionStorage.setItem(recoveryKey, serializeRecoverySnapshot(snapshot));
    } catch {
      // Temporary recovery is skipped when this tab cannot use storage.
    }
  }

  useEffect(() => {
    // Hydrate after mount so the server render stays compact and storage stays tab-local.
    /* eslint-disable react-hooks/set-state-in-effect */
    const storedLayout = window.localStorage.getItem(layoutKey);
    const all = readShowAllDetails(storedLayout);
    setShowAll(all);
    const snapshot = parseRecoverySnapshot(window.sessionStorage.getItem(recoveryKey));
    if (snapshot) {
      const nextValues = { ...claimIntakeDefaults({ assignedUserId: defaultAssignedUserId, state: defaultState }), ...snapshot.values };
      if (claimIntakeIsDirty(nextValues, defaults, { touched: snapshot.touched, filledKeys: snapshot.filledKeys, extraction: snapshot.extraction, staged: snapshot.staged })) {
        remember(nextValues);
        setTouched(snapshot.touched);
        setFilledKeys(snapshot.filledKeys);
        setEditedKeys(snapshot.editedKeys);
        editedRef.current = snapshot.editedKeys;
        setExtraction(snapshot.extraction);
        setStaged(snapshot.staged);
        setExtractionStorePath(snapshot.extractionStorePath);
        setPageRange(snapshot.pageRange);
        setPageCount(snapshot.pageCount);
        setShowPageRange(snapshot.showPageRange);
        setFileName(snapshot.staged?.fileName ?? "");
        setIsPdf((snapshot.staged?.mimeType ?? "").includes("pdf") || (snapshot.staged?.fileName ?? "").toLowerCase().endsWith(".pdf"));
        attemptRef.current = snapshot.attemptId || crypto.randomUUID();
        startedRef.current = true;
        setRecoveryNotice(true);
        setCompanyOpen(Boolean(nextValues.company.trim() || nextValues.email.trim()));
        setUnitOpen(Boolean(nextValues.address2.trim()));
        if (!all) {
          const review = buildPolicyReview(snapshot.extraction, snapshot.filledKeys, nextValues);
          const reveal = new Set(sectionsToReveal(nextValues, review, defaults));
          setOpenSections({
            carrier: reveal.has("carrier"),
            policy: reveal.has("policy"),
            dates: reveal.has("dates"),
            office: reveal.has("office"),
          });
        }
      }
    }
    if (all) setOpenSections({ carrier: true, policy: true, dates: true, office: true });
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // Restore once for this firm and user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmId, userId]);

  useEffect(() => {
    if (!ready) return;
    writeSnapshot();
    // Snapshot tracks the latest intake state for same-tab refresh recovery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, values, touched, filledKeys, editedKeys, extraction, staged, extractionStorePath, pageRange, pageCount, showPageRange]);

  function updateValue(name: string, value: string) {
    markStarted();
    setSavedClaim(null);
    const next = { ...valuesRef.current, [name]: value };
    remember(next);
    if (!editedRef.current.includes(name)) {
      const edited = [...editedRef.current, name];
      editedRef.current = edited;
      setEditedKeys(edited);
    }
    setFilledKeys((current) => current.filter((key) => key !== name));
  }

  function blurField(name: string) {
    setTouched((current) => (current.includes(name) ? current : [...current, name]));
  }

  function revealSections(nextValues: Record<string, string>, nextFilled: string[], nextExtraction: PolicyExtractionClient | null) {
    const review = buildPolicyReview(nextExtraction, nextFilled, nextValues);
    const reveal = sectionsToReveal(nextValues, review, defaults);
    setOpenSections((current) => {
      const next = { ...current };
      for (const section of reveal) next[section] = true;
      return next;
    });
    if (nextValues.company?.trim() || nextValues.email?.trim()) setCompanyOpen(true);
    if (nextValues.address2?.trim()) setUnitOpen(true);
  }

  async function readFile(nextFile: File, range = "") {
    markStarted();
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    fileRef.current = nextFile;
    setFileName(nextFile.name);
    setIsPdf(nextFile.type === "application/pdf" || nextFile.name.toLowerCase().endsWith(".pdf"));
    setExtracting(true);
    setExtractError(null);
    if (!range.trim()) setShowPageRange(false);
    trackClaimIntakeEvent("policy_upload_started", { attempt_id: attemptId() });
    const body = new FormData();
    body.set("file", nextFile);
    if (range.trim()) body.set("pageRange", range.trim());

    try {
      const result = await extractPolicyForNewClaim(body);
      if (requestId !== requestRef.current) return;
      if ("staged" in result && result.staged) {
        setStaged(result.staged);
        setExtractionStorePath(result.staged.filePath);
      }
      if ("pageCount" in result && typeof result.pageCount === "number") setPageCount(result.pageCount);
      if (!result.ok) {
        const pageRangeError = /page range/i.test(result.error);
        setExtractError(pageRangeError || !("staged" in result && result.staged) && !staged
          ? result.error
          : "We could not read this file. It will still attach when you save. Enter the details by hand or try again.");
        if (pageRangeError) {
          setShowPageRange(true);
          window.setTimeout(() => document.getElementById("claim-intake-page-range")?.focus(), 0);
        }
        trackClaimIntakeEvent("policy_extraction_failed", { attempt_id: attemptId() });
        return;
      }

      const merged = mergeProposedFormValues(valuesRef.current, result.proposed, {
        editedKeys: editedRef.current,
        defaults: defaultState ? { state: defaultState } : {},
      });
      remember(merged.values);
      setFilledKeys(merged.filledKeys);
      setExtraction(result.extraction);
      revealSections(merged.values, merged.filledKeys, result.extraction);
      const review = buildPolicyReview(result.extraction, merged.filledKeys, merged.values);
      trackClaimIntakeEvent("policy_extraction_completed", { attempt_id: attemptId(), attention_count: review.items.length });
    } catch {
      if (requestId !== requestRef.current) return;
      setExtractError("We could not read this file. It will still attach when you save. Enter the details by hand or try again.");
      trackClaimIntakeEvent("policy_extraction_failed", { attempt_id: attemptId() });
    } finally {
      if (requestId === requestRef.current) setExtracting(false);
    }
  }

  function revealField(key: string) {
    const section = optionalSectionForError(key);
    if (section) setOpenSections((current) => ({ ...current, [section]: true }));
    if (key === "company" || key === "email") setCompanyOpen(true);
    if (key === "address2") setUnitOpen(true);
    window.setTimeout(() => {
      const node = document.getElementById(key === "policyUploadPath" ? "claim-intake-policy-file" : `claim-intake-${key}`);
      if (!(node instanceof HTMLElement)) return;
      node.focus();
      node.scrollIntoView({ block: "center" });
    }, 0);
  }

  function toggleSection(section: OptionalClaimIntakeSectionId) {
    if (showAll && openSections[section] !== false) {
      setShowAll(false);
      window.localStorage.setItem(layoutKey, "compact");
      setOpenSections({ carrier: true, policy: true, dates: true, office: true, [section]: false });
      return;
    }
    setOpenSections((current) => ({ ...current, [section]: !current[section] }));
  }

  function toggleShowAll() {
    const next = !showAll;
    setShowAll(next);
    window.localStorage.setItem(layoutKey, next ? "all" : "compact");
    setOpenSections(next
      ? { carrier: true, policy: true, dates: true, office: true }
      : { carrier: false, policy: false, dates: false, office: false });
  }

  function removeFile() {
    requestRef.current += 1;
    fileRef.current = null;
    setFileName("");
    setIsPdf(false);
    setStaged(null);
    setPageCount(null);
    setShowPageRange(false);
    setExtractError(null);
    setExtracting(false);
  }

  function discardRecovery() {
    const fresh = resetClaimIntakeForAnother({ assignedUserId: defaultAssignedUserId, state: defaultState });
    remember(fresh.values);
    editedRef.current = [];
    setTouched([]);
    setFilledKeys([]);
    setEditedKeys([]);
    setExtraction(null);
    setStaged(null);
    setExtractionStorePath("");
    setPageRange("");
    setPageCount(null);
    setShowPageRange(false);
    setFileName("");
    setIsPdf(false);
    setExtractError(null);
    setSubmitted(false);
    setRecoveryNotice(false);
    setSavedClaim(null);
    setCompanyOpen(false);
    setUnitOpen(false);
    fileRef.current = null;
    window.sessionStorage.removeItem(recoveryKey);
  }

  function prepareSubmit(_form: HTMLFormElement, event: FormEvent<HTMLFormElement>) {
    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
    const intent = submitter instanceof HTMLButtonElement && submitter.value === "add-another" ? "add-another" : "save";
    const validation = validateClaimIntakeSubmission(valuesRef.current);
    if (!validation.ok) {
      setSubmitted(true);
      setSummaryFocus((current) => current + 1);
      for (const key of Object.keys(validation.errors)) {
        trackClaimIntakeEvent("claim_validation_failed", { attempt_id: attemptId(), field_key: key, stage: "client" });
      }
      return false;
    }
    setSubmitted(false);
    window.sessionStorage.removeItem(recoveryKey);
    return buildClaimIntakeFormData({
      values: valuesRef.current,
      intent,
      staged,
      extraction,
      extractionStorePath,
    });
  }

  return (
    <ActionForm action={createClaimWithState} className="grid gap-6" hideAlert prepareSubmit={prepareSubmit}>
      <IntakeFormBody
        defaults={defaults}
        users={users}
        values={values}
        touched={touched}
        filledKeys={filledKeys}
        showAll={showAll}
        openSections={openSections}
        companyOpen={companyOpen}
        unitOpen={unitOpen}
        pageRange={pageRange}
        pageCount={pageCount}
        showPageRange={showPageRange}
        fileName={fileName}
        isPdf={isPdf}
        staged={staged}
        extraction={extraction}
        extracting={extracting}
        extractError={extractError}
        submitted={submitted}
        summaryFocus={summaryFocus}
        recoveryNotice={recoveryNotice}
        savedClaim={savedClaim}
        onValue={updateValue}
        onBlur={blurField}
        onToggleSection={toggleSection}
        onToggleShowAll={toggleShowAll}
        onOpenCompany={() => setCompanyOpen(true)}
        onOpenUnit={() => setUnitOpen(true)}
        onChooseFile={(file) => void readFile(file)}
        onRemoveFile={removeFile}
        onTogglePageRange={() => setShowPageRange((current) => !current)}
        onPageRange={setPageRange}
        onScanPages={() => {
          if (fileRef.current) void readFile(fileRef.current, pageRange);
          else setExtractError("Choose the file again to scan different pages.");
        }}
        onRetry={() => {
          if (fileRef.current) void readFile(fileRef.current, pageRange);
        }}
        onDiscardRecovery={discardRecovery}
        onReveal={revealField}
        onAddAnother={(path) => {
          const fresh = resetClaimIntakeForAnother({ assignedUserId: defaultAssignedUserId, state: defaultState });
          remember(fresh.values);
          editedRef.current = [];
          setTouched([]);
          setFilledKeys([]);
          setEditedKeys([]);
          setExtraction(null);
          setStaged(null);
          setExtractionStorePath("");
          setPageRange("");
          setPageCount(null);
          setShowPageRange(false);
          setFileName("");
          setIsPdf(false);
          setExtractError(null);
          setSubmitted(false);
          setRecoveryNotice(false);
          setCompanyOpen(false);
          setUnitOpen(false);
          if (!showAll) setOpenSections(closedSections);
          fileRef.current = null;
          attemptRef.current = "";
          startedRef.current = false;
          setSavedClaim({ path });
          window.sessionStorage.removeItem(recoveryKey);
          trackClaimIntakeEvent("claim_intake_saved", { attempt_id: attemptId(), intent: "add-another" });
        }}
        onServerErrors={(errors) => {
          setSubmitted(true);
          setSummaryFocus((current) => current + 1);
          for (const key of Object.keys(errors)) {
            trackClaimIntakeEvent("claim_validation_failed", { attempt_id: attemptId(), field_key: key, stage: "server" });
          }
          writeSnapshot();
        }}
      />
    </ActionForm>
  );
}

function IntakeFormBody(props: {
  defaults: ClaimIntakeValues;
  users: { id: string; name: string }[];
  values: ClaimIntakeValues;
  touched: string[];
  filledKeys: string[];
  showAll: boolean;
  openSections: Record<OptionalClaimIntakeSectionId, boolean>;
  companyOpen: boolean;
  unitOpen: boolean;
  pageRange: string;
  pageCount: number | null;
  showPageRange: boolean;
  fileName: string;
  isPdf: boolean;
  staged: StagedPolicyFile | null;
  extraction: PolicyExtractionClient | null;
  extracting: boolean;
  extractError: string | null;
  submitted: boolean;
  summaryFocus: number;
  recoveryNotice: boolean;
  savedClaim: { path: string } | null;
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
  onAddAnother: (path: string) => void;
  onServerErrors: (errors: Record<string, string>) => void;
}) {
  const { onAddAnother, onServerErrors, values, filledKeys, extraction, submitted } = props;
  const actionState = useActionFormState();
  const pending = useActionFormPending();
  const validation = validateClaimIntakeSubmission(values);
  const serverErrors = pending ? {} : actionState.fieldErrors ?? {};
  const errors = { ...validation.errors };
  for (const [key, message] of Object.entries(serverErrors)) {
    if (key === "policyUploadPath" || errors[key]) errors[key] = message ?? errors[key];
  }
  const review = buildPolicyReview(extraction, filledKeys, values);
  const summaryMessage = submitted && Object.keys(errors).length > 0
    ? actionState.message || claimIntakeFailureMessage(errors, validation.policyErrors)
    : null;
  const [handledClaimId, setHandledClaimId] = useState("");
  const [reportedServerKey, setReportedServerKey] = useState("");
  const serverKey = JSON.stringify(actionState.fieldErrors ?? {});

  useEffect(() => {
    const result = actionState.intakeResult;
    if (!result || result.intent !== "add-another" || result.claimId === handledClaimId) return;
    // Apply the confirmed save once, then clear claim-specific state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHandledClaimId(result.claimId);
    onAddAnother(result.claimPath);
  }, [actionState.intakeResult, handledClaimId, onAddAnother]);

  useEffect(() => {
    const server = actionState.fieldErrors;
    if (!server || Object.keys(server).length === 0 || serverKey === reportedServerKey) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReportedServerKey(serverKey);
    onServerErrors(server);
  }, [actionState.fieldErrors, onServerErrors, reportedServerKey, serverKey]);

  return (
    <ClaimIntakeView
      values={props.values}
      defaults={props.defaults}
      users={props.users}
      filledKeys={props.filledKeys}
      review={review}
      extraction={props.extraction}
      errors={errors}
      submitted={props.submitted}
      touched={props.touched}
      showAll={props.showAll}
      openSections={props.openSections}
      companyOpen={props.companyOpen}
      unitOpen={props.unitOpen}
      extracting={props.extracting}
      extractError={props.extractError}
      fileName={props.fileName}
      hasStagedFile={Boolean(props.staged)}
      isPdf={props.isPdf}
      pageRange={props.pageRange}
      showPageRange={props.showPageRange}
      pageCount={props.pageCount}
      pending={pending}
      recoveryNotice={props.recoveryNotice}
      savedClaim={props.savedClaim}
      summaryMessage={summaryMessage}
      summaryFocus={props.summaryFocus}
      onValue={props.onValue}
      onBlur={props.onBlur}
      onToggleSection={props.onToggleSection}
      onToggleShowAll={props.onToggleShowAll}
      onOpenCompany={props.onOpenCompany}
      onOpenUnit={props.onOpenUnit}
      onChooseFile={props.onChooseFile}
      onRemoveFile={props.onRemoveFile}
      onTogglePageRange={props.onTogglePageRange}
      onPageRange={props.onPageRange}
      onScanPages={props.onScanPages}
      onRetry={props.onRetry}
      onDiscardRecovery={props.onDiscardRecovery}
      onReveal={props.onReveal}
    />
  );
}
