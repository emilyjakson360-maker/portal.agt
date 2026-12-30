import { describe, expect, it, vi } from 'vitest';
import { blankDocument, DEFAULT_SETTINGS } from './defaults';
import { DOC_TYPES, type DocType } from './types';
import {
  createEmailFile,
  emailCompanyForDocument,
  emailMessageWithSignature,
  hostingerMailboxForDocument,
  initialEmailFields,
  mergePastedEmails,
  normalizeEmailInput,
  prepareEmailAttachment,
  type EmailCompany,
} from './email-compose';

vi.mock('./pdf', () => ({
  buildPdf: vi.fn(async (doc: { number: string; items: { description: string }[] }) => new TextEncoder().encode(`%PDF-1.7\n${doc.number}\n${doc.items[0]?.description ?? ''}`)),
  pdfFileName: (doc: { number: string }) => `${doc.number}.pdf`,
}));

const company: EmailCompany = {
  name: 'AIN GENERAL TRADING LLC',
  address: 'Sharjah Media City, Sharjah - UAE',
  trn: '100000000000003',
  email: 'sales@aingeneraltrading.com',
  logoUrl: 'https://example.com/ain-logo.png',
};

function decodedHtml(file: string): string {
  const encoded = file.split('Content-Type: text/html; charset=UTF-8')[1]?.split('\r\n\r\n')[1]?.split('\r\n--')[0]?.replace(/\r\n/g, '');
  if (!encoded) throw new Error('Missing HTML email body');
  return new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)));
}

describe('Email attachments', () => {
  it.each(DOC_TYPES)('includes the exact %s PDF even when all email fields are blank', async type => {
    const doc = blankDocument(type, DEFAULT_SETTINGS);
    const attachment = await prepareEmailAttachment(doc, DEFAULT_SETTINGS);
    const file = createEmailFile({ to: '', cc: '', bcc: '', subject: '', message: '' }, attachment, company);
    const encoded = file.split('Content-Disposition: attachment;')[1]?.split('\r\n\r\n')[1]?.split('\r\n--')[0]?.replace(/\r\n/g, '');
    if (!encoded) throw new Error('Missing PDF payload');
    expect(Array.from(atob(encoded), c => c.charCodeAt(0))).toEqual(Array.from(attachment.bytes));
    expect(file).toContain('X-Unsent: 1');
    expect(file).not.toContain('\r\nTo:');
  });

  it('regenerates the selected latest document rather than reusing an earlier attachment', async () => {
    const doc = blankDocument('tax_invoice', DEFAULT_SETTINGS);
    doc.number = 'INV-LATEST-01';
    const first = await prepareEmailAttachment(doc, DEFAULT_SETTINGS);
    doc.number = 'INV-LATEST-02';
    const second = await prepareEmailAttachment(doc, DEFAULT_SETTINGS);
    expect(new TextDecoder().decode(first.bytes)).toContain('INV-LATEST-01');
    expect(new TextDecoder().decode(second.bytes)).toContain('INV-LATEST-02');
    expect(second.filename).toBe('INV-LATEST-02.pdf');
    expect(second.bytes).not.toEqual(first.bytes);
  });

  it('captures a snapshot without mutating document, totals, number or settings', async () => {
    const doc = blankDocument('delivery_note', DEFAULT_SETTINGS);
    const original = structuredClone(doc);
    const settings = structuredClone(DEFAULT_SETTINGS);
    const pending = prepareEmailAttachment(doc, settings);
    expect(doc).toEqual(original);
    expect(settings).toEqual(DEFAULT_SETTINGS);
    doc.number = 'CHANGED-AFTER-CLICK';
    const attachment = await pending;
    expect(new TextDecoder().decode(attachment.bytes)).toContain(original.number);
    expect(new TextDecoder().decode(attachment.bytes)).not.toContain('CHANGED-AFTER-CLICK');
  });

  it('keeps unavailable customer recipients, subject and message blank', () => {
    expect(initialEmailFields(blankDocument('quotation', DEFAULT_SETTINGS))).toEqual({ to: '', cc: '', bcc: '', subject: '', message: '' });
  });

  it('creates the requested professional subjects and message templates', () => {
    const quotation = blankDocument('quotation', DEFAULT_SETTINGS);
    quotation.customer.company_name = 'Customer LLC';
    quotation.customer.contact_person = 'Alex';
    quotation.number = 'QT-2026-001';
    quotation.reference = 'RQ-1001';
    expect(initialEmailFields(quotation).subject).toBe('Quotation Submission – QT-2026-001');
    expect(initialEmailFields(quotation).message).toBe(
      'Dear Alex,\n\nGreetings from AIN GENERAL TRADING LLC\n\nPlease find attached our quotation QT-2026-001 for your review and consideration.\n\nWe hope our offer meets your requirements and look forward to your positive response.',
    );

    const delivery = blankDocument('delivery_note', DEFAULT_SETTINGS);
    delivery.customer.company_name = 'Customer LLC';
    delivery.number = 'DN-2026-001';
    delivery.quotation_ref = 'PO-2001';
    expect(initialEmailFields(delivery).subject).toBe('Material Delivery & GRN Update – DN-2026-001');
    expect(initialEmailFields(delivery).message).toBe(
      'Dear Customer LLC,\n\nGreetings from AIN GENERAL TRADING LLC\n\nPlease find attached Delivery Note DN-2026-001 for the material delivered to your site.\n\nKindly acknowledge receipt of the material and arrange to update the GRN in the vendor portal so we can proceed with the invoice submission process.\n\nThank you for your cooperation.',
    );

    const invoice = blankDocument('tax_invoice', DEFAULT_SETTINGS);
    invoice.customer.company_name = 'Customer LLC';
    invoice.number = 'INV-2026-001';
    invoice.reference = 'PO-3001';
    expect(initialEmailFields(invoice).subject).toBe('Tax Invoice Submission – INV-2026-001');
    expect(initialEmailFields(invoice).message).toBe(
      'Dear Customer LLC,\n\nGreetings from AIN GENERAL TRADING LLC\n\nPlease find attached Tax Invoice INV-2026-001 for the material delivered to your site.\n\nKindly acknowledge receipt of the material and arrange to update the GRN in the vendor portal so we can proceed with the invoice submission process.\n\nThank you for your cooperation.',
    );
  });

  it('does not allow additional MIME headers through recipient, CC, BCC or subject fields', () => {
    const attachment = { bytes: new TextEncoder().encode('%PDF-1.7'), filename: 'invoice.pdf' };
    expect(() => createEmailFile({ to: 'customer@example.com\r\nBcc: other@example.com', cc: '', bcc: '', subject: '', message: '' }, attachment)).toThrow();
    expect(() => createEmailFile({ to: '', cc: 'first@example.com\r\nBcc: other@example.com', bcc: '', subject: '', message: '' }, attachment)).toThrow();
    expect(() => createEmailFile({ to: '', cc: '', bcc: 'first@example.com\nTo: other@example.com', subject: '', message: '' }, attachment)).toThrow();
    expect(() => createEmailFile({ to: '', cc: '', bcc: '', subject: 'Invoice\r\nBcc: other@example.com', message: '' }, attachment)).toThrow();
  });
});

describe('Email recipients and company signature', () => {
  it('normalizes pasted and manual recipient lists', () => {
    expect(normalizeEmailInput('first@example.com second@example.com\nthird@example.com')).toBe('first@example.com, second@example.com, third@example.com');
    expect(mergePastedEmails('existing@example.com', 'first@example.com, second@example.com')).toBe('existing@example.com, first@example.com, second@example.com');
    expect(normalizeEmailInput('hr@aingeneraltrading.com\noperations@aingeneraltrading.com\nmanagement@aingeneraltrading.com')).toBe('hr@aingeneraltrading.com, operations@aingeneraltrading.com, management@aingeneraltrading.com');
    expect(normalizeEmailInput('person@gmail.com; person@outlook.com\nteam@custom-company.co.uk')).toBe('person@gmail.com, person@outlook.com, team@custom-company.co.uk');
  });
  it('supports multiple comma-separated CC and BCC recipients', () => {
    const attachment = { bytes: new TextEncoder().encode('%PDF-1.7'), filename: 'invoice.pdf' };
    const file = createEmailFile({ to: 'customer@example.com', cc: 'first@example.com, second@example.com', bcc: 'private@example.com; archive@example.com', subject: 'Invoice', message: '' }, attachment, company);
    expect(file).toContain('\r\nCc: first@example.com, second@example.com\r\n');
    expect(file).toContain('\r\nBcc: private@example.com, archive@example.com\r\n');
  });

  it('rejects malformed addresses in a multiple-recipient list', () => {
    const attachment = { bytes: new TextEncoder().encode('%PDF-1.7'), filename: 'invoice.pdf' };
    expect(() => createEmailFile({ to: '', cc: 'valid@example.com, not-an-email', bcc: '', subject: '', message: '' }, attachment)).toThrow('valid cc addresses');
  });

  it('includes the logo, company details and department email in the HTML signature', () => {
    const attachment = { bytes: new TextEncoder().encode('%PDF-1.7'), filename: 'invoice.pdf' };
    const file = createEmailFile({ to: '', cc: '', bcc: '', subject: '', message: 'Kind regards' }, attachment, company);
    const html = decodedHtml(file);
    expect(html).toContain('/ain-sales-signature.png');
    expect(html).toContain('Sales Department');
    expect(html).toContain('sales@aingeneraltrading.com');
    expect(emailMessageWithSignature('Kind regards', company)).toContain('Kind regards\n\nRegards\nAIN GENERAL TRADING LLC');
  });

  it('uses the branded finance signature for invoices and delivery notes', () => {
    const finance = { ...company, email: 'finance@aingeneraltrading.com' };
    const attachment = { bytes: new TextEncoder().encode('%PDF-1.7'), filename: 'invoice.pdf' };
    const file = createEmailFile({ to: 'customer@example.com', cc: '', bcc: '', subject: 'Invoice', message: 'Kind regards' }, attachment, finance);
    const html = decodedHtml(file);
    expect(html).toContain('Finance Department');
    expect(html).toContain('finance@aingeneraltrading.com');
    expect(html).toContain('Reliable Sourcing. Trusted Partnerships. Lasting Value.');
    expect(html).toContain('www.aingeneraltrading.com');
  });

  it.each([
    ['quotation', 'sales@aingeneraltrading.com'],
    ['tax_invoice', 'finance@aingeneraltrading.com'],
    ['delivery_note', 'finance@aingeneraltrading.com'],
  ] as [DocType, string][])('uses %s with the %s Hostinger mailbox', (type, mailbox) => {
    const doc = blankDocument(type, DEFAULT_SETTINGS);
    expect(hostingerMailboxForDocument(type)).toBe(mailbox);
    expect(emailCompanyForDocument(doc, DEFAULT_SETTINGS, company.logoUrl).email).toBe(mailbox);
  });

  it("uses the company logo selected in settings for the email signature", () => {
    const doc = blankDocument("quotation", DEFAULT_SETTINGS);
    const selectedLogo = "data:image/png;base64,bG9nbw==";
    const customizedSettings = { ...DEFAULT_SETTINGS, company_logo_data: selectedLogo };
    expect(emailCompanyForDocument(doc, customizedSettings, company.logoUrl).logoUrl).toBe(selectedLogo);
  });
});
