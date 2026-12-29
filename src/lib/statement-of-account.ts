export type StatementEntry = {
  id: string;
  date: string;
  invoice_number: string;
  po_number: string;
  invoice_amount: number;
  description: string;
  debit: number;
  credit: number;
};

export type StatementState = {
  customer_name: string;
  customer_address: string;
  customer_trn: string;
  date: string;
  due_date: string;
  opening_balance: number;
  entries: StatementEntry[];
  notes: string;
};

export const STATEMENT_STORAGE_KEY = "ain_statement_of_account:v1";

export function newStatementId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function blankStatement(date = new Date().toISOString().slice(0, 10)): StatementState {
  return {
    customer_name: "",
    customer_address: "",
    customer_trn: "",
    date,
    due_date: "",
    opening_balance: 0,
    entries: [],
    notes: "Please settle the outstanding balance by the due date.",
  };
}

export function statementTotals(state: StatementState) {
  const debit = state.entries.reduce((sum, entry) => {
    const amount = Number.isFinite(entry.invoice_amount) ? entry.invoice_amount : entry.debit;
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
  const credit = state.entries.reduce((sum, entry) => sum + (Number.isFinite(entry.credit) ? entry.credit : 0), 0);
  const totalDue = Math.max(0, debit - credit);
  return { debit, credit, totalDue };
}

export function statementTemplateCsv(): string {
  return [
    "invoice_number,po_number,invoice_amount",
    "INV-AGT-00001-26,PO6311-0030828,12442.50",
    "INV-AGT-00002-26,PO6311-0030828,10920.00",
  ].join("\n");
}

function parseCsvRow(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

export function parseStatementCsv(csv: string): StatementEntry[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) throw new Error("The template is empty.");
  const headers = parseCsvRow(lines[0]).map((value) => value.toLowerCase().trim());
  const required = ["invoice_number", "po_number", "invoice_amount"];
  if (!required.every((header) => headers.includes(header))) {
    throw new Error("Use the downloaded template columns: invoice_number, po_number, invoice_amount.");
  }
  const entries: StatementEntry[] = [];
  for (let index = 1; index < lines.length; index++) {
    const values = parseCsvRow(lines[index]);
    const row: Record<string, string> = {};
    headers.forEach((header, columnIndex) => { row[header] = values[columnIndex] ?? ""; });
    const invoiceAmount = Number(String(row.invoice_amount).replace(/,/g, ""));
    if (!Number.isFinite(invoiceAmount) || invoiceAmount < 0) {
      throw new Error(`Row ${index + 1} has an invalid invoice amount.`);
    }
    if (!row.invoice_number.trim()) {
      throw new Error(`Row ${index + 1} needs an invoice number.`);
    }
    entries.push({
      id: newStatementId(),
      date: "",
      invoice_number: row.invoice_number.trim(),
      po_number: row.po_number.trim(),
      invoice_amount: invoiceAmount,
      description: "",
      debit: invoiceAmount,
      credit: 0,
    });
  }
  return entries;
}

export function readStatementState(storage: Storage = localStorage): StatementState {
  const raw = storage.getItem(STATEMENT_STORAGE_KEY);
  if (!raw) return blankStatement();
  try {
    const value = JSON.parse(raw) as Partial<StatementState>;
    return {
      ...blankStatement(),
      ...value,
      opening_balance: Number(value.opening_balance) || 0,
      entries: Array.isArray(value.entries)
        ? value.entries.filter((entry) => entry && typeof entry === "object").map((entry) => ({
            id: typeof entry.id === "string" ? entry.id : newStatementId(),
            date: typeof entry.date === "string" ? entry.date : "",
            invoice_number: typeof entry.invoice_number === "string" ? entry.invoice_number : "",
            po_number: typeof entry.po_number === "string" ? entry.po_number : "",
            invoice_amount: Number(entry.invoice_amount) || Number(entry.debit) || 0,
            description: typeof entry.description === "string" ? entry.description : "",
            debit: Number(entry.debit) || 0,
            credit: Number(entry.credit) || 0,
          }))
        : [],
    };
  } catch {
    return blankStatement();
  }
}

export function writeStatementState(state: StatementState, storage: Storage = localStorage): void {
  storage.setItem(STATEMENT_STORAGE_KEY, JSON.stringify(state));
}
