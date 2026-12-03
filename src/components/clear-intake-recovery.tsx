"use client";

import type { FormEvent, ReactNode } from "react";
import { clearStoredClaimIntakeRecovery } from "@/lib/claim-intake-state";

export function ClearIntakeOnSubmit({ children }: { children: ReactNode }) {
  return (
    <div
      onSubmitCapture={(event: FormEvent<HTMLDivElement>) => {
        if (event.target instanceof HTMLFormElement) clearStoredClaimIntakeRecovery(window.sessionStorage);
      }}
    >
      {children}
    </div>
  );
}
