import { PDFDocument, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { loadPdfAssets } from "./pdf/assets";
import type { Settings } from "./types";
import type { StatementEntry, StatementState } from "./statement-of-account";
import { statementTotals } from "./statement-of-account";
import { amountInWords, formatDate, formatMoney } from "./calc";

const W = 594.96;
const H = 841.92;
const navy = rgb(0.07, 0.16, 0.28);
const gold = rgb(0.91, 0.68, 0.22);
const tableRowsPerPage = 14;
const footerTop = 701;

export function paginateStatementEntries(entries: StatementEntry[]): StatementEntry[][] {
  if (!entries.length) return [[]];
  const pages: StatementEntry[][] = [];
  for (let index = 0; index < entries.length; index += tableRowsPerPage) {
    pages.push(entries.slice(index, index + tableRowsPerPage));
  }
  return pages;
}

function text(
  page: PDFPage,
  value: unknown,
  x: number,
  top: number,
  font: PDFFont,
  size: number,
  color = rgb(0.05, 0.05, 0.05),
) {
  const safeValue = typeof value === "string" ? value : value == null ? "" : String(value);
  if (!safeValue) return;
  page.drawText(safeValue, { x, y: H - top, font, size, color });
}

function fitText(
  page: PDFPage,
  value: unknown,
  x: number,
  top: number,
  font: PDFFont,
  size: number,
  maxWidth: number,
) {
  const safeValue = typeof value === "string" ? value : value == null ? "" : String(value);
  if (!safeValue) return;
  let finalSize = size;
  while (finalSize > 6 && font.widthOfTextAtSize(safeValue, finalSize) > maxWidth)
    finalSize -= 0.25;
  text(page, safeValue, x, top, font, finalSize);
}

function rect(
  page: PDFPage,
  x: number,
  top: number,
  width: number,
  height: number,
  color: ReturnType<typeof rgb>,
) {
  page.drawRectangle({ x, y: H - top - height, width, height, color });
}

function frame(page: PDFPage, x: number, top: number, width: number, height: number) {
  page.drawRectangle({
    x,
    y: H - top - height,
    width,
    height,
    borderColor: rgb(0.25, 0.25, 0.25),
    borderWidth: 0.7,
    color: rgb(1, 1, 1),
    opacity: 0,
  });
}

function drawImageFit(
  page: PDFPage,
  image: PDFImage,
  x: number,
  top: number,
  maxWidth: number,
  maxHeight: number,
) {
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: x + (maxWidth - width) / 2,
    y: H - top - height,
    width,
    height,
  });
}

export async function buildStatementPdf(
  state: StatementState,
  settings: Settings,
): Promise<Uint8Array> {
  const assets = await loadPdfAssets();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(assets.regular, { subset: true });
  const bold = await pdf.embedFont(assets.bold, { subset: true });
  const template = await PDFDocument.load(assets.template);
  const letterhead = await pdf.embedPage(template.getPage(1));
  const fallbackSignature = await pdf.embedPage(template.getPage(2), {
    left: 180,
    bottom: 0,
    right: W,
    top: 120,
  });
  const signatureImage = settings.company_signature_data
    ? /^data:image\/png;base64,/i.test(settings.company_signature_data)
      ? await pdf.embedPng(
          Uint8Array.from(atob(settings.company_signature_data.split(",")[1] ?? ""), (character) =>
            character.charCodeAt(0),
          ),
        )
      : /^data:image\/(?:jpeg|jpg);base64,/i.test(settings.company_signature_data)
        ? await pdf.embedJpg(
            Uint8Array.from(
              atob(settings.company_signature_data.split(",")[1] ?? ""),
              (character) => character.charCodeAt(0),
            ),
          )
        : null
    : null;
  const stampImage = settings.company_stamp_data
    ? /^data:image\/png;base64,/i.test(settings.company_stamp_data)
      ? await pdf.embedPng(
          Uint8Array.from(atob(settings.company_stamp_data.split(",")[1] ?? ""), (character) =>
            character.charCodeAt(0),
          ),
        )
      : /^data:image\/(?:jpeg|jpg);base64,/i.test(settings.company_stamp_data)
        ? await pdf.embedJpg(
            Uint8Array.from(atob(settings.company_stamp_data.split(",")[1] ?? ""), (character) =>
              character.charCodeAt(0),
            ),
          )
        : null
    : null;
  const totals = statementTotals(state);
  const entryPages = paginateStatementEntries(state.entries);
  entryPages.forEach((entries, pageIndex) => {
    const page = pdf.addPage([W, H]);
    const isLastPage = pageIndex === entryPages.length - 1;
    page.drawPage(letterhead, { x: 0, y: 0, width: W, height: H });

    page.drawRectangle({ x: 100, y: H - 194, width: 395, height: 36, color: gold });
    const title = pageIndex === 0 ? "STATEMENT OF ACCOUNT" : "STATEMENT OF ACCOUNT (CONTINUED)";
    const titleSize = Math.min(20, (20 * 395) / bold.widthOfTextAtSize(title, 20));
    page.drawText(title, {
      x: (W - bold.widthOfTextAtSize(title, titleSize)) / 2,
      y: H - 180,
      font: bold,
      size: titleSize,
    });

    const dateBoxX = 405;
    frame(page, dateBoxX, 208, 169, 58);
    rect(page, dateBoxX, 208, 169, 18, gold);
    text(page, "STATEMENT DETAILS", dateBoxX + 12, 222, bold, 7.5, navy);
    text(page, "Date", dateBoxX + 8, 238, bold, 7.5);
    text(page, formatDate(state.date), dateBoxX + 58, 238, regular, 7.5);
    text(page, "Currency", dateBoxX + 8, 254, bold, 7.5);
    text(page, "AED", dateBoxX + 58, 254, regular, 7.5);

    text(page, "Supplier:", 20, 208, bold, 8, navy);
    fitText(page, settings.supplier_name || "AIN GENERAL TRADING LLC", 20, 228, bold, 12, 260);
    fitText(
      page,
      settings.supplier_address || "Sharjah Media City, Sharjah - UAE",
      20,
      246,
      regular,
      8,
      260,
    );
    text(page, "Email: sales@aingeneraltrading.com", 20, 260, regular, 8);
    text(page, "Tel: 056 489 1899", 20, 274, regular, 8);

    text(page, "To:", 300, 208, bold, 8, navy);
    text(page, "Finance Department", 300, 228, bold, 10);
    fitText(page, state.customer_name || "Customer Name", 300, 244, bold, 9, 95);
    if (state.customer_address) {
      const addressLine = state.customer_address.replace(/\r?\n/g, " ").slice(0, 30);
      fitText(page, addressLine, 300, 258, regular, 7.5, 95);
    }
    if (state.customer_trn) fitText(page, `TRN: ${state.customer_trn}`, 300, 272, regular, 7.5, 95);

    rect(page, 20, 300, 554, 24, gold);
    text(page, "Subject: Request for payment processing of the below invoices", 28, 316, bold, 8.5);

    const tableTop = 332;
    const columns = [20, 82, 244, 410, 574];
    rect(page, 20, tableTop, 554, 24, gold);
    text(page, "S.No.", 32, tableTop + 16, bold, 8);
    text(page, "Invoice Number", 94, tableTop + 16, bold, 8);
    text(page, "PO Number", 258, tableTop + 16, bold, 8);
    text(page, "Invoice Amount (AED)", 422, tableTop + 16, bold, 8);

    let y = tableTop + 24;
    const rowHeight = 18;
    entries.forEach((entry, index) => {
      const rowIndex = pageIndex * tableRowsPerPage + index;
      rect(page, 20, y, 554, rowHeight, rowIndex % 2 === 1 ? rgb(1, 0.986, 0.91) : rgb(1, 1, 1));
      text(page, String(rowIndex + 1), 48, y + 13, regular, 8);
      fitText(page, entry.invoice_number, 94, y + 13, regular, 8, 142);
      fitText(page, entry.po_number, 258, y + 13, regular, 8, 144);
      const amount = formatMoney(entry.invoice_amount || entry.debit);
      text(page, amount, 552 - bold.widthOfTextAtSize(amount, 8), y + 13, bold, 8);
      for (const x of columns)
        page.drawRectangle({
          x,
          y: H - y - rowHeight,
          width: 0.7,
          height: rowHeight,
          color: rgb(0.15, 0.15, 0.15),
        });
      y += rowHeight;
    });
    page.drawRectangle({ x: 20, y: H - y, width: 554, height: 0.7, color: rgb(0.15, 0.15, 0.15) });
    if (!isLastPage) return;

    rect(page, 410, y, 164, 24, gold);
    rect(page, 20, y, 390, 24, gold);
    text(page, "Total Outstanding Amount (AED)", 28, y + 16, bold, 9);
    text(
      page,
      formatMoney(totals.totalDue),
      552 - bold.widthOfTextAtSize(formatMoney(totals.totalDue), 9),
      y + 16,
      bold,
      9,
    );

    const bottomTop = y + 24;
    rect(page, 20, bottomTop, 554, 23, gold);
    text(page, "Amount in Words:", 28, bottomTop + 15, bold, 8);
    rect(page, 20, bottomTop + 23, 554, 38, rgb(1, 1, 1));
    frame(page, 20, bottomTop + 23, 554, 38);
    fitText(page, amountInWords(totals.totalDue), 28, bottomTop + 38, regular, 7.5, 538);
    text(
      page,
      "Kindly process the payment of the above invoices as per the agreed payment terms.",
      28,
      bottomTop + 55,
      regular,
      7,
    );

    frame(page, 20, footerTop - 8, 266, 90);
    rect(page, 20, footerTop - 8, 266, 18, gold);
    text(page, "SUPPLIER SIGNATURE & COMPANY STAMP", 28, footerTop + 5, bold, 7, navy);
    if (signatureImage || stampImage) {
      if (signatureImage) drawImageFit(page, signatureImage, 27, footerTop + 20, 128, 40);
      if (stampImage) drawImageFit(page, stampImage, 190, footerTop + 18, 54, 46);
      page.drawRectangle({ x: 28, y: H - footerTop - 67, width: 124, height: 0.6, color: navy });
      page.drawRectangle({ x: 170, y: H - footerTop - 67, width: 100, height: 0.6, color: navy });
      text(page, "Authorized signatory", 28, footerTop + 78, regular, 6.2, navy);
      text(page, "Company stamp", 170, footerTop + 78, regular, 6.2, navy);
    } else {
      page.drawPage(fallbackSignature, {
        x: 22,
        y: H - (footerTop + 79),
        width: 262,
        height: 64,
      });
      page.drawRectangle({ x: 144, y: H - footerTop - 67, width: 126, height: 0.6, color: navy });
      text(page, "Authorized signatory", 144, footerTop + 78, regular, 6.2, navy);
    }

    frame(page, 300, footerTop - 8, 274, 90);
    rect(page, 300, footerTop - 8, 274, 18, gold);
    text(page, "Bank Details:", 308, footerTop + 6, bold, 8);
    const bankRows = [
      ["Account Name", settings.bank_account_name || "AIN GENERAL TRADING LLC"],
      ["Bank Name", settings.bank_name || "MASHREQ"],
      ["IBAN", settings.iban || ""],
      ["Currency", settings.currency || "AED"],
    ];
    bankRows.forEach(([label, value], index) => {
      const rowTop = footerTop + 22 + index * 11;
      text(page, label, 308, rowTop, bold, 6.4);
      text(page, ":", 380, rowTop, bold, 6.4);
      fitText(page, value, 390, rowTop, regular, 6.4, 176);
    });
  });

  pdf.setTitle("Statement of Account");
  pdf.setAuthor(settings.supplier_name || "AIN General Trading LLC");
  pdf.setCreator("AIN General Trading LLC");
  pdf.setProducer("AIN General Trading LLC");
  return pdf.save();
}
