/**
 * Builds a document number from a format string.
 * Tokens: {SEQ} running number (zero padded), {YYYY} year, {YY} short year, {MM} month.
 * If the format has no {SEQ}, the number is appended at the end.
 */
export function formatDocNumber(format: string, seq: number, pad: number, date: Date = new Date()): string {
  const seqStr = String(Math.max(0, Math.floor(seq))).padStart(Math.max(0, Math.min(10, pad)), "0");
  const fmt = format.includes("{SEQ}") ? format : `${format}{SEQ}`;
  return fmt
    .replaceAll("{YYYY}", String(date.getFullYear()))
    .replaceAll("{YY}", String(date.getFullYear()).slice(-2))
    .replaceAll("{MM}", String(date.getMonth() + 1).padStart(2, "0"))
    .replaceAll("{SEQ}", seqStr);
}

export function formatTaxInvoiceNumber(sequence: number, date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);
  return `INV-AGT-${String(Math.max(1, Math.floor(sequence))).padStart(5, "0")}-${month}-${year}`;
}

export function isTaxInvoiceNumberFormat(value: string): boolean {
  const clean = value.trim().toUpperCase();
  if (clean.length > 100) return false;
  const match = /^INV-AGT-(\d{5,})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return false;
  const sequence = match[1];
  const month = Number(match[2]);
  return !!sequence && BigInt(sequence) > 0n && BigInt(sequence).toString().padStart(5, "0") === sequence && month >= 1 && month <= 12;
}
