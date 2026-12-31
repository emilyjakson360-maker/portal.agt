import type { CustomerInfo, DocType, DocumentRecord, Settings } from "./types";
import { computeTotals, todayISO } from "./calc";
import { formatDocNumber, formatTaxInvoiceNumber } from "./numbering";

// Company defaults use the original AIN templates and confirmed company details.
export const DEFAULT_SETTINGS: Settings = {
  numbering: {
    quotation: { format: "QT-{SEQ}", next: 1, pad: 4 },
    delivery_note: { format: "DN-{SEQ}", next: 1, pad: 4 },
    tax_invoice: { format: "INV-{SEQ}", next: 1, pad: 4 },
  },
  vat_rate: 5,
  default_validity: "One Week",
  quotation_terms: [
    "Payment: Cash / CDC / Bank Transfer.",
    "This quotation is valid for one week.",
    "LPO (Local Purchase Order) must be released.",
    "Delivery: Ex-Stock, Ex-Warehouse, Dubai. Availability subject to prior sale.",
    "VAT 5% applicable as per UAE regulations.",
    "Goods once supplied cannot be returned.",
    "Any changes must be in writing.",
  ].join("\n"),
  payment_terms: "Payment: Cash / CDC / Bank Transfer. Goods once supplied cannot be returned.",
  bank_account_name: "AIN GENERAL TRADING LLC",
  bank_name: "MASHREQ",
  iban: "AE850330000019102284382",
  currency: "AED",
  our_trn: "105587507200003",
  supplier_name: "AIN GENERAL TRADING LLC",
  supplier_address: "Sharjah Media City, Sharjah - UAE",
  company_logo_data: null,
  company_signature_data: null,
  company_stamp_data: null,
  trade_license_pdf_data: "/company-trade-license.pdf",
  vat_certificate_pdf_data: "/company-vat-certificate.pdf",
};

export const DEFAULT_PO_LABEL = "Purchase Order Reference";
export const DEFAULT_PROJECT_LABEL = "Project ID";

export const EMPTY_CUSTOMER: CustomerInfo = {
  company_name: "",
  contact_person: "",
  address: "",
  email: "",
  phone: "",
  trn: "",
};

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function blankItem() {
  return { id: newId(), description: "", details: "", quantity: 1, unit: "Nos.", unit_price: 0 };
}

export function nextNumber(settings: Settings, type: DocType, date = new Date()): string {
  const rule = settings.numbering[type];
  const sequence = Number.isFinite(rule.next) ? Math.max(1, Math.floor(rule.next)) : 1;
  if (type === "tax_invoice") return formatTaxInvoiceNumber(sequence, date);
  if (type === "delivery_note") {
    return `DN-AGT-${String(Math.max(10, sequence + 9)).padStart(5, "0")}`;
  }
  return formatDocNumber(rule.format, sequence, rule.pad, date);
}

export function settingsForNextDocument(
  settings: Settings,
  type: DocType,
  documents: DocumentRecord[],
  date = new Date(),
): Settings {
  const rule = settings.numbering[type];
  const usedNumbers = new Set(
    documents
      .filter((document) => document.type === type && !document.invoice_test_mode)
      .map((document) => document.number.trim().toLowerCase()),
  );
  let next = Number.isFinite(rule.next) ? Math.max(1, Math.floor(rule.next)) : 1;

  while (true) {
    const candidateSettings: Settings = {
      ...settings,
      numbering: {
        ...settings.numbering,
        [type]: { ...rule, next },
      },
    };
    if (!usedNumbers.has(nextNumber(candidateSettings, type, date).toLowerCase())) {
      return candidateSettings;
    }
    next += 1;
  }
}

export function blankDocument(type: DocType, settings: Settings): DocumentRecord {
  const now = new Date().toISOString();
  const items = [blankItem()];
  const vatEnabled = type !== "delivery_note";
  return {
    id: newId(),
    type,
    automatic_number: type !== "quotation",
    number: nextNumber(settings, type),
    status: "draft",
    customer_id: null,
    customer: { ...EMPTY_CUSTOMER },
    show_contact: false,
    date: todayISO(),
    validity: settings.default_validity,
    reference: "",
    quotation_ref: "",
    po_label: DEFAULT_PO_LABEL,
    project_label: DEFAULT_PROJECT_LABEL,
    project_id: "",
    due_date: "",
    payment_terms: settings.payment_terms,
    delivery_address: "",
    received_by: "",
    delivered_by: "",
    items,
    discount: 0,
    vat_enabled: vatEnabled,
    vat_rate: settings.vat_rate,
    notes: "",
    terms: settings.quotation_terms,
    totals: computeTotals(items, 0, vatEnabled, settings.vat_rate),
    source_id: null,
    po_record_id: null,
    created_at: now,
    updated_at: now,
  };
}
