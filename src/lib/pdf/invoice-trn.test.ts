import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { generateDocumentPdf } from "./generate";
import { blankDocument, DEFAULT_SETTINGS } from "../defaults";
import type { DocumentRecord, Settings } from "../types";

function localAsset(...parts: string[]) {
  return new Uint8Array(readFileSync(resolve(process.cwd(), ...parts)));
}

const pdfAssets = {
  template: localAsset("public", "ain-templates.pdf"),
  regular: localAsset("public", "LiberationSans-Regular.ttf"),
  bold: localAsset("public", "LiberationSans-Bold.ttf"),
  enterpriseRegular: localAsset(
    "node_modules",
    "@fontsource",
    "ibm-plex-sans",
    "files",
    "ibm-plex-sans-latin-400-normal.woff2",
  ),
  enterpriseBold: localAsset(
    "node_modules",
    "@fontsource",
    "ibm-plex-sans",
    "files",
    "ibm-plex-sans-latin-700-normal.woff2",
  ),
};

async function build(doc: DocumentRecord, settings: Settings) {
  return generateDocumentPdf(doc, settings, pdfAssets);
}

async function pdfPages(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: bytes.slice() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return pages;
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  return (await pdfPages(bytes)).join("\n");
}

const OUR_TRN = "105587507200003";
const settings: Settings = { ...DEFAULT_SETTINGS, our_trn: OUR_TRN };

function doc(type: DocumentRecord["type"]): DocumentRecord {
  const base = blankDocument(type, settings);
  return {
    ...base,
    number: "INV-AGT-00006-2026",
    date: "2026-11-16",
    reference: "PO6221-0010078",
    project_id: "727249",
    due_date: "2026-11-30",
    payment_terms: "Bank transfer within 7 days",
    customer: { ...base.customer, company_name: "AG ENGINEERING AND POWER CONTRACTING L.L.C.", trn: "100512657600003" },
    items: [{ id: "i1", description: "Supply of electrical materials", details: "", quantity: 2, unit: "Nos.", unit_price: 1500 }],
  };
}

describe.each(["corporate", "minimalist"] as const)("%s document PDFs", (template) => {
  const buildTemplate = (sample: DocumentRecord, company: Settings) => build({ ...sample, pdf_template: template }, company);
  it.each(["quotation", "delivery_note", "tax_invoice"] as const)("identifies and numbers a single-page %s in its footer", async (type) => {
    const sample = doc(type);
    const text = await pdfText(await buildTemplate(sample, settings));
    expect(text).toMatch(new RegExp(`\\|\\s+${sample.number}`));
    expect(text).toMatch(/page 1 of 1/i);
  });

  it.skipIf(template !== "minimalist")("uses the 2027 enterprise header and footer while preserving document details", async () => {
    const sample = doc("quotation");
    const text = await pdfText(await buildTemplate(sample, settings));
    expect(text).toContain("2027 BUSINESS SERIES");
    expect(text).toContain("AIN GENERAL TRADING LLC");
    expect(text).toContain("www.aingeneraltrading.com");
    expect(text).toContain(sample.number);
    expect(text).toContain(sample.customer.company_name);
    expect(text).toContain("Supply of electrical materials");
  });

  it("prints the confirmed company TRN alongside supplier details", async () => {
    const text = await pdfText(await buildTemplate(doc("tax_invoice"), settings));
    expect(text).toMatch(/TRN\s*:\s*105587507200003/);
    expect(text.toLowerCase()).toContain("supplier");
    // The client's TRN is still printed.
    expect(text).toMatch(/TRN\s*:\s*100512657600003/);
  });

  it.each(["quotation", "delivery_note", "tax_invoice"] as const)("shows only the small document title on continuation pages of a multi-page %s", async (type) => {
    const long = doc(type);
    long.items = Array.from({ length: 30 }, (_, i) => ({ id: `i${i}`, description: `Item ${i + 1}`, details: "", quantity: 1, unit: "Nos.", unit_price: 10 }));
    const bytes = await buildTemplate(long, settings);
    const pages = await pdfPages(bytes);
    expect(pages.join("\n")).toContain("Page 2 of");
    const first = pages[0] ?? "";
    const second = pages[1] ?? "";
    expect(second).toMatch(new RegExp(`\\|\\s+${long.number}`));
    expect(second).toMatch(/Page 2 of [3-9]/i);
    expect(first).toContain(long.number);
    expect(first).toContain("AG ENGINEERING AND POWER");
    expect(first).toContain("Description / Specification");
    if (type === "tax_invoice") {
      expect(first).toContain("TAX INVOICE");
      expect(first).toContain("Supplier:");
      expect(first).toContain(OUR_TRN);
    }
    const title = type === "quotation" ? "QUOTATION" : type === "delivery_note" ? "DELIVERY NOTE" : "TAX INVOICE";
    expect(second).toContain(title);
    expect(pages[2] ?? "").toContain(title);
    expect(second).not.toContain("Supplier:");
    expect(second).not.toContain(OUR_TRN);
    expect(second).not.toContain("Invoice No.");
    expect(second).not.toContain("Delivery Note No.");
    expect(second).not.toContain("Quotation No.");
    expect(second).not.toContain("Description / Specification");
    expect(second).not.toContain("AG ENGINEERING AND POWER");
    expect(second).toMatch(/Item \d+/);
  });
});
