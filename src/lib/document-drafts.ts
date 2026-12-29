import type { CustomerInfo, DocumentRecord, DocType, LineItem, Settings } from "./types";

const DRAFT_PREFIX = "ain-document-draft:v1";

export interface SavedDocumentDraft {
  document: DocumentRecord;
  savedAt: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasStrings(value: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === "string");
}

function isCustomer(value: unknown): value is CustomerInfo {
  return (
    isObject(value) &&
    hasStrings(value, ["company_name", "contact_person", "address", "email", "phone", "trn"])
  );
}

function isLineItem(value: unknown): value is LineItem {
  return (
    isObject(value) &&
    hasStrings(value, ["id", "description", "details", "unit"]) &&
    typeof value["quantity"] === "number" &&
    Number.isFinite(value["quantity"]) &&
    typeof value["unit_price"] === "number" &&
    Number.isFinite(value["unit_price"])
  );
}

function isSettings(value: unknown): value is Settings {
  if (
    !isObject(value) ||
    !hasStrings(value, [
      "default_validity",
      "quotation_terms",
      "payment_terms",
      "bank_account_name",
      "bank_name",
      "iban",
      "currency",
      "our_trn",
      "supplier_name",
      "supplier_address",
    ])
  ) {
    return false;
  }
  const numbering = value["numbering"];
  if (!isObject(numbering)) return false;
  for (const type of ["quotation", "delivery_note", "tax_invoice"] as const) {
    const rule = numbering[type];
    if (
      !isObject(rule) ||
      typeof rule["format"] !== "string" ||
      typeof rule["next"] !== "number" ||
      typeof rule["pad"] !== "number"
    ) {
      return false;
    }
  }
  return typeof value["vat_rate"] === "number" && Number.isFinite(value["vat_rate"]);
}

function isDocument(value: unknown): value is DocumentRecord {
  if (!isObject(value)) return false;
  const totals = value["totals"];
  if (
    !hasStrings(value, [
      "id",
      "number",
      "date",
      "validity",
      "reference",
      "quotation_ref",
      "po_label",
      "project_label",
      "project_id",
      "due_date",
      "payment_terms",
      "delivery_address",
      "received_by",
      "delivered_by",
      "notes",
      "terms",
      "created_at",
      "updated_at",
    ]) ||
    !["quotation", "delivery_note", "tax_invoice"].includes(String(value["type"])) ||
    !["draft", "issued"].includes(String(value["status"])) ||
    !isCustomer(value["customer"]) ||
    typeof value["show_contact"] !== "boolean" ||
    !Array.isArray(value["items"]) ||
    !value["items"].every(isLineItem) ||
    typeof value["discount"] !== "number" ||
    !Number.isFinite(value["discount"]) ||
    typeof value["vat_enabled"] !== "boolean" ||
    typeof value["vat_rate"] !== "number" ||
    !Number.isFinite(value["vat_rate"]) ||
    !isObject(totals) ||
    !["subtotal", "discount", "taxable", "vat", "total"].every(
      (key) => typeof totals[key] === "number" && Number.isFinite(totals[key]),
    )
  ) {
    return false;
  }

  if (value["customer_id"] !== null && typeof value["customer_id"] !== "string") return false;
  if (value["source_id"] !== null && typeof value["source_id"] !== "string") return false;
  if (value["pdf_settings"] !== undefined && !isSettings(value["pdf_settings"])) return false;
  if (
    value["pdf_template"] !== undefined &&
    !["corporate", "minimalist"].includes(String(value["pdf_template"]))
  )
    return false;
  if (value["cloud_saved"] !== undefined && typeof value["cloud_saved"] !== "boolean") return false;
  if (value["automatic_number"] !== undefined && typeof value["automatic_number"] !== "boolean")
    return false;
  if (
    value["po_record_id"] !== undefined &&
    value["po_record_id"] !== null &&
    typeof value["po_record_id"] !== "string"
  )
    return false;
  return true;
}

function draftStorage(storage?: Storage): Storage {
  const availableStorage = storage ?? globalThis.localStorage;
  if (!availableStorage) throw new Error("Local storage is unavailable in this browser.");
  return availableStorage;
}

export function documentDraftKey(ownerId: string, draftId: string): string {
  return `${DRAFT_PREFIX}:${encodeURIComponent(ownerId)}:${encodeURIComponent(draftId)}`;
}

export function readDocumentDraft(
  ownerId: string,
  draftId: string,
  expectedType: DocType,
  expectedId?: string,
  storage?: Storage,
): SavedDocumentDraft | null {
  const raw = draftStorage(storage).getItem(documentDraftKey(ownerId, draftId));
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("The automatic local draft is unreadable. It has been left unchanged.");
  }
  if (
    !isObject(value) ||
    value["version"] !== 1 ||
    typeof value["savedAt"] !== "string" ||
    !Number.isFinite(Date.parse(value["savedAt"])) ||
    !isDocument(value["document"]) ||
    value["document"].type !== expectedType ||
    (expectedId !== undefined && value["document"].id !== expectedId)
  ) {
    throw new Error(
      "The automatic local draft does not match this document and has been left unchanged.",
    );
  }

  return { document: value["document"], savedAt: value["savedAt"] };
}

export function writeDocumentDraft(
  ownerId: string,
  draftId: string,
  document: DocumentRecord,
  storage?: Storage,
): string {
  if (!isDocument(document)) throw new Error("This document cannot be saved as a local draft.");
  const savedAt = new Date().toISOString();
  draftStorage(storage).setItem(
    documentDraftKey(ownerId, draftId),
    JSON.stringify({ version: 1, savedAt, document }),
  );
  return savedAt;
}

export function clearDocumentDraft(ownerId: string, draftId: string, storage?: Storage): void {
  draftStorage(storage).removeItem(documentDraftKey(ownerId, draftId));
}
