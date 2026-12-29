import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./defaults";

vi.mock("./cloud-documents", () => ({}));
vi.mock("./po-store", () => ({ poRepository: {} }));

import { mergeSettings } from "./store";

describe("company TRN settings", () => {
  it("uses the confirmed company TRN for new settings", () => {
    expect(DEFAULT_SETTINGS.our_trn).toBe("105587507200003");
    expect(mergeSettings(undefined).our_trn).toBe("105587507200003");
  });

  it("fills previously blank TRN without changing other saved settings", () => {
    const saved = { ...DEFAULT_SETTINGS, our_trn: "", bank_name: "Saved bank" };
    expect(mergeSettings(saved)).toEqual({ ...saved, our_trn: "105587507200003" });
  });

  it("preserves an explicitly saved replacement TRN", () => {
    expect(mergeSettings({ our_trn: "100000000000003" }).our_trn).toBe("100000000000003");
  });

  it("preserves uploaded branding and uses the supplied certificates by default", () => {
    const saved = mergeSettings({
      company_logo_data: "data:image/png;base64,bG9nbw==",
      company_signature_data: "data:image/png;base64,c2lnbmF0dXJl",
      company_stamp_data: "data:image/png;base64,c3RhbXA=",
      trade_license_pdf_data: "data:application/pdf;base64,bGljZW5zZQ==",
      vat_certificate_pdf_data: "data:application/pdf;base64,Y2VydGlmaWNhdGU=",
    });
    expect(saved).toMatchObject({
      company_logo_data: "data:image/png;base64,bG9nbw==",
      company_signature_data: "data:image/png;base64,c2lnbmF0dXJl",
      company_stamp_data: "data:image/png;base64,c3RhbXA=",
      trade_license_pdf_data: "data:application/pdf;base64,bGljZW5zZQ==",
      vat_certificate_pdf_data: "data:application/pdf;base64,Y2VydGlmaWNhdGU=",
    });
    expect(mergeSettings(undefined)).toMatchObject({
      trade_license_pdf_data: "/company-trade-license.pdf",
      vat_certificate_pdf_data: "/company-vat-certificate.pdf",
    });
  });
});