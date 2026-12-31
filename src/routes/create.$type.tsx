import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { DocumentEditor } from "@/components/app/DocumentEditor";
import { useSettings } from "@/lib/queries";
import { getDocument, listLocalDocuments } from "@/lib/store";
import { blankDocument, settingsForNextDocument } from "@/lib/defaults";
import { deriveDocument } from "@/lib/derive";
import { DOC_LABEL, typeFromSlug } from "@/lib/types";
import { TEMPLATE_ONLY_MODE } from "@/lib/template-mode";

export const Route = createFileRoute("/create/$type")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { from: string | undefined } => ({
    from: typeof s["from"] === "string" && s["from"] ? (s["from"] as string) : undefined,
  }),
  beforeLoad: ({ params }) => {
    if (!typeFromSlug(params.type)) throw notFound();
  },
  head: ({ params }) => {
    const t = typeFromSlug(params.type);
    const label = t ? DOC_LABEL[t] : "Document";
    return {
      meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
        { title: `Create ${label} — AIN General Trading LLC` },
        { name: "description", content: `Create a new ${label.toLowerCase()} on the AIN General Trading LLC letterhead.` },
        { property: "og:title", content: `Create ${label} — AIN General Trading LLC` },
        { property: "og:description", content: `New ${label.toLowerCase()} with live PDF preview.` },
      ],
    };
  },
  component: CreatePage,
});

function CreatePage() {
  const { type: slug } = Route.useParams();
  const search = Route.useSearch();
  const from = TEMPLATE_ONLY_MODE ? undefined : search.from;
  const type = typeFromSlug(slug);
  const { data: settings } = useSettings();
  const localDocuments = useQuery({
    queryKey: ["local-documents"],
    queryFn: listLocalDocuments,
    enabled: !TEMPLATE_ONLY_MODE,
    retry: false,
  });
  const source = useQuery({ queryKey: ["document", from], queryFn: () => (from ? getDocument(from) : null), enabled: !!from, retry: false });

  if (!type) return <div>Document type not found.</div>;
  if (!settings || localDocuments.isLoading || (from && source.isLoading)) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (localDocuments.isError) return <div role="alert" className="p-6 text-sm text-destructive">{localDocuments.error.message}</div>;
  if (from && source.isError) return <div role="alert" className="p-6 text-sm text-destructive">{source.error.message}</div>;
  if (from && !source.data)
    return (
      <div className="p-6 text-sm">
        The document to copy was not found. <Link to="/documents" className="text-primary underline">Back to documents</Link>
      </div>
    );

  const documentSettings = settingsForNextDocument(settings, type, localDocuments.data ?? []);
  const initial = from && source.data ? deriveDocument(source.data, type, documentSettings) : blankDocument(type, documentSettings);
  return <>
    <DocumentEditor key={`${type}-${from ?? "new"}`} initial={initial} settings={documentSettings} isNew autoNumber={initial.number} />
  </>;
}
