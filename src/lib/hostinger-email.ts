import {
  createEmailHtml,
  emailMessageWithSignature,
  parseEmailAddressList,
  type EmailCompany,
  type EmailFields,
} from './email-compose';

export type HostingerMessageInput = {
  fields: EmailFields;
  company: EmailCompany;
  pdfFilename: string;
  pdfBase64: string;
  logoBase64: string;
  logoContentType: string;
  salesSignatureBase64?: string;
  financeSignatureBase64?: string;
  financeSignatureBase64?: string;
};

/** Builds Hostinger's documented send payload with the exact current PDF and an inline company logo. */
export function buildHostingerMessage(input: HostingerMessageInput) {
  const to = parseEmailAddressList(input.fields.to, 'Recipient');
  const cc = parseEmailAddressList(input.fields.cc, 'CC');
  const bcc = parseEmailAddressList(input.fields.bcc, 'BCC');
  if (to.length + cc.length + bcc.length === 0) throw new Error('Add at least one recipient before sending.');
  if (!/^[^/\\\r\n]+\.pdf$/i.test(input.pdfFilename)) throw new Error('The email attachment must be a PDF.');
  const attachments: Array<Record<string, string>> = [
    {
      filename: input.pdfFilename,
      content: input.pdfBase64,
      contentType: 'application/pdf',
      encoding: 'base64',
    },
    {
      filename: 'ain-logo.png',
      content: input.logoBase64,
      contentType: input.logoContentType,
      cid: 'ain-company-logo',
      encoding: 'base64',
    },
  ];
  if (input.salesSignatureBase64) {
    attachments.push({
      filename: 'ain-sales-signature.png',
      content: input.salesSignatureBase64,
      contentType: 'image/png',
      cid: 'ain-sales-signature',
      encoding: 'base64',
    });
  }
  if (input.financeSignatureBase64) {
    attachments.push({
      filename: 'ain-finance-signature.png',
      content: input.financeSignatureBase64,
      contentType: 'image/png',
      cid: 'ain-finance-signature',
      encoding: 'base64',
    });
  }
  if (input.financeSignatureBase64) {
    attachments.push({
      filename: 'ain-finance-signature.png',
      content: input.financeSignatureBase64,
      contentType: 'image/png',
      cid: 'ain-finance-signature',
      encoding: 'base64',
    });
  }
  return {
    to,
    cc,
    bcc,
    displayName: input.company.name,
    subject: input.fields.subject,
    text: emailMessageWithSignature(input.fields.message, input.company),
    html: createEmailHtml(input.fields.message, { ...input.company, logoUrl: 'cid:ain-company-logo' }),
    attachments,
  };
}
