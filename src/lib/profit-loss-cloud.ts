import { supabase } from "@/integrations/supabase/client";
import {
  listProfitLossRecords as listLegacyRecords,
  normalizeInput,
  defaultInvoiceCosts,
  type ProfitLossRecord,
  type ProfitLossRecordInput,
} from "./profit-loss";
import { computeTotals } from "./calc";
import type { DocumentRecord } from "./types";

const PAGE_SIZE = 500;

// Keep the original browser data as a backup. Never overwrite a shared edit or
// resurrect a deleted row when another browser imports the same legacy record.
async function importLegacyRecords(signal?: AbortSignal): Promise<void> {
  const legacy = await listLegacyRecords();
  if (!legacy.length) return;
  for (let offset = 0; offset < legacy.length; offset += PAGE_SIZE) {
    const batch = legacy.slice(offset, offset + PAGE_SIZE);
    // The database is authoritative, including deleted rows. A stale browser
    // marker must never prevent an existing local record from reaching Cloud.
    const existingRequest = supabase.from("profit_loss_records").select("id")
      .in("id", batch.map((record) => record.id));
    const { data: existing, error: readError } = await (signal ? existingRequest.abortSignal(signal) : existingRequest);
    if (readError) throw new Error(readError.message);
    const storedIds = new Set(existing.map((record) => record.id));
    const missing = batch.filter((record) => !storedIds.has(record.id));
    if (!missing.length) continue;
    const request = supabase.from("profit_loss_records").upsert(missing, { onConflict: "id", ignoreDuplicates: true });
    const { error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw new Error(error.message);
  }
}

function invoiceAmount(doc: DocumentRecord): number {
  const totals = computeTotals(doc.items ?? [], doc.discount ?? 0, doc.vat_enabled !== false, doc.vat_rate);
  const amount = totals.total;
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

async function importExistingTaxInvoices(signal?: AbortSignal): Promise<void> {
  const existing = new Set<string>();
  const existingNumbers = new Set<string>();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const request = supabase.from("profit_loss_records").select("id,invoice_number")
      .is("deleted_at", null).order("id").range(offset, offset + PAGE_SIZE - 1);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw new Error(error.message);
    for (const record of data ?? []) {
      existing.add(record.id);
      existingNumbers.add(record.invoice_number.trim().toLowerCase());
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  const missing: ProfitLossRecordInput & { id: string; created_at: string; updated_at: string }[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const request = supabase.from("cloud_documents").select("id,data,deleted_at")
      .is("deleted_at", null).order("id").range(offset, offset + PAGE_SIZE - 1);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const doc = row.data as unknown as DocumentRecord;
      if (!doc || doc.type !== "tax_invoice") continue;
      const number = String(doc.number ?? "").trim();
      if (!number || existing.has(row.id) || existingNumbers.has(number.toLowerCase())) continue;
      const now = new Date().toISOString();
      missing.push({
        id: row.id,
        customer_name: String(doc.customer?.company_name ?? "").trim() || "Unnamed customer",
        invoice_number: number,
        po_number: String(doc.reference ?? doc.quotation_ref ?? "").trim(),
        invoice_date: /^\d{4}-\d{2}-\d{2}$/.test(doc.date) ? doc.date : now.slice(0, 10),
        invoice_amount: invoiceAmount(doc),
        costs: defaultInvoiceCosts(invoiceAmount(doc)),
        created_at: doc.created_at || now,
        updated_at: doc.updated_at || now,
      });
      existing.add(row.id);
      existingNumbers.add(number.toLowerCase());
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  if (!missing.length) return;
  const request = supabase.from("profit_loss_records").upsert(missing, { onConflict: "id", ignoreDuplicates: true });
  const { error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.message);
}

export async function listProfitLossRecords(signal?: AbortSignal): Promise<ProfitLossRecord[]> {
  await importLegacyRecords(signal);
  await importExistingTaxInvoices(signal);
  const records: ProfitLossRecord[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const request = supabase.from("profit_loss_records").select("*")
      .is("deleted_at", null).order("invoice_date", { ascending: false })
      .order("id").range(offset, offset + PAGE_SIZE - 1);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw new Error(error.message);
    records.push(...data);
    if (data.length < PAGE_SIZE) return records;
  }
}

export async function syncTaxInvoiceProfitLoss(doc: DocumentRecord): Promise<void> {
  const number = String(doc.number ?? "").trim();
  if (doc.type !== "tax_invoice" || !number) return;

  const { data: existing, error: existingError } = await supabase
    .from("profit_loss_records")
    .select("id")
    .eq("invoice_number", number)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) return;

  const amount = invoiceAmount(doc);
  const now = new Date().toISOString();
  const row = normalizeInput({
    customer_name: String(doc.customer?.company_name ?? "").trim() || "Unnamed customer",
    invoice_number: number,
    po_number: String(doc.reference ?? doc.quotation_ref ?? "").trim(),
    invoice_date: /^\d{4}-\d{2}-\d{2}$/.test(doc.date) ? doc.date : now.slice(0, 10),
    invoice_amount: amount,
    costs: defaultInvoiceCosts(amount),
  });

  const { error } = await supabase.from("profit_loss_records").upsert({
    ...row,
    id: doc.id,
    created_at: doc.created_at || now,
    updated_at: now,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function createProfitLossRecord(input: ProfitLossRecordInput): Promise<ProfitLossRecord> {
  const { data, error } = await supabase.from("profit_loss_records")
    .insert({ ...normalizeInput(input), id: crypto.randomUUID() }).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateProfitLossRecord(id: string, input: ProfitLossRecordInput): Promise<ProfitLossRecord> {
  const { data, error } = await supabase.from("profit_loss_records")
    .update({ ...normalizeInput(input), updated_at: new Date().toISOString() })
    .eq("id", id).is("deleted_at", null).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteProfitLossRecord(id: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase.from("profit_loss_records")
    .update({ deleted_at: now, updated_at: now }).eq("id", id).is("deleted_at", null).select("id").single();
  if (error) throw new Error(error.message);
}