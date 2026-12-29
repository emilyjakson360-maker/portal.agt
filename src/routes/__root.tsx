import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app/AppSidebar";
import { AppHeader } from "@/components/app/AppHeader";
import { ThemeProvider } from "@/components/app/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { AccountProvider } from "@/components/app/AccountControls";
import { AppGate } from "@/components/app/AccessGate";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { isTemplateAccessiblePath, TEMPLATE_ONLY_MODE } from "@/lib/template-mode";
import {
  FileText,
  FolderOpen,
  LayoutDashboard,
  Receipt,
  Settings,
  Truck,
  Users,
} from "lucide-react";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "AIN General Trading LLC — Documents" },
      {
        name: "description",
        content:
          "Create quotations, delivery notes and tax invoices on the AIN General Trading LLC letterhead.",
      },
      { name: "author", content: "AIN General Trading LLC" },
      { property: "og:title", content: "AIN General Trading LLC — Documents" },
      {
        property: "og:description",
        content: "Quotations, delivery notes and tax invoices on the company letterhead.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function TemplateOnlyShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (router) => router.location.pathname });
  const items = [
    { type: "quotation", label: "Quotation", icon: FileText },
    { type: "delivery-note", label: "Delivery Note", icon: Truck },
    { type: "tax-invoice", label: "Tax Invoice", icon: Receipt },
  ] as const;
  const unavailableItems = [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Profit & Loss", icon: Receipt },
    { label: "Daily Tasks", icon: Users },
    { label: "Financial Reports", icon: Receipt },
    { label: "GRN & Invoices", icon: FolderOpen },
    { label: "Export Center", icon: Settings },
    { label: "Statement of Account", icon: FileText },
    { label: "Document History", icon: FolderOpen },
    { label: "Team", icon: Users },
    { label: "My Profile", icon: Users },
    { label: "Company Settings", icon: Settings },
  ] as const;

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex md:flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-card shadow-card">
            <img
              src="/ain-logo.png"
              alt="AIN General Trading LLC"
              className="h-9 w-9 object-contain"
            />
          </span>
          <div className="leading-tight">
            <span className="block text-[13px] font-semibold tracking-wide">AIN GENERAL</span>
            <span className="block text-[11px] font-medium tracking-[0.12em] text-sidebar-primary">
              TRADING LLC
            </span>
          </div>
        </div>
        <nav aria-label="Document types" className="space-y-1 p-3">
          <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">
            Create
          </p>
          {items.map((item) => {
            const active = path === `/create/${item.type}`;
            const Icon = item.icon;
            return (
              <Link
                key={item.type}
                to="/create/$type"
                params={{ type: item.type }}
                search={{ from: undefined }}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                    : "text-sidebar-foreground/85 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <p className="px-2 pb-2 pt-6 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">
            Manage
          </p>
          <div aria-label="Manage" className="space-y-1">
            {unavailableItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  aria-disabled="true"
                  title="Unavailable while Cloud workspace access is paused"
                  className="flex min-h-10 cursor-not-allowed items-center gap-3 rounded-md px-3 text-sm text-sidebar-foreground/45"
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </nav>
        <div className="mt-auto border-t border-sidebar-border p-4">
          <p className="text-xs font-semibold text-sidebar-primary">Template-only mode</p>
          <p className="mt-1 text-[11px] leading-relaxed text-sidebar-foreground/60">
            PDF editing and download are available. Changes are not saved. Manage pages need the
            Cloud workspace connection.
          </p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="brand-rule flex min-h-16 items-center border-b bg-background px-3 shadow-card md:hidden">
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-card border">
                <img
                  src="/ain-logo.png"
                  alt="AIN General Trading LLC"
                  className="h-8 w-8 object-contain"
                />
              </span>
              <span className="min-w-0 truncate text-sm font-semibold text-primary">
                AIN GENERAL TRADING LLC
              </span>
            </div>
          </div>
        </header>
        <nav
          aria-label="Document types"
          className="grid grid-cols-3 gap-2 border-b bg-hero p-2 text-primary-foreground md:hidden"
        >
          {items.map((item) => {
            const active = path === `/create/${item.type}`;
            const Icon = item.icon;
            return (
              <Link
                key={item.type}
                to="/create/$type"
                params={{ type: item.type }}
                search={{ from: undefined }}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center rounded-md border px-1 text-center text-[11px] font-semibold ${
                  active ? "border-brand bg-white/15" : "border-white/10 bg-white/5"
                }`}
              >
                <Icon className="mb-1 h-4 w-4" />
                {item.label.replace("Create ", "")}
              </Link>
            );
          })}
        </nav>
        <div className="brand-rule border-b bg-brand/10 px-3 py-2 text-center text-xs text-brand-foreground md:text-left md:px-6">
          No sign-in needed. Saving, shared history, AI extraction and email sending are
          unavailable.
        </div>
        <main className="min-w-0 flex-1 pb-8">{children}</main>
      </div>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const path = useRouterState({ select: (r) => r.location.pathname });

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AccountProvider>
          <AppGate>
            {TEMPLATE_ONLY_MODE ? (
              isTemplateAccessiblePath(path) ? (
                <Outlet />
              ) : (
                <TemplateOnlyShell>
                  <Outlet />
                </TemplateOnlyShell>
              )
            ) : (
              <SidebarProvider>
                <div className="flex min-h-screen w-full bg-surface">
                  <AppSidebar />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <AppHeader />
                    <main className="min-w-0 flex-1">
                      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
                      <Outlet />
                    </main>
                    <footer className="relative bg-hero px-4 py-4 text-primary-foreground print:hidden">
                      <div className="absolute inset-x-0 top-0 h-0.5 bg-brand-gradient" />
                      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-1.5 text-center sm:flex-row sm:text-left">
                        <span className="text-[11px] font-medium uppercase tracking-[0.2em] opacity-70">
                          © {new Date().getFullYear()} AIN General Trading LLC
                        </span>
                        <span className="flex items-center gap-2 text-xs tracking-wide">
                          <span className="opacity-75">Developed by</span>
                          <span className="h-3 w-px bg-brand-gradient" />
                          <span className="text-sm font-bold tracking-wider text-sidebar-primary">
                            Kafeel Ahmed
                          </span>
                        </span>
                      </div>
                    </footer>
                  </div>
                </div>
              </SidebarProvider>
            )}
          </AppGate>
        </AccountProvider>
      </ThemeProvider>
      <Toaster richColors closeButton position="bottom-right" />
    </QueryClientProvider>
  );
}
