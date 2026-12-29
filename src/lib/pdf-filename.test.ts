import { describe, expect, it } from "vitest";
import { blankDocument, DEFAULT_SETTINGS } from "./defaults";
import { pdfFileName } from "./pdf";

describe("PDF filenames", () => {
  it("uses the document number and entered reference for quotations", () => {
    const doc = blankDocument("quotation", DEFAULT_SETTINGS);
    doc.number = "QT-2026-084";
    doc.reference = "RQ-5521";

    expect(pdfFileName(doc)).toBe("QT-2026-084 - RQ-5521.pdf");
  });

  it.each([
    ["delivery_note", "DN-2026-084", "PO-5521"],
    ["tax_invoice", "INV-2026-084", "PO-5521"],
  ] as const)("uses the document and PO numbers for %s", (type, number, poNumber) => {
    const doc = blankDocument(type, DEFAULT_SETTINGS);
    doc.number = number;
    doc.reference = poNumber;

    expect(pdfFileName(doc)).toBe(`${number} - ${poNumber}.pdf`);
  });

  it("omits a blank reference and sanitizes filename separators", () => {
    const doc = blankDocument("quotation", DEFAULT_SETTINGS);
    doc.number = "QT/2026/084";

    expect(pdfFileName(doc)).toBe("QT-2026-084.pdf");
  });
});
