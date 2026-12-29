import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  calculateRecord,
  formatMoney,
  formatPercent,
  type ProfitLossRecord,
} from "@/lib/profit-loss";
import { formatDate } from "@/lib/calc";
import { cn } from "@/lib/utils";

export function ProfitLossRecordsTable({
  records,
  onEdit,
  onDelete,
  onAdd,
  hasAnyRecords,
  onView,
}: {
  records: ProfitLossRecord[];
  onEdit: (record: ProfitLossRecord) => void;
  onDelete: (record: ProfitLossRecord) => void;
  onAdd: () => void;
  hasAnyRecords: boolean;
  onView: (record: ProfitLossRecord) => void;
}) {
  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-12 text-center sm:py-16">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border bg-primary/5 text-primary shadow-sm">
          <FileText className="h-6 w-6" />
        </span>
        <p className="mt-4 text-base font-semibold tracking-tight text-foreground">
          {hasAnyRecords ? "No invoice records match this view" : "Your invoice ledger is ready"}
        </p>
        <p className="mt-1 max-w-md text-sm leading-6 text-muted-foreground">
          {hasAnyRecords
            ? "Try another reporting period or update your search to see matching records."
            : "Add your first invoice record to see revenue, cost, and margin details here."}
        </p>
        {!hasAnyRecords && (
          <Button type="button" variant="brand" className="mt-5" onClick={onAdd}>
            <Plus className="h-4 w-4" /> Add Invoice Record
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1280px] border-collapse text-sm">
        <thead>
          <tr className="border-b bg-primary text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-primary-foreground">
            <th className="whitespace-nowrap px-4 py-3 font-medium">Invoice No.</th>
            <th className="whitespace-nowrap px-3 py-3 font-medium">Date</th>
            <th className="px-3 py-3 font-medium">Customer</th>
            <th className="whitespace-nowrap px-3 py-3 font-medium">PO Number</th>
            <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Invoice Amount</th>
            <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Cost Before VAT</th>
            <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Cost VAT (5%)</th>
            <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Total Cost</th>
            <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Profit / Loss</th>
            <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Margin %</th>
            <th className="px-4 py-3 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {records.map((record) => {
            const calculation = calculateRecord(record);
            return (
              <tr
                key={record.id}
                id={`profit-record-${record.id}`}
                className="bg-card transition-colors duration-150 hover:bg-accent/40"
              >
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-primary">
                  <button
                    type="button"
                    className="rounded text-left underline-offset-4 transition-colors hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onView(record)}
                    aria-label={`View details for ${record.invoice_number}`}
                  >
                    {record.invoice_number}
                  </button>
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-muted-foreground">
                  {formatDate(record.invoice_date)}
                </td>
                <td className="max-w-48 px-3 py-3">
                  <p className="truncate font-medium text-foreground" title={record.customer_name}>
                    {record.customer_name}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                  {record.po_number || "—"}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right">
                  {formatMoney(record.invoice_amount)}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right">
                  {formatMoney(calculation.subtotal)}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right">
                  {formatMoney(calculation.vat)}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right">
                  {formatMoney(calculation.totalCost)}
                </td>
                <td
                  className={cn(
                    "tabular whitespace-nowrap px-3 py-3 text-right font-semibold",
                    calculation.profit < 0 ? "text-destructive" : "text-success",
                  )}
                >
                  {formatMoney(calculation.profit)}
                </td>
                <td
                  className={cn(
                    "tabular whitespace-nowrap px-3 py-3 text-right",
                    calculation.margin < 0 ? "text-destructive" : "text-foreground",
                  )}
                >
                  {formatPercent(calculation.margin)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${record.invoice_number}`}
                      onClick={() => onEdit(record)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${record.invoice_number}`}
                      onClick={() => onDelete(record)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
