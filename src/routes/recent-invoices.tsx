import { PageHeader } from "@/components/app/PageHeader";
import { DocumentsTable } from "@/components/app/DocumentsTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DOC_LABEL, DOC_TYPES, type DocType } from "@/lib/types";
import { useDocuments } from "@/lib/queries";
import { listLocalDocuments, migrateLocalDocuments } from "@/lib/store";
import { useAccount } from "@/components/app/AccountControls";
import { ownerListMembers } from "@/lib/workspace-access";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CloudUpload, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/recent-invoices")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "AGT Docs — AIN General Trading LLC" },
      {
        name: "description",
        content: "Search and manage saved quotations, delivery notes and tax invoices.",
      },
    ],
  }),
  component: AgtdocsPage,
});

function AgtdocsPage() {
  const { data: docs = [], isLoading, isError, error, isFetching, refetch } = useDocuments();
  const account = useAccount();
  const queryClient = useQueryClient();
  const { data: localDocs = [] } = useQuery({
    queryKey: ["local-document-history"],
    queryFn: listLocalDocuments,
  });
  const membersQuery = useQuery({
    queryKey: ["workspace-members", account.user?.id],
    queryFn: ownerListMembers,
    enabled: account.access?.isOwner === true,
  });
  const memberEmails = new Map((membersQuery.data ?? []).map((member) => [member.user_id, member.email]));
  const [copying, setCopying] = useState(false);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<DocType | "all">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [order, setOrder] = useState<"newest" | "oldest">("newest");

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return docs
      .filter(
        (doc) =>
          (type === "all" || doc.type === type) &&
          (!query ||
            doc.number.toLowerCase().includes(query) ||
            doc.customer.company_name.toLowerCase().includes(query) ||
            doc.reference.toLowerCase().includes(query) ||
            doc.quotation_ref.toLowerCase().includes(query)) &&
          (!from || doc.date >= from) &&
          (!to || doc.date <= to),
      )
      .sort((a, b) => {
        const aTime = Date.parse(a.updated_at || a.created_at || a.date) || 0;
        const bTime = Date.parse(b.updated_at || b.created_at || b.date) || 0;
        return (order === "newest" ? -1 : 1) * (aTime - bTime);
      });
  }, [docs, from, order, search, to, type]);
  const cloudIds = new Set(docs.filter((doc) => doc.cloud_saved).map((doc) => doc.id));
  const hasLocalToCopy = localDocs.some((doc) => !doc.invoice_test_mode && !cloudIds.has(doc.id));

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-6 sm:px-6">
      <PageHeader
        eyebrow="Saved Records"
        title="AGT Docs"
        description="Search and manage saved quotations, delivery notes and tax invoices."
        actions={
          <div className="flex items-center gap-1">
            {account.user && account.access?.status === "approved" && hasLocalToCopy && (
              <Button
                variant="outline"
                size="sm"
                disabled={copying}
                onClick={async () => {
                  setCopying(true);
                  try {
                    const count = await migrateLocalDocuments();
                    toast.success(count ? `${count} local document${count === 1 ? "" : "s"} copied. Original local data was kept.` : "Local documents are already copied.");
                    await queryClient.invalidateQueries({ queryKey: ["documents"] });
                    await queryClient.invalidateQueries({ queryKey: ["cloud-history"] });
                    await queryClient.invalidateQueries({ queryKey: ["next-cloud-number"] });
                  } catch (copyError) {
                    toast.error(copyError instanceof Error ? copyError.message : "Copy failed. Your local data is unchanged.");
                  } finally {
                    setCopying(false);
                  }
                }}
              >
                <CloudUpload className="h-4 w-4" />
                {copying ? "Copying…" : "Import local records"}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              title="Refresh documents"
              aria-label="Refresh documents"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>
        }
      />
      <div className="rounded-xl border bg-card p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            aria-label="Search AGT Docs"
            placeholder="Number, customer or reference"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            aria-label="Document type"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={type}
            onChange={(event) => setType(event.target.value as DocType | "all")}
          >
            <option value="all">All document types</option>
            {DOC_TYPES.map((documentType) => (
              <option key={documentType} value={documentType}>
                {DOC_LABEL[documentType]}
              </option>
            ))}
          </select>
          <Input
            type="date"
            aria-label="Documents from date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
          <Input
            type="date"
            aria-label="Documents to date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
          <select
            aria-label="Document sort order"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={order}
            onChange={(event) => setOrder(event.target.value as "newest" | "oldest")}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>
      <section className="overflow-hidden rounded-xl border bg-card shadow-card">
        {isError ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {error instanceof Error ? error.message : "Documents could not be loaded."}
          </p>
        ) : isLoading ? (
          <p className="p-10 text-center text-sm text-muted-foreground">Loading saved documents…</p>
        ) : (
          <>
            {account.access?.isOwner && membersQuery.isError && (
              <p role="alert" className="p-3 text-sm text-destructive">
                Member names could not be loaded. Saved-by IDs are shown instead.
              </p>
            )}
            <DocumentsTable
              docs={rows}
              {...(account.access?.isOwner ? { memberEmails } : {})}
              empty={docs.length ? "No documents match your filters." : "No saved documents yet."}
            />
          </>
        )}
      </section>
    </div>
  );
}
