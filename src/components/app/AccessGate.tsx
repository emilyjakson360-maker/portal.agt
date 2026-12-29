import type { ReactNode } from "react";
import { Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Check,
  Clock,
  FileText,
  LockKeyhole,
  ShieldCheck,
  ShieldX,
  TrendingUp,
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
              className="relative isolate mx-auto mt-5 flex aspect-auto w-full max-w-[440px] flex-col justify-between overflow-hidden rounded-[24px] border border-white/20 bg-[linear-gradient(145deg,#274575_0%,#1B2E51_48%,#111D34_100%)] p-4 text-white shadow-[0_24px_48px_rgba(23,36,61,0.28)] sm:aspect-[440/300] sm:p-5"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -right-12 -top-20 h-52 w-52 rounded-full bg-[#7DA1DA]/20 blur-3xl"
              />
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-[-110px] left-[-80px] h-52 w-52 rounded-full border-[28px] border-[#F5B000]/5"
              />
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#F5B000]">
                    Workspace Overview
                  </p>
                  <p className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-white">
                    Your documents, in sync
                  </p>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-white/20 bg-[#F5B000] text-[#17243D] shadow-[0_8px_18px_rgba(245,176,0,0.24)]">
                  <FileText className="h-5 w-5" strokeWidth={2.2} />
                </span>
              </div>
              <div className="relative z-10 mt-4 grid gap-3 sm:grid-cols-[1.12fr_0.88fr]">
                <div className="relative overflow-hidden rounded-[16px] border border-white/80 bg-gradient-to-br from-white to-[#EDF2F9] p-3.5 text-[#17243D] shadow-[0_10px_24px_rgba(7,20,43,0.16)] sm:p-4">
                  <span
                    aria-hidden
                    className="absolute right-[-24px] top-[-32px] h-20 w-20 rounded-full bg-[#F5B000]/10"
                  />
                  <div className="relative mb-3 flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#17243D] text-white shadow-sm">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE3D5] bg-[#EDF7F0] px-2.5 py-1 text-[9px] font-bold text-[#27643A]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#3A9A5B]" aria-hidden />
                      Approved
                    </span>
                  </div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-[#718096]">
                    Quotation
                  </p>
                  <p className="mt-1 text-[19px] font-bold tracking-[-0.03em] text-[#17243D]">
                    QT-2026-084
                  </p>
                  <div className="mt-3 border-t border-[#DFE6EF] pt-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-[0.11em] text-[#8491A4]">
                      Prepared for
                    </p>
                    <p className="mt-0.5 truncate text-[10px] font-bold text-[#344563]">
                      Example customer
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-1 items-end justify-between gap-2 rounded-[16px] border border-white/10 bg-white/[0.07] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]">
                    <div className="min-w-0">
                      <p className="max-w-[88px] text-[8px] font-bold uppercase leading-4 tracking-[0.12em] text-white/55">
                        Documents this month
                      </p>
                      <p className="mt-0.5 text-[26px] font-bold leading-none tracking-[-0.04em]">128</p>
                    </div>
                    <span className="flex h-9 items-end gap-1 border-b border-white/15 pb-0.5" aria-hidden>
                      <i className="h-2.5 w-1.5 rounded-t-sm bg-[#F5B000]/55" />
                      <i className="h-3.5 w-1.5 rounded-t-sm bg-[#F5B000]/65" />
                      <i className="h-5 w-1.5 rounded-t-sm bg-[#F5B000]/80" />
                      <i className="h-6 w-1.5 rounded-t-sm bg-[#F5B000]/90" />
                      <i className="h-9 w-1.5 rounded-t-sm bg-[#F5B000]" />
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-[16px] border border-[#F5B000]/15 bg-[#0F1B31]/35 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#F5B000]/25 bg-[#F5B000]/15 text-[#F5B000]">
                      <Check className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold">Ready when you are</p>
                      <p className="mt-1 flex items-center gap-1 text-[8px] font-medium text-white/55">
                        <TrendingUp className="h-3 w-3 text-[#F5B000]" />
                        Everything stays in sync
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="relative z-10 mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/8 pt-3 text-[8px] font-bold uppercase tracking-[0.1em] text-white/55">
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

export function Splash({ text = "Loading workspace" }: { text?: string }) {
  return (
    <main
      className="relative flex min-h-svh items-center justify-center overflow-hidden bg-[#F5B000]"
      role="status"
      aria-live="polite"
      aria-label={`${text} - AIN General Trading workspace`}
    >
      <div
        aria-hidden
        className="absolute -left-32 -top-32 h-80 w-80 rounded-full bg-white/20 blur-3xl"
      />
      <div
        aria-hidden
        className="absolute -bottom-40 -right-36 h-96 w-96 rounded-full bg-[#17243D]/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div className="relative h-[240px] w-[240px] sm:h-[320px] sm:w-[320px]">
          <svg
            viewBox="0 0 320 320"
            className="absolute inset-0 h-full w-full animate-spin [animation-duration:1.8s]"
            aria-hidden
          >
            <circle
              cx="160"
              cy="160"
              r="145"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.42"
              strokeWidth="7"
            />
            <circle
              cx="160"
              cy="160"
              r="145"
              fill="none"
              stroke="#17243D"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray="620 911"
              transform="rotate(-90 160 160)"
            />
          </svg>
          <div className="absolute inset-[32px] flex items-center justify-center rounded-full bg-white shadow-[0_18px_45px_rgba(23,36,61,0.16)] sm:inset-[38px]">
            <img
              src="/ain-logo-3d.png"
              alt="AIN General Trading LLC"
              className="h-[82%] w-[82%] object-contain"
            />
          </div>
        </div>

        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.24em] text-[#17243D]">
          {text}
        </p>
        <div className="mt-3 h-1 w-32 overflow-hidden rounded-full bg-[#17243D]/20">
          <div className="h-full w-1/2 rounded-full bg-[#17243D] animate-[loading-slide_1.4s_ease-in-out_infinite]" />
        </div>
      </div>

      <style>{`
        @keyframes loading-slide {
          0% { transform: translateX(-110%); }
          50% { transform: translateX(110%); }
          100% { transform: translateX(210%); }
        }
      `}</style>
    </main>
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
  if (loading) return <Splash text="Restoring your session" />;
  if (accessLoading) return <Splash text="Checking workspace access" />;
  if (!user) return <Navigate to="/login" search={{ mode: "signin", redirect: path }} replace />;
  if (!approved)
    return (
      <AuthShell>
        <AccessStatusCard />
      </AuthShell>
    );
  return <>{children}</>;
}
