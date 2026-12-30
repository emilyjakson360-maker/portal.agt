import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';
import type { DocumentRecord, Settings } from './types';

type CloudQuotationRow = Database['public']['Tables']['cloud_quotations']['Row'];

export function cloudError(error: { message: string; code?: string | undefined }): Error {
  if (error.code === '23505') return new Error('This number has already been used and remains permanently reserved.');
  if (error.code === '42501' || error.code === 'PGRST301') return new Error('Please sign in again to access your documents.');
  if (error.message.includes('fetch') || error.message.includes('Network')) return new Error('Cannot reach document storage. Check your connection and try again.');
  return new Error(error.message);
}
export async function currentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== 'AuthSessionMissingError') throw cloudError(error);
  return data.user;
}
export async function cloudRows() {
  if (!(await currentUser())) return [];
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('cloud_documents').select('*').order('id').range(offset, offset + 499);
    if (error) throw cloudError(error);
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

export async function cloudQuotationRows(): Promise<CloudQuotationRow[]> {
  if (!(await currentUser())) return [];
  const rows: CloudQuotationRow[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('cloud_quotations').select('*').order('id').range(offset, offset + 499);
    if (error) throw cloudError(error);
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

export async function cloudHistory(): Promise<DocumentRecord[]> {
  const [documents, quotations] = await Promise.all([cloudRows(), cloudQuotationRows()]);
  return [
    ...documents.filter(r => !r.deleted_at).map(r => ({ ...(r.data as unknown as DocumentRecord), cloud_saved: true, saved_by: r.owner_id, pdf_settings: r.pdf_settings as unknown as Settings })),
    ...quotations.filter(r => !r.deleted_at).map(r => ({ ...(r.data as unknown as DocumentRecord), cloud_saved: true, saved_by: r.owner_id, pdf_settings: r.pdf_settings as unknown as Settings })),
  ];
}

export async function cloudDocument(id: string) {
  if (!(await currentUser())) return undefined;
  const { data, error } = await supabase.from('cloud_documents').select('*').eq('id', id).maybeSingle();
  if (error) throw cloudError(error);
  if (!data) return undefined;
  if (data.deleted_at) return null;
  return { ...(data.data as unknown as DocumentRecord), cloud_saved: true, saved_by: data.owner_id, pdf_settings: data.pdf_settings as unknown as Settings };
}

export async function cloudQuotation(id: string) {
  if (!(await currentUser())) return undefined;
  const { data, error } = await supabase.from('cloud_quotations').select('*').eq('id', id).maybeSingle();
  if (error) throw cloudError(error);
  if (!data) return undefined;
  if (data.deleted_at) return null;
  return { ...(data.data as unknown as DocumentRecord), cloud_saved: true, saved_by: data.owner_id, pdf_settings: data.pdf_settings as unknown as Settings };
}

export async function saveCloudDocument(doc: DocumentRecord, settings: Settings) {
  const { trade_license_pdf_data: _tradeLicense, vat_certificate_pdf_data: _vatCertificate, ...pdfSettings } = settings;
  const { pdf_settings: _documentSettings, ...cloudDocument } = doc;
  const { data, error } = await supabase.rpc('save_cloud_document', { p_document: cloudDocument as unknown as Json, p_settings: pdfSettings as unknown as Json, p_automatic: doc.automatic_number === true });
  if (error) throw cloudError(error);
  return { ...(data as unknown as DocumentRecord), pdf_settings: pdfSettings };
}

export async function saveCloudQuotation(doc: DocumentRecord, settings: Settings) {
  const { trade_license_pdf_data: _tradeLicense, vat_certificate_pdf_data: _vatCertificate, ...pdfSettings } = settings;
  const { pdf_settings: _documentSettings, ...cloudQuotation } = doc;
  const { data, error } = await supabase.rpc('save_cloud_quotation', {
    p_document: cloudQuotation as unknown as Json,
    p_settings: pdfSettings as unknown as Json,
    p_legacy: false,
  });
  if (error) throw cloudError(error);
  return { ...(data as unknown as DocumentRecord), pdf_settings: pdfSettings };
}

export async function removeCloudDocument(id: string) {
  const { error } = await supabase.rpc('delete_cloud_document', { p_id: id });
  if (error) throw cloudError(error);
}

export async function removeCloudQuotation(id: string) {
  const { error } = await supabase.rpc('delete_cloud_quotation', { p_id: id });
  if (error) throw cloudError(error);
}

export async function copyLocalDocuments(docs: DocumentRecord[], settings: Settings) {
  const { trade_license_pdf_data: _tradeLicense, vat_certificate_pdf_data: _vatCertificate, ...pdfSettings } = settings;
  const cloudDocs = docs.map(({ pdf_settings, ...doc }) => ({ ...doc, ...(pdf_settings ? { pdf_settings: withoutCertificates(pdf_settings) } : {}) }));
  const { data, error } = await supabase.rpc('migrate_local_documents', { p_documents: cloudDocs as unknown as Json, p_settings: pdfSettings as unknown as Json });
  if (error) throw cloudError(error);
  return data;
}

export async function copyLocalQuotations(docs: DocumentRecord[], settings: Settings) {
  const { trade_license_pdf_data: _tradeLicense, vat_certificate_pdf_data: _vatCertificate, ...pdfSettings } = settings;
  const cloudDocs = docs.map(({ pdf_settings, ...doc }) => ({
    ...doc,
    ...(pdf_settings ? { pdf_settings: withoutCertificates(pdf_settings) } : {}),
  }));
  const { data, error } = await supabase.rpc('migrate_local_quotations', {
    p_documents: cloudDocs as unknown as Json,
    p_settings: pdfSettings as unknown as Json,
  });
  if (error) throw cloudError(error);
  return data;
}

function withoutCertificates(settings: Settings): Omit<Settings, 'trade_license_pdf_data' | 'vat_certificate_pdf_data'> {
  const { trade_license_pdf_data: _tradeLicense, vat_certificate_pdf_data: _vatCertificate, ...rest } = settings;
  return rest;
}
export async function nextCloudNumber(type: 'tax_invoice' | 'delivery_note') {
  if (!(await currentUser())) return null;
  const { data, error } = await supabase.rpc('next_document_number', { p_type: type });
  if (error) throw cloudError(error);
  return data;
}

export async function publicDocumentHistory() {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.rpc('list_public_document_history', { p_offset: offset });
    if (error) throw cloudError(error);
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
