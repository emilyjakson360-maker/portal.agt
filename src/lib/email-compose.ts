import { DOC_LABEL, type DocType, type DocumentRecord, type Settings } from './types';
import { buildPdf, pdfFileName } from './pdf';

export type EmailFields = { to: string; cc: string; bcc: string; subject: string; message: string };
export type EmailAttachment = { bytes: Uint8Array; filename: string };
export type EmailCompany = {
  name: string;
  address: string;
  trn: string;
  email: string;
  logoUrl: string;
};

export const EMPTY_EMAIL_FIELDS: EmailFields = { to: '', cc: '', bcc: '', subject: '', message: '' };

export function hostingerMailboxForDocument(type: DocType): string {
  return type === 'quotation' ? 'sales@aingeneraltrading.com' : 'finance@aingeneraltrading.com';
}

export function emailCompanyForDocument(doc: DocumentRecord, settings: Settings, logoUrl: string): EmailCompany {
  return {
    name: settings.supplier_name.trim(),
    address: settings.supplier_address.trim(),
    trn: settings.our_trn.trim(),
    email: hostingerMailboxForDocument(doc.type),
    logoUrl: settings.company_logo_data || logoUrl,
  };
}

export function initialEmailFields(doc: DocumentRecord): EmailFields {
  const hasCustomer = Boolean(doc.customer.company_name.trim() || doc.customer.contact_person.trim() || doc.customer.email.trim());
  const number = doc.number.trim();
  const reference =
    doc.type === 'quotation'
      ? doc.reference.trim()
      : doc.type === 'delivery_note'
        ? doc.quotation_ref.trim() || doc.reference.trim()
        : doc.quotation_ref.trim() || doc.reference.trim() || doc.project_id.trim();
  const customerName = doc.customer.contact_person.trim() || doc.customer.company_name.trim() || 'Customer';
  const subject =
    doc.type === 'quotation'
      ? `Quotation Submission – ${number || 'Document'}`
      : doc.type === 'delivery_note'
        ? `Material Delivery & GRN Update – ${number || 'Document'}${reference ? ` – PO ${reference}` : ''}`
        : `Tax Invoice Submission – ${number || 'Document'}${reference ? ` – PO ${reference}` : ''}`;
  const quotationMessage =
    `Dear ${customerName},\n\nGreetings from AIN GENERAL TRADING LLC\n\nPlease find attached our quotation ${number ? `**${number}**` : ''} for your review and consideration.\n\nWe hope our offer meets your requirements and look forward to your positive response.`;
  const deliveryAndInvoiceMessage =
    `Dear ${customerName},\n\nGreetings from AIN GENERAL TRADING LLC\n\nPlease find attached ${doc.type === 'delivery_note' ? 'Delivery Note' : 'Tax Invoice'} ${number ? `**${number}**` : ''} for the material delivered to your site.\n\nKindly acknowledge receipt of the material and arrange to update the GRN in the vendor portal so we can proceed with the invoice submission process.\n\nThank you for your cooperation.`;
  return {
    to: doc.customer.email.trim(),
    cc: '',
    bcc: '',
    subject: hasCustomer ? subject : '',
    message: hasCustomer ? (doc.type === 'quotation' ? quotationMessage : deliveryAndInvoiceMessage) : '',
  };
}

export function companySignatureText(company: EmailCompany): string {
  const isSales = company.email.toLowerCase() === 'sales@aingeneraltrading.com';
  return [
    'Regards',
    company.name,
    isSales ? 'Sales Department' : 'Finance Department',
    'Reliable Sourcing. Trusted Partnerships. Lasting Value.',
    '+971 56 489 1899',
    company.email,
    'www.aingeneraltrading.com',
    'Sharjah Media City, Sharjah, UAE',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Adds the same company details to webmail's editable body and to the portable email file. */
export function emailMessageWithSignature(message: string, company?: EmailCompany): string {
  if (!company) return message;
  const body = message.trimEnd();
  const signature = companySignatureText(company);
  return signature ? `${body}${body ? '\n\n' : ''}${signature}` : body;
}

/** Never reads cached preview bytes. Each compose session owns a fresh immutable snapshot. */
export async function prepareEmailAttachment(doc: DocumentRecord, settings: Settings): Promise<EmailAttachment> {
  const snapshot = structuredClone(doc);
  const pdfSettings = structuredClone(settings);
  return { bytes: await buildPdf(snapshot, pdfSettings), filename: pdfFileName(snapshot) };
}

export function bytesToEmailBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function foldedBase64(bytes: Uint8Array): string {
  return bytesToEmailBase64(bytes).match(/.{1,76}/g)?.join('\r\n') ?? '';
}
function header(value: string): string {
  if (/[\r\n]/.test(value)) throw new Error('Email header fields cannot contain line breaks.');
  return `=?UTF-8?B?${bytesToEmailBase64(new TextEncoder().encode(value))}?=`;
}
export function parseEmailAddressList(value: string, label: string): string[] {
  if (/[\r\n].*(?:bcc|cc|to|subject|from|reply-to)\s*:/i.test(value)) {
    throw new Error(`${label} cannot contain line breaks or additional email headers.`);
  }
  const addresses = splitEmailAddresses(value);
  if (!addresses.length && value.trim()) {
    throw new Error(`Enter valid ${label.toLowerCase()} addresses separated by commas.`);
  }
  const tokens = value.split(/[,;\s\r\n]+/).map(address => address.trim()).filter(Boolean);
  const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
  if (tokens.some(address => address && !emailPattern.test(address))) {
    throw new Error(`Enter valid ${label.toLowerCase()} addresses separated by commas.`);
  }
  for (const address of addresses) {
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) {
      throw new Error(`Enter valid ${label.toLowerCase()} addresses separated by commas.`);
    }
  }
  return addresses;
}
function addressList(value: string, label: string): string {
  return parseEmailAddressList(value, label).join(', ');
}
export function splitEmailAddresses(value: string): string[] {
  const matches = value.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
  const seen = new Set<string>();
  const addresses: string[] = [];
  for (const address of matches) {
    const cleaned = address.replace(/[.,;]+$/, '').trim();
    const key = cleaned.toLowerCase();
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      addresses.push(cleaned);
    }
  }
  return addresses;
}
export function normalizeEmailInput(value: string): string {
  return splitEmailAddresses(value).join(', ');
}
export function mergePastedEmails(existing: string, pasted: string): string {
  const merged = [...splitEmailAddresses(existing), ...splitEmailAddresses(pasted)]
    .filter((address, index, all) => all.findIndex(item => item.toLowerCase() === address.toLowerCase()) === index);
  return merged.join(', ');
}
function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function absoluteLogoUrl(value: string): string {
  if (typeof window !== 'undefined' && value.startsWith('/')) return new URL(value, window.location.origin).toString();
  return value;
}
export function createEmailHtml(message: string, company?: EmailCompany): string {
  const body = escapeHtml(message.trimEnd()).replace(/\n/g, '<br>');
  if (!company) return `<div style="font-family:Arial,sans-serif;white-space:normal">${body}</div>`;
  const isSales = company.email.toLowerCase() === 'sales@aingeneraltrading.com';
  if (isSales) {
    const signatureUrl = company.logoUrl.startsWith('cid:')
      ? 'cid:ain-sales-signature'
      : (typeof window !== 'undefined'
        ? new URL('/ain-sales-signature.png', window.location.origin).toString()
        : '/ain-sales-signature.png');
    return `<div style="font-family:'Segoe UI',Arial,sans-serif">${body}<br><br>Regards,<br><br><div style="font-family:'Segoe UI',Arial,sans-serif;color:#0b2d78;font-size:20px;font-weight:700;letter-spacing:0.2px">AIN GENERAL TRADING LLC</div><div style="font-family:Georgia,'Times New Roman',serif;color:#008a45;font-size:16px;font-style:italic;font-weight:700;margin-top:2px">Sales Department</div><div style="color:#69758a;font-size:13px;margin-top:3px">Reliable Sourcing. Trusted Partnerships. Lasting Value.</div><div style="font-size:13px;margin-top:8px"><a href="tel:+971564891899" style="color:#0b2d78;text-decoration:none">📞 +971 56 489 1899</a><br><a href="mailto:sales@aingeneraltrading.com" style="color:#008a45;text-decoration:underline">✉️ sales@aingeneraltrading.com</a><br><a href="mailto:aintradegen@gmail.com" style="color:#008a45;text-decoration:underline">✉️ aintradegen@gmail.com</a><br><a href="https://www.aingeneraltrading.com" style="color:#008a45;text-decoration:underline">🌐 www.aingeneraltrading.com</a></div><img src="${escapeHtml(signatureUrl)}" alt="AIN General Trading corporate banner" width="720" style="display:block;width:720px;max-width:720px;height:auto;margin-top:10px"></div>`;
  }
  const isFinance = company.email.toLowerCase() === 'finance@aingeneraltrading.com';
  if (isFinance) {
    const financeSignatureUrl = company.logoUrl.startsWith('cid:')
      ? 'cid:ain-finance-signature'
      : (typeof window !== 'undefined'
        ? new URL('/ain-finance-signature.png', window.location.origin).toString()
        : '/ain-finance-signature.png');
    return `<div style="font-family:'Segoe UI',Arial,sans-serif">${body}<br><br>Regards,<br><br><div style="font-family:'Segoe UI',Arial,sans-serif;color:#0b2d78;font-size:20px;font-weight:700;letter-spacing:0.2px">AIN GENERAL TRADING LLC</div><div style="font-family:Georgia,'Times New Roman',serif;color:#008a45;font-size:16px;font-style:italic;font-weight:700;margin-top:2px">Finance Department</div><div style="color:#69758a;font-size:13px;margin-top:3px">Reliable Sourcing. Trusted Partnerships. Lasting Value.</div><div style="font-size:13px;margin-top:8px"><a href="tel:+971564891899" style="color:#0b2d78;text-decoration:none">📞 +971 56 489 1899</a><br><a href="mailto:finance@aingeneraltrading.com" style="color:#008a45;text-decoration:underline">✉️ finance@aingeneraltrading.com</a><br><a href="mailto:aintradegen@gmail.com" style="color:#008a45;text-decoration:underline">✉️ aintradegen@gmail.com</a><br><a href="https://www.aingeneraltrading.com" style="color:#008a45;text-decoration:underline">🌐 www.aingeneraltrading.com</a></div><img src="${escapeHtml(financeSignatureUrl)}" alt="AIN General Trading corporate banner" width="720" style="display:block;width:720px;max-width:720px;height:auto;margin-top:10px"></div>`;
  }
  const signatureUrl = typeof window !== 'undefined'
    ? new URL('/ain-finance-signature.png', window.location.origin).toString()
    : 'cid:ain-finance-signature';
  return `<div style="font-family:'Segoe UI',Arial,sans-serif">${body}<br><br><div style="color:#0b2d78;font-size:13px;font-weight:700">Regards,</div><table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:7px"><tr><td style="vertical-align:top;padding-right:14px"><img src="${escapeHtml(signatureUrl)}" alt="AIN General Trading Finance Department signature" width="210" style="display:block;width:210px;height:auto"></td><td style="vertical-align:top;border-left:2px solid #f2b51f;padding-left:14px"><div style="color:#0b2d78;font-size:20px;font-weight:700;letter-spacing:0.2px">${escapeHtml(company.name)}</div><div style="color:#008a45;font-size:16px;font-weight:700;margin-top:3px">Finance Department</div><div style="color:#69758a;font-size:13px;font-style:italic;margin-top:4px">Reliable Sourcing. Trusted Partnerships. Lasting Value.</div><div style="font-size:13px;line-height:1.7;margin-top:8px"><a href="tel:+971564891899" style="color:#0b2d78;text-decoration:none">&#128222; +971 56 489 1899</a><br><a href="mailto:finance@aingeneraltrading.com" style="color:#008a45;text-decoration:none">&#9993; finance@aingeneraltrading.com</a><br><a href="https://www.aingeneraltrading.com" style="color:#008a45;text-decoration:none">&#127760; www.aingeneraltrading.com</a><br><span style="color:#69758a">&#128205; Sharjah Media City, Sharjah, UAE</span></div></td></tr></table></div>`;
}

/** Portable unsent email file: exact PDF bytes, editable recipients, and branded text/HTML signatures. */
export function createEmailFile(fields: EmailFields, attachment: EmailAttachment, company?: EmailCompany): string {
  const to = addressList(fields.to, 'Recipient');
  const cc = addressList(fields.cc, 'CC');
  const bcc = addressList(fields.bcc, 'BCC');
  const boundary = `ain_${crypto.randomUUID()}`;
  const alternativeBoundary = `ain_alt_${crypto.randomUUID()}`;
  return [
    'X-Unsent: 1',
    ...(to ? [`To: ${to}`] : []),
    ...(cc ? [`Cc: ${cc}`] : []),
    ...(bcc ? [`Bcc: ${bcc}`] : []),
    `Subject: ${header(fields.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '', `--${boundary}`,
    `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
    '', `--${alternativeBoundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '',
    foldedBase64(new TextEncoder().encode(emailMessageWithSignature(fields.message, company))),
    `--${alternativeBoundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '',
    foldedBase64(new TextEncoder().encode(createEmailHtml(fields.message, company))),
    `--${alternativeBoundary}--`,
    `--${boundary}`,
    'Content-Type: application/pdf',
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${attachment.filename.replace(/[^\x20-\x7E]|["\\\r\n]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
    '', foldedBase64(attachment.bytes), `--${boundary}--`, '',
  ].join('\r\n');
}

export function downloadEmailFile(fields: EmailFields, attachment: EmailAttachment, company?: EmailCompany) {
  const blob = new Blob([createEmailFile(fields, attachment, company)], { type: 'message/rfc822' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.filename.replace(/\.pdf$/i, '.eml');
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
