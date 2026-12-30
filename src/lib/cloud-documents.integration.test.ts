import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { blankDocument, DEFAULT_SETTINGS } from './defaults';
import type { DocumentRecord } from './types';
import type { Database, Json } from '@/integrations/supabase/types';

const url = process.env['SUPABASE_URL'];
const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
const token = process.env['AIN_TEST_ACCESS_TOKEN'];
const uid = process.env['AIN_TEST_USER_ID'];
const ready = !!url && !!key && !!token && !!uid;
describe.skipIf(!ready)('Cloud atomic numbering and access rules', () => {
  it('saves, edits, reserves deleted numbers, separates sequences, migrates safely, and blocks anonymous access', async () => {
    if (!url || !key || !token || !uid) throw new Error('Test account required');
    const client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const anon = createClient<Database>(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => { const headers = new Headers(init?.headers); headers.delete('Authorization'); headers.set('apikey', key); return fetch(input, { ...init, headers }); } } });
    const created: string[] = [];
    const createdQuotations: string[] = [];
    const make = (type: 'tax_invoice' | 'delivery_note', number?: string): DocumentRecord => {
      const d = blankDocument(type, DEFAULT_SETTINGS);
      return { ...d, ...(number ? { number, automatic_number: false } : {}), customer: { ...d.customer, company_name: 'Integration verification' }, items: [{ id: 'item', description: 'Valve', details: '', quantity: 2, unit: 'Nos.', unit_price: 100 }] };
    };
    const save = async (d: DocumentRecord, automatic = true) => {
      const r = await client.rpc('save_cloud_document', { p_document: d as unknown as Json, p_settings: DEFAULT_SETTINGS as unknown as Json, p_automatic: automatic });
      if (r.error) throw new Error(r.error.message);
      created.push(d.id);
      return r.data as unknown as DocumentRecord;
    };
    try {
      const first = await client.rpc('next_document_number', { p_type: 'tax_invoice' });
      const [a,b] = await Promise.all([save(make('tax_invoice')),save(make('tax_invoice'))]);
      expect(new Set([a.number,b.number]).size).toBe(2);
      expect([a.number,b.number]).toContain(first.data);
      expect(a.number).toMatch(/^INV-AGT-\d{5,}-\d{2}-\d{2}$/);
      expect(a.totals.total).toBe(210);
      const publicHistory = await anon.rpc('list_public_document_history', { p_offset: 0 });
      expect(publicHistory.error).toBeNull();
      const publicRow = publicHistory.data?.find(row => row.serial_number === a.number);
      expect(publicRow).toEqual({ document_type: 'tax_invoice', serial_number: a.number, document_date: a.date });
      expect(Object.keys(publicRow ?? {}).sort()).toEqual(['document_date', 'document_type', 'serial_number']);
      const repeated = await save(a, false);
      expect(repeated.id).toBe(a.id); expect(repeated.number).toBe(a.number);
      const finalized = await save({ ...a, status: 'issued' }, false);
      expect(finalized.status).toBe('issued');
      const count = await client.from('cloud_documents').select('id',{count:'exact'}).eq('id',a.id);
      expect(count.count).toBe(1);
      const altered = await client.rpc('save_cloud_document', { p_document: { ...a, number: 'INV-AGT-99999' } as unknown as Json, p_settings: DEFAULT_SETTINGS as unknown as Json });
      expect(altered.error?.message).toContain('original document number');
      const deletion = await client.rpc('delete_cloud_document',{p_id:a.id}); expect(deletion.error).toBeNull();
      const publicAfterDelete = await anon.rpc('list_public_document_history', { p_offset: 0 });
      expect(publicAfterDelete.data?.some(row => row.serial_number === a.number)).toBe(false);
      const registry = await client.from('document_serial_registry').select('status').eq('original_document_id',a.id).single(); expect(registry.data?.status).toBe('deleted');
      const collision = await client.rpc('save_cloud_document',{p_document:make('tax_invoice',a.number) as unknown as Json,p_settings:DEFAULT_SETTINGS as unknown as Json}); expect(collision.error?.message).toContain('permanently reserved');

      const quotation = blankDocument('quotation', DEFAULT_SETTINGS);
      quotation.number = `QT-INT-${crypto.randomUUID().toUpperCase()}`;
      quotation.customer = { ...quotation.customer, company_name: 'Integration quotation' };
      quotation.items = [{ id: 'item', description: 'Valve', details: '', quantity: 2, unit: 'Nos.', unit_price: 100 }];
      const savedQuotation = await client.rpc('save_cloud_quotation', {
        p_document: quotation as unknown as Json,
        p_settings: DEFAULT_SETTINGS as unknown as Json,
      });
      if (savedQuotation.error) throw new Error(savedQuotation.error.message);
      createdQuotations.push(quotation.id);
      const savedQuote = savedQuotation.data as unknown as DocumentRecord;
      expect(savedQuote.number).toBe(quotation.number);
      expect(savedQuote.totals.total).toBe(210);
      const quotationRow = await client.from('cloud_quotations').select('*').eq('id', quotation.id).single();
      expect(quotationRow.data?.total).toBe(210);
      const directQuotationWrite = await client.from('cloud_quotations').update({ total: 999 }).eq('id', quotation.id);
      expect(directQuotationWrite.error).not.toBeNull();
      const protectedQuotation = await client.from('cloud_quotations').select('total').eq('id', quotation.id).single();
      expect(protectedQuotation.data?.total).toBe(210);
      const quotationCollision = await client.rpc('save_cloud_quotation', {
        p_document: { ...quotation, id: crypto.randomUUID() } as unknown as Json,
        p_settings: DEFAULT_SETTINGS as unknown as Json,
      });
      expect(quotationCollision.error?.message).toContain('permanently reserved');
      const anonymousQuotationRead = await anon.from('cloud_quotations').select('id').eq('id', quotation.id);
      expect(anonymousQuotationRead.data ?? []).toEqual([]);
      const quotationDeletion = await client.rpc('delete_cloud_quotation', { p_id: quotation.id });
      expect(quotationDeletion.error).toBeNull();
      const deletedQuotation = await client.from('cloud_quotations').select('deleted_at').eq('id', quotation.id).single();
      expect(deletedQuotation.data?.deleted_at).not.toBeNull();

      const historicalQuotation = blankDocument('quotation', DEFAULT_SETTINGS);
      historicalQuotation.number = `QT-MIG-${crypto.randomUUID().toUpperCase()}`;
      historicalQuotation.customer = { ...historicalQuotation.customer, company_name: 'Historical quotation' };
      historicalQuotation.items = [{ id: 'item', description: 'Valve', details: '', quantity: 1, unit: 'Nos.', unit_price: 50 }];
      historicalQuotation.pdf_settings = { ...DEFAULT_SETTINGS, company_logo_data: 'historical-quotation-snapshot' };
      const quotationMigration = await client.rpc('migrate_local_quotations', {
        p_documents: [historicalQuotation] as unknown as Json,
        p_settings: DEFAULT_SETTINGS as unknown as Json,
      });
      if (quotationMigration.error) throw new Error(quotationMigration.error.message);
      expect(quotationMigration.data).toBe(1);
      createdQuotations.push(historicalQuotation.id);
      const migratedQuotation = await client.from('cloud_quotations').select('customer_name,pdf_settings').eq('id', historicalQuotation.id).single();
      expect(migratedQuotation.data?.customer_name).toBe('Historical quotation');
      expect(migratedQuotation.data?.pdf_settings).toMatchObject({ company_logo_data: 'historical-quotation-snapshot' });
      const quotationMigrationRetry = await client.rpc('migrate_local_quotations', {
        p_documents: [{ ...historicalQuotation, customer: { ...historicalQuotation.customer, company_name: 'Must not overwrite' } }] as unknown as Json,
        p_settings: DEFAULT_SETTINGS as unknown as Json,
      });
      expect(quotationMigrationRetry.error).toBeNull();
      expect(quotationMigrationRetry.data).toBe(0);
      const unchangedQuotation = await client.from('cloud_quotations').select('customer_name').eq('id', historicalQuotation.id).single();
      expect(unchangedQuotation.data?.customer_name).toBe('Historical quotation');
      const migratedQuotationDeletion = await client.rpc('delete_cloud_quotation', { p_id: historicalQuotation.id });
      expect(migratedQuotationDeletion.error).toBeNull();

      const dnNext = await client.rpc('next_document_number',{p_type:'delivery_note'});
      const dn = await save(make('delivery_note')); expect(dn.number).toBe(dnNext.data); expect(dn.number.startsWith('DN-AGT-')).toBe(true);
      const next = await client.rpc('next_document_number',{p_type:'tax_invoice'});
      if (!next.data) throw new Error('Missing next number');
      const nextParts = /^INV-AGT-(\d+)-(\d{2}-\d{2})$/.exec(next.data);
      if (!nextParts?.[1] || !nextParts[2]) throw new Error('Unexpected next invoice number format');
      const nextInt = BigInt(nextParts[1]);
      const higher = `INV-AGT-${(nextInt+2n).toString().padStart(5,'0')}-${nextParts[2]}`;
      await save(make('tax_invoice',higher),false);
      const advanced = await client.rpc('next_document_number',{p_type:'tax_invoice'}); expect(advanced.data).toBe(`INV-AGT-${(nextInt+3n).toString().padStart(5,'0')}-${nextParts[2]}`);
      const historical = make('delivery_note',`OLD-DN-${crypto.randomUUID().toUpperCase()}`);
      const migration = await client.rpc('migrate_local_documents',{p_documents:[historical] as unknown as Json,p_settings:DEFAULT_SETTINGS as unknown as Json}); expect(migration.error).toBeNull(); created.push(historical.id);
      const migrated = await client.from('cloud_documents').select('*').eq('id',historical.id).single(); expect(migrated.data?.serial_number).toBe(historical.number);
      const retry = await client.rpc('migrate_local_documents',{p_documents:[{...historical,customer:{...historical.customer,company_name:'Do not overwrite'}}] as unknown as Json,p_settings:DEFAULT_SETTINGS as unknown as Json}); expect(retry.error).toBeNull();
      const unchanged = await client.from('cloud_documents').select('customer_name').eq('id',historical.id).single(); expect(unchanged.data?.customer_name).toBe('Integration verification');
      const publicRead = await anon.from('cloud_documents').select('id'); expect(publicRead.data?.length ?? 0).toBe(0);
      const publicWrite = await anon.rpc('save_cloud_document',{p_document:make('tax_invoice') as unknown as Json,p_settings:DEFAULT_SETTINGS as unknown as Json}); expect(publicWrite.error).not.toBeNull();
      await client.from('cloud_documents').update({total:999}).eq('id',b.id);
      const protectedTotal = await client.from('cloud_documents').select('total').eq('id',b.id).single(); expect(protectedTotal.data?.total).toBe(210);
      const foreignRead = await client.from('cloud_documents').select('id').neq('owner_id',uid); expect(foreignRead.data).toEqual([]);
    } finally {
      for (const id of new Set(createdQuotations)) await client.rpc('delete_cloud_quotation',{p_id:id});
      for (const id of new Set(created)) await client.rpc('delete_cloud_document',{p_id:id});
    }
  }, 60000);
});
