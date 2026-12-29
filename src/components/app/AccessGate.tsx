import type { ReactNode } from "react";
import { Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Check,
  Clock,
  FileText,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthParticles } from "./AuthParticles";
import { useAccount, useSignOut } from "./AccountControls";
import type { MemberStatus } from "@/lib/workspace-access";
import { TEMPLATE_ONLY_MODE, isTemplateAccessiblePath } from "@/lib/template-mode";

/** Pages reachable without an approved membership. */
export const OPEN_PATHS = ["/login", "/auth", "/ain-control-access"];

/** Split brand and account frame for sign-in and status screens (no sidebar). */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell min-h-svh bg-[#F5F6F8]">
      <div className="grid min-h-svh w-full overflow-hidden bg-white lg:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)] lg:grid-rows-[minmax(0,1fr)_auto]">
        <section
          aria-label="AIN General Trading"
          className="relative isolate flex flex-col overflow-hidden bg-[#F5B000] px-6 py-7 text-[#17243D] sm:px-9 sm:py-9 lg:min-h-0 lg:p-10 xl:p-12"
        >
          <AuthParticles />
          <div className="relative z-10 my-auto mx-auto w-full max-w-[680px]">
            <img
              src="/ain-logo-3d.png"
              alt="AIN General Trading LLC"
              className="mx-auto h-[150px] w-[300px] object-contain"
            />
            <p className="mt-2 text-center text-3xl font-semibold tracking-tight sm:text-[2rem]">
              Admin Portal
            </p>
            <p className="mx-auto mt-1 max-w-md text-center text-sm leading-6 text-[#667085]">
              Manage quotations, delivery notes and tax invoices in one place.
            </p>
            <section
              aria-label="Sample workspace overview"
              className="relative isolate mx-auto mt-5 flex aspect-auto w-full max-w-[440px] flex-col justify-between overflow-hidden rounded-[22px] border border-white/25 bg-gradient-to-br from-[#20365D] via-[#17243D] to-[#111D34] p-3 text-white shadow-[0_20px_44px_rgba(23,36,61,0.25)] sm:aspect-[440/289] sm:p-4"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[#6E91CB]/10 blur-3xl"
              />
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
                    Workspace Overview
                  </p>
                  <p className="mt-1 text-sm font-semibold tracking-wide">Your documents, in sync</p>
                </div>
                <span className="rounded-xl bg-[#F5B000] p-2.5 text-[#17243D] shadow-[0_4px_12px_rgba(245,176,0,0.22)]">
                  <FileText className="h-5 w-5" />
                </span>
              </div>
              <div className="relative z-10 grid gap-3 sm:grid-cols-[1.08fr_0.92fr]">
                <div className="rounded-xl border border-white/70 bg-gradient-to-br from-white to-[#F4F7FC] p-3 text-[#17243D] shadow-[0_5px_14px_rgba(7,20,43,0.12)] sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#17243D] p-2 text-white shadow-sm">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D7E9DC] bg-[#EDF7F0] px-2.5 py-1 text-[10px] font-semibold text-[#27643A]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#3A9A5B]" aria-hidden />
                      Approved
                    </span>
                  </div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#667085]">
                    Quotation
                  </p>
                  <p className="mt-1 text-lg font-bold tracking-tight">QT-2026-084</p>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E4E9F1] pt-2">
                    <span className="text-[9px] font-medium uppercase tracking-wide text-[#718096]">
                      Prepared for
                    </span>
                    <span className="truncate text-[10px] font-semibold text-[#344563]">
                      Example customer
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-1 items-end justify-between gap-2 rounded-xl border border-white/10 bg-[#223A63]/90 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                    <div>
                      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/55">
                        Documents this month
                      </p>
                      <p className="mt-1 text-2xl font-bold tracking-tight">128</p>
                    </div>
                    <span className="flex h-8 items-end gap-1 border-b border-white/15 pb-0.5" aria-hidden>
                      <i className="h-3 w-1.5 rounded-t bg-[#F5B000]" />
                      <i className="h-4 w-1.5 rounded-t bg-[#F5B000]" />
                      <i className="h-5 w-1.5 rounded-t bg-[#F5B000]" />
                      <i className="h-6 w-1.5 rounded-t bg-[#F5B000]" />
                      <i className="h-8 w-1.5 rounded-t bg-[#F5B000]" />
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-[#223A63]/70 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <span className="shrink-0 rounded-lg bg-[#F5B000]/15 p-2 text-[#F5B000]">
                      <Check className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[10px] font-semibold">Ready when you are</p>
                      <p className="mt-0.5 text-[9px] leading-3 text-white/55">Every record in one clear view</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-white/60">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B000]" aria-hidden />
                <span>Quotations</span>
                <span aria-hidden>/</span>
                <span>Delivery notes</span>
                <span aria-hidden>/</span>
                <span>Tax invoices</span>
              </div>
            </section>
          </div>
        </section>

        <section
          aria-label="Account access"
          className="flex items-center justify-center bg-[#F5F6F8] px-4 py-7 sm:px-8 sm:py-9 lg:px-10"
        >
          <div className="w-full max-w-[400px]">
            <div className="mb-5 flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#17243D]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Secure Document Workspace
            </div>
            <div className="rounded-2xl border border-[#E5E9F0] bg-white p-6 shadow-[0_10px_28px_rgba(23,36,61,0.1)] sm:p-8">
              {children}
            </div>
          </div>
        </section>

        <footer className="grid text-[11px] lg:col-span-2 lg:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)]">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white bg-[#F5B000] px-5 py-4 text-[#17243D] sm:px-8 lg:px-10 xl:px-12">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Built for Better Business
            </span>
            <span className="hidden h-4 w-px bg-[#17243D]/20 sm:block" aria-hidden />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F5B000] bg-white px-5 py-4 text-[#667085] sm:px-8 lg:px-10">
            <span className="inline-flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-[#17243D]" />
              Secure Workspace
            </span>
            <span>Copyright © 2026 AIN General Trading LLC. All rights reserved.</span>
          </div>
        </footer>
      </div>
    </main>
  );
}

export function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading" />
    </div>
  );
}

const COPY: Record<Exclude<MemberStatus, "approved">, { title: string; body: string }> = {
  pending: {
    title: "Waiting for approval",
    body: "Your access request has been sent to the owner. You can use the app as soon as it is approved.",
  },
  rejected: {
    title: "Access request declined",
    body: "The owner has declined this access request. Contact the owner if you think this is a mistake.",
  },
  revoked: {
    title: "Access removed",
    body: "The owner has removed this account’s access to company documents.",
  },
};

export function AccessStatusCard() {
  const { user, access, accessError, refreshAccess } = useAccount();
  const signOut = useSignOut();
  const status = access?.status ?? "pending";
  const copy = status === "approved" ? COPY.pending : COPY[status];
  const Icon = status === "pending" ? Clock : ShieldX;
  return (
    <div className="space-y-4 text-center">
      <span
        className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${status === "pending" ? "bg-brand/20 text-brand-foreground" : "bg-destructive/10 text-destructive"}`}
      >
        <Icon className="h-6 w-6" />
      </span>
      <h1 className="text-xl font-semibold text-foreground">
        {accessError ? "Could not check your access" : copy.title}
      </h1>
      <p className="text-sm text-muted-foreground">
        {accessError ? accessError.message : copy.body}
      </p>
      {user?.email && (
        <p className="text-xs text-muted-foreground">
          Signed in as <span className="font-medium text-foreground">{user.email}</span>
        </p>
      )}
      <div className="flex justify-center gap-2">
        {status === "pending" && (
          <Button variant="outline" onClick={refreshAccess}>
            Check again
          </Button>
        )}
        <Button variant="ghost" onClick={signOut}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

/** Display gate only — the database enforces who can read or change documents. */
export function AppGate({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const { user, loading, access, accessLoading } = useAccount();
  const approved = access?.status === "approved";
  const open = OPEN_PATHS.includes(path);
  if (TEMPLATE_ONLY_MODE) {
    if (isTemplateAccessiblePath(path)) return <>{children}</>;
    return (
      <Navigate
        to="/create/$type"
        params={{ type: "quotation" }}
        search={{ from: undefined }}
        replace
      />
    );
  }
  if (open && !(user && approved)) return <Outlet />;
  if (loading || accessLoading) return <Splash />;
  if (!user) return <Navigate to="/login" search={{ mode: "signin", redirect: path }} replace />;
  if (!approved)
    return (
      <AuthShell>
        <AccessStatusCard />
      </AuthShell>
    );
  return <>{children}</>;
}
