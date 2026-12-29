import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useProfitLossRecords } from "./profit-loss-queries";
import { clearProfitLossSessionCache } from "./profit-loss-session-cache";
import type { ProfitLossRecord } from "./profit-loss";

const mocks = vi.hoisted(() => ({
  account: { user: { id: "owner" }, access: { status: "approved", isOwner: true } },
  list: vi.fn(),
}));
vi.mock("@/components/app/AccountControls", () => ({ useAccount: () => mocks.account }));
vi.mock("./profit-loss-cloud", () => ({
  listProfitLossRecords: mocks.list,
  createProfitLossRecord: vi.fn(),
  updateProfitLossRecord: vi.fn(),
  deleteProfitLossRecord: vi.fn(),
}));

const shared: ProfitLossRecord[] = [
  {
    id: "finance-1",
    customer_name: "Example Customer",
    invoice_number: "INV-001",
    po_number: "PO-001",
    invoice_date: "2026-11-15",
    invoice_amount: 1000,
    costs: [500, 200, 100],
    created_at: "2026-11-15T00:00:00.000Z",
    updated_at: "2026-11-15T00:00:00.000Z",
  },
];

beforeEach(() => {
  mocks.account = { user: { id: "owner" }, access: { status: "approved", isOwner: true } };
  mocks.list.mockResolvedValue(shared);
});

afterEach(() => {
  cleanup();
  for (const userId of ["owner", "approved-member", "restricted-member"]) {
    clearProfitLossSessionCache(userId);
  }
  vi.clearAllMocks();
});

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useProfitLossRecords(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

describe("financial dashboard membership access", () => {
  it.each([
    { id: "owner", isOwner: true },
    { id: "approved-member", isOwner: false },
  ])("shows the same shared data to $id", async ({ id, isOwner }) => {
    mocks.account = { user: { id }, access: { status: "approved", isOwner } };
    const { result } = mount();
    await waitFor(() => expect(result.current.data).toEqual(shared));
    expect(mocks.list).toHaveBeenCalledOnce();
  });

  it("reuses the approved user's session cache and refetches only on request", async () => {
    const first = mount();
    await waitFor(() => expect(first.result.current.data).toEqual(shared));
    first.unmount();

    mocks.list.mockClear();
    const second = mount();
    await waitFor(() => expect(second.result.current.data).toEqual(shared));
    expect(mocks.list).not.toHaveBeenCalled();

    await second.result.current.refresh();
    await waitFor(() => expect(mocks.list).toHaveBeenCalledOnce());
  });

  it.each(["pending", "rejected", "revoked"])(
    "does not load financial data for %s members",
    async (status) => {
      mocks.account = { user: { id: "restricted-member" }, access: { status, isOwner: false } };
      const { result } = mount();
      expect(result.current.fetchStatus).toBe("idle");
      expect(result.current.data).toBeUndefined();
      expect(mocks.list).not.toHaveBeenCalled();
    },
  );
});
