import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as store from "./store";
import type { Customer, DocumentRecord, Settings } from "./types";
import { useAccount } from "@/components/app/AccountControls";
import { clearProfitLossSessionCache } from "./profit-loss-session-cache";

export const qk = {
  documents: ["documents"],
  customers: ["customers"],
  settings: ["settings"],
} as const;

export function useDocuments(enabled = true) {
  return useQuery({
    queryKey: qk.documents,
    queryFn: store.listDocuments,
    enabled,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
export function useCustomers() {
  return useQuery({ queryKey: qk.customers, queryFn: store.listCustomers });
}
export function useSettings() {
  return useQuery({ queryKey: qk.settings, queryFn: store.getSettings });
}

export function useSaveDocument() {
  const qc = useQueryClient();
  const { user } = useAccount();
  return useMutation({
    mutationFn: (d: DocumentRecord) => store.putDocument(d),
    onSuccess: () => {
      if (user?.id) clearProfitLossSessionCache(user.id);
      qc.invalidateQueries({ queryKey: qk.documents });
      qc.invalidateQueries({ queryKey: ["local-documents"] });
      qc.invalidateQueries({ queryKey: ["local-document-history"] });
      qc.invalidateQueries({ queryKey: ["document"] });
      qc.invalidateQueries({ queryKey: ["profit-loss-records"] });
    },
  });
}
export function useDeleteDocument() {
  const qc = useQueryClient();
  const { user, access } = useAccount();
  return useMutation({
    mutationFn: (id: string) => {
      if (!user || access?.status !== "approved" || !access.isOwner) {
        throw new Error("Only the workspace owner can delete documents.");
      }
      return store.deleteDocument(id);
    },
    onSuccess: () => {
      if (user?.id) clearProfitLossSessionCache(user.id);
      qc.invalidateQueries({ queryKey: qk.documents });
      qc.invalidateQueries({ queryKey: ["local-documents"] });
      qc.invalidateQueries({ queryKey: ["local-document-history"] });
      qc.invalidateQueries({ queryKey: ["document"] });
      qc.invalidateQueries({ queryKey: ["profit-loss-records"] });
    },
  });
}
export function useSaveCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (c: Customer) => store.putCustomer(c),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.customers }),
  });
}
export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => store.deleteCustomer(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.customers }),
  });
}
export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: Settings) => store.saveSettings(s),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.settings }),
  });
}
