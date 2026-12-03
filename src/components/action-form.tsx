"use client";

import { createContext, type FormEvent, type ReactNode, useActionState, useContext, useEffect, useRef } from "react";
import { emptyActionFormState, type ActionFormState } from "@/lib/form-state";

type FormAction = (state: ActionFormState, formData: FormData) => ActionFormState | Promise<ActionFormState>;

const ActionFormContext = createContext<ActionFormState>(emptyActionFormState);
const ActionFormPendingContext = createContext(false);

export function ActionForm({
  action,
  children,
  className,
  hideAlert = false,
  onSubmitCapture,
  prepareSubmit,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  hideAlert?: boolean;
  onSubmitCapture?: (form: HTMLFormElement) => void;
  prepareSubmit?: (form: HTMLFormElement, event: FormEvent<HTMLFormElement>) => FormData | false;
}) {
  const [state, formAction, pending] = useActionState(action, emptyActionFormState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = formRef.current;
    const values = state.fieldValues;
    if (!form || !values) return;

    // Reset first so sensitive inputs like passwords are always cleared.
    form.reset();

    for (const [name, value] of Object.entries(values)) {
      const element = form.elements.namedItem(name);
      if (!element || element instanceof RadioNodeList) continue;

      if (element instanceof HTMLInputElement) {
        if (element.type === "checkbox") {
          element.checked = value === true || value === "true";
        } else {
          element.value = String(value ?? "");
        }
        continue;
      }

      if (element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
        element.value = String(value ?? "");
      }
    }

  }, [state.fieldValues, state.message]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    onSubmitCapture?.(event.currentTarget);
    if (!prepareSubmit) return;
    const prepared = prepareSubmit(event.currentTarget, event);
    if (prepared === false) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    formAction(prepared);
  }

  return (
    <ActionFormContext.Provider value={state}>
      <ActionFormPendingContext.Provider value={pending}>
        <form
          ref={formRef}
          action={prepareSubmit ? undefined : formAction}
          noValidate
          className={className}
          onSubmit={prepareSubmit ? handleSubmit : undefined}
          onSubmitCapture={!prepareSubmit && onSubmitCapture ? (event) => onSubmitCapture(event.currentTarget) : undefined}
        >
          {!hideAlert && state.message ? (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <p className="font-semibold">Please fix this before saving</p>
              <p className="mt-1 leading-6">{state.message}</p>
            </div>
          ) : null}
          {children}
        </form>
      </ActionFormPendingContext.Provider>
    </ActionFormContext.Provider>
  );
}

export function useActionFormState() {
  return useContext(ActionFormContext);
}

export function useActionFormPending() {
  return useContext(ActionFormPendingContext);
}

export function FieldError({ name }: { name: string }) {
  const state = useContext(ActionFormContext);
  const error = state.fieldErrors?.[name];
  if (!error) return null;
  return <span className="text-xs leading-5 font-medium text-rose-700">{error}</span>;
}