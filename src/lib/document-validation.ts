import type { DocumentRecord } from './types';
import { isTaxInvoiceNumberFormat } from './numbering';
export function validateDocument(doc: DocumentRecord): string | null {
  if (!doc.customer.company_name.trim()) return 'Please enter the customer company name.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.date) || !Number.isFinite(Date.parse(doc.date))) return 'Please enter a valid document date.';
  if (!doc.items.length) return 'Add at least one product.';
  if (doc.items.some(i => !i.description.trim() || !Number.isFinite(i.quantity) || i.quantity <= 0 || !Number.isFinite(i.unit_price) || i.unit_price < 0)) return 'Each product needs a description, positive quantity and nonnegative price.';
  if (!Number.isFinite(doc.discount) || doc.discount < 0 || !Number.isFinite(doc.vat_rate) || doc.vat_rate < 0) return 'Discount and VAT cannot be negative.';
  if (doc.invoice_test_mode) return null;
  if (doc.type !== 'quotation' && !doc.automatic_number && !doc.cloud_saved) {
    if (doc.type === 'tax_invoice' && !isTaxInvoiceNumberFormat(doc.number)) return 'Use INV-AGT-00001-MM-YY format with a valid month.';
    if (doc.type === 'delivery_note') {
      const digits = doc.number.trim().toUpperCase().replace(/^DN-AGT-/, '');
      if (!/^DN-AGT-/.test(doc.number.trim().toUpperCase()) || !/^\d{5,}$/.test(digits) || BigInt(digits).toString().padStart(5, '0') !== digits) return 'Use DN-AGT-00010 format with at least five digits.';
    }
  }
  return null;
}
