import type { ReactNode } from "react";
import { SubscriptionStatus } from "@/generated/prisma/client";
import { AppShellFrame } from "@/components/app-shell-frame";
import { SubmitButton } from "@/components/ui";
import { TrialBanner } from "@/components/trial-banner";
import { exitSystemWorkspaceView } from "@/lib/actions";
import { labelFromEnum } from "@/lib/format";

export function AppShell({
  children,
  firmName,
  userName,
  userRole,
  isSystemAdmin,
  isOutreachOperator,
  workspaceOverride,
  subscriptionStatus,
  trialEndsAt,
  billingSubscriptionId = null,
}: {
  children: ReactNode;
  firmName: string;
  userName: string;
  userRole: string;
  isSystemAdmin: boolean;
  isOutreachOperator: boolean;
  workspaceOverride: { firmId: string; firmName: string } | null;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: Date | null;
  billingSubscriptionId?: string | null;
}) {
  const outreachOperatorOnly = isOutreachOperator && !isSystemAdmin;
  const roleLabel = isSystemAdmin ? "System Admin" : isOutreachOperator ? "Outreach Operator" : labelFromEnum(userRole);
  const menuLinks = isSystemAdmin
    ? [
        { href: "/system", label: "System admin" },
        { href: "/system/workspaces", label: "System workspaces" },
        { href: "/system/early-adopters", label: "Early adopters" },
        { href: "/system/users", label: "System users" },
        { href: "/system/outreach", label: "Outreach tracker" },
        { href: "/system/outreach/playbook", label: "Outreach playbook" },
        { href: "/system/emails", label: "System emails" },
        { href: "/system/feedback", label: "Feedback" },
        { href: "/settings/account", label: "Account settings" },
      ]
    : isOutreachOperator
      ? [
          { href: "/system/outreach", label: "Outreach tracker" },
          { href: "/system/outreach/playbook", label: "Outreach playbook" },
          { href: "/settings/account", label: "Account settings" },
        ]
      : [{ href: "/settings/account", label: "Account settings" }];

  return (
    <AppShellFrame
      firmName={firmName}
      eyebrow={outreachOperatorOnly ? "Internal" : "Workspace"}
      title={outreachOperatorOnly ? "Outreach operator" : firmName}
      userName={userName}
      roleLabel={roleLabel}
      menuLinks={menuLinks}
      outreachOperatorOnly={outreachOperatorOnly}
      isSystemAdmin={isSystemAdmin}
    >
      {workspaceOverride ? (
        <div className="flex flex-col gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium">Viewing {workspaceOverride.firmName} as system admin.</p>
          <form action={exitSystemWorkspaceView}>
            <SubmitButton variant="secondary">Exit workspace view</SubmitButton>
          </form>
        </div>
      ) : null}
      {!outreachOperatorOnly ? <TrialBanner firm={{ subscriptionStatus, trialEndsAt, billingSubscriptionId }} /> : null}
      {children}
    </AppShellFrame>
  );
}
