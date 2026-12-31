import { describe, expect, it } from "vitest";
import { blankDocument, DEFAULT_SETTINGS, nextNumber, settingsForNextDocument } from "./defaults";

describe("local document numbering", () => {
  const date = new Date(2027, 0, 3);

  it("skips an invoice number already present in local documents", () => {
    const settings = { ...DEFAULT_SETTINGS, numbering: { ...DEFAULT_SETTINGS.numbering } };
    const existing = blankDocument("tax_invoice", settings);
    existing.number = nextNumber(settings, "tax_invoice", date);

    const nextSettings = settingsForNextDocument(settings, "tax_invoice", [existing], date);

    expect(nextNumber(nextSettings, "tax_invoice", date)).toBe("INV-AGT-00002-01-27");
  });

  it("continues the delivery-note sequence after an existing local number", () => {
    const settings = { ...DEFAULT_SETTINGS, numbering: { ...DEFAULT_SETTINGS.numbering } };
    const existing = blankDocument("delivery_note", settings);
    existing.number = nextNumber(settings, "delivery_note", date);

    const nextSettings = settingsForNextDocument(settings, "delivery_note", [existing], date);

    expect(nextNumber(nextSettings, "delivery_note", date)).toBe("DN-AGT-00011");
  });
});
