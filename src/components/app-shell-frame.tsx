"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SidebarNav } from "@/components/sidebar-nav";
import { UserMenu } from "@/components/user-menu";
import { brandNameTM } from "@/lib/brand";

type MenuLink = { href: string; label: string };

export function AppShellFrame({
  children,
  firmName,
  eyebrow,
  title,
  userName,
  roleLabel,
  menuLinks,
  outreachOperatorOnly,
  isSystemAdmin,
}: {
  children: ReactNode;
  firmName: string;
  eyebrow: string;
  title: string;
  userName: string;
  roleLabel: string;
  menuLinks: MenuLink[];
  outreachOperatorOnly: boolean;
  isSystemAdmin: boolean;
}) {
  const pathname = usePathname();
  const intakePage = pathname === "/claims/new";
  const [open, setOpen] = useState(false);
  const [openPath, setOpenPath] = useState(pathname);
  const drawerId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  if (pathname !== openPath) {
    setOpenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const desktop = window.matchMedia(intakePage ? "(min-width: 1024px)" : "(min-width: 768px)");
    function closeOnDesktop() {
      if (desktop.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [intakePage]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <aside className={intakePage
        ? "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white"
        : "hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-60 md:flex-col md:border-r md:border-slate-200 md:bg-white lg:w-64"}>
        <div className="flex h-16 shrink-0 items-center border-b border-slate-200">
          <SidebarBrand firmName={firmName} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav outreachOperatorOnly={outreachOperatorOnly} isSystemAdmin={isSystemAdmin} />
        </div>
      </aside>

      {open ? (
        <div className={intakePage ? "fixed inset-0 z-40 lg:hidden" : "fixed inset-0 z-40 md:hidden"}>
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-950/40" onClick={() => setOpen(false)} />
          <div
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            className="relative flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl"
          >
            <div className="flex h-16 shrink-0 items-center border-b border-slate-200 pr-3">
              <div className="min-w-0 flex-1">
                <SidebarBrand firmName={firmName} />
              </div>
              <button
                ref={closeRef}
                type="button"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
              <SidebarNav outreachOperatorOnly={outreachOperatorOnly} isSystemAdmin={isSystemAdmin} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
      ) : null}

      <div className={intakePage ? "flex min-h-screen flex-1 flex-col lg:pl-64" : "flex min-h-screen flex-1 flex-col md:pl-60 lg:pl-64"}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className={intakePage
                ? "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700 lg:hidden"
                : "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700 md:hidden"}
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls={drawerId}
              onClick={() => setOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-normal text-slate-500">{eyebrow}</p>
              <p className="truncate text-sm font-semibold text-slate-950">{title}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <UserMenu userName={userName} roleLabel={roleLabel} links={menuLinks} />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

function SidebarBrand({ firmName }: { firmName: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-5">
      <BrandMark />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-950">{brandNameTM}</p>
        <p className="truncate text-xs text-slate-500">{firmName}</p>
      </div>
    </div>
  );
}
