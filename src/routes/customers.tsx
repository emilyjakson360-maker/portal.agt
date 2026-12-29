import { PageHeader } from "@/components/app/PageHeader";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useCustomers, useDeleteCustomer } from "@/lib/queries";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useEffect, useState } from "react";
import type { Customer } from "@/lib/types";

export const Route = createFileRoute("/customers")({
  ssr: false,
  validateSearch: (search): { highlight?: string } => ({
    highlight: typeof search["highlight"] === "string" ? search["highlight"] : undefined,
  }),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Customers — AIN General Trading LLC" },
      { name: "description", content: "Saved customers for quotations, delivery notes and invoices." },
      { property: "og:title", content: "Customers — AIN General Trading LLC" },
      { property: "og:description", content: "Saved customer list." },
    ],
  }),
  component: CustomersPage,
});

function CustomersPage() {
  const search = Route.useSearch();
  const { data: customers = [], isLoading, isError, error } = useCustomers();
  const del = useDeleteCustomer();
  const [deleting, setDeleting] = useState<Customer | null>(null);
  useEffect(() => {
    if (!search.highlight || isLoading) return;
    const timer = window.setTimeout(() => {
      const row = document.getElementById(`customer-${search.highlight}`);
      if (!row) return;
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      row.classList.add("ring-2", "ring-brand", "ring-offset-2");
      window.setTimeout(() => row.classList.remove("ring-2", "ring-brand", "ring-offset-2"), 2400);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [search.highlight, isLoading, customers]);
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 py-6 sm:px-6">
      <PageHeader eyebrow="Manage" title="Customers" description="Customers are added automatically when you save a document." />
      <div className="divide-y overflow-hidden rounded-xl border bg-card shadow-card">
        {isLoading && <p className="p-6 text-sm text-muted-foreground">Loading customers…</p>}
        {isError && <p role="alert" className="p-6 text-sm text-destructive">{error instanceof Error ? error.message : "Customers could not be loaded."}</p>}
        {!isLoading && !isError && customers.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No customers yet. They appear here after a document is saved with customer details.</p>}
        {customers.map((c) => (
          <div key={c.id} id={`customer-${c.id}`} className="flex items-center justify-between gap-3 p-3 text-sm transition-colors hover:bg-surface">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-primary" aria-hidden>
                {c.company_name.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <div className="min-w-0">
              <p className="font-medium">{c.company_name}</p>
              <p className="truncate text-muted-foreground">{[c.contact_person, c.phone, c.email, c.trn && `TRN ${c.trn}`].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0 text-destructive" aria-label={`Delete ${c.company_name}`} onClick={() => setDeleting(c)}>Delete</Button>
          </div>
        ))}
      </div>
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete customer?</AlertDialogTitle>
            <AlertDialogDescription>{deleting?.company_name} will be removed from the saved customer list. Existing documents are not changed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={del.isPending} onClick={(event) => { event.preventDefault(); if (deleting) del.mutate(deleting.id, { onSuccess: () => setDeleting(null) }); }}>
              {del.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
