import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Loader2,
  Mail,
  Paperclip,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "./fields";
import { downloadBytes } from "@/lib/pdf";
import {
  bytesToEmailBase64,
  downloadEmailFile,
  emailCompanyForDocument,
  emailMessageWithSignature,
  EMPTY_EMAIL_FIELDS,
  initialEmailFields,
  prepareEmailAttachment,
  mergePastedEmails,
  normalizeEmailInput,
  splitEmailAddresses,
  type EmailAttachment,
  type EmailFields,
} from "@/lib/email-compose";
import { listHostingerMailboxes, sendHostingerEmail } from "@/lib/hostinger-email.functions";
import type { DocumentRecord, Settings } from "@/lib/types";
import { useAccount } from "./AccountControls";
import {
  createCloudSentEmail,
  listCloudSentEmails,
  readRecentRecipients,
  rememberSentEmail,
} from "@/lib/email-history";

function AddressField({
  id,
  value,
  onChange,
  recipients,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  recipients: string[];
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  const tail = value.split(/[,;]/).at(-1)?.trim().toLowerCase() ?? "";
  const suggestions = recipients
    .filter((address) => !splitEmailAddresses(value).some((item) => item.toLowerCase() === address))
    .filter((address) => !tail || address.toLowerCase().includes(tail))
    .slice(0, 6);

  function choose(address: string) {
    const parts = value
      .split(/[,;]/)
      .map((part) => part.trim())
      .filter(Boolean);
    parts.pop();
    parts.push(address);
    onChange(`${parts.join(", ")}, `);
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input
        id={id}
        type="text"
        multiple
        value={value}
        placeholder={placeholder}
        className="h-10 rounded-lg border-slate-200 pl-9 shadow-sm transition focus-visible:border-[#123a78] focus-visible:ring-[#123a78]/15"
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 120)}
        onPaste={(event) => {
          const pasted = event.clipboardData.getData("text");
          if (
            /[,;\n]|\s[a-z\d.!#$%&'*+/=?^_`{|}~-]+@/i.test(pasted) ||
            splitEmailAddresses(pasted).length > 1
          ) {
            event.preventDefault();
            onChange(mergePastedEmails(value, pasted));
          }
        }}
        onChange={(event) => onChange(event.target.value)}
      />
      {focused && suggestions.length > 0 && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_16px_40px_rgba(15,23,42,0.16)]">
          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Recent recipients
          </p>
          {suggestions.map((address) => (
            <button
              key={address}
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-slate-700 transition hover:bg-blue-50 hover:text-[#123a78]"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(address)}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#123a78]/10 text-[11px] font-bold text-[#123a78]">
                {address.slice(0, 2).toUpperCase()}
              </span>
              <span className="truncate">{address}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type ManualAttachment = {
  name: string;
  contentType: string;
  base64: string;
  size: number;
};

export function EmailComposeDialog({
  doc,
  settings,
  compact = false,
}: {
  doc: DocumentRecord;
  settings: Settings | undefined;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<EmailFields>(EMPTY_EMAIL_FIELDS);
  const [attachment, setAttachment] = useState<EmailAttachment | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [hostingerChecking, setHostingerChecking] = useState(false);
  const [hostingerReady, setHostingerReady] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sentMailbox, setSentMailbox] = useState("");
  const [recentRecipients, setRecentRecipients] = useState<string[]>([]);
  const [manualAttachments, setManualAttachments] = useState<ManualAttachment[]>([]);
  const { user } = useAccount();
  const queryClient = useQueryClient();
  const historyOwnerId = user?.id || "local";
  const generation = useRef(0);
  const providerGeneration = useRef(0);
  const checkMailboxes = useServerFn(listHostingerMailboxes);
  const sendWithHostinger = useServerFn(sendHostingerEmail);
  const company = settings
    ? emailCompanyForDocument(
        doc,
        settings,
        new URL("/ain-logo.png", window.location.origin).toString(),
      )
    : undefined;
  const hasRecipient = Boolean(
    splitEmailAddresses(fields.to).length ||
    splitEmailAddresses(fields.cc).length ||
    splitEmailAddresses(fields.bcc).length,
  );
  useEffect(
    () => () => {
      generation.current += 1;
      providerGeneration.current += 1;
    },
    [],
  );

  async function prepare() {
    if (!settings) return;
    const current = ++generation.current;
    setAttachment(null);
    setError("");
    setBusy(true);
    try {
      const fresh = await prepareEmailAttachment(doc, settings);
      if (generation.current === current) setAttachment(fresh);
    } catch (e) {
      if (generation.current === current) {
        const message = e instanceof Error ? e.message : "Could not prepare the PDF.";
        setError(message);
        toast.error(message);
      }
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }
  function show() {
    providerGeneration.current += 1;
    setFields(initialEmailFields(doc));
    setOpen(true);
    setManualAttachments([]);
    setRecentRecipients(readRecentRecipients(historyOwnerId));
    void listCloudSentEmails()
      .then((records) => {
        const cloudRecipients = records
          .flatMap((record) => [...record.recipients, ...record.cc, ...record.bcc])
          .filter((address, index, all) => all.indexOf(address.toLowerCase()) === index);
        setRecentRecipients((current) =>
          [...new Set([...cloudRecipients, ...current])].slice(0, 50),
        );
      })
      .catch(() => {});
    setHostingerReady(false);
    setHostingerChecking(false);
    setSendError("");
    setSentMailbox("");
    setSendBusy(false);
    void prepare();
    if (company) {
      const current = ++providerGeneration.current;
      setHostingerChecking(true);
      void checkMailboxes()
        .then((result) => {
          if (providerGeneration.current !== current) return;
          if (!result.ok) throw new Error(result.error);
          const expected = company.email.toLowerCase();
          if (!result.mailboxes.includes(expected))
            throw new Error(`The Hostinger connection cannot access ${company.email}.`);
          setHostingerReady(true);
        })
        .catch((e) => {
          if (providerGeneration.current === current)
            setSendError(e instanceof Error ? e.message : "Could not check Hostinger.");
        })
        .finally(() => {
          if (providerGeneration.current === current) setHostingerChecking(false);
        });
    }
  }
  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      generation.current += 1;
      providerGeneration.current += 1;
      setAttachment(null);
      setBusy(false);
      setHostingerChecking(false);
      setSendBusy(false);
      setManualAttachments([]);
    }
  }
  function updateFields(patch: Partial<EmailFields>) {
    setFields((current) => ({ ...current, ...patch }));
    setSentMailbox("");
    setSendError("");
  }
  async function addManualAttachments(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files);
    const totalExisting = manualAttachments.reduce((sum, file) => sum + file.size, 0);
    let remaining = 15 * 1024 * 1024 - totalExisting;
    const additions: ManualAttachment[] = [];
    for (const file of selected) {
      if (manualAttachments.length + additions.length >= 10) {
        toast.error("You can attach up to 10 additional files.");
        break;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} exceeds the 10 MB file limit.`);
        continue;
      }
      if (file.size > remaining) {
        toast.error("Additional attachments exceed the 15 MB total limit.");
        break;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      additions.push({
        name: file.name,
        contentType: file.type || "application/octet-stream",
        base64: bytesToEmailBase64(bytes),
        size: file.size,
      });
      remaining -= file.size;
    }
    setManualAttachments((current) => [...current, ...additions]);
  }
  function openWebmail() {
    if (!attachment) return;
    try {
      // Open during the click, never after async generation: avoids blocked tabs.
      const url = "https://mail.hostinger.com/";
      const tab = window.open(url, "_blank");
      if (!tab) throw new Error("Allow pop-ups to open your email provider.");
      tab.opener = null;
      downloadBytes(attachment.bytes, attachment.filename);
      toast.message("PDF downloaded. Attach it in webmail before sending. No email has been sent.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open webmail.");
    }
  }
  async function sendDirect() {
    if (!attachment || !company || !hostingerReady || sendBusy) return;
    setSendBusy(true);
    setSendError("");
    try {
      const normalizedFields = {
        ...fields,
        to: normalizeEmailInput(fields.to),
        cc: normalizeEmailInput(fields.cc),
        bcc: normalizeEmailInput(fields.bcc),
      };
      setFields(normalizedFields);
      let salesSignatureBase64: string | undefined;
      let financeSignatureBase64: string | undefined;
      if (doc.type === "quotation") {
        const signatureResponse = await fetch("/ain-sales-signature.png");
        if (!signatureResponse.ok)
          throw new Error("Could not load the Sales Department email signature.");
        salesSignatureBase64 = bytesToEmailBase64(
          new Uint8Array(await signatureResponse.arrayBuffer()),
        );
      } else {
        const signatureResponse = await fetch("/ain-finance-signature.png");
        if (!signatureResponse.ok)
          throw new Error("Could not load the Finance Department email signature.");
        financeSignatureBase64 = bytesToEmailBase64(
          new Uint8Array(await signatureResponse.arrayBuffer()),
        );
      }
      const result = await sendWithHostinger({
        data: {
          documentType: doc.type,
          fields: normalizedFields,
          company,
          pdfFilename: attachment.filename,
          pdfBase64: bytesToEmailBase64(attachment.bytes),
          ...(salesSignatureBase64 ? { salesSignatureBase64 } : {}),
          ...(financeSignatureBase64 ? { financeSignatureBase64 } : {}),
          customAttachments: manualAttachments.map((file) => ({
            filename: file.name,
            content: file.base64,
            contentType: file.contentType,
            encoding: "base64",
          })),
        },
      });
      if (!result.ok) throw new Error(result.error);
      setSentMailbox(result.mailbox);
      const emailRecord = {
        sentAt: new Date().toISOString(),
        mailbox: result.mailbox,
        recipients: splitEmailAddresses(normalizedFields.to),
        cc: splitEmailAddresses(normalizedFields.cc),
        bcc: splitEmailAddresses(normalizedFields.bcc),
        subject: normalizedFields.subject,
        documentType: doc.type,
        documentNumber: doc.number,
        ...(result.messageId ? { messageId: result.messageId } : {}),
      };
      try {
        rememberSentEmail(historyOwnerId, emailRecord);
        setRecentRecipients(readRecentRecipients(historyOwnerId));
      } catch (error) {
        console.error("Could not update local email recipient history:", error);
        toast.error("Email sent, but local recipient suggestions could not be updated.");
      }
      try {
        await createCloudSentEmail(emailRecord);
        if (user?.id) void queryClient.invalidateQueries({ queryKey: ["sent-emails", user.id] });
      } catch (error) {
        console.error("Could not save shared email history:", error);
        toast.error("Email sent, but shared history could not be saved.");
      }
      toast.success(
        `Hostinger accepted the email from ${result.mailbox}.${result.messageId ? ` Queue ID: ${result.messageId}` : ""}`,
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not send the email.";
      setSendError(message);
      toast.error(message);
    } finally {
      setSendBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={!settings}
        onClick={show}
        className={compact ? "h-8" : undefined}
      >
        <Mail className="h-4 w-4" /> Send Email
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto gap-4 p-0">
          <DialogHeader className="relative overflow-hidden rounded-t-lg border-b border-white/10 bg-gradient-to-br from-[#07162f] via-[#0b2d78] to-[#123f87] px-6 py-5 text-white">
            <Sparkles className="absolute right-6 top-3 h-16 w-16 text-white/[0.06]" />
            <DialogTitle className="flex items-center gap-2 text-lg text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f3b43f] text-[#07162f]">
                <Send className="h-4 w-4" />
              </span>{" "}
              Send Email
            </DialogTitle>
            <DialogDescription className="text-blue-100">
              {doc.number || "Current document"} · Premium Hostinger delivery
            </DialogDescription>
          </DialogHeader>
          <div className="px-6">
            <div
              role="status"
              className="flex min-h-12 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Preparing current PDF…
                </>
              ) : attachment ? (
                <>
                  <FileCheck2 className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 break-words">
                    {attachment.filename} · {(attachment.bytes.length / 1024).toFixed(1)} KB
                  </span>
                </>
              ) : (
                <span className="text-destructive">{error || "PDF unavailable"}</span>
              )}
            </div>
            {error && (
              <Button variant="outline" onClick={() => void prepare()}>
                Retry PDF
              </Button>
            )}
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Additional attachments</p>
                    <p className="text-xs text-slate-500">Up to 10 files · 15 MB total</p>
                  </div>
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#123a78]/20 bg-[#123a78]/5 px-3 text-sm font-medium text-[#123a78] transition hover:bg-[#123a78]/10">
                    <Plus className="h-4 w-4" />
                    Attach files
                    <input
                      type="file"
                      multiple
                      className="sr-only"
                      onChange={(event) => {
                        void addManualAttachments(event.target.files);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
                {manualAttachments.length > 0 && (
                  <div className="mt-3 grid gap-2">
                    {manualAttachments.map((file, index) => (
                      <div
                        key={`${file.name}-${index}`}
                        className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                      >
                        <Paperclip className="h-4 w-4 shrink-0 text-[#123a78]" />
                        <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                          {file.name}
                        </span>
                        <span className="text-xs text-slate-400">
                          {(file.size / 1024).toFixed(0)} KB
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-destructive"
                          aria-label={`Remove ${file.name}`}
                          onClick={() =>
                            setManualAttachments((current) =>
                              current.filter((_, itemIndex) => itemIndex !== index),
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 to-slate-50 p-3">
                <p className="text-sm text-slate-600">
                  Sending from <strong className="text-[#123a78]">{company?.email}</strong>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  The PDF and branded signature are prepared automatically.
                </p>
              </div>
              {hostingerChecking && (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking {company?.email}…
                </p>
              )}
              {hostingerReady && !sentMailbox && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" /> {company?.email} is ready to send
                </p>
              )}
              <Field label="Recipient" htmlFor="email-to">
                <AddressField
                  id="email-to"
                  value={fields.to}
                  recipients={recentRecipients}
                  placeholder="recipient@company.com"
                  onChange={(value) => updateFields({ to: value })}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="CC" htmlFor="email-cc">
                  <AddressField
                    id="email-cc"
                    value={fields.cc}
                    recipients={recentRecipients}
                    placeholder="Paste multiple emails here"
                    onChange={(value) => updateFields({ cc: value })}
                  />
                </Field>
                <Field label="BCC" htmlFor="email-bcc">
                  <AddressField
                    id="email-bcc"
                    value={fields.bcc}
                    recipients={recentRecipients}
                    placeholder="Paste multiple emails here"
                    onChange={(value) => updateFields({ bcc: value })}
                  />
                </Field>
              </div>
              <Field label="Subject" htmlFor="email-subject">
                <Input
                  id="email-subject"
                  value={fields.subject}
                  onChange={(e) => updateFields({ subject: e.target.value })}
                />
              </Field>
              <Field label="Message" htmlFor="email-message">
                <Textarea
                  id="email-message"
                  rows={4}
                  value={fields.message}
                  onChange={(e) => updateFields({ message: e.target.value })}
                />
              </Field>
              {company && (
                <div
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                  aria-label="Company email signature"
                >
                  <p className="border-b bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Company signature included
                  </p>
                  <div className="p-4">
                    <p className="text-lg font-bold text-[#0b2d78]">{company.name}</p>
                    <p className="mt-1 font-bold italic text-[#008a45]">
                      {doc.type === "quotation" ? "Sales Department" : "Finance Department"}
                    </p>
                    <p className="mt-1 text-xs italic text-slate-500">
                      Reliable Sourcing. Trusted Partnerships. Lasting Value.
                    </p>
                    <div className="mt-2 space-y-1 text-xs">
                      <p>
                        <a
                          className="font-medium text-[#0b2d78] no-underline"
                          href="tel:+971564891899"
                        >
                          📞 +971 56 489 1899
                        </a>
                      </p>
                      <p>
                        <a
                          className="font-medium text-[#008a45] no-underline"
                          href={`mailto:${company.email}`}
                        >
                          ✉️ {company.email}
                        </a>
                      </p>
                      <p>
                        <a
                          className="font-medium text-[#008a45] no-underline"
                          href="mailto:aintradegen@gmail.com"
                        >
                          ✉️ aintradegen@gmail.com
                        </a>
                      </p>
                      <p>
                        <a
                          className="font-medium text-[#008a45] no-underline"
                          href="https://www.aingeneraltrading.com"
                        >
                          🌐 www.aingeneraltrading.com
                        </a>
                      </p>
                    </div>
                    <img
                      src={
                        doc.type === "quotation"
                          ? "/ain-sales-signature.png"
                          : "/ain-finance-signature.png"
                      }
                      alt={`${doc.type === "quotation" ? "Sales" : "Finance"} Department signature`}
                      className="mt-3 block w-full max-w-[720px]"
                    />
                  </div>
                </div>
              )}
              {sentMailbox && (
                <p role="status" className="rounded-md border bg-muted p-3 text-sm">
                  Hostinger accepted the email from <strong>{sentMailbox}</strong> for delivery.
                  Delivery failures after acceptance are not reported to this app.
                </p>
              )}
              {sendError && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {sendError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  className="min-w-28"
                  disabled={
                    !attachment ||
                    busy ||
                    sendBusy ||
                    hostingerChecking ||
                    !hostingerReady ||
                    !hasRecipient ||
                    Boolean(sentMailbox)
                  }
                  onClick={() => void sendDirect()}
                >
                  {sendBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {sendBusy ? "Sending…" : sentMailbox ? "Email accepted" : "Send now"}
                </Button>
                <Button
                  variant="outline"
                  disabled={!attachment || busy || sendBusy}
                  onClick={openWebmail}
                >
                  <ExternalLink className="h-4 w-4" />
                  Open Hostinger
                </Button>
                <Button
                  variant="outline"
                  disabled={!attachment || busy || sendBusy}
                  onClick={() => {
                    if (!attachment) return;
                    try {
                      downloadEmailFile(fields, attachment, company);
                      toast.message(
                        "Unsent email file downloaded with the PDF and branded signature attached. Open it in a compatible mail app; no webmail draft was created.",
                      );
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Could not prepare email file.");
                    }
                  }}
                >
                  <Paperclip className="h-4 w-4" /> Download email file
                </Button>
                <Button
                  variant="ghost"
                  disabled={!attachment || busy || sendBusy}
                  onClick={() => {
                    if (attachment) downloadBytes(attachment.bytes, attachment.filename);
                  }}
                >
                  <Download className="h-4 w-4" />
                  PDF
                </Button>
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `To: ${fields.to}\nCC: ${fields.cc}\nBCC: ${fields.bcc}\nSubject: ${fields.subject}\n\n${emailMessageWithSignature(fields.message, company)}`,
                      );
                      toast.success("Email fields and company signature copied.");
                    } catch {
                      toast.error("Could not copy. Select and copy the fields manually.");
                    }
                  }}
                >
                  <Copy className="h-4 w-4" />
                  Copy fields
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                The email file includes the exact PDF and an HTML company signature with your logo.
                Direct Hostinger sending attaches both automatically; webmail still requires manual
                attachment.
              </p>
            </>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
