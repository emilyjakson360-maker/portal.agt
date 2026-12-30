import type { DocumentRecord } from "./types";

export const MAX_RECENT_TAX_INVOICES = 10;

type StorageAdapter = Pick<Storage, "getItem" | "setItem">;

function storageKey(userId: string): string {
  if (!userId) throw new Error("A signed-in user is required for recent invoice history.");
  return `ain_recent_tax_invoices:${userId}`;
}

export function readRecentTaxInvoices(userId: string, storage: StorageAdapter = localStorage): string[] {
  const raw = storage.getItem(storageKey(userId));
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Recent invoice history on this device is invalid.");
  }
  if (!Array.isArray(parsed) || !parsed.every((value) => typeof value === "string" && value.length > 0 && value.length <= 100)) {
    throw new Error("Recent invoice history on this device has an unexpected format.");
  }
  return parsed.slice(0, MAX_RECENT_TAX_INVOICES);
}

export function rememberRecentTaxInvoice(
  userId: string,
  invoiceNumber: string,
  storage: StorageAdapter = localStorage,
): string[] {
  const number = invoiceNumber.trim().toUpperCase();
  if (!number || number.length > 100) throw new Error("A valid invoice number is required for recent invoice history.");
  const recent = readRecentTaxInvoices(userId, storage);
  const updated = [number, ...recent.filter((item) => item !== number)].slice(0, MAX_RECENT_TAX_INVOICES);
  storage.setItem(storageKey(userId), JSON.stringify(updated));
  return updated;
}

export function filterRecentTaxInvoices(
  documents: DocumentRecord[],
  options: {
    search?: string;
    from?: string;
    to?: string;
    order?: "newest" | "oldest";
  } = {},
): DocumentRecord[] {
  const search = (options.search ?? "").trim().toLowerCase();
  const order = options.order ?? "newest";
  return documents
    .filter((document) => {
      if (document.type !== "tax_invoice") return false;
      if (options.from && document.date < options.from) return false;
      if (options.to && document.date > options.to) return false;
      if (!search) return true;
      const poNumber = document.reference?.trim() ?? "";
      const itemText = document.items.map((item) => `${item.description} ${item.details}`).join(" ");
      return [
        document.number,
        document.customer.company_name,
        document.customer.contact_person,
        poNumber,
        document.project_id,
        document.quotation_ref,
        itemText,
      ].some((value) => value.toLowerCase().includes(search));
    })
    .sort((a, b) => {
      const dateOrder = a.date.localeCompare(b.date);
      if (dateOrder !== 0) return order === "oldest" ? dateOrder : -dateOrder;
      const numberOrder = a.number.localeCompare(b.number);
      return order === "oldest" ? numberOrder : -numberOrder;
    });
}
