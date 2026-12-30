import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PdfPreview } from "@/components/app/PdfPreview";
import { useCustomers, useDocuments, useSettings } from "@/lib/queries";
import { formatDate, formatMoney } from "@/lib/calc";
import { downloadBytes } from "@/lib/pdf";
import { buildStatementPdf } from "@/lib/statement-pdf";
import {
  blankStatement,
  newStatementId,
  parseStatementCsv,
  readStatementState,
  statementTemplateCsv,
  statementTotals,
  writeStatementState,
  type StatementEntry,
  type StatementState,
} from "@/lib/statement-of-account";

export const Route = createFileRoute("/statement-of-account")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Statement of Account — AIN General Trading LLC" },
      { name: "description", content: "Create and download customer statements of account." },
    ],
  }),
  component: StatementOfAccountPage,
});

function StatementOfAccountPage() {
  const { data: settings } = useSettings();
  const { data: customers = [] } = useCustomers();
  const { data: documents = [], isError: documentsError, error: documentsLoadError } = useDocuments();
  const [state, setState] = useState<StatementState>(() => readStatementState());
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const totals = useMemo(() => statementTotals(state), [state]);

  useEffect(() => {
    writeStatementState(state);
  }, [state]);

  useEffect(() => {
    if (!settings) return;
    let active = true;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const next = await buildStatementPdf(state, settings);
        if (active) {
          setBytes(next);
          setError(null);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "PDF preview could not be generated.");
      } finally {
        if (active) setBusy(false);
      }
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [state, settings]);

  function update<K extends keyof StatementState>(key: K, value: StatementState[K]) {
    setState((current) => ({ ...current, [key]: value }));
  }

  function updateEntry(id: string, patch: Partial<StatementEntry>) {
    setState((current) => ({
      ...current,
      entries: current.entries.map((entry) => entry.id === id ? { ...entry, ...patch } : entry),
    }));
  }

  function addEntry() {
    setState((current) => ({
      ...current,
      entries: [
        ...current.entries,
        {
          id: newStatementId(),
          date: current.date,
          invoice_number: "",
          po_number: "",
          invoice_amount: 0,
          description: "",
          debit: 0,
          credit: 0,
        },
      ],
    }));
  }

  function selectCustomer(customerId: string) {
    const customer = customers.find((item) => item.id === customerId);
    if (!customer) return;
    setState((current) => ({
      ...current,
      customer_name: customer.company_name,
      customer_address: customer.address,
      customer_trn: customer.trn,
    }));
  }

  function addCustomerInvoices() {
    const name = state.customer_name.trim().toLowerCase();
    if (!name) {
      toast.error("Select or enter a customer first.");
      return;
    }
    const existing = new Set(
      state.entries.map((entry) => `${entry.invoice_number.trim().toLowerCase()}|${entry.date}`),
    );
    const additions: StatementEntry[] = documents
      .filter((document) => document.type === "tax_invoice")
      .filter((document) => document.customer.company_name.trim().toLowerCase() === name)
      .filter((document) => !existing.has(`${document.number.trim().toLowerCase()}|${document.date}`))
      .map((document) => ({
        id: newStatementId(),
        date: document.date,
        invoice_number: document.number,
        po_number: document.reference || document.quotation_ref || "",
        invoice_amount: document.totals?.total ?? 0,
        description: "Tax invoice",
        debit: document.totals?.total ?? 0,
        credit: 0,
      }));
    if (!additions.length) {
      toast.message("No new invoices found for this customer.");
      return;
    }
    setState((current) => ({ ...current, entries: [...current.entries, ...additions] }));
    toast.success(`${additions.length} invoice${additions.length === 1 ? "" : "s"} added.`);
  }

  function downloadTemplate() {
    const blob = new Blob([statementTemplateCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "statement-of-account-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importTemplate(file: File) {
    try {
      const entries = parseStatementCsv(await file.text());
      setState((current) => ({ ...current, entries: [...current.entries, ...entries] }));
      toast.success(`${entries.length} statement entries imported.`);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The statement template could not be imported.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function downloadPdf() {
    if (!settings) return;
    try {
      const pdf = await buildStatementPdf(state, settings);
      downloadBytes(pdf, `Statement of Account - ${state.customer_name || "Customer"}.pdf`);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The statement PDF could not be downloaded.");
    }
  }

  async function openPdf() {
    if (!settings) return;
    const popup = window.open("", "_blank");
    if (!popup) {
      toast.error("Allow pop-ups to open the Statement of Account.");
      return;
    }
    popup.opener = null;
    try {
      const pdf = await buildStatementPdf(state, settings);
      const blob = new Blob([pdf as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      popup.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caught) {
      popup.close();
      toast.error(caught instanceof Error ? caught.message : "The Statement of Account could not be opened.");
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 px-3 py-6 sm:px-6">
      <PageHeader
        eyebrow="Finance"
        title="Statement of Account"
        description="Create a customer statement from invoices, opening balance and payments."
        className="rounded-2xl border bg-card px-4 py-4 shadow-card sm:px-5"
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => void openPdf()}
              className="h-11 rounded-xl border-primary/20 bg-background px-4 font-semibold shadow-sm hover:border-primary/40 hover:bg-accent"
            >
              <ExternalLink className="h-4 w-4" /> Open PDF
            </Button>
            <Button
              type="button"
              variant="brand"
              onClick={() => void downloadPdf()}
              className="h-11 rounded-xl px-4 font-semibold shadow-md shadow-brand/20"
            >
              <Download className="h-4 w-4" /> Download PDF
            </Button>
          </div>
        }
      />

      {documentsError && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Could not load shared invoices for this statement: {documentsLoadError.message}
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-[minmax(330px,440px)_minmax(420px,1fr)] lg:grid-cols-[minmax(390px,520px)_minmax(500px,1fr)]">
        <div className="space-y-4">
          <section className="rounded-2xl border bg-card p-4 shadow-card">
            <h2 className="text-sm font-semibold text-primary">Customer Details</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Saved customer
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  value=""
                  onChange={(event) => selectCustomer(event.target.value)}
                >
                  <option value="">Select customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>{customer.company_name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Customer TRN
                <Input value={state.customer_trn} onChange={(event) => update("customer_trn", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                Customer name
                <Input value={state.customer_name} onChange={(event) => update("customer_name", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                Customer address
                <textarea
                  className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  value={state.customer_address}
                  onChange={(event) => update("customer_address", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Statement date
                <Input type="date" value={state.date} onChange={(event) => update("date", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Due date
                <Input type="date" value={state.due_date} onChange={(event) => update("due_date", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                Opening balance (AED)
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={state.opening_balance}
                  onChange={(event) => update("opening_balance", Number(event.target.value) || 0)}
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-primary">Statement Entries</h2>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={addCustomerInvoices}>Add customer invoices</Button>
                <Button type="button" size="sm" variant="outline" onClick={downloadTemplate}><Download className="h-3.5 w-3.5" /> Template</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-3.5 w-3.5" /> Import</Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(event) => event.target.files?.[0] && void importTemplate(event.target.files[0])}
                />
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {state.entries.map((entry) => (
                <div key={entry.id} className="grid gap-2 rounded-lg border bg-surface/40 p-3 sm:grid-cols-[minmax(120px,1fr)_minmax(120px,1fr)_120px_32px]">
                  <Input aria-label="Invoice number" placeholder="Invoice number" value={entry.invoice_number} onChange={(event) => updateEntry(entry.id, { invoice_number: event.target.value, debit: entry.invoice_amount })} />
                  <Input aria-label="PO number" placeholder="PO number" value={entry.po_number} onChange={(event) => updateEntry(entry.id, { po_number: event.target.value })} />
                  <Input type="number" min="0" step="0.01" aria-label="Invoice amount" placeholder="Amount" value={entry.invoice_amount} onChange={(event) => {
                    const amount = Number(event.target.value) || 0;
                    updateEntry(entry.id, { invoice_amount: amount, debit: amount });
                  }} />
                  <Button type="button" size="icon" variant="ghost" aria-label="Remove entry" onClick={() => setState((current) => ({ ...current, entries: current.entries.filter((item) => item.id !== entry.id) }))}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
              {!state.entries.length && <p className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">Add an invoice, payment or manual entry.</p>}
              <Button type="button" variant="outline" size="sm" onClick={addEntry}><Plus className="h-4 w-4" /> Add entry</Button>
            </div>

            <label className="mt-4 block space-y-1 text-xs font-medium text-muted-foreground">
              Notes
              <textarea className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground" value={state.notes} onChange={(event) => update("notes", event.target.value)} />
            </label>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Opening", formatMoney(state.opening_balance)],
              ["Debit", formatMoney(totals.debit)],
              ["Credit", formatMoney(totals.credit)],
              ["Amount due", formatMoney(totals.totalDue)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border bg-card p-3 shadow-card">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className={`mt-1 text-sm font-bold tabular ${label === "Amount due" ? "text-primary" : "text-foreground"}`}>AED {value}</p>
              </div>
            ))}
          </section>
        </div>

        <section className="min-w-0 self-start rounded-2xl border bg-muted/60 p-3 shadow-card lg:sticky lg:top-20">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary">Live PDF Preview</h2>
            <Button type="button" size="sm" variant="outline" onClick={() => setState(blankStatement())}>Clear</Button>
          </div>
          <PdfPreview bytes={bytes} busy={busy} error={error} />
        </section>
      </div>
    </div>
  );
}
