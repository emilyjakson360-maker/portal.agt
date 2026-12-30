import { PageHeader } from "@/components/app/PageHeader";
import { DocumentActions } from "@/components/app/DocumentActions";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatMoney } from "@/lib/calc";
import { filterRecentTaxInvoices } from "@/lib/recent-tax-invoices";
import { useDocuments } from "@/lib/queries";
import type { DocumentRecord } from "@/lib/types";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { Fragment, useMemo, useState } from "react";

export const Route = createFileRoute("/recent-invoices")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Recent Invoices — AIN General Trading LLC" },
      { name: "description", content: "View, search, preview, download and edit saved tax invoices." },
    ],
  }),
  component: RecentInvoicesPage,
});

function InvoiceDetails({ doc }: { doc: DocumentRecord }) {
  return (
    <div className="grid gap-4 rounded-lg border bg-muted/40 p-4 text-sm sm:grid-cols-2">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Customer</p>
        <p className="font-medium">{doc.customer.company_name || "—"}</p>
        {doc.customer.contact_person && <p className="text-muted-foreground">{doc.customer.contact_person}</p>}
        {doc.customer.address && <p className="text-muted-foreground">{doc.customer.address}</p>}
        {doc.customer.trn && <p className="text-muted-foreground">TRN: {doc.customer.trn}</p>}
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p><span className="text-muted-foreground">PO / Reference:</span> <span className="font-medium">{doc.reference || "—"}</span></p>
        <p><span className="text-muted-foreground">{doc.project_label || "Project"}:</span> <span className="font-medium">{doc.project_id || "—"}</span></p>
        <p><span className="text-muted-foreground">Invoice date:</span> <span className="font-medium">{formatDate(doc.date)}</span></p>
        <p><span className="text-muted-foreground">Due date:</span> <span className="font-medium">{doc.due_date ? formatDate(doc.due_date) : "—"}</span></p>
      </div>
      <div className="sm:col-span-2">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Line items</p>
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {doc.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.description || "—"}</TableCell>
                  <TableCell>{item.details || "—"}</TableCell>
                  <TableCell className="text-right">{item.quantity} {item.unit}</TableCell>
                  <TableCell className="text-right tabular">{formatMoney(item.unit_price)}</TableCell>
                  <TableCell className="text-right font-medium tabular">{formatMoney(item.quantity * item.unit_price)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:max-w-md sm:justify-self-end">
        <span className="text-muted-foreground">Subtotal</span><span className="text-right tabular">{formatMoney(doc.totals.subtotal)}</span>
        <span className="text-muted-foreground">VAT</span><span className="text-right tabular">{formatMoney(doc.totals.vat)}</span>
        <span className="font-semibold">Total</span><span className="text-right font-semibold tabular">{formatMoney(doc.totals.total)}</span>
      </div>
    </div>
  );
}

function RecentInvoicesPage() {
  const { data: docs = [], isLoading, isError, error, isFetching, refetch } = useDocuments();
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const rows = useMemo(
    () => filterRecentTaxInvoices(docs, { search, from, to, order }),
    [docs, search, from, to, order],
  );

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-6 sm:px-6">
      <PageHeader
        eyebrow="Saved Records"
        title="Recent Invoices"
        description="Search and manage saved tax invoices with customer, PO, item and PDF details."
        actions={
          <Button variant="ghost" size="icon" title="Refresh invoices" aria-label="Refresh invoices" disabled={isFetching} onClick={() => refetch()}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        }
      />
      <div className="rounded-xl border bg-card p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input aria-label="Search recent invoices" placeholder="Invoice, customer, PO or item" value={search} onChange={(event) => setSearch(event.target.value)} />
          <Input type="date" aria-label="Invoice from date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <Input type="date" aria-label="Invoice to date" value={to} onChange={(event) => setTo(event.target.value)} />
          <select aria-label="Invoice sort order" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={order} onChange={(event) => setOrder(event.target.value as "newest" | "oldest")}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>
      <section className="overflow-hidden rounded-xl border bg-card shadow-card">
        {isError ? (
          <p role="alert" className="p-6 text-sm text-destructive">{error instanceof Error ? error.message : "Invoices could not be loaded."}</p>
        ) : isLoading ? (
          <p className="p-10 text-center text-sm text-muted-foreground">Loading saved invoices…</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-surface hover:bg-surface [&>th]:text-[11px] [&>th]:font-semibold [&>th]:uppercase [&>th]:tracking-wider">
                <TableHead className="w-10" />
                <TableHead>Invoice No.</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>PO / Reference</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Items</TableHead>
                <TableHead className="text-right">Total (AED)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((doc) => (
                <Fragment key={doc.id}>
                  <TableRow>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={expanded.has(doc.id) ? `Hide details for ${doc.number}` : `Show details for ${doc.number}`} onClick={() => toggle(doc.id)}>
                        {expanded.has(doc.id) ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </Button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs font-medium">{doc.number}</TableCell>
                    <TableCell className="max-w-[220px] truncate">{doc.customer.company_name || "—"}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{doc.reference || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDate(doc.date)}</TableCell>
                    <TableCell className="text-right tabular">{doc.items.length}</TableCell>
                    <TableCell className="text-right font-medium tabular">{formatMoney(doc.totals.total)}</TableCell>
                    <TableCell>
                      {doc.invoice_test_mode
                        ? <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700">Test / Dummy</Badge>
                        : <StatusBadge status={doc.status} issuedLabel="Finalized" />}
                    </TableCell>
                    <TableCell><DocumentActions doc={doc} /></TableCell>
                  </TableRow>
                  {expanded.has(doc.id) && (
                    <TableRow>
                      <TableCell colSpan={9} className="bg-muted/20 p-3">
                        <InvoiceDetails doc={doc} />
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
              {!rows.length && (
                <TableRow>
                  <TableCell colSpan={9} className="py-12 text-center text-muted-foreground">
                    {docs.some((doc) => doc.type === "tax_invoice") ? "No invoices match your filters." : "No tax invoices saved yet."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
