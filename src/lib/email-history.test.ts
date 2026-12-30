import { beforeEach, describe, expect, it } from 'vitest';
import { readRecentRecipients, readSentEmails, rememberSentEmail } from './email-history';

describe('email history', () => {
  beforeEach(() => localStorage.clear());

  it('saves sent emails and deduplicates recipient suggestions', () => {
    rememberSentEmail('user-1', {
      sentAt: '2026-12-30T10:00:00.000Z',
      mailbox: 'sales@aingeneraltrading.com',
      recipients: ['Customer@Example.com'],
      cc: ['Customer@Example.com', 'cc@example.com'],
      bcc: [],
      subject: 'Quotation QT-0001',
      documentType: 'quotation',
      documentNumber: 'QT-0001',
      messageId: 'message-1',
    });

    expect(readSentEmails('user-1')).toHaveLength(1);
    expect(readRecentRecipients('user-1')).toEqual(['customer@example.com', 'cc@example.com']);
  });

  it('isolates local email history between account owners', () => {
    rememberSentEmail('user-1', {
      sentAt: '2026-12-30T10:00:00.000Z',
      mailbox: 'finance@aingeneraltrading.com',
      recipients: ['finance@example.com'],
      cc: [],
      bcc: [],
      subject: 'Invoice',
      documentType: 'tax_invoice',
      documentNumber: 'INV-0001',
    });
    expect(readSentEmails('user-2')).toEqual([]);
  });
});
