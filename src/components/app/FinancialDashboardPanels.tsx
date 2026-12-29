import { Link } from "@tanstack/react-router";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeDollarSign,
  Check,
  CircleDollarSign,
  FileText,
  Receipt,
  TrendingUp,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import {
  calculateRecord,
  currentMonthKey,
  filterProfitLossByPeriod,
  formatMoney,
  formatMonth,
  type ProfitLossRecord,
  type ProfitLossSummary,
  summarizeProfitLoss,
} from "@/lib/profit-loss";

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--popover-foreground)",
  boxShadow: "var(--shadow-lift)",
};

function monthKeys(endMonth: string, count: number): string[] {
  const normalizedMonth =
    /^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth) ? endMonth : currentMonthKey();
  const [, yearText, monthText] = /^(\d{4})-(\d{2})$/.exec(normalizedMonth) ?? [];
  if (!yearText || !monthText) return [];
  const year = Number(yearText);
  const month = Number(monthText);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (count - index - 1), 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

function changePercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function ComparisonLine({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="text-white/60">{label} comparison unavailable</span>;
  const positive = value >= 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={positive ? "text-emerald-300" : "text-rose-300"}>
      <Icon className="mr-0.5 inline h-3.5 w-3.5" />
      {Math.abs(value).toFixed(1)}% {positive ? "up" : "down"} {label}
    </span>
  );
}

export function FinancialInsightsCard({
  summary,
  previousSummary,
  trendSummaries,
}: {
  summary: ProfitLossSummary;
  previousSummary: ProfitLossSummary;
  trendSummaries: readonly ProfitLossSummary[];
}) {
  const profitGrowth = changePercent(summary.profit, previousSummary.profit);
  const revenueGrowth = changePercent(summary.invoiceAmount, previousSummary.invoiceAmount);
  const costGrowth = changePercent(summary.totalCost, previousSummary.totalCost);
  const marginChange = summary.margin - previousSummary.margin;
  const trend = trendSummaries.map((point) => ({ value: point.profit }));

  return (
    <aside className="relative isolate min-h-[330px] overflow-hidden rounded-2xl border border-[#263963] bg-[radial-gradient(ellipse_at_100%_0%,#304477_0%,#17284f_48%,#101d3d_100%)] p-5 text-white shadow-card sm:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-8 h-40 w-40 rounded-full bg-amber-300/10 blur-3xl"
      />
      <div className="relative">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <span className="h-4 w-1 rounded-full bg-amber-400" />
          Key insights
        </h3>
        <div className="relative mt-6">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-30">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend}>
                <defs>
                  <linearGradient id="insight-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="value" stroke="#fbbf24" fill="url(#insight-fill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="relative">
            <p className="tabular text-4xl font-bold tracking-tight text-white">
              {profitGrowth === null
                ? formatMoney(summary.profit)
                : `${profitGrowth > 0 ? "+" : ""}${profitGrowth.toFixed(1)}%`}
            </p>
            <p className="mt-1 text-sm font-semibold text-amber-300">
              {profitGrowth === null ? "Net profit / loss" : "Profit growth"}
            </p>
            <p className="mt-2 text-xs text-white/60">
              {profitGrowth !== null
                ? "Compared with previous month"
                : previousSummary.invoiceAmount > 0
                  ? "Prior-month profit was zero"
                  : "No prior-month records to compare"}
            </p>
          </div>
        </div>
        <ul className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs leading-5 text-white/85">
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#101d3d]">
              <Check className="h-3 w-3" />
            </span>
            <span>
              {previousSummary.invoiceAmount === 0
                ? "Profit margin is "
                : marginChange === 0
                  ? "Profit margin held at "
                  : `Profit margin ${marginChange > 0 ? "improved" : "changed"} to `}
              <strong className="text-white">{summary.margin.toFixed(2)}%</strong>
              {previousSummary.invoiceAmount > 0 && marginChange !== 0 && (
                <span className="text-white/60">
                  {" "}
                  ({marginChange >= 0 ? "+" : ""}
                  {marginChange.toFixed(1)} pts)
                </span>
              )}
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#101d3d]">
              <Check className="h-3 w-3" />
            </span>
            <span>
              <ComparisonLine value={revenueGrowth} label="revenue" />
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#101d3d]">
              <Check className="h-3 w-3" />
            </span>
            <span>
              {costGrowth === null
                ? "Cost comparison unavailable"
                : costGrowth <= 0
                  ? `Costs ${costGrowth === 0 ? "were steady" : "decreased"} against the prior month`
                  : `Recorded costs increased ${costGrowth.toFixed(1)}% against the prior month`}
            </span>
          </li>
        </ul>
      </div>
    </aside>
  );
}

export function FinancialDashboardPanels({
  records,
  selectedMonth,
  summary,
}: {
  records: readonly ProfitLossRecord[];
  selectedMonth: string;
  summary: ProfitLossSummary;
}) {
  const months = monthKeys(selectedMonth, 6);
  const monthlyData = months.map((month) => {
    const total = summarizeProfitLoss(filterProfitLossByPeriod(records, month));
    return {
      month,
      label: new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(
        new Date(`${month}-01T00:00:00Z`),
      ),
      netActivity: total.profit,
    };
  });
  const periodRecords = filterProfitLossByPeriod(records, selectedMonth);
  const transactions = periodRecords
    .flatMap((record) => {
      const costs = calculateRecord(record).totalCost;
      return [
        {
          id: `${record.id}-invoice`,
          label: record.invoice_number,
          description: record.customer_name,
          date: record.invoice_date,
          amount: record.invoice_amount,
          incoming: true,
        },
        {
          id: `${record.id}-cost`,
          label: `Cost · ${record.invoice_number}`,
          description: "Recorded costs incl. VAT",
          date: record.invoice_date,
          amount: -costs,
          incoming: false,
        },
      ];
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
  const clientTotals = new Map<string, number>();
  for (const record of periodRecords) {
    clientTotals.set(
      record.customer_name,
      (clientTotals.get(record.customer_name) ?? 0) + record.invoice_amount,
    );
  }
  const clients = [...clientTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const topClientAmount = clients[0]?.[1] ?? 0;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.25fr)_minmax(0,1.15fr)]">
      <section
        id="cash-flow"
        className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-card"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CircleDollarSign className="h-4 w-4 text-amber-500" />
            Cash flow overview
          </h3>
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            AED
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
          Recorded invoice value less entered costs. Payment settlement status is not tracked here.
        </p>
        <p
          className={`tabular mt-4 text-2xl font-bold tracking-tight ${summary.profit < 0 ? "text-destructive" : "text-foreground"}`}
        >
          {formatMoney(summary.profit)}
        </p>
        <p className="text-[11px] text-muted-foreground">
          Net recorded activity · {formatMonth(selectedMonth)}
        </p>
        <div className="mt-4 h-24 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlyData} margin={{ top: 5, right: 3, bottom: 0, left: 3 }}>
              <defs>
                <linearGradient id="cashflow-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: number) => formatMoney(value)}
              />
              <Area
                type="monotone"
                dataKey="netActivity"
                name="Recorded net activity"
                stroke="#f59e0b"
                strokeWidth={2.5}
                fill="url(#cashflow-fill)"
                connectNulls
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{formatMonth(months[0] ?? selectedMonth)}</span>
          <span>{formatMonth(selectedMonth)}</span>
        </div>
      </section>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Receipt className="h-4 w-4 text-primary" />
            Recent records
          </h3>
          <Link
            to="/profitloss"
            search={{ month: selectedMonth }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mt-3 divide-y">
          {transactions.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No records for {formatMonth(selectedMonth)}.
            </p>
          ) : (
            transactions.map((transaction) => (
              <div key={transaction.id} className="flex items-center gap-3 py-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${transaction.incoming ? "bg-blue-50 text-blue-700" : "bg-violet-50 text-violet-700"}`}
                >
                  {transaction.incoming ? (
                    <FileText className="h-4 w-4" />
                  ) : (
                    <BadgeDollarSign className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {transaction.label}
                  </p>
                  <p className="truncate text-[10px] text-muted-foreground">
                    {transaction.description}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={`tabular text-xs font-semibold ${transaction.incoming ? "text-emerald-600" : "text-rose-600"}`}
                  >
                    {transaction.incoming ? "+" : "−"}
                    {formatMoney(Math.abs(transaction.amount))}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {new Intl.DateTimeFormat("en", {
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    }).format(new Date(`${transaction.date}T00:00:00Z`))}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            Top performing clients
          </h3>
          <Link
            to="/customers"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Invoice amount · {formatMonth(selectedMonth)}
        </p>
        <div className="mt-4 space-y-4">
          {clients.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Client rankings appear when this period has invoice records.
            </p>
          ) : (
            clients.map(([name, amount], index) => (
              <div key={name}>
                <div className="mb-1.5 flex items-center gap-2">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${["bg-indigo-100 text-indigo-700", "bg-sky-100 text-sky-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-800"][index]}`}
                  >
                    {name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part.charAt(0).toUpperCase())
                      .join("")}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                    {name}
                  </span>
                  <span className="tabular shrink-0 text-[10px] font-semibold text-foreground">
                    {formatMoney(amount)}
                  </span>
                </div>
                <div className="ml-10 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-700 to-indigo-500"
                      style={{
                        width: `${topClientAmount ? (amount / topClientAmount) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <span className="w-9 text-right text-[10px] text-muted-foreground">
                    {summary.invoiceAmount
                      ? `${((amount / summary.invoiceAmount) * 100).toFixed(1)}%`
                      : "0%"}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
