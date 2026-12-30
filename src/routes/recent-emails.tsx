import { PageHeader } from "@/components/app/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listCloudSentEmails,
  softDeleteCloudSentEmail,
  type CloudSentEmailRecord,
} from "@/lib/email-history";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, Mail, RefreshCw, Trash2 } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAccount } from "@/components/app/AccountControls";
import { ownerListMembers } from "@/lib/workspace-access";

export const Route = createFileRoute("/recent-emails")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Recent Emails — AIN General Trading LLC" }],
  }),
  component: RecentEmailsPage,
});

function RecentEmailsPage() {
  const account = useAccount();
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["sent-emails", account.user?.id],
    queryFn: listCloudSentEmails,
    enabled: !!account.user && account.access?.status === "approved",
  });
  const membersQuery = useQuery({
    queryKey: ["workspace-members", account.user?.id],
    queryFn: ownerListMembers,
    enabled: account.access?.isOwner === true,
  });
  const canDelete = account.access?.status === "approved" && account.access.isOwner;
  const memberEmails = new Map(
    (membersQuery.data ?? []).map((member) => [member.user_id, member.email]),
  );
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const remove = useMutation({
    mutationFn: (id: string) => {
      if (account.access?.status !== "approved" || !account.access.isOwner) {
        throw new Error("Only the workspace owner can delete email records.");
      }
      return softDeleteCloudSentEmail(id);
    },
    onSuccess: () => {
      toast.success("Email record deleted.");
      void queryClient.invalidateQueries({ queryKey: ["sent-emails", account.user?.id] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not delete email record."),
  });
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) =>
      [row.mailbox, row.subject, row.documentNumber, ...row.recipients, ...row.cc, ...row.bcc].some(
        (value) => value.toLowerCase().includes(query),
      ),
    );
  }, [rows, search]);

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function deleteRecord(row: CloudSentEmailRecord) {
    if (account.access?.status !== "approved" || !account.access.isOwner) {
      toast.error("Only the workspace owner can delete email records.");
      return;
    }
    if (
      !window.confirm(
        `Delete the email record for ${row.documentNumber || row.subject || "this email"}?`,
      )
    )
      return;
    remove.mutate(row.id);
  }

  const accessMessage =
    account.loading || account.accessLoading
      ? "Checking workspace access…"
      : !account.user
        ? "Sign in to view shared email history."
        : account.access?.status !== "approved"
          ? "Approved workspace access is required to view email history."
          : null;

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-6 sm:px-6">
      <PageHeader
        eyebrow="Email Records"
        title="Recent Emails"
        description="Track email records shared with approved workspace members."
        actions={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh recent emails"
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        }
      />
      <div className="rounded-xl border bg-card p-4 shadow-card">
        <Input
          aria-label="Search recent emails"
          placeholder="Search recipient, subject or document number"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <section className="overflow-hidden rounded-xl border bg-card shadow-card">
        {accessMessage ? (
          <p className="p-6 text-sm text-muted-foreground">{accessMessage}</p>
        ) : query.isError ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {query.error instanceof Error
              ? query.error.message
              : "Email history could not be loaded."}
          </p>
        ) : query.isLoading ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Loading shared email history…
          </p>
        ) : (
          <>
            {account.access?.isOwner && membersQuery.isError && (
              <p role="alert" className="p-3 text-sm text-destructive">
                Member emails could not be loaded. Sender IDs are shown instead.
              </p>
            )}
            <Table>
              <TableHeader>
                <TableRow className="bg-surface [&>th]:text-[11px] [&>th]:font-semibold [&>th]:uppercase [&>th]:tracking-wider">
                  <TableHead className="w-10" />
                  <TableHead>Sent</TableHead>
                  <TableHead>Sent by</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>Recipients</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Document</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <Fragment key={row.id}>
                    <TableRow>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={
                            expanded.has(row.id) ? "Hide email details" : "View email details"
                          }
                          onClick={() => toggle(row.id)}
                        >
                          {expanded.has(row.id) ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(row.sentAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">
                        {account.access?.isOwner
                          ? memberEmails.get(row.sender_user_id) || row.sender_user_id
                          : "Workspace member"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-medium">{row.mailbox}</TableCell>
                      <TableCell className="max-w-[300px] truncate">
                        {row.recipients.join(", ") || "—"}
                        {row.cc.length ? `; CC: ${row.cc.join(", ")}` : ""}
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate">{row.subject || "—"}</TableCell>
                      <TableCell>
                        <span className="font-mono text-xs">
                          {row.documentNumber || row.documentType}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                          >
                            <Mail className="mr-1 h-3 w-3" />
                            Accepted
                          </Badge>
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive"
                              aria-label="Delete email record"
                              onClick={() => deleteRecord(row)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                    {expanded.has(row.id) && (
                      <TableRow>
                        <TableCell colSpan={8} className="bg-muted/30 p-4">
                          <div className="grid gap-3 text-sm sm:grid-cols-2">
                            <p>
                              <span className="text-muted-foreground">To:</span>{" "}
                              <span className="break-all font-medium">
                                {row.recipients.join(", ") || "—"}
                              </span>
                            </p>
                            <p>
                              <span className="text-muted-foreground">CC:</span>{" "}
                              <span className="break-all">{row.cc.join(", ") || "—"}</span>
                            </p>
                            <p>
                              <span className="text-muted-foreground">BCC:</span>{" "}
                              <span className="break-all">{row.bcc.join(", ") || "—"}</span>
                            </p>
                            <p>
                              <span className="text-muted-foreground">Queue ID:</span>{" "}
                              <span className="break-all font-mono text-xs">
                                {row.messageId || "—"}
                              </span>
                            </p>
                            <p className="sm:col-span-2">
                              <span className="text-muted-foreground">Subject:</span>{" "}
                              <span className="font-medium">{row.subject || "—"}</span>
                            </p>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))}
                {!filtered.length && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                      No sent email records match your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </>
        )}
      </section>
    </div>
  );
}
