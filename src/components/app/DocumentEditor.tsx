import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ChevronsUpDown, Download, FileCheck2, Plus, RotateCcw, Save, Trash2, UserPlus, Eye, PencilLine, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Field, NumberInput, Section } from "./fields";
import { PdfPreview } from "./PdfPreview";
import { StatusBadge } from "./StatusBadge";
import { EmailComposeDialog } from "./EmailComposeDialog";
import { JsonImportDialog } from "./JsonImportDialog";
import { PoHistoryDialog, PoImageImportDialog } from "./PoImportDialogs";
import { usePdfBytes } from "@/hooks/use-pdf-bytes";
import { blankDocument, blankItem, newId, DEFAULT_PO_LABEL, DEFAULT_PROJECT_LABEL } from "@/lib/defaults";
import { computeTotals, formatMoney, lineAmount } from "@/lib/calc";
import { DOC_LABEL, type CustomerInfo, type DocumentRecord, type DocStatus, type LineItem, type Settings } from "@/lib/types";
import { useCustomers, useSaveCustomer, useSaveDocument, useSaveSettings } from "@/lib/queries";
import { listLocalDocuments } from "@/lib/store";
import { downloadBytes, downloadDocumentPdf, pdfFileName } from "@/lib/pdf";
import { cn } from "@/lib/utils";
import { validateDocument } from "@/lib/document-validation";
import { readRecentTaxInvoices, rememberRecentTaxInvoice } from "@/lib/recent-tax-invoices";
import {
  clearDocumentDraft,
  readDocumentDraft,
  writeDocumentDraft,
} from "@/lib/document-drafts";
import { useAccount } from "./AccountControls";
import { TEMPLATE_ONLY_MODE } from "@/lib/template-mode";
import { syncTaxInvoiceProfitLoss } from "@/lib/profit-loss-cloud";

interface Props {
  initial: DocumentRecord;
  settings: Settings;
  isNew: boolean;
  /** The auto-generated number offered for a new document, if any. */
  autoNumber: string | null;
}

interface LocalDraftState {
  document: DocumentRecord;
  savedAt: string | null;
  restored: boolean;
  error: string | null;
}

export function DocumentEditor({ initial, settings, isNew, autoNumber }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const account = useAccount();
  const userId = account.user?.id;
  const draftId = isNew
    ? `create:${initial.type}:${initial.source_id ?? "new"}`
    : `edit:${initial.id}`;
  const [localDraft] = useState<LocalDraftState>(() => {
    if (!userId || TEMPLATE_ONLY_MODE) {
      return { document: initial, savedAt: null, restored: false, error: null };
    }
    try {
      const saved = readDocumentDraft(
        userId,
        draftId,
        initial.type,
        isNew ? undefined : initial.id,
      );
      return saved
        ? { document: saved.document, savedAt: saved.savedAt, restored: true, error: null }
        : { document: initial, savedAt: null, restored: false, error: null };
    } catch (error) {
      return {
        document: initial,
        savedAt: null,
        restored: false,
        error: error instanceof Error ? error.message : "The local draft could not be read.",
      };
    }
  });
  const [doc, setDoc] = useState<DocumentRecord>({
    ...localDraft.document,
    pdf_template: "corporate",
  });
  const [localDraftSavedAt, setLocalDraftSavedAt] = useState(localDraft.savedAt);
  const [localDraftReadError, setLocalDraftReadError] = useState(localDraft.error);
  const [localDraftWriteError, setLocalDraftWriteError] = useState<string | null>(null);
  const [saveToCustomers, setSaveToCustomers] = useState(!TEMPLATE_ONLY_MODE);
  const [tab, setTab] = useState<"form" | "preview">("form");
  const [saving, setSaving] = useState(false);
  const [recentInvoices, setRecentInvoices] = useState<string[]>([]);
  const [recentInvoicesOwnerId, setRecentInvoicesOwnerId] = useState<string | null>(null);
  const [recentInvoicesError, setRecentInvoicesError] = useState<string | null>(null);
  const submitting = useRef(false);
  const skipLocalDraftWrite = useRef(false);
  const localDraftWriteErrorShown = useRef(false);
  const { data: customers = [] } = useCustomers();
  const { data: localDocuments = [] } = useQuery({
    queryKey: ["local-documents"],
    queryFn: listLocalDocuments,
    enabled: !TEMPLATE_ONLY_MODE,
  });
  const saveDoc = useSaveDocument();
  const saveCustomer = useSaveCustomer();
  const saveSettings = useSaveSettings();
  const { bytes, busy, error } = usePdfBytes(doc, settings);

  useEffect(() => {
    setRecentInvoices([]);
    setRecentInvoicesOwnerId(userId ?? null);
    setRecentInvoicesError(null);
    if (doc.type !== "tax_invoice" || !userId || TEMPLATE_ONLY_MODE) return;
    try {
      setRecentInvoices(readRecentTaxInvoices(userId));
    } catch (e) {
      setRecentInvoicesError(e instanceof Error ? e.message : "Could not read recent invoice history on this device.");
    }
  }, [doc.type, userId]);

  useEffect(() => {
    if (!userId || TEMPLATE_ONLY_MODE || localDraftReadError) return;
    if (!localDraft.restored && doc === localDraft.document) return;
    if (skipLocalDraftWrite.current) {
      skipLocalDraftWrite.current = false;
      return;
    }
    try {
      setLocalDraftSavedAt(writeDocumentDraft(userId, draftId, doc));
      setLocalDraftWriteError(null);
      localDraftWriteErrorShown.current = false;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The local draft could not be saved.";
      setLocalDraftWriteError(message);
      if (!localDraftWriteErrorShown.current) {
        toast.error(`Automatic draft saving failed: ${message}`);
        localDraftWriteErrorShown.current = true;
      }
    }
  }, [doc, draftId, localDraft, localDraftReadError, userId]);

  const priced = doc.type !== "delivery_note";
  const totals = useMemo(() => computeTotals(doc.items, doc.discount, doc.vat_enabled, doc.vat_rate), [doc.items, doc.discount, doc.vat_enabled, doc.vat_rate]);

  const set = <K extends keyof DocumentRecord>(k: K, v: DocumentRecord[K]) => setDoc((d) => ({ ...d, [k]: v }));
  const setInvoiceStatus = (value: "draft" | "issued" | "test") => {
    if (value === "test") {
      if (doc.cloud_saved) {
        toast.error("This saved Cloud invoice is real and cannot be changed into a test invoice.");
        return;
      }
      const random = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
      setDoc((d) => ({
        ...d,
        status: "draft",
        invoice_test_mode: true,
        automatic_number: false,
        cloud_saved: false,
        number: `TEST-INV-${random}`,
      }));
      return;
    }
    if (!isNew && doc.invoice_test_mode) {
      toast.error("A saved test invoice must remain Test / Dummy. Create a new tax invoice for a real serial number.");
      return;
    }
    setDoc((d) => ({
      ...d,
      status: value,
      invoice_test_mode: false,
      number: d.invoice_test_mode && isNew && autoNumber ? autoNumber : d.number,
      automatic_number: d.invoice_test_mode && isNew && autoNumber ? true : d.automatic_number ?? false,
      cloud_saved: d.invoice_test_mode ? false : d.cloud_saved ?? false,
    }));
  };
  const setCustomer = <K extends keyof CustomerInfo>(k: K, v: string) =>
    setDoc((d) => ({ ...d, customer: { ...d.customer, [k]: v } }));
  const setItem = (id: string, patch: Partial<LineItem>) =>
    setDoc((d) => ({ ...d, items: d.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) }));
  const importDoc = (next: DocumentRecord) => setDoc(current => ({ ...next, number: current.cloud_saved ? current.number : next.number, automatic_number: current.cloud_saved || next.number !== current.number ? false : current.automatic_number === true }));
  const moveItem = (idx: number, dir: -1 | 1) =>
    setDoc((d) => {
      const items = [...d.items];
      const j = idx + dir;
      if (j < 0 || j >= items.length) return d;
      const a = items[idx]; const b = items[j];
      if (!a || !b) return d;
      [items[idx], items[j]] = [b, a];
      return { ...d, items };
    });

  const linkedCustomer = customers.find((c) => c.id === doc.customer_id) ?? null;

  async function persist(status: DocStatus): Promise<DocumentRecord | null> {
    if (TEMPLATE_ONLY_MODE) { toast.message("Template-only mode: download your PDF to keep a copy. Changes are not saved."); return null; }
    if (submitting.current) return null;
    if (!account.user && !doc.invoice_test_mode) { account.openSignIn(); toast.error("Sign in to save documents to shared AGT Docs."); return null; }
    const validation = validateDocument(doc);
    if (validation) { toast.error(validation); return null; }
    const number = doc.cloud_saved ? initial.number : doc.number.trim();
    if (!number) {
      toast.error("Please enter a document number.");
      return null;
    }
    if (!doc.customer.company_name.trim()) {
      toast.error("Please enter the customer company name.");
      return null;
    }
    const clash = !doc.invoice_test_mode
      ? localDocuments.find((d) => d.type === doc.type && !d.invoice_test_mode && d.id !== doc.id && d.number.trim().toLowerCase() === number.toLowerCase())
      : undefined;
    if (clash && !doc.automatic_number) {
      toast.error(`${DOC_LABEL[doc.type]} number ${number} is already used. Please choose another number.`);
      return null;
    }
    submitting.current = true;
    setSaving(true);
    try {
      let customerId = doc.customer_id;
      if (!customerId && saveToCustomers) {
        const existing = customers.find((c) => c.company_name.trim().toLowerCase() === doc.customer.company_name.trim().toLowerCase());
        if (existing) customerId = existing.id;
        else {
          const now = new Date().toISOString();
          const c = await saveCustomer.mutateAsync({ ...doc.customer, id: newId(), created_at: now, updated_at: now });
          customerId = c.id;
        }
      }
      const saved = await saveDoc.mutateAsync({ ...doc, number, status, customer_id: customerId, pdf_settings: settings });
      if (saved.type === "tax_invoice" && userId && !saved.invoice_test_mode) {
        try {
          await syncTaxInvoiceProfitLoss(saved);
          await queryClient.invalidateQueries({ queryKey: ["profit-loss-records"] });
        } catch (e) {
          toast.message(`Invoice saved, but Profit & Loss sync failed: ${e instanceof Error ? e.message : "Unknown error"}`);
        }
        try {
          setRecentInvoices(rememberRecentTaxInvoice(userId, saved.number));
          setRecentInvoicesOwnerId(userId);
          setRecentInvoicesError(null);
        } catch (e) {
          const message = e instanceof Error ? e.message : "Could not update recent invoice history on this device.";
          setRecentInvoicesError(message);
          toast.message(`Invoice saved to the database, but its local reminder could not be updated: ${message}`);
        }
      }
      if (doc.type === "quotation" && isNew && autoNumber && number === autoNumber) {
        const rule = settings.numbering[doc.type];
        await saveSettings.mutateAsync({ ...settings, numbering: { ...settings.numbering, [doc.type]: { ...rule, next: rule.next + 1 } } });
      }
      if (userId && !TEMPLATE_ONLY_MODE) {
        try {
          clearDocumentDraft(userId, draftId);
          setLocalDraftSavedAt(null);
          setLocalDraftWriteError(null);
        } catch (clearError) {
          const clearMessage = clearError instanceof Error ? clearError.message : "The local draft could not be removed.";
          try {
            setLocalDraftSavedAt(writeDocumentDraft(userId, draftId, saved));
            toast.message(`Document saved, but its local recovery copy was retained: ${clearMessage}`);
          } catch (writeError) {
            const writeMessage = writeError instanceof Error ? writeError.message : "The local recovery copy could not be updated.";
            setLocalDraftWriteError(`${clearMessage} ${writeMessage}`);
            toast.message(`Document saved, but local draft cleanup failed: ${writeMessage}`);
          }
        }
      }
      skipLocalDraftWrite.current = true;
      setDoc(saved);
      return saved;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the document.");
      return null;
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  async function onSaveDraft() {
    const saved = await persist(doc.status === "issued" ? "issued" : "draft");
    if (!saved) return;
    toast.success("Document saved successfully.");
    if (isNew) navigate({ to: "/edit/$id", params: { id: saved.id }, replace: true });
  }

  async function onGenerate() {
    if (TEMPLATE_ONLY_MODE) { onDownload(); return; }
    const status = doc.type === "tax_invoice" ? doc.status : "issued";
    const saved = await persist(status);
    if (!saved) return;
    const statusLabel = saved.type === "tax_invoice" && saved.status === "issued" ? "finalized and saved" : "saved";
    toast.success(`${DOC_LABEL[saved.type]} ${saved.number} ${statusLabel}.`, {
      action: { label: "Download PDF", onClick: () => downloadDocumentPdf(saved, saved.pdf_settings ?? settings) },
    });
    if (isNew) navigate({ to: "/edit/$id", params: { id: saved.id }, replace: true });
  }

  async function onDownload() {
    if (doc.type === "tax_invoice" && !TEMPLATE_ONLY_MODE) {
      const saved = await persist(doc.status);
      if (!saved) return;
      try {
        await downloadDocumentPdf(saved, saved.pdf_settings ?? settings);
        if (isNew) navigate({ to: "/edit/$id", params: { id: saved.id }, replace: true });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not generate the invoice PDF.");
      }
      return;
    }
    if (bytes && !busy) downloadBytes(bytes, pdfFileName(doc));
    else downloadDocumentPdf(doc, settings).catch((e) => toast.error(String(e)));
  }

  function onReset() {
    skipLocalDraftWrite.current = true;
    if (userId && !TEMPLATE_ONLY_MODE) {
      try {
        clearDocumentDraft(userId, draftId);
        setLocalDraftReadError(null);
        setLocalDraftWriteError(null);
        setLocalDraftSavedAt(null);
      } catch (error) {
        const message = error instanceof Error ? error.message : "The local draft could not be cleared.";
        setLocalDraftReadError(message);
        toast.error(`The local draft was not cleared: ${message}`);
      }
    }
    if (isNew) {
      const fresh = blankDocument(doc.type, settings);
      setDoc({ ...fresh, id: doc.id, number: doc.number });
    } else setDoc(initial);
    toast.message("Form reset.");
  }

  function pickCustomer(id: string) {
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    setDoc((d) => ({
      ...d,
      customer_id: c.id,
      customer: { company_name: c.company_name, contact_person: c.contact_person, address: c.address, email: c.email, phone: c.phone, trn: c.trn },
    }));
  }

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" size="sm">
            <RotateCcw className="h-4 w-4" /> Reset Form
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset this form?</AlertDialogTitle>
            <AlertDialogDescription>
              {isNew ? "All fields will be cleared." : "Unsaved changes will be lost and the last saved version restored."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onReset}>Reset</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {!TEMPLATE_ONLY_MODE && <Button variant={doc.type === "quotation" ? "outline" : "brand"} size="sm" onClick={onSaveDraft} disabled={saving}>
        <Save className="h-4 w-4" /> {saving ? "Saving…" : doc.type === "quotation" ? "Save Draft" : doc.type === "tax_invoice" ? doc.invoice_test_mode ? "Save Test Invoice" : doc.status === "issued" ? "Save Finalized" : "Save Draft" : "Save"}
      </Button>}
      <Button variant="outline" size="sm" onClick={onGenerate} disabled={saving}>
        <FileCheck2 className="h-4 w-4" /> {doc.type === "tax_invoice" ? "Save & Generate PDF" : "Generate PDF"}
      </Button>
      <Button size="sm" onClick={() => { void onDownload(); }} disabled={saving}>
        <Download className="h-4 w-4" /> Download PDF
      </Button>
      {!TEMPLATE_ONLY_MODE && <EmailComposeDialog doc={doc} settings={settings} />}
    </div>
  );

  const form = (
    <div className="space-y-4">
      {/* Customer */}
      <Section
        title="Customer"
        action={
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 max-w-[220px] justify-between gap-2">
                <span className="truncate">{linkedCustomer ? linkedCustomer.company_name : "Select saved customer"}</span>
                <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[300px] p-0" align="end">
              <Command>
                <CommandInput placeholder="Search customers…" />
                <CommandList>
                  <CommandEmpty>No saved customers yet.</CommandEmpty>
                  <CommandGroup>
                    {customers.map((c) => (
                      <CommandItem key={c.id} value={`${c.company_name} ${c.contact_person}`} onSelect={() => pickCustomer(c.id)}>
                        <Check className={cn("h-4 w-4", c.id === doc.customer_id ? "opacity-100" : "opacity-0")} />
                        <span className="truncate">{c.company_name}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Customer company name *" htmlFor="c-name" className="sm:col-span-2">
            <Input id="c-name" value={doc.customer.company_name} onChange={(e) => { setCustomer("company_name", e.target.value); if (doc.customer_id) set("customer_id", null); }} placeholder="e.g. AG Engineering and Power Contracting L.L.C" />
          </Field>
          <Field label="Contact person" htmlFor="c-contact">
            <Input id="c-contact" value={doc.customer.contact_person} onChange={(e) => setCustomer("contact_person", e.target.value)} />
          </Field>
          <Field label="Phone number" htmlFor="c-phone">
            <Input id="c-phone" value={doc.customer.phone} onChange={(e) => setCustomer("phone", e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="c-email">
            <Input id="c-email" type="email" value={doc.customer.email} onChange={(e) => setCustomer("email", e.target.value)} />
          </Field>
          {doc.type !== "delivery_note" ? (
            <Field label={doc.type === "tax_invoice" ? "Customer TRN" : "TRN number (if applicable)"} htmlFor="c-trn">
              <Input id="c-trn" value={doc.customer.trn} onChange={(e) => setCustomer("trn", e.target.value)} />
            </Field>
          ) : (
            <div />
          )}
          <Field label="Customer address" htmlFor="c-addr" className="sm:col-span-2">
            <Textarea id="c-addr" rows={2} value={doc.customer.address} onChange={(e) => setCustomer("address", e.target.value)} />
          </Field>
        </div>
        <div className="mt-3 flex flex-col gap-2 border-t pt-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2">
            <Switch checked={doc.show_contact} onCheckedChange={(v) => set("show_contact", v)} />
            <span>{doc.type === "tax_invoice" ? "Print contact person & phone under the client name" : "Print contact person, address & phone under the name"}</span>
          </label>
          {!TEMPLATE_ONLY_MODE && !doc.customer_id && (
            <label className="flex items-center gap-2 text-muted-foreground">
              <Checkbox checked={saveToCustomers} onCheckedChange={(v) => setSaveToCustomers(v === true)} />
              <UserPlus className="h-3.5 w-3.5" /> Save to customer list
            </label>
          )}
        </div>
      </Section>

      {/* Document info */}
      <Section title={`${DOC_LABEL[doc.type]} details`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`${DOC_LABEL[doc.type]} number *`} htmlFor="d-num" hint={doc.cloud_saved && doc.type === "tax_invoice" ? "Permanently reserved after the first save." : isNew && autoNumber && doc.number === autoNumber ? "Server suggestion — the database confirms uniqueness when saved." : undefined}>
            <Input id="d-num" list={doc.type === "tax_invoice" && isNew && autoNumber ? "invoice-number-suggestions" : undefined} value={doc.number} disabled={doc.cloud_saved || (!isNew && doc.type !== "quotation")} onChange={(e) => setDoc(d => ({ ...d, number: e.target.value, automatic_number: false }))} className="font-mono" />
            {doc.type === "tax_invoice" && isNew && autoNumber && (
              <>
                <datalist id="invoice-number-suggestions"><option value={autoNumber} /></datalist>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">Next available: <code className="font-semibold text-foreground">{autoNumber}</code></span>
                  <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setDoc(d => ({ ...d, number: autoNumber, automatic_number: true }))}>Use suggestion</Button>
                </div>
              </>
            )}
            {!TEMPLATE_ONLY_MODE && isNew && doc.type !== "quotation" && <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><Checkbox checked={doc.automatic_number === true} onCheckedChange={v => set("automatic_number", v === true)} /> Automatic number on save</label>}
          </Field>
          <Field label={doc.type === "delivery_note" ? "Delivery date" : doc.type === "tax_invoice" ? "Invoice date" : "Quotation date"} htmlFor="d-date">
            <Input id="d-date" type="date" value={doc.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          {doc.type === "tax_invoice" && (
            <Field label="Invoice status" htmlFor="invoice-status" hint={doc.invoice_test_mode ? "Test invoices use random numbers and do not reserve or change real invoice serial numbers." : "Saving a draft or finalized invoice permanently reserves its number."}>
              <select id="invoice-status" value={doc.invoice_test_mode ? "test" : doc.status} onChange={(e) => setInvoiceStatus(e.target.value as "draft" | "issued" | "test")} className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <option value="draft">Draft</option>
                <option value="issued">Finalized</option>
                <option value="test">Test / Dummy</option>
              </select>
            </Field>
          )}
          {doc.type === "quotation" && (
            <Field label="Validity" htmlFor="d-valid" hint="Pick a date or type e.g. One Week">
              <div className="flex gap-2">
                <Input id="d-valid" value={doc.validity} onChange={(e) => set("validity", e.target.value)} />
                <Input
                  type="date"
                  aria-label="Valid until date"
                  className="w-[150px]"
                  onChange={(e) => {
                    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.target.value);
                    if (m) set("validity", `${m[3]}-${m[2]}-${m[1]}`);
                  }}
                />
              </div>
            </Field>
          )}
          {doc.type === "tax_invoice" ? (
            <div className="space-y-3 rounded-md border border-dashed p-3 sm:col-span-2">
              <p className="text-xs text-muted-foreground">Yellow reference bar under the client — you can rename both titles.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Left box title" htmlFor="d-po-label">
                  <Input id="d-po-label" value={doc.po_label ?? DEFAULT_PO_LABEL} onChange={(e) => set("po_label", e.target.value)} />
                </Field>
                <Field label="Left box value" htmlFor="d-ref">
                  <Input id="d-ref" value={doc.reference} onChange={(e) => set("reference", e.target.value)} placeholder="e.g. PO# PO6221-0010078" />
                </Field>
                <Field label="Right box title" htmlFor="d-project-label">
                  <Input id="d-project-label" value={doc.project_label ?? DEFAULT_PROJECT_LABEL} onChange={(e) => set("project_label", e.target.value)} />
                </Field>
                <Field label="Right box value" htmlFor="d-project">
                  <Input id="d-project" value={doc.project_id ?? ""} onChange={(e) => set("project_id", e.target.value)} placeholder="e.g. 727249" />
                </Field>
              </div>
            </div>
          ) : (
            <Field label={doc.type === "delivery_note" ? "PO No." : "RQ / Reference no. (optional)"} htmlFor="d-ref">
              <Input id="d-ref" value={doc.reference} onChange={(e) => set("reference", e.target.value)} />
            </Field>
          )}
          {doc.type !== "quotation" && (
            <Field label="Quotation ref." htmlFor="d-qref" hint={doc.type === "tax_invoice" ? "Printed under the date when filled" : undefined}>
              <Input id="d-qref" value={doc.quotation_ref} onChange={(e) => set("quotation_ref", e.target.value)} />
            </Field>
          )}
          {doc.type === "tax_invoice" && (
            <Field label="Due date (optional)" htmlFor="d-due">
              <Input id="d-due" type="date" value={doc.due_date} onChange={(e) => set("due_date", e.target.value)} />
            </Field>
          )}
          {doc.type === "delivery_note" && (
            <Field label="Delivery address (printed if filled)" htmlFor="d-daddr" className="sm:col-span-2">
              <Textarea id="d-daddr" rows={2} value={doc.delivery_address} onChange={(e) => set("delivery_address", e.target.value)} />
            </Field>
          )}
          {doc.type === "tax_invoice" && !TEMPLATE_ONLY_MODE && userId && recentInvoicesOwnerId === userId && (
            <div className="rounded-lg border bg-muted/30 p-3 sm:col-span-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recent invoice numbers on this device</h3>
              {recentInvoicesError ? (
                <p className="mt-2 text-xs text-destructive" role="alert">{recentInvoicesError}</p>
              ) : recentInvoices.length ? (
                <ol className="mt-2 grid gap-1 sm:grid-cols-2">
                  {recentInvoices.map((invoice) => (
                    <li key={invoice} className="min-w-0 text-xs">
                      <code className="truncate font-medium">{invoice}</code>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Your last 10 saved invoice numbers will appear here as a local reminder.</p>
              )}
            </div>
          )}
        </div>
      </Section>

      {/* Items */}
      <Section
        title="Products"
        action={
          <Button size="sm" variant="secondary" onClick={() => set("items", [...doc.items, blankItem()])}>
            <Plus className="h-4 w-4" /> Add Product
          </Button>
        }
      >
        <div className="space-y-3">
          {doc.items.map((it, idx) => (
            <div key={it.id} className="rounded-md border bg-surface p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">S/N {idx + 1}</span>
                <div className="flex items-center gap-0.5">
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Move up" disabled={idx === 0} onClick={() => moveItem(idx, -1)}>
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Move down" disabled={idx === doc.items.length - 1} onClick={() => moveItem(idx, 1)}>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-destructive hover:text-destructive"
                    onClick={() => set("items", doc.items.filter((x) => x.id !== it.id))}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove Product
                  </Button>
                </div>
              </div>
              <div className="grid gap-2">
                <Input aria-label="Description" placeholder="Description (printed in bold)" value={it.description} onChange={(e) => setItem(it.id, { description: e.target.value })} className="bg-card font-medium" />
                <Textarea aria-label="Specification" placeholder="Specification lines (optional) — brand, model, size…" rows={2} value={it.details} onChange={(e) => setItem(it.id, { details: e.target.value })} className="bg-card text-sm" />
                <div className={cn("grid gap-2", priced ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
                  <Field label="Quantity">
                    <NumberInput aria-label="Quantity" value={it.quantity} min={0} onChange={(n) => setItem(it.id, { quantity: n })} className="bg-card" />
                  </Field>
                  <Field label="Unit">
                    <Input aria-label="Unit" value={it.unit} onChange={(e) => setItem(it.id, { unit: e.target.value })} className="bg-card" list="unit-options" />
                  </Field>
                  {priced && (
                    <>
                      <Field label="Unit price (AED)">
                        <NumberInput aria-label="Unit price" value={it.unit_price} min={0} onChange={(n) => setItem(it.id, { unit_price: n })} className="bg-card" />
                      </Field>
                      <Field label="Amount (AED)">
                        <div className="tabular flex h-9 items-center justify-end rounded-md border bg-muted px-3 text-sm font-semibold">{formatMoney(lineAmount(it))}</div>
                      </Field>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
          {doc.items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No products yet. Click “Add Product”.</p>}
          <datalist id="unit-options">
            {["Nos.", "Pcs", "Set", "Box", "Pkt", "Roll", "Mtr", "Kg", "Ltr", "Pair", "Lot", "Job"].map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>
      </Section>

      {/* Totals */}
      {priced && (
        <Section title="Totals">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Discount (AED, optional)">
              <NumberInput value={doc.discount} min={0} onChange={(n) => set("discount", n)} />
            </Field>
            <Field label="VAT rate (%)">
              <div className="flex items-center gap-3">
                <NumberInput value={doc.vat_rate} min={0} onChange={(n) => set("vat_rate", n)} disabled={!doc.vat_enabled} />
                <label className="flex shrink-0 items-center gap-2 text-sm">
                  <Switch checked={doc.vat_enabled} onCheckedChange={(v) => set("vat_enabled", v)} /> VAT
                </label>
              </div>
            </Field>
          </div>
          <dl className="tabular mt-4 space-y-1.5 rounded-md bg-surface p-3 text-sm">
            <Row label="Subtotal" value={totals.subtotal} />
            {totals.discount > 0 && <Row label="Discount" value={-totals.discount} />}
            {totals.discount > 0 && <Row label="Amount before VAT" value={totals.taxable} />}
            {doc.vat_enabled && <Row label={`VAT (${doc.vat_rate}%)`} value={totals.vat} />}
            <div className="flex justify-between border-t pt-2 text-base font-semibold text-primary">
              <dt>Grand Total (AED)</dt>
              <dd>{formatMoney(totals.total)}</dd>
            </div>
          </dl>
        </Section>
      )}

      {/* Bottom section */}
      <Section title={doc.type === "quotation" ? "Notes & terms" : doc.type === "tax_invoice" ? "Payment & notes" : "Signatures & notes"}>
        <div className="grid gap-3">
          {doc.type === "quotation" && (
            <Field label="Terms & conditions (one per line, numbered automatically)" htmlFor="d-terms">
              <Textarea id="d-terms" rows={7} value={doc.terms} onChange={(e) => set("terms", e.target.value)} className="text-sm" />
            </Field>
          )}
          {doc.type === "tax_invoice" && (
            <Field label="Payment terms (printed under bank details)" htmlFor="d-pay">
              <Textarea id="d-pay" rows={2} value={doc.payment_terms} onChange={(e) => set("payment_terms", e.target.value)} />
            </Field>
          )}
          {doc.type === "delivery_note" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Received by (optional — or leave for handwriting)" htmlFor="d-recv">
                <Input id="d-recv" value={doc.received_by} onChange={(e) => set("received_by", e.target.value)} />
              </Field>
              <Field label="Delivered by (optional — driver / staff name)" htmlFor="d-deliv">
                <Input id="d-deliv" value={doc.delivered_by} onChange={(e) => set("delivered_by", e.target.value)} />
              </Field>
              <p className="text-xs text-muted-foreground sm:col-span-2">The customer signature, date and company stamp lines are printed blank for signing, exactly as on your template. Your signature and stamp are printed automatically.</p>
            </div>
          )}
          <Field label="Notes (optional, printed at the bottom)" htmlFor="d-notes">
            <Textarea id="d-notes" rows={2} value={doc.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>
      </Section>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-6">
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {isNew ? `New ${DOC_LABEL[doc.type]}` : `${DOC_LABEL[doc.type]} ${doc.number}`}
            </h1>
            {!isNew && <StatusBadge status={doc.status} issuedLabel={doc.type === "tax_invoice" ? "Finalized" : "Issued"} />}
          </div>
          <p className="text-sm text-muted-foreground">Fill in the form — the preview updates as you type.</p>
          {!TEMPLATE_ONLY_MODE && (
            <p
              className={`mt-1 text-xs ${
                localDraftReadError || localDraftWriteError
                  ? "text-destructive"
                  : "text-muted-foreground"
              }`}
              role={localDraftReadError || localDraftWriteError ? "status" : undefined}
              aria-live="polite"
            >
              {localDraftReadError
                ? `Local draft recovery is paused: ${localDraftReadError} Reset the form to clear it.`
                : localDraftWriteError
                  ? `Automatic local saving is unavailable: ${localDraftWriteError}`
                  : localDraftSavedAt
                    ? `${localDraft.restored ? "Recovered draft · " : ""}Saved on this device at ${new Date(localDraftSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
                    : "Edits are saved automatically on this device."}
            </p>
          )}
        </div>
        {actions}
      </div>

      {TEMPLATE_ONLY_MODE && (
        <div className="mb-4 rounded-xl border border-brand/40 bg-brand/10 px-4 py-3 text-sm shadow-card" role="status">
          <span className="font-semibold text-brand-foreground">Template-only mode:</span>{" "}
          <span className="text-muted-foreground">No sign-in is required. Download is available, but changes are not saved and email sending is unavailable.</span>
        </div>
      )}

      <div className="animate-fade-up mb-4 flex flex-col gap-2 rounded-xl border bg-card px-4 py-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm">
          <span className="bg-brand-gradient h-4 w-1 rounded-full" aria-hidden />
          <span className="font-semibold text-primary">Fill this {DOC_LABEL[doc.type]}</span>
          <span className="hidden text-muted-foreground md:inline">— type it in, or fill it from:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <JsonImportDialog doc={doc} onImport={importDoc} />
          {!TEMPLATE_ONLY_MODE && <PoImageImportDialog doc={doc} settings={settings} onImport={importDoc} />}
          <PoHistoryDialog doc={doc} onImport={importDoc} />
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "form" | "preview")} className="mb-3 lg:hidden">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="form"><PencilLine className="h-4 w-4" /> Form</TabsTrigger>
          <TabsTrigger value="preview"><Eye className="h-4 w-4" /> Preview</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className={cn(tab === "form" ? "block" : "hidden", "lg:block")}>{form}</div>
        <div className={cn(tab === "preview" ? "block" : "hidden", "lg:block")}>
          <div className="lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:overflow-auto lg:rounded-lg">
            <div className="rounded-xl border bg-muted/60 p-3 shadow-card sm:p-5">
              <PdfPreview bytes={bytes} busy={busy} error={error} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <dt>{label}</dt>
      <dd className="text-foreground">{value < 0 ? `- ${formatMoney(-value)}` : formatMoney(value)}</dd>
    </div>
  );
}
