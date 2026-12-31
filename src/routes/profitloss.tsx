import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BarChart3, CalendarDays, Plus, Search, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ProfitLossChart } from "@/components/app/ProfitLossChart";
import { ProfitLossRecordDialog } from "@/components/app/ProfitLossRecordDialog";
import { ProfitLossRecordsTable } from "@/components/app/ProfitLossRecordsTable";
import { ProfitLossSummaryCards } from "@/components/app/ProfitLossSummaryCards";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeleteProfitLossRecord, useProfitLossRecords } from "@/lib/profit-loss-queries";
import {
  calculateRecord,
  currentMonthKey,
  filterProfitLossByPeriod,
  formatMonth,
  formatMoney,
  formatPercent,
  searchProfitLossRecords,
  summarizeProfitLoss,
  type ProfitLossRecord,
} from "@/lib/profit-loss";
import { formatDate } from "@/lib/calc";

type ProfitLossSearch = { month?: string; q?: string; highlight?: string };

export const Route = createFileRoute("/profitloss")({
  ssr: false,
  validateSearch: (search): ProfitLossSearch => {
    const result: ProfitLossSearch = {};
    if (
      typeof search["month"] === "string" &&
      (search["month"] === "all" || /^\d{4}-(0[1-9]|1[0-2])$/.test(search["month"]))
    ) {
      result.month = search["month"];
    }
    if (typeof search["q"] === "string") result.q = search["q"];
    if (typeof search["highlight"] === "string") result.highlight = search["highlight"];
    return result;
  },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Profit & Loss Analytics — AIN General Trading LLC" },
      {
        name: "description",
        content:
          "Manage internal invoice-cost records and review monthly or All Time Profit & Loss analytics.",
      },
      { property: "og:title", content: "Profit & Loss Analytics — AIN General Trading LLC" },
      {
        property: "og:description",
        content:
          "Invoice-cost records, automatic 5% cost VAT, profit margins and historical analytics.",
      },
    ],
  }),
  component: ProfitLossPage,
});

function ProfitLossPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/profitloss" });
  const selectedPeriod = search.month ?? "all";
  const query = search.q ?? "";
  const { data: records = [], isLoading, isError, error } = useProfitLossRecords();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ProfitLossRecord | null>(null);
  const [viewing, setViewing] = useState<ProfitLossRecord | null>(null);
  const [deleting, setDeleting] = useState<ProfitLossRecord | null>(null);
  const deleteRecord = useDeleteProfitLossRecord();
  useEffect(() => {
    if (!search.highlight || isLoading) return;
    const timer = window.setTimeout(() => {
      const row = document.getElementById(`profit-record-${search.highlight}`);
      if (!row) return;
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      row.classList.add("ring-2", "ring-brand", "ring-offset-2");
      window.setTimeout(() => row.classList.remove("ring-2", "ring-brand", "ring-offset-2"), 2400);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [search.highlight, isLoading, records]);

  const periodRecords = useMemo(
    () => filterProfitLossByPeriod(records, selectedPeriod),
    [records, selectedPeriod],
  );
  const visibleRecords = useMemo(
    () => searchProfitLossRecords(periodRecords, query),
    [periodRecords, query],
  );
  const summary = useMemo(() => summarizeProfitLoss(periodRecords), [periodRecords]);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };
  const openEdit = (record: ProfitLossRecord) => {
    setEditing(record);
    setEditorOpen(true);
  };
  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteRecord.mutateAsync(deleting.id);
      toast.success(`${deleting.invoice_number} removed from Profit & Loss analytics.`);
      setDeleting(null);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The record could not be deleted.");
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 px-3 py-6 sm:px-6 lg:py-8">
      <section className="relative isolate overflow-hidden rounded-2xl bg-hero px-5 py-6 text-primary-foreground shadow-lift sm:px-8 sm:py-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-brand/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-36 right-1/3 h-64 w-64 rounded-full bg-primary-foreground/5 blur-3xl"
        />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/15 bg-primary-foreground/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-foreground/80 backdrop-blur">
              <BarChart3 className="h-3.5 w-3.5 text-brand" />
              Financial management
            </div>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Profit &amp; Loss
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-primary-foreground/70 sm:text-base">
              A clearer view of revenue, costs, and profitability across your business.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-primary-foreground/65">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-brand" />
                Internal financial records
              </span>
              <span className="hidden h-1 w-1 rounded-full bg-primary-foreground/40 sm:inline-block" />
              <span>
                {isError
                  ? "Records unavailable"
                  : `${periodRecords.length} record${periodRecords.length === 1 ? "" : "s"} in ${formatMonth(selectedPeriod)}`}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
            <Button
              variant="brand"
              onClick={openNew}
              className="h-11 rounded-lg px-5 font-semibold shadow-lg shadow-black/15 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl"
            >
              <Plus className="h-4 w-4" /> Add Invoice Record
            </Button>
            <span className="text-[11px] text-primary-foreground/50">
              Standalone record · no document is created
            </span>
          </div>
        </div>
      </section>

      <div className="rounded-2xl border bg-card p-4 shadow-card transition-shadow duration-200 hover:shadow-lift sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Report controls
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Choose a period or find a specific record.
            </p>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-secondary-foreground">
            {selectedPeriod === "all" ? "All time" : "Monthly view"}
          </span>
        </div>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[190px]">
              <label
                htmlFor="pl-period"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Reporting period
              </label>
              <select
                id="pl-period"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
                value={selectedPeriod === "all" ? "all" : "month"}
                onChange={(event) => {
                  const month = event.target.value === "all" ? "all" : currentMonthKey();
                  void navigate({ search: (previous) => ({ ...previous, month }) });
                }}
              >
                <option value="month">Select Month and Year</option>
                <option value="all">All Time</option>
              </select>
            </div>
            {selectedPeriod !== "all" && (
              <div className="relative min-w-[190px]">
                <label
                  htmlFor="pl-month"
                  className="mb-1.5 block text-xs font-medium text-muted-foreground"
                >
                  Month and year
                </label>
                <CalendarDays className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="pl-month"
                  type="month"
                  value={selectedPeriod}
                  onChange={(event) => {
                    if (event.target.value) {
                      void navigate({
                        search: (previous) => ({ ...previous, month: event.target.value }),
                      });
                    }
                  }}
                  className="h-10 w-full rounded-lg pl-9"
                />
              </div>
            )}
            {selectedPeriod !== currentMonthKey() && (
              <Button
                variant="outline"
                className="h-10 rounded-lg"
                onClick={() =>
                  void navigate({
                    search: (previous) => ({ ...previous, month: currentMonthKey() }),
                  })
                }
              >
                Current Month
              </Button>
            )}
          </div>
          <div className="relative w-full lg:max-w-sm">
            <label
              htmlFor="pl-search"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Search records
            </label>
            <Search className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="pl-search"
              value={query}
              onChange={(event) =>
                void navigate({ search: (previous) => ({ ...previous, q: event.target.value }) })
              }
              placeholder="Customer, invoice or PO number"
              className="h-10 rounded-lg pl-9"
            />
          </div>
        </div>
      </div>

      {isError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {error instanceof Error ? error.message : "Profit & Loss records could not be loaded."}
        </div>
      ) : (
        <>
          <ProfitLossSummaryCards summary={summary} detailed />
          {isLoading ? (
            <div className="flex min-h-72 items-center justify-center rounded-xl border bg-card text-sm text-muted-foreground shadow-card">
              Loading financial analytics…
            </div>
          ) : (
            <ProfitLossChart summary={summary} records={periodRecords} period={selectedPeriod} />
          )}

          <section className="animate-fade-up overflow-hidden rounded-2xl border bg-card shadow-card transition-shadow duration-200 hover:shadow-lift">
            <div className="flex flex-col gap-2 border-b bg-surface/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                  <span className="bg-brand-gradient h-4 w-1 rounded-full" aria-hidden />
                  Invoices · {formatMonth(selectedPeriod)}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Revenue, cost, and margin details · Showing {visibleRecords.length} of{" "}
                  {periodRecords.length} records for {formatMonth(selectedPeriod)}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={openNew}>
                <Plus className="h-4 w-4" /> Add Invoice Record
              </Button>
            </div>
            {isLoading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Loading saved records…
              </div>
            ) : (
              <ProfitLossRecordsTable
                records={visibleRecords}
                onEdit={openEdit}
                onDelete={setDeleting}
                onAdd={openNew}
                hasAnyRecords={records.length > 0}
                onView={setViewing}
              />
            )}
          </section>
        </>
      )}

      <ProfitLossRecordDialog open={editorOpen} onOpenChange={setEditorOpen} record={editing} />

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        {viewing && (() => {
          const calculation = calculateRecord(viewing);
          return (
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl p-0 sm:max-w-2xl">
              <div className="border-b bg-hero px-6 py-5 pr-12 text-primary-foreground">
                <DialogHeader>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
                    Invoice details
                  </p>
                  <DialogTitle className="text-xl text-primary-foreground">
                    {viewing.invoice_number}
                  </DialogTitle>
                  <DialogDescription className="text-primary-foreground/70">
                    Profit &amp; Loss record · {formatDate(viewing.invoice_date)}
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="space-y-5 p-6">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border bg-surface/50 p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Customer</p>
                    <p className="mt-1.5 font-semibold text-foreground">{viewing.customer_name}</p>
                  </div>
                  <div className="rounded-xl border bg-surface/50 p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Purchase order</p>
                    <p className="mt-1.5 font-semibold text-foreground">{viewing.po_number || "—"}</p>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border">
                  <div className="grid grid-cols-2 border-b bg-card sm:grid-cols-4">
                    {[
                      ["Invoice amount", formatMoney(viewing.invoice_amount)],
                      ["Cost before VAT", formatMoney(calculation.subtotal)],
                      ["Cost VAT (5%)", formatMoney(calculation.vat)],
                      ["Total cost", formatMoney(calculation.totalCost)],
                    ].map(([label, value]) => (
                      <div key={label} className="border-b border-r p-4 last:border-r-0 sm:border-b-0">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                        <p className="mt-1.5 text-sm font-bold tabular text-foreground">{value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2">
                    <div className="border-r p-4">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Profit / Loss</p>
                      <p className={`mt-1.5 text-lg font-bold tabular ${calculation.profit < 0 ? "text-destructive" : "text-success"}`}>
                        {formatMoney(calculation.profit)}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Profit margin</p>
                      <p className="mt-1.5 text-lg font-bold tabular text-foreground">{formatPercent(calculation.margin)}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {viewing.costs.map((cost, index) => (
                    <div key={index} className="rounded-lg border bg-card p-3">
                      <p className="text-[10px] font-medium text-muted-foreground">Cost {index + 1}</p>
                      <p className="mt-1 font-semibold tabular text-foreground">{formatMoney(cost)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <DialogFooter className="border-t bg-surface/50 px-6 py-4">
                <Button type="button" variant="outline" onClick={() => setViewing(null)}>
                  Close
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  onClick={() => {
                    setEditing(viewing);
                    setViewing(null);
                    setEditorOpen(true);
                  }}
                >
                  Edit record
                </Button>
              </DialogFooter>
            </DialogContent>
          );
        })()}
      </Dialog>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !deleteRecord.isPending && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this Profit & Loss record?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.invoice_number} for {deleting?.customer_name} will be removed from all
              summaries and charts. This does not delete any existing tax invoice document.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteRecord.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteRecord.isPending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deleteRecord.isPending ? "Deleting…" : "Delete Record"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
