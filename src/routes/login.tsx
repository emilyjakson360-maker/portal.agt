import { createFileRoute, Navigate } from "@tanstack/react-router";
import { AccountForm, useAccount } from "@/components/app/AccountControls";
import { AccessStatusCard, AuthShell, Splash } from "@/components/app/AccessGate";
import { TEMPLATE_ONLY_MODE } from "@/lib/template-mode";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => {
    const redirect = search["redirect"];
    return {
      mode: search["mode"] === "recover" ? ("recover" as const) : ("signin" as const),
      ...(typeof redirect === "string" && redirect.startsWith("/") && !redirect.startsWith("//")
        ? { redirect }
        : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Sign in — AIN Documents Studio" },
      {
        name: "description",
        content: "Sign in or request access to AIN General Trading LLC documents.",
      },
      { property: "og:title", content: "Sign in — AIN Documents Studio" },
      {
        property: "og:description",
        content: "Team access to AIN quotations, delivery notes and tax invoices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { mode, redirect } = Route.useSearch();
  const { user, loading, access, accessLoading } = useAccount();

  if (mode === "recover") {
    return (
      <AuthShell>
        <Title
          title="Set a new password"
          body="Choose a new password for your AIN workspace account."
        />
        <AccountForm recovery returnPath="/login" />
      </AuthShell>
    );
  }
  if (loading) return <Splash text="Restoring your session" />;
  if (accessLoading) return <Splash text="Checking workspace access" />;
  if (user && access?.status === "approved") {
    return <Navigate to={redirect && redirect !== "/login" ? redirect : "/"} replace />;
  }
  if (user) {
    return (
      <AuthShell>
        <AccessStatusCard />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="mb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5B000]">
          Welcome back
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#17243D] sm:text-[2rem]">
          Sign in to continue
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#667085]">
          Sign in to access your Document Studio.
        </p>
      </div>
      <AccountForm allowSignup={!TEMPLATE_ONLY_MODE} returnPath="/login" />
    </AuthShell>
  );
}

function Title({ title, body }: { title: string; body?: string }) {
  return (
    <div className="mb-6">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#E59B00]">
        Account recovery
      </p>
      <h1 className="text-2xl font-semibold tracking-tight text-[#17243D]">{title}</h1>
      {body && <p className="mt-2 text-sm leading-relaxed text-[#667085]">{body}</p>}
    </div>
  );
}
