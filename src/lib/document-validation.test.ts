import { describe, expect, it } from 'vitest';
import { blankDocument, DEFAULT_SETTINGS } from './defaults';
import { validateDocument } from './document-validation';
import { formatTaxInvoiceNumber, isTaxInvoiceNumberFormat } from './numbering';
const doc = blankDocument('tax_invoice', DEFAULT_SETTINGS);
const valid = { ...doc, automatic_number: false, customer: { ...doc.customer, company_name: 'Test' }, items: [{ ...doc.items[0], id: 'item', description: 'Valve', details: '', quantity: 2, unit: 'Nos.', unit_price: 100 }] };
describe('Document save rules', () => {
  it('uses the dated invoice format and preserves delivery-note numbering', () => {
    expect(doc.number).toMatch(/^INV-AGT-00001-\d{2}-\d{2}$/);
    expect(blankDocument('delivery_note', DEFAULT_SETTINGS).number).toBe('DN-AGT-00010');
    expect(formatTaxInvoiceNumber(1, new Date(2027, 0, 3))).toBe('INV-AGT-00001-01-27');
  });
  it('rejects manual invoice numbers outside the dated format', () => {
    expect(validateDocument(valid)).toBeNull();
    expect(validateDocument({ ...valid, number: 'INV-AGT-00010' })).not.toBeNull();
    expect(validateDocument({ ...valid, number: 'INV-AGT-00001-13-27' })).not.toBeNull();
    expect(validateDocument({ ...valid, number: 'DN-AGT-00010' })).not.toBeNull();
  });
  it('allows longer sequences but rejects noncanonical padding and zero', () => {
    expect(isTaxInvoiceNumberFormat('INV-AGT-100000-01-27')).toBe(true);
    expect(isTaxInvoiceNumberFormat('INV-AGT-000010-01-27')).toBe(false);
    expect(isTaxInvoiceNumberFormat('INV-AGT-00000-01-27')).toBe(false);
  });
  it('requires a customer company name', () => { expect(validateDocument({ ...valid, customer: { ...valid.customer, company_name: '' } })).not.toBeNull(); });
  it('requires product descriptions and positive quantities', () => { expect(validateDocument({ ...valid, items: [{ ...valid.items[0], id: 'item', description: '', details: '', quantity: 0, unit: 'Nos.', unit_price: 100 }] })).not.toBeNull(); });
  it('rejects negative prices', () => { expect(validateDocument({ ...valid, items: [{ id: 'item', description: 'Valve', details: '', quantity: 2, unit: 'Nos.', unit_price: -1 }] })).not.toBeNull(); });
});