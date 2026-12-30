import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { hostingerMailboxForDocument } from './email-compose';
import { buildHostingerMessage } from './hostinger-email';

const DOC_TYPES = ['quotation', 'delivery_note', 'tax_invoice'] as const;
const Fields = z.object({
  to: z.string().max(2000),
  cc: z.string().max(4000),
  bcc: z.string().max(4000),
  subject: z.string().max(1000),
  message: z.string().max(30000),
});
const Company = z.object({
  name: z.string().max(300),
  address: z.string().max(2000),
  trn: z.string().max(100),
  email: z.string().max(300),
  logoUrl: z.string().max(2000),
});
const SendInput = z.object({
  documentType: z.enum(DOC_TYPES),
  fields: Fields,
  company: Company,
  pdfFilename: z.string().min(1).max(300),
  pdfBase64: z.string().min(16).max(14_000_000),
  salesSignatureBase64: z.string().min(16).max(3_000_000).optional(),
  financeSignatureBase64: z.string().min(16).max(3_000_000).optional(),
  customAttachments: z.array(z.object({
    filename: z.string().min(1).max(300),
    content: z.string().min(16).max(14_000_000),
    contentType: z.string().min(1).max(200),
    encoding: z.literal('base64'),
  })).max(10).optional(),
});
type HostingerResult = { ok: true; mailboxes: string[] } | { ok: false; error: string };
type SendResult = { ok: true; mailbox: string; messageId?: string | undefined } | { ok: false; error: string };

const DEFAULT_SALES_MAILBOX = 'sales@aingeneraltrading.com';
const DEFAULT_FINANCE_MAILBOX = 'finance@aingeneraltrading.com';

function smtpText(name: string, fallback = ''): string {
  return (process.env[name] || fallback).trim();
}

function smtpConfig(address: string) {
  const isSales = address.toLowerCase() === smtpText('HOSTINGER_SALES_EMAIL', DEFAULT_SALES_MAILBOX).toLowerCase();
  const host = smtpText('HOSTINGER_SMTP_HOST', 'smtp.hostinger.com');
  const port = Number(smtpText('HOSTINGER_SMTP_PORT', '465'));
  const secure = smtpText('HOSTINGER_SMTP_SECURE', 'true').toLowerCase() !== 'false';
  const user = smtpText(isSales ? 'HOSTINGER_SALES_SMTP_USER' : 'HOSTINGER_FINANCE_SMTP_USER')
    || smtpText('HOSTINGER_SMTP_USER');
  const pass = smtpText(isSales ? 'HOSTINGER_SALES_SMTP_PASSWORD' : 'HOSTINGER_FINANCE_SMTP_PASSWORD')
    || smtpText('HOSTINGER_SMTP_PASSWORD');
  if (!host || !Number.isInteger(port) || port < 1 || !user || !pass) {
    throw new Error('Hostinger SMTP is not configured. Add the Hostinger SMTP settings in the server environment.');
  }
  return { host, port, secure, auth: { user, pass } };
}

function availableMailboxes(): string[] {
  return [
    smtpText('HOSTINGER_SALES_EMAIL', DEFAULT_SALES_MAILBOX).toLowerCase(),
    smtpText('HOSTINGER_FINANCE_EMAIL', DEFAULT_FINANCE_MAILBOX).toLowerCase(),
  ].filter((address, index, all) => Boolean(address) && all.indexOf(address) === index);
}

export const listHostingerMailboxes = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<HostingerResult> => {
    const { data: approved, error: accessError } = await context.supabase.rpc('is_approved_member', { _user_id: context.userId });
    if (accessError || approved !== true) return { ok: false, error: 'Only approved members can use company email.' };
    try {
      const mailboxes = availableMailboxes();
      for (const mailbox of mailboxes) smtpConfig(mailbox);
      return { ok: true, mailboxes };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Could not check the Hostinger connection.' };
    }
  });

export const sendHostingerEmail = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SendInput.parse(input))
  .handler(async ({ data, context }): Promise<SendResult> => {
    const { data: approved, error: accessError } = await context.supabase.rpc('is_approved_member', { _user_id: context.userId });
    if (accessError || approved !== true) return { ok: false, error: 'Only approved members can send company email.' };
    try {
      const expectedAddress = hostingerMailboxForDocument(data.documentType);
      const mailbox = availableMailboxes().find(item => item === expectedAddress);
      if (!mailbox) return { ok: false, error: `The Hostinger SMTP settings do not include ${expectedAddress}.` };
      const payload = buildHostingerMessage(data);
      const transporter = nodemailer.createTransport(smtpConfig(mailbox));
      const sent = await transporter.sendMail({
        from: { name: payload.displayName, address: mailbox },
        to: payload.to,
        cc: payload.cc,
        bcc: payload.bcc,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        attachments: payload.attachments.map(attachment => ({
          filename: attachment.filename,
          content: Buffer.from(attachment.content, 'base64'),
          contentType: attachment.contentType,
          ...(attachment.cid ? { cid: attachment.cid } : {}),
        })),
      });
      const accepted = Array.isArray(sent.accepted) ? sent.accepted : [];
      const rejected = Array.isArray(sent.rejected) ? sent.rejected : [];
      if (rejected.length > 0) {
        return { ok: false, error: `Hostinger rejected these recipients: ${rejected.join(', ')}` };
      }
      if (accepted.length === 0) {
        return { ok: false, error: 'Hostinger did not accept any recipients for delivery.' };
      }
      if (typeof sent.messageId === 'string') return { ok: true, mailbox, messageId: sent.messageId };
      return { ok: true, mailbox };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Hostinger could not send the email.' };
    }
  });
