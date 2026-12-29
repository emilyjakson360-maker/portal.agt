import { PageHeader } from "@/components/app/PageHeader";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Section } from "@/components/app/fields";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSaveSettings, useSettings } from "@/lib/queries";
import { exportBackup, importBackup } from "@/lib/store";
import { DOC_LABEL, DOC_TYPES, type Settings } from "@/lib/types";

type ImageSettingKey = "company_logo_data" | "company_signature_data" | "company_stamp_data";
type CertificateSettingKey = "trade_license_pdf_data" | "vat_certificate_pdf_data";

function readImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg"].includes(file.type)) {
    throw new Error("Choose a PNG or JPEG image.");
  }
  if (file.size > 2 * 1024 * 1024) throw new Error("Image files must be 2 MB or smaller.");
  return readDataUrl(file);
}

async function readCertificate(file: File): Promise<string> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a PDF document.");
  }
  if (file.size > 8 * 1024 * 1024) throw new Error("PDF files must be 8 MB or smaller.");
  const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (header !== "%PDF-") throw new Error("This file is not a valid PDF.");
  return readDataUrl(file);
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read the selected file."));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

function downloadFile(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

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
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
  useEffect(() => { if (data) setS(data); }, [data]);
  if (!s) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const set = (k: keyof Settings, v: string) => setS({ ...s, [k]: v });
  const setImage = (key: ImageSettingKey, value: string | null) =>
    setS((current) => current ? { ...current, [key]: value } : current);
  const setCertificate = (key: CertificateSettingKey, value: string) =>
    setS((current) => current ? { ...current, [key]: value } : current);
  async function saveCompanySettings(settings: Settings) {
    try {
      await save.mutateAsync(settings);
      toast.success("Settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save company settings.");
    }
  }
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
      <Section title="Document branding">
        <p className="mb-4 text-sm text-muted-foreground">
          Uploaded images are saved with company settings and used in newly generated PDFs.
          Leave the signature and stamp unchanged to keep the original letterhead artwork.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {([
            ["company_logo_data", "Company logo", "/ain-logo.png"],
            ["company_signature_data", "Signature", null],
            ["company_stamp_data", "Company stamp", null],
          ] as const).map(([key, label, fallback]) => (
            <div key={key} className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">{label}</p>
              <div className="flex h-28 items-center justify-center rounded-md bg-muted p-2">
                {s[key] ? (
                  <img src={s[key] ?? undefined} alt={`Current ${label.toLowerCase()}`} className="max-h-full max-w-full object-contain" />
                ) : fallback ? (
                  <img src={fallback} alt="Current company logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-center text-xs text-muted-foreground">Original letterhead artwork in use</span>
                )}
              </div>
              <label className="inline-flex min-h-9 w-full cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-medium hover:bg-accent">
                Upload PNG or JPEG
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    try {
                      setImage(key, await readImage(file));
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Could not read the image.");
                    }
                  }}
                />
              </label>
              {s[key] && (
                <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => setImage(key, null)}>
                  Restore original
                </Button>
              )}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Company documents">
        <p className="mb-4 text-sm text-muted-foreground">
          The supplied trade license and VAT certificate are ready to view and download. Replacements
          are saved in this browser and included in your downloadable backup.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {([
            ["trade_license_pdf_data", "Trade license", "/company-trade-license.pdf", "company-trade-license.pdf"],
            ["vat_certificate_pdf_data", "VAT registration certificate", "/company-vat-certificate.pdf", "company-vat-certificate.pdf"],
          ] as const).map(([key, label, defaultUrl, filename]) => {
            const url = s[key] || defaultUrl;
            const isCustom = Boolean(s[key] && s[key] !== defaultUrl);
            return (
              <div key={key} className="overflow-hidden rounded-lg border bg-card shadow-card">
                  <div className="space-y-3 bg-surface/70 p-3">
                    <div>
                      <h3 className="text-sm font-semibold text-primary">{label}</h3>
                      <p className="mt-1 truncate text-xs text-muted-foreground">{isCustom ? "Custom PDF saved in company settings" : filename}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => setPreview({ title: label, url })}>
                        <Eye className="h-4 w-4" /> View PDF
                      </Button>
                      <Button type="button" size="sm" className="bg-[#F9A91E] text-[#17243D] hover:bg-[#F6B13B]" onClick={() => downloadFile(url, filename)}>
                        <Download className="h-4 w-4" /> Download PDF
                      </Button>
                      <label className="inline-flex min-h-9 cursor-pointer items-center rounded-md border bg-background px-3 text-sm font-medium hover:bg-accent">
                        Replace PDF
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          onChange={async (event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (!file) return;
                            try {
                              setCertificate(key, await readCertificate(file));
                              toast.success(`${label} loaded. Save settings to keep the change.`);
                            } catch (error) {
                              toast.error(error instanceof Error ? error.message : "Could not read the PDF.");
                            }
                          }}
                        />
                      </label>
                      {isCustom && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setCertificate(key, defaultUrl)}>
                          Restore supplied PDF
                        </Button>
                      )}
                    </div>
                </div>
                  <iframe title={`${label} preview`} src={url} className="h-[230px] w-full border-t bg-white" />
              </div>
            );
          })}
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
        <Button onClick={() => void saveCompanySettings(s)} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save settings"}</Button>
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
      <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="flex h-[88dvh] w-[calc(100%-1rem)] max-w-5xl flex-col">
          <DialogHeader>
            <DialogTitle>{preview?.title}</DialogTitle>
            <DialogDescription>PDF preview</DialogDescription>
          </DialogHeader>
          {preview && <iframe title={`${preview.title} PDF preview`} src={preview.url} className="min-h-0 flex-1 rounded-md border" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
