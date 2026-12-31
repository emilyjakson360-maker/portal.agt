import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DocumentActions } from "./DocumentActions";
import { useDocuments } from "@/lib/queries";
import { filterHistory } from "@/lib/document-history";
import { formatDate, formatMoney } from "@/lib/calc";

export function DocumentHistory() {
  const documents = useDocuments();
  const [type, setType] = useState<"tax_invoice" | "delivery_note">("tax_invoice");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [order, setOrder] = useState("newest");
  const rows = useMemo(
    () => filterHistory(documents.data ?? [], { type, search, from, to, order }),
    [documents.data, type, search, from, to, order],
  );

  return (
    <section className="space-y-4" aria-label="Document History">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-primary">Document History</h2>
          <p className="text-sm text-muted-foreground">Records saved in this browser.</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          title="Refresh history"
          aria-label="Refresh history"
          disabled={documents.isFetching}
          onClick={() => void documents.refetch()}
        >
          <RefreshCw className={`h-4 w-4 ${documents.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>
      <Tabs value={type} onValueChange={(value) => setType(value as typeof type)}>
        <TabsList>
          <TabsTrigger value="tax_invoice">All Invoices</TabsTrigger>
          <TabsTrigger value="delivery_note">All Delivery Notes</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          aria-label="Search document history"
          placeholder="Serial, customer or date"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Input
          type="date"
          aria-label="History from date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <Input
          type="date"
          aria-label="History to date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
        <select
          aria-label="History sort order"
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          value={order}
          onChange={(event) => setOrder(event.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
      {documents.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {documents.error instanceof Error
            ? documents.error.message
            : "Could not load document history."}
        </p>
      ) : documents.isLoading ? (
        <p className="py-6 text-sm text-muted-foreground">Loading documents…</p>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Serial Number</TableHead>
                <TableHead>Customer Name</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Total (AED)</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((document) => (
                <TableRow key={document.id}>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {document.number}
                  </TableCell>
                  <TableCell>{document.customer.company_name}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(document.date)}</TableCell>
                  <TableCell className="text-right tabular">
                    {document.type === "delivery_note" ? "—" : formatMoney(document.totals.total)}
                  </TableCell>
                  <TableCell>
                    <DocumentActions doc={document} />
                  </TableCell>
                </TableRow>
              ))}
              {!rows.length && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No matching documents.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
