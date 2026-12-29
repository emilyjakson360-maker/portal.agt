import { describe, expect, it } from "vitest";
import { MAX_RECENT_TAX_INVOICES, readRecentTaxInvoices, rememberRecentTaxInvoice } from "./recent-tax-invoices";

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
});
