import { PageHeader } from "@/components/app/PageHeader";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Section } from "@/components/app/fields";
import { useSaveSettings, useSettings } from "@/lib/queries";
import { exportBackup, importBackup } from "@/lib/store";
import { DOC_LABEL, DOC_TYPES, type Settings } from "@/lib/types";

export const Route = createFileRoute("/settings")({
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Company Settings — AIN General Trading LLC" },
      { name: "description", content: "Bank details, TRN, numbering formats and backups." },
      { property: "og:title", content: "Company Settings — AIN General Trading LLC" },
      { property: "og:description", content: "Company settings and backups." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data } = useSettings();
  const save = useSaveSettings();
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { if (data) setS(data); }, [data]);
  if (!s) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const set = (k: keyof Settings, v: string) => setS({ ...s, [k]: v });
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-3 py-6 sm:px-6">
      <PageHeader eyebrow="Manage" title="Company Settings" description="Details printed on your documents, numbering, and backups." />
      <Section title="Company and tax details">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Supplier name (tax invoice)" htmlFor="set-supplier_name"><Input id="set-supplier_name" value={s.supplier_name} onChange={(e) => set("supplier_name", e.target.value)} /></Field>
          <Field label="Supplier address (tax invoice)" htmlFor="set-supplier_address"><Input id="set-supplier_address" value={s.supplier_address} onChange={(e) => set("supplier_address", e.target.value)} /></Field>
          <Field label="Our TRN" htmlFor="set-our_trn" className="sm:col-span-2"><Input id="set-our_trn" value={s.our_trn} onChange={(e) => set("our_trn", e.target.value)} /></Field>
        </div>
      </Section>
      <Section title="Bank details">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bank account name" htmlFor="set-bank_account_name"><Input id="set-bank_account_name" value={s.bank_account_name} onChange={(e) => set("bank_account_name", e.target.value)} /></Field>
          <Field label="Bank name" htmlFor="set-bank_name"><Input id="set-bank_name" value={s.bank_name} onChange={(e) => set("bank_name", e.target.value)} /></Field>
          <Field label="IBAN" htmlFor="set-iban" className="sm:col-span-2"><Input id="set-iban" value={s.iban} onChange={(e) => set("iban", e.target.value)} /></Field>
        </div>
      </Section>
      <Section title="Document numbering" action={<span className="text-[11px] text-muted-foreground">Use {"{SEQ}"}, {"{YYYY}"}, {"{YY}"}, {"{MM}"}</span>}>
        {DOC_TYPES.filter(t => t === "quotation").map((t) => (
          <Field key={t} label={`${DOC_LABEL[t]} number format / next number`}>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px]">
              <Input aria-label="Quotation number format" value={s.numbering[t].format} onChange={(e) => setS({ ...s, numbering: { ...s.numbering, [t]: { ...s.numbering[t], format: e.target.value } } })} />
              <Input aria-label="Next quotation number" type="number" value={s.numbering[t].next} onChange={(e) => setS({ ...s, numbering: { ...s.numbering, [t]: { ...s.numbering[t], next: Number(e.target.value) || 1 } } })} />
            </div>
          </Field>
        ))}
      </Section>
      <div className="flex justify-end">
        <Button onClick={async () => { await save.mutateAsync(s); toast.success("Settings saved."); }} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save settings"}</Button>
      </div>
      <Section title="Backup and restore">
        <p className="text-sm text-muted-foreground">Invoices and delivery notes are saved to Cloud when signed in. Quotations, customers, purchase orders and company settings stay in this browser. Download a backup regularly.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={async () => {
            const b = await exportBackup();
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
            a.download = `ain-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
          }}>Download backup</Button>
          <label className="inline-flex cursor-pointer items-center rounded-md border px-3 text-sm">
            Restore backup
            <input type="file" accept="application/json" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { await importBackup(JSON.parse(await f.text())); toast.success("Backup restored."); location.reload(); }
              catch (err) { toast.error(err instanceof Error ? err.message : "Restore failed"); }
            }} />
          </label>
        </div>
      </Section>
    </div>
  );
}
