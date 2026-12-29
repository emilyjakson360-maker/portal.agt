import { describe, expect, it } from "vitest";
import { parseStatementCsv, statementTemplateCsv, statementTotals } from "./statement-of-account";

describe("Statement of Account", () => {
  it("parses the downloaded CSV template and calculates the due amount", () => {
    const entries = parseStatementCsv(statementTemplateCsv());
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      invoice_number: "INV-AGT-00001-26",
      po_number: "PO6311-0030828",
      invoice_amount: 12442.5,
    });
    const totals = statementTotals({
      customer_name: "Test Customer",
      customer_address: "",
      customer_trn: "",
      date: "2026-12-29",
      due_date: "",
      opening_balance: 500,
      entries,
      notes: "",
    });
    expect(totals).toEqual({ debit: 23362.5, credit: 0, totalDue: 23362.5 });
  });

  it("rejects invalid CSV dates", () => {
    expect(() =>
      parseStatementCsv("invoice_number,po_number,invoice_amount\n,PO-1,100"),
    ).toThrow("invoice number");
  });
});
