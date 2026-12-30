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
  messageId?: string;
};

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
