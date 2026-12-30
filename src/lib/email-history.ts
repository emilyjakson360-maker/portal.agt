export type SentEmailRecord = {
  id: string;
  sentAt: string;
  mailbox: string;
  recipients: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  documentType: string;
  documentNumber: string;
  messageId?: string | undefined;
};

import { supabase } from '@/integrations/supabase/client';

export type CloudSentEmailRecord = SentEmailRecord & { sender_user_id: string };

type SentEmailsRow = {
  id: string;
  sent_at: string;
  sender_user_id: string;
  mailbox: string;
  recipients: string[] | null;
  cc: string[] | null;
  bcc: string[] | null;
  subject: string;
  document_type: string;
  document_number: string;
  message_id: string | null;
};

function supabaseRestUrl(): string {
  const url = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
  if (!url) throw new Error('Supabase is not configured.');
  return url.replace(/\/+$/, '');
}

function supabasePublishableKey(): string {
  const key = import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] as string | undefined;
  if (!key) throw new Error('Supabase is not configured.');
  return key;
}

async function sentEmailsRequest(accessToken: string, query = '', init?: RequestInit): Promise<Response> {
  return fetch(`${supabaseRestUrl()}/rest/v1/sent_emails${query}`, {
    ...init,
    headers: {
      apikey: supabasePublishableKey(),
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Prefer: init?.method === 'POST' ? 'return=minimal' : 'return=representation',
      ...init?.headers,
    },
  });
}

async function sentEmailsError(response: Response): Promise<string> {
  const body = await response.text();
  return body ? body.slice(0, 500) : `Email history request failed (${response.status}).`;
}

type StorageAdapter = Pick<Storage, 'getItem' | 'setItem'>;
const HISTORY_LIMIT = 100;
const RECIPIENT_LIMIT = 50;

function historyKey(ownerId: string): string {
  return `ain_email_history:${ownerId || 'local'}`;
}

function recipientKey(ownerId: string): string {
  return `ain_email_recipients:${ownerId || 'local'}`;
}

export function readSentEmails(ownerId: string, storage: StorageAdapter = localStorage): SentEmailRecord[] {
  try {
    const parsed = JSON.parse(storage.getItem(historyKey(ownerId)) ?? '[]');
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

export function readRecentRecipients(ownerId: string, storage: StorageAdapter = localStorage): string[] {
  try {
    const parsed = JSON.parse(storage.getItem(recipientKey(ownerId)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, RECIPIENT_LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberSentEmail(ownerId: string, record: Omit<SentEmailRecord, 'id'>, storage: StorageAdapter = localStorage): SentEmailRecord[] {
  const normalizedRecipients = [...record.recipients, ...record.cc, ...record.bcc]
    .map(address => address.trim().toLowerCase())
    .filter((address, index, all) => Boolean(address) && all.indexOf(address) === index);
  const recipients = readRecentRecipients(ownerId, storage);
  storage.setItem(recipientKey(ownerId), JSON.stringify([
    ...normalizedRecipients,
    ...recipients.filter(address => !normalizedRecipients.includes(address)),
  ].slice(0, RECIPIENT_LIMIT)));
  const saved: SentEmailRecord = {
    ...record,
    id: record.messageId || `${Date.now()}-${crypto.randomUUID()}`,
  };
  const history = [saved, ...readSentEmails(ownerId, storage)].slice(0, HISTORY_LIMIT);
  storage.setItem(historyKey(ownerId), JSON.stringify(history));
  return history;
}

export async function listCloudSentEmails(): Promise<CloudSentEmailRecord[]> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error('Sign in to view shared email history.');
  const response = await sentEmailsRequest(accessToken, '?select=id,sent_at,sender_user_id,mailbox,recipients,cc,bcc,subject,document_type,document_number,message_id&deleted_at=is.null&order=sent_at.desc&limit=100');
  if (!response.ok) throw new Error(await sentEmailsError(response));
  const data = await response.json() as SentEmailsRow[];
  return data.map(row => ({
    id: row.id,
    sentAt: row.sent_at,
    sender_user_id: row.sender_user_id,
    mailbox: row.mailbox,
    recipients: row.recipients ?? [],
    cc: row.cc ?? [],
    bcc: row.bcc ?? [],
    subject: row.subject,
    documentType: row.document_type,
    documentNumber: row.document_number,
    messageId: row.message_id ?? undefined,
  }));
}

export async function createCloudSentEmail(record: Omit<SentEmailRecord, 'id'>): Promise<void> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  const accessToken = sessionData.session?.access_token;
  const userId = sessionData.session?.user.id;
  if (!accessToken || !userId) throw new Error('Sign in to save email history.');
  const response = await sentEmailsRequest(accessToken, '', {
    method: 'POST',
    body: JSON.stringify({
    sent_at: record.sentAt,
    sender_user_id: userId,
    mailbox: record.mailbox,
    recipients: record.recipients,
    cc: record.cc,
    bcc: record.bcc,
    subject: record.subject,
    document_type: record.documentType,
    document_number: record.documentNumber,
    message_id: record.messageId ?? null,
    }),
  });
  if (!response.ok) throw new Error(await sentEmailsError(response));
}

export async function softDeleteCloudSentEmail(id: string): Promise<void> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error('Sign in to delete email history.');
  const response = await sentEmailsRequest(accessToken, `?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ deleted_at: new Date().toISOString() }),
  });
  if (!response.ok) throw new Error(await sentEmailsError(response));
}
