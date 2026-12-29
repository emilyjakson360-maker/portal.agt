import { supabase } from "@/integrations/supabase/client";

export type RecentActivity = {
  id: string;
  action: "Created" | "Updated" | "Deleted";
  subject: string;
  detail: string;
  occurredAt: string;
  href: "/" | "/profitloss" | "/documents";
};

export function countUnreadActivities(items: RecentActivity[], lastSeen: string | null): number {
  if (!lastSeen) return items.length;
  const seenTime = Date.parse(lastSeen);
  if (!Number.isFinite(seenTime)) return items.length;
  return items.filter((item) => Date.parse(item.occurredAt) > seenTime).length;
}

const PAGE_SIZE = 500;

function validDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function documentLabel(type: string): string {
  if (type === "tax_invoice") return "Tax invoice";
  if (type === "delivery_note") return "Delivery note";
  return "Document";
}

export async function listRecentWorkspaceActivity(signal?: AbortSignal): Promise<RecentActivity[]> {
  const activities: RecentActivity[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const request = supabase
      .from("cloud_documents")
      .select("id,type,serial_number,customer_name,created_at,updated_at,deleted_at")
      .order("updated_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw new Error(error.message);

    for (const row of data ?? []) {
      const deletedAt = validDate(row.deleted_at);
      const updatedAt = validDate(row.updated_at);
      const createdAt = validDate(row.created_at);
      if (deletedAt) {
        activities.push({
          id: `document-delete:${row.id}:${deletedAt}`,
          action: "Deleted",
          subject: `${documentLabel(row.type)} ${row.serial_number}`,
          detail: row.customer_name,
          occurredAt: deletedAt,
          href: "/documents",
        });
      } else if (updatedAt && createdAt && updatedAt !== createdAt) {
        activities.push({
          id: `document-update:${row.id}:${updatedAt}`,
          action: "Updated",
          subject: `${documentLabel(row.type)} ${row.serial_number}`,
          detail: row.customer_name,
          occurredAt: updatedAt,
          href: "/documents",
        });
      } else if (createdAt) {
        activities.push({
          id: `document-create:${row.id}:${createdAt}`,
          action: "Created",
          subject: `${documentLabel(row.type)} ${row.serial_number}`,
          detail: row.customer_name,
          occurredAt: createdAt,
          href: "/documents",
        });
      }
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const request = supabase
      .from("profit_loss_records")
      .select("id,customer_name,invoice_number,created_at,updated_at,deleted_at")
      .order("updated_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw new Error(error.message);

    for (const row of data ?? []) {
      const deletedAt = validDate(row.deleted_at);
      const updatedAt = validDate(row.updated_at);
      const createdAt = validDate(row.created_at);
      if (deletedAt) {
        activities.push({
          id: `profit-delete:${row.id}:${deletedAt}`,
          action: "Deleted",
          subject: `Profit & Loss record ${row.invoice_number}`,
          detail: row.customer_name,
          occurredAt: deletedAt,
          href: "/profitloss",
        });
      } else if (updatedAt && createdAt && updatedAt !== createdAt) {
        activities.push({
          id: `profit-update:${row.id}:${updatedAt}`,
          action: "Updated",
          subject: `Profit & Loss record ${row.invoice_number}`,
          detail: row.customer_name,
          occurredAt: updatedAt,
          href: "/profitloss",
        });
      } else if (createdAt) {
        activities.push({
          id: `profit-create:${row.id}:${createdAt}`,
          action: "Created",
          subject: `Profit & Loss record ${row.invoice_number}`,
          detail: row.customer_name,
          occurredAt: createdAt,
          href: "/profitloss",
        });
      }
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  return activities
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, 30);
}
