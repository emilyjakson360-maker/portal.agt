import { PageHeader } from '@/components/app/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAccount } from '@/components/app/AccountControls';
import { readSentEmails, type SentEmailRecord } from '@/lib/email-history';
import { createFileRoute } from '@tanstack/react-router';
import { Mail, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';

export const Route = createFileRoute('/recent-emails')({
  ssr: false,
  head: () => ({
    meta: [{ title: 'Recent Emails — AIN General Trading LLC' }],
  }),
  component: RecentEmailsPage,
});

function RecentEmailsPage() {
  const { user } = useAccount();
  const [search, setSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const ownerId = user?.id || 'local';
  const rows = useMemo(() => readSentEmails(ownerId), [ownerId, refreshKey]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(row => [
      row.mailbox,
      row.subject,
      row.documentNumber,
      ...row.recipients,
      ...row.cc,
      ...row.bcc,
    ].some(value => value.toLowerCase().includes(query)));
  }, [rows, search]);

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-6 sm:px-6">
      <PageHeader
        eyebrow="Email Records"
        title="Recent Emails"
        description="Track delivered-send requests and recipient addresses saved on this device."
        actions={<Button variant="ghost" size="icon" aria-label="Refresh recent emails" onClick={() => setRefreshKey(value => value + 1)}><RefreshCw className="h-4 w-4" /></Button>}
      />
      <div className="rounded-xl border bg-card p-4 shadow-card">
        <Input aria-label="Search recent emails" placeholder="Search recipient, subject or document number" value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <section className="overflow-hidden rounded-xl border bg-card shadow-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface [&>th]:text-[11px] [&>th]:font-semibold [&>th]:uppercase [&>th]:tracking-wider">
              <TableHead>Sent</TableHead>
              <TableHead>From</TableHead>
              <TableHead>Recipients</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Document</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(row => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(row.sentAt).toLocaleString()}</TableCell>
                <TableCell className="whitespace-nowrap font-medium">{row.mailbox}</TableCell>
                <TableCell className="max-w-[300px] truncate">{row.recipients.join(', ') || '—'}{row.cc.length ? `; CC: ${row.cc.join(', ')}` : ''}</TableCell>
                <TableCell className="max-w-[260px] truncate">{row.subject || '—'}</TableCell>
                <TableCell><span className="font-mono text-xs">{row.documentNumber || row.documentType}</span></TableCell>
                <TableCell><Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700"><Mail className="mr-1 h-3 w-3" />Accepted</Badge></TableCell>
              </TableRow>
            ))}
            {!filtered.length && (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">No sent email records match your search.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
