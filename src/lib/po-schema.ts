import { z } from "zod";

/**
 * The master Purchase Order record extracted from an image/PDF. It is document-neutral:
 * one PO feeds Quotation, Delivery Note and Tax Invoice through `po-map.ts`.
 * Customer and item field names match the existing JSON import template.
 * Every value is nullable — a value that is not printed on the PO is null, never guessed.
 */

const text = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((v) => (v === null || v === undefined ? null : String(v).trim() || null));

function parseAmount(value: string): number | null {
  let input = value.trim().replace(/\u2212/g, "-");
  if (!input) return null;

  const parenthesized = /^\(.*\)$/.test(input);
  if (parenthesized) input = input.slice(1, -1);
  input = input
    .replace(/(?:AED|USD|EUR|SAR|QAR|KWD|BHD|OMR|INR|GBP|DHS?\.?|د\.إ)/gi, "")
    .replace(/[€£$₹%]/g, "")
    .replace(/[\s\u00a0'’]/g, "");

  const sign = /^[+-]/.test(input) ? input[0] : "";
  let number = sign ? input.slice(1) : input;
  if (!number || !/^[\d.,]+$/.test(number)) return Number.NaN;

  const lastDot = number.lastIndexOf(".");
  const lastComma = number.lastIndexOf(",");
  let decimalSeparator: string | null = null;
  if (lastDot >= 0 && lastComma >= 0) {
    decimalSeparator = lastDot > lastComma ? "." : ",";
  } else {
    const separator = lastDot >= 0 ? "." : lastComma >= 0 ? "," : null;
    if (separator) {
      const groups = number.split(separator);
      const trailingDigits = groups[groups.length - 1]?.length ?? 0;
      const thousandsGrouped =
        trailingDigits === 3 &&
        groups.length > 1 &&
        groups.slice(1).every((group) => group.length === 3) &&
        (groups.length > 2 || (groups[0]?.length ?? 0) <= 3);
      if (!thousandsGrouped) decimalSeparator = separator;
    }
  }

  if (decimalSeparator) {
    const decimalAt = number.lastIndexOf(decimalSeparator);
    number =
      number.slice(0, decimalAt).replace(/[.,]/g, "") +
      "." +
      number.slice(decimalAt + 1).replace(/[.,]/g, "");
  } else {
    number = number.replace(/[.,]/g, "");
  }

  const parsed = Number(`${parenthesized ? "-" : ""}${sign}${number}`);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

const amount = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === null || v === undefined) return null;
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    const parsed = parseAmount(v);
    if (parsed === null) return null;
    if (!Number.isFinite(parsed)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `"${v}" is not a number` });
      return z.NEVER;
    }
    return parsed;
  });

export const PoItemSchema = z.object({
  item_code: text,
  description: text,
  details: text,
  quantity: amount,
  unit: text,
  unit_price: amount,
  discount: amount,
  vat_rate: amount,
  amount: amount,
});

export const PoCustomerSchema = z.object({
  company_name: text,
  contact_person: text,
  address: text,
  email: text,
  phone: text,
  trn: text,
});

export const PoDataSchema = z.object({
  po_number: text,
  po_date: text,
  reference: text,
  quotation_ref: text,
  project_id: text,
  currency: text,
  customer: PoCustomerSchema,
  items: z.array(PoItemSchema),
  discount: amount,
  vat_rate: amount,
  vat_amount: amount,
  subtotal: amount,
  grand_total: amount,
  delivery_address: text,
  delivery_date: text,
  payment_terms: text,
  notes: text,
  page_count: amount,
});

export type PoItem = z.infer<typeof PoItemSchema>;
export type PoData = z.infer<typeof PoDataSchema>;

/** The JSON shape Gemini is asked to return (also shown in "View" in PO History). */
export const PO_JSON_SHAPE = {
  po_number: "string|null",
  po_date: "yyyy-mm-dd|null",
  reference: "string|null — any other reference/RFQ/requisition number",
  quotation_ref: "string|null — our quotation number if the PO quotes it",
  project_id: "string|null",
  currency: "string|null, e.g. AED",
  customer: {
    company_name: "string|null — the BUYER who issued the PO",
    contact_person: "string|null",
    address: "string|null",
    email: "string|null",
    phone: "string|null",
    trn: "string|null — buyer's TRN / Tax Registration Number",
  },
  items: [
    {
      item_code: "string|null",
      description: "string|null",
      details: "string|null — extra specification lines",
      quantity: "number|null",
      unit: "string|null",
      unit_price: "number|null",
      discount: "number|null — line discount amount",
      vat_rate: "number|null — percent",
      amount:
        "number|null — printed line total; use the before-VAT amount when the table separates VAT",
    },
  ],
  discount: "number|null — overall discount amount",
  vat_rate: "number|null — percent",
  vat_amount: "number|null",
  subtotal: "number|null — printed total before VAT",
  grand_total: "number|null — printed total including VAT",
  delivery_address: "string|null",
  delivery_date: "string|null",
  payment_terms: "string|null",
  notes: "string|null — other relevant information printed on the PO",
  page_count: "number|null — pages you read",
};

export type ParsePoResult = { ok: true; data: PoData } | { ok: false; error: string };

/** Validates the model's text answer. Never returns partially-valid data. */
export function parsePoJson(raw: string | null | undefined): ParsePoResult {
  if (!raw || !raw.trim()) return { ok: false, error: "The AI returned an empty answer." };
  let t = raw
    .trim()
    .replace(/^```[a-zA-Z]*\s*/, "")
    .replace(/```\s*$/, "")
    .trim();
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a >= 0 && b > a) t = t.slice(a, b + 1);
  let json: unknown;
  try {
    json = JSON.parse(t);
  } catch {
    return { ok: false, error: "The AI answer was not valid JSON." };
  }
  if (!json || typeof json !== "object" || Array.isArray(json))
    return { ok: false, error: "The AI answer had the wrong structure." };
  const obj = json as Record<string, unknown>;
  if (!obj["customer"] || typeof obj["customer"] !== "object")
    return { ok: false, error: "The AI answer is missing the customer section." };
  if (!Array.isArray(obj["items"]))
    return { ok: false, error: "The AI answer is missing the product list." };
  const res = PoDataSchema.safeParse(obj);
  if (!res.success) {
    const first = res.error.issues[0];
    return {
      ok: false,
      error: `The AI answer had an invalid value${first ? ` at ${first.path.join(".")}: ${first.message}` : ""}.`,
    };
  }
  const data = res.data;
  data.items = data.items.filter(
    (it) => it.description || it.item_code || it.details || it.quantity !== null,
  );
  if (data.items.length === 0)
    return {
      ok: false,
      error:
        "No purchase order line items were found. Check the document pages and try a clearer scan.",
    };
  return { ok: true, data };
}
