import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/components/app/AccountControls";
import type { ProfitLossRecord, ProfitLossRecordInput } from "./profit-loss";
import { listProfitLossRecords as listLegacyProfitLossRecords } from "./profit-loss";
import {
  clearProfitLossSessionCache,
  readProfitLossSessionCache,
  writeProfitLossSessionCache,
} from "./profit-loss-session-cache";
import {
  createProfitLossRecord,
  deleteProfitLossRecord,
  listProfitLossRecords,
  updateProfitLossRecord,
} from "./profit-loss-cloud";

export const profitLossQueryKey = ["profit-loss-records"] as const;

const refreshRequiredUserIds = new Set<string>();

function requireFreshRecords(userId: string): void {
  refreshRequiredUserIds.add(userId);
  try {
    clearProfitLossSessionCache(userId);
  } catch (error) {
    console.error("Could not clear the cached Profit & Loss records.", error);
  }
}

async function loadProfitLossRecords(
  userId: string,
  signal: AbortSignal,
): Promise<ProfitLossRecord[]> {
  if (!refreshRequiredUserIds.has(userId)) {
    try {
      const cached = readProfitLossSessionCache(userId);
      if (cached) return cached.records;
    } catch (error) {
      console.error("Could not read the cached Profit & Loss records.", error);
      requireFreshRecords(userId);
    }
  }

  let records: ProfitLossRecord[];
  try {
    records = await Promise.race([
      listProfitLossRecords(signal),
      new Promise<never>((_, reject) => {
        const timeout = setTimeout(() => reject(new Error("Cloud Profit & Loss loading timed out.")), 3000);
        signal.addEventListener("abort", () => {
          clearTimeout(timeout);
        }, { once: true });
      }),
    ]);
  } catch (error) {
    const cached = readProfitLossSessionCache(userId);
    if (cached) return cached.records;
    try {
      const legacy = await listLegacyProfitLossRecords();
      if (legacy.length) return legacy;
    } catch (legacyError) {
      console.error("Could not load Profit & Loss records from Cloud or local backup.", error, legacyError);
    }
    throw error;
  }
  try {
    writeProfitLossSessionCache(userId, records);
    refreshRequiredUserIds.delete(userId);
  } catch (error) {
    refreshRequiredUserIds.add(userId);
    console.error("Could not cache the Profit & Loss records for this session.", error);
  }
  return records;
}

export function useProfitLossRecords(enabled = true) {
  const { user, access } = useAccount();
  const query = useQuery({
    queryKey: [...profitLossQueryKey, user?.id],
    queryFn: ({ signal }) => {
      if (!user?.id) throw new Error("Sign in to load Profit & Loss records.");
      return loadProfitLossRecords(user.id, signal);
    },
    enabled: enabled && !!user && access?.status === "approved",
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const { refetch } = query;

  const refresh = useCallback(async () => {
    if (user?.id) requireFreshRecords(user.id);
    return refetch();
  }, [refetch, user?.id]);

  return { ...query, refresh };
}

function useRecordMutation<TInput>(mutationFn: (input: TInput) => Promise<unknown>) {
  const queryClient = useQueryClient();
  const { user } = useAccount();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      if (user?.id) requireFreshRecords(user.id);
      return queryClient.invalidateQueries({ queryKey: profitLossQueryKey });
    },
  });
}

export function useCreateProfitLossRecord() {
  return useRecordMutation((input: ProfitLossRecordInput) => createProfitLossRecord(input));
}

export function useUpdateProfitLossRecord() {
  return useRecordMutation(({ id, input }: { id: string; input: ProfitLossRecordInput }) =>
    updateProfitLossRecord(id, input),
  );
}

export function useDeleteProfitLossRecord() {
  return useRecordMutation((id: string) => deleteProfitLossRecord(id));
}
