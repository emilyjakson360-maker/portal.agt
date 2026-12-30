import { PageHeader } from "@/components/app/PageHeader";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PdfPreview } from "@/components/app/PdfPreview";
import { DocumentActions } from "@/components/app/DocumentActions";
import { usePdfBytes } from "@/hooks/use-pdf-bytes";
import { useSettings } from "@/lib/queries";
import { getDocument } from "@/lib/store";
import { DOC_LABEL } from "@/lib/types";

export const Route = createFileRoute("/documents/$id")({
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "View document — AIN General Trading LLC" },
      { name: "description", content: "View a saved document and download its PDF." },
      { property: "og:title", content: "View document — AIN General Trading LLC" },
      { property: "og:description", content: "Saved document preview." },
    ],
  }),
  component: ViewPage,
});

function ViewPage() {
  const { id } = Route.useParams();
  const { data: settings } = useSettings();
  const q = useQuery({ queryKey: ["document", id], queryFn: () => getDocument(id), retry: false });
  const { bytes, busy, error } = usePdfBytes(q.data ?? null, q.data?.pdf_settings ?? settings, 0);
  if (q.isLoading) return <div className="mx-auto max-w-4xl p-6"><p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-card">Loading document…</p></div>;
  if (q.isError) return <div role="alert" className="mx-auto max-w-4xl p-6 text-sm text-destructive">{q.error.message}</div>;
  if (!q.data) return <div className="mx-auto max-w-md p-6"><div className="rounded-xl border bg-card p-6 text-center shadow-card"><p className="font-medium">Document not found</p><p className="mt-1 text-sm text-muted-foreground">It may have been removed or is unavailable in this workspace.</p><Button asChild className="mt-4" variant="outline"><Link to="/documents">Back to documents</Link></Button></div></div>;
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-3 py-6 sm:px-6">
      <PageHeader
        eyebrow={DOC_LABEL[q.data.type]}
        title={q.data.number}
        description={q.data.customer.company_name || undefined}
        actions={
          <>
            <Button asChild size="sm" variant="outline"><Link to="/edit/$id" params={{ id }}>Edit</Link></Button>
            <DocumentActions doc={q.data} />
          </>
        }
      />
      <div className="rounded-xl border bg-muted/60 p-4 shadow-card"><PdfPreview bytes={bytes} busy={busy} error={error} /></div>
    </div>
  );
}
