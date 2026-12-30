import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { CheckCircle2, Copy, Download, ExternalLink, FileCheck2, Loader2, Mail, Paperclip, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Field } from './fields';
import { downloadBytes } from '@/lib/pdf';
import {
  bytesToEmailBase64,
  downloadEmailFile,
  emailCompanyForDocument,
  emailMessageWithSignature,
  EMPTY_EMAIL_FIELDS,
  initialEmailFields,
  prepareEmailAttachment,
  type EmailAttachment,
  type EmailFields,
} from '@/lib/email-compose';
import { listHostingerMailboxes, sendHostingerEmail } from '@/lib/hostinger-email.functions';
import type { DocumentRecord, Settings } from '@/lib/types';
import { useAccount } from './AccountControls';
import { readRecentRecipients, rememberSentEmail } from '@/lib/email-history';

export function EmailComposeDialog({ doc, settings, compact = false }: { doc: DocumentRecord; settings: Settings | undefined; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<EmailFields>(EMPTY_EMAIL_FIELDS);
  const [attachment, setAttachment] = useState<EmailAttachment | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hostingerChecking, setHostingerChecking] = useState(false);
  const [hostingerReady, setHostingerReady] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sentMailbox, setSentMailbox] = useState('');
  const [recentRecipients, setRecentRecipients] = useState<string[]>([]);
  const { user } = useAccount();
  const historyOwnerId = user?.id || 'local';
  const generation = useRef(0);
  const providerGeneration = useRef(0);
  const checkMailboxes = useServerFn(listHostingerMailboxes);
  const sendWithHostinger = useServerFn(sendHostingerEmail);
  const company = settings ? emailCompanyForDocument(doc, settings, new URL("/ain-logo.png", window.location.origin).toString()) : undefined;
  const hasRecipient = Boolean(fields.to.trim() || fields.cc.trim() || fields.bcc.trim());
  useEffect(() => () => { generation.current += 1; providerGeneration.current += 1; }, []);

  async function prepare() {
    if (!settings) return;
    const current = ++generation.current;
    setAttachment(null); setError(''); setBusy(true);
    try {
      const fresh = await prepareEmailAttachment(doc, settings);
      if (generation.current === current) setAttachment(fresh);
    } catch (e) {
      if (generation.current === current) {
        const message = e instanceof Error ? e.message : 'Could not prepare the PDF.';
        setError(message); toast.error(message);
      }
    } finally { if (generation.current === current) setBusy(false); }
  }
  function show() {
    providerGeneration.current += 1;
    setFields(initialEmailFields(doc)); setOpen(true);
    setRecentRecipients(readRecentRecipients(historyOwnerId));
    setHostingerReady(false); setHostingerChecking(false); setSendError(''); setSentMailbox(''); setSendBusy(false);
    void prepare();
    if (company) {
      const current = ++providerGeneration.current;
      setHostingerChecking(true);
      void checkMailboxes().then(result => {
        if (providerGeneration.current !== current) return;
        if (!result.ok) throw new Error(result.error);
        const expected = company.email.toLowerCase();
        if (!result.mailboxes.includes(expected)) throw new Error(`The Hostinger connection cannot access ${company.email}.`);
        setHostingerReady(true);
      }).catch(e => {
        if (providerGeneration.current === current) setSendError(e instanceof Error ? e.message : 'Could not check Hostinger.');
      }).finally(() => {
        if (providerGeneration.current === current) setHostingerChecking(false);
      });
    }
  }
  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      generation.current += 1; providerGeneration.current += 1;
      setAttachment(null); setBusy(false); setHostingerChecking(false); setSendBusy(false);
    }
  }
  function updateFields(patch: Partial<EmailFields>) {
    setFields(current => ({ ...current, ...patch }));
    setSentMailbox(''); setSendError('');
  }
  function openWebmail() {
    if (!attachment) return;
    try {
      // Open during the click, never after async generation: avoids blocked tabs.
      const url = 'https://mail.hostinger.com/';
      const tab = window.open(url, '_blank');
      if (!tab) throw new Error('Allow pop-ups to open your email provider.');
      tab.opener = null;
      downloadBytes(attachment.bytes, attachment.filename);
      toast.message('PDF downloaded. Attach it in webmail before sending. No email has been sent.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not open webmail.'); }
  }
  async function sendDirect() {
    if (!attachment || !company || !hostingerReady || sendBusy) return;
    setSendBusy(true); setSendError('');
    try {
      const logoResponse = await fetch(company.logoUrl);
      if (!logoResponse.ok) throw new Error('Could not load the company logo for the email signature.');
      const logoBytes = new Uint8Array(await logoResponse.arrayBuffer());
      const contentType = logoResponse.headers.get('content-type')?.split(';')[0];
      const logoContentType = contentType === 'image/jpeg' || contentType === 'image/webp' ? contentType : 'image/png';
      let salesSignatureBase64: string | undefined;
      let financeSignatureBase64: string | undefined;
      if (doc.type === 'quotation') {
        const signatureResponse = await fetch('/ain-sales-signature.png');
        if (!signatureResponse.ok) throw new Error('Could not load the Sales Department email signature.');
        salesSignatureBase64 = bytesToEmailBase64(new Uint8Array(await signatureResponse.arrayBuffer()));
      } else {
        const signatureResponse = await fetch('/ain-finance-signature.png');
        if (!signatureResponse.ok) throw new Error('Could not load the Finance Department email signature.');
        financeSignatureBase64 = bytesToEmailBase64(new Uint8Array(await signatureResponse.arrayBuffer()));
      }
      const result = await sendWithHostinger({ data: {
        documentType: doc.type,
        fields,
        company,
        pdfFilename: attachment.filename,
        pdfBase64: bytesToEmailBase64(attachment.bytes),
        logoBase64: bytesToEmailBase64(logoBytes),
        logoContentType,
        ...(salesSignatureBase64 ? { salesSignatureBase64 } : {}),
        ...(financeSignatureBase64 ? { financeSignatureBase64 } : {}),
      } });
      if (!result.ok) throw new Error(result.error);
      setSentMailbox(result.mailbox);
      const splitRecipients = (value: string) => value.split(/[;,]/).map(address => address.trim()).filter(Boolean);
      rememberSentEmail(historyOwnerId, {
        sentAt: new Date().toISOString(),
        mailbox: result.mailbox,
        recipients: splitRecipients(fields.to),
        cc: splitRecipients(fields.cc),
        bcc: splitRecipients(fields.bcc),
        subject: fields.subject,
        documentType: doc.type,
        documentNumber: doc.number,
        messageId: result.messageId,
      });
      setRecentRecipients(readRecentRecipients(historyOwnerId));
      toast.success(`Hostinger accepted the email from ${result.mailbox}.${result.messageId ? ` Queue ID: ${result.messageId}` : ''}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not send the email.';
      setSendError(message); toast.error(message);
    } finally { setSendBusy(false); }
  }
  return <>
    <Button variant="outline" size="sm" disabled={!settings} onClick={show} className={compact ? 'h-8' : undefined}>
      <Mail className="h-4 w-4" /> Send Email
    </Button>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto gap-4 p-0">
        <DialogHeader className="rounded-t-lg border-b bg-gradient-to-r from-[#081a3a] to-[#123a78] px-6 py-5 text-white">
          <DialogTitle className="flex items-center gap-2 text-lg text-white"><Send className="h-5 w-5 text-[#f3b43f]" /> Send Email</DialogTitle>
          <DialogDescription className="text-blue-100">{doc.number || 'Current document'} · Hostinger Business Email</DialogDescription>
        </DialogHeader>
        <div className="px-6">
        <div role="status" className="flex min-h-12 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm">
          {busy ? <><Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Preparing current PDF…</> : attachment ? <><FileCheck2 className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 break-words">{attachment.filename} · {(attachment.bytes.length / 1024).toFixed(1)} KB</span></> : <span className="text-destructive">{error || 'PDF unavailable'}</span>}
        </div>
        {error && <Button variant="outline" onClick={() => void prepare()}>Retry PDF</Button>}
        <>
          <datalist id="recent-email-addresses">
            {recentRecipients.map(address => <option key={address} value={address} />)}
          </datalist>
          <p className="rounded-xl border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
            Direct sending uses <strong className="text-foreground">{company?.email}</strong>. Nothing is sent until you click Send now.
          </p>
          {hostingerChecking && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Checking {company?.email}…</p>}
          {hostingerReady && !sentMailbox && <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> {company?.email} is ready to send</p>}
          <Field label="Recipient" htmlFor="email-to"><Input id="email-to" type="email" multiple list="recent-email-addresses" value={fields.to} onChange={e => updateFields({ to: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="CC (separate multiple emails with commas)" htmlFor="email-cc"><Input id="email-cc" type="email" multiple list="recent-email-addresses" placeholder="first@example.com, second@example.com" value={fields.cc} onChange={e => updateFields({ cc: e.target.value })} /></Field>
            <Field label="BCC (separate multiple emails with commas)" htmlFor="email-bcc"><Input id="email-bcc" type="email" multiple list="recent-email-addresses" placeholder="private@example.com" value={fields.bcc} onChange={e => updateFields({ bcc: e.target.value })} /></Field>
          </div>
          <Field label="Subject" htmlFor="email-subject"><Input id="email-subject" value={fields.subject} onChange={e => updateFields({ subject: e.target.value })} /></Field>
          <Field label="Message" htmlFor="email-message"><Textarea id="email-message" rows={4} value={fields.message} onChange={e => updateFields({ message: e.target.value })} /></Field>
          {company && <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-label="Company email signature">
            <p className="border-b bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Company signature included</p>
            <div className="p-4">
              <p className="text-lg font-bold text-[#0b2d78]">{company.name}</p>
              <p className="mt-1 font-bold italic text-[#008a45]">{doc.type === 'quotation' ? 'Sales Department' : 'Finance Department'}</p>
              <p className="mt-1 text-xs italic text-slate-500">Reliable Sourcing. Trusted Partnerships. Lasting Value.</p>
              <div className="mt-2 space-y-1 text-xs">
                <p><a className="font-medium text-[#0b2d78] no-underline" href="tel:+971564891899">📞 +971 56 489 1899</a></p>
                <p><a className="font-medium text-[#008a45] no-underline" href={`mailto:${company.email}`}>✉️ {company.email}</a></p>
                <p><a className="font-medium text-[#008a45] no-underline" href="mailto:aintradegen@gmail.com">✉️ aintradegen@gmail.com</a></p>
                <p><a className="font-medium text-[#008a45] no-underline" href="https://www.aingeneraltrading.com">🌐 www.aingeneraltrading.com</a></p>
              </div>
              <img src={doc.type === 'quotation' ? '/ain-sales-signature.png' : '/ain-finance-signature.png'} alt={`${doc.type === 'quotation' ? 'Sales' : 'Finance'} Department signature`} className="mt-3 block w-full max-w-[720px]" />
            </div>
          </div>}
          {sentMailbox && <p role="status" className="rounded-md border bg-muted p-3 text-sm">Hostinger accepted the email from <strong>{sentMailbox}</strong> for delivery. Delivery failures after acceptance are not reported to this app.</p>}
          {sendError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{sendError}</p>}
          <div className="flex flex-wrap gap-2">
            <Button className="min-w-28" disabled={!attachment || busy || sendBusy || hostingerChecking || !hostingerReady || !hasRecipient || Boolean(sentMailbox)} onClick={() => void sendDirect()}>
              {sendBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {sendBusy ? 'Sending…' : sentMailbox ? 'Email accepted' : 'Send now'}
            </Button>
            <Button variant="outline" disabled={!attachment || busy || sendBusy} onClick={openWebmail}><ExternalLink className="h-4 w-4" />Open Hostinger</Button>
            <Button variant="outline" disabled={!attachment || busy || sendBusy} onClick={() => {
              if (!attachment) return;
              try { downloadEmailFile(fields, attachment, company); toast.message('Unsent email file downloaded with the PDF and branded signature attached. Open it in a compatible mail app; no webmail draft was created.'); }
              catch (e) { toast.error(e instanceof Error ? e.message : 'Could not prepare email file.'); }
            }}><Paperclip className="h-4 w-4" /> Download email file</Button>
            <Button variant="ghost" disabled={!attachment || busy || sendBusy} onClick={() => { if (attachment) downloadBytes(attachment.bytes, attachment.filename); }}><Download className="h-4 w-4" />PDF</Button>
            <Button variant="ghost" onClick={async () => {
              try { await navigator.clipboard.writeText(`To: ${fields.to}\nCC: ${fields.cc}\nBCC: ${fields.bcc}\nSubject: ${fields.subject}\n\n${emailMessageWithSignature(fields.message, company)}`); toast.success('Email fields and company signature copied.'); }
              catch { toast.error('Could not copy. Select and copy the fields manually.'); }
            }}><Copy className="h-4 w-4" />Copy fields</Button>
          </div>
          <p className="text-xs text-muted-foreground">The email file includes the exact PDF and an HTML company signature with your logo. Direct Hostinger sending attaches both automatically; webmail still requires manual attachment.</p>
        </>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
