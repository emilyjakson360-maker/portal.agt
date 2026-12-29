import { describe, expect, it } from "vitest";
import { countUnreadActivities, type RecentActivity } from "./recent-activity";

function activity(id: string, occurredAt: string): RecentActivity {
  return {
    id,
    action: "Created",
    subject: "Tax invoice INV-AGT-00010",
    detail: "Customer",
    occurredAt,
    href: "/documents",
  };
}

describe("countUnreadActivities", () => {
  it("counts every activity before the user has opened notifications", () => {
    const items = [activity("one", "2026-12-29T10:00:00Z")];
    expect(countUnreadActivities(items, null)).toBe(1);
  });

  it("counts only activity newer than the user's last-seen timestamp", () => {
    const items = [
      activity("old", "2026-12-29T09:00:00Z"),
      activity("new", "2026-12-29T11:00:00Z"),
    ];
    expect(countUnreadActivities(items, "2026-12-29T10:00:00Z")).toBe(1);
  });

  it("treats an invalid last-seen timestamp as unread", () => {
    const items = [activity("one", "2026-12-29T10:00:00Z")];
    expect(countUnreadActivities(items, "invalid")).toBe(1);
  });
});
