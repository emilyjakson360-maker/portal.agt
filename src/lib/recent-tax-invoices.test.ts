import { describe, expect, it } from "vitest";
import { MAX_RECENT_TAX_INVOICES, filterRecentTaxInvoices, readRecentTaxInvoices, rememberRecentTaxInvoice } from "./recent-tax-invoices";
import type { DocumentRecord } from "./types";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe("recent tax invoices", () => {
  it("keeps only the latest ten per signed-in user and refreshes edited entries", () => {
    const storage = memoryStorage();
    for (let i = 1; i <= 11; i++) {
      rememberRecentTaxInvoice("user-a", `INV-AGT-${String(i).padStart(5, "0")}-01-27`, storage);
    }

    const history = readRecentTaxInvoices("user-a", storage);
    expect(history).toHaveLength(MAX_RECENT_TAX_INVOICES);
    expect(history[0]).toBe("INV-AGT-00011-01-27");
    expect(history.at(-1)).toBe("INV-AGT-00002-01-27");
    expect(readRecentTaxInvoices("user-b", storage)).toEqual([]);
    expect(rememberRecentTaxInvoice("user-a", history[0]!, storage)).toHaveLength(10);
    expect(readRecentTaxInvoices("user-a", storage)[0]).toBe(history[0]);
  });

  it("surfaces corrupted browser history rather than silently discarding it", () => {
    const storage = memoryStorage();
    storage.setItem("ain_recent_tax_invoices:user-a", "{invalid");
    expect(() => readRecentTaxInvoices("user-a", storage)).toThrow("Recent invoice history on this device is invalid.");
  });

  it("filters only tax invoices and includes customer, PO and item text", () => {
    const base = {
      id: "invoice-1",
      type: "tax_invoice",
      number: "INV-00001",
      status: "issued",
      customer_id: null,
      customer: { company_name: "Acme Trading", contact_person: "", address: "", email: "", phone: "", trn: "" },
      show_contact: false,
      date: "2026-12-30",
      validity: "",
      reference: "PO-6221",
      quotation_ref: "",
      po_label: "PO No.",
      project_label: "Project",
      project_id: "",
      due_date: "",
      payment_terms: "",
      delivery_address: "",
      received_by: "",
      delivered_by: "",
      items: [{ id: "item-1", description: "Cable Tray", details: "Galvanized", quantity: 4, unit: "pcs", unit_price: 125 }],
      discount: 0,
      vat_enabled: true,
      vat_rate: 5,
      notes: "",
      terms: "",
      totals: { subtotal: 500, discount: 0, taxable: 500, vat: 25, total: 525 },
      source_id: null,
      created_at: "2026-12-30T00:00:00.000Z",
      updated_at: "2026-12-30T00:00:00.000Z",
    } satisfies DocumentRecord;
    const quotation = { ...base, id: "quotation-1", type: "quotation" as const };

    expect(filterRecentTaxInvoices([quotation, base], { search: "acme" })).toEqual([base]);
    expect(filterRecentTaxInvoices([base], { search: "po-6221" })).toEqual([base]);
    expect(filterRecentTaxInvoices([base], { search: "galvanized" })).toEqual([base]);
  });
});
