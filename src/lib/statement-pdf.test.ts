import { describe, expect, it } from "vitest";
import type { StatementEntry } from "./statement-of-account";
import { paginateStatementEntries } from "./statement-pdf";

function entries(count: number): StatementEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `entry-${index + 1}`,
    date: "",
    invoice_number: `INV-${index + 1}`,
    po_number: "",
    invoice_amount: 0,
    description: "",
    debit: 0,
    credit: 0,
  }));
}

describe("Statement of Account PDF rows", () => {
  it("keeps an empty statement to one page with no placeholder rows", () => {
    expect(paginateStatementEntries([])).toEqual([[]]);
  });

  it("paginates all entries without dropping rows beyond the first page", () => {
    const statementEntries = entries(15);
    const pages = paginateStatementEntries(statementEntries);

    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveLength(14);
    expect(pages[1]).toEqual([statementEntries[14]]);
    expect(pages.flat()).toEqual(statementEntries);
  });
});
