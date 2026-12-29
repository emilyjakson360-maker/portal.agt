import { useMemo, useState, type ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  calculateRecord,
  formatMoney,
  formatPercent,
  type ProfitLossRecord,
  type ProfitLossSummary,
} from "@/lib/profit-loss";

const compactAmount = (value: number) =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--popover-foreground)",
  boxShadow: "var(--shadow-lift)",
};
const chartTabs = [
  { key: "revenue", label: "Revenue & Margin" },
  { key: "cost", label: "Cost Analysis" },
  { key: "profit", label: "Profit Trend" },
  { key: "mix", label: "Margin Breakdown" },
] as const;

export function ProfitLossChart({
  summary,
  records = [],
  period = "all",
  aside,
}: {
  summary: ProfitLossSummary;
  records?: readonly ProfitLossRecord[];
  period?: string;
  aside?: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<(typeof chartTabs)[number]["key"]>("revenue");
  const isLoss = summary.profit < 0;
  const hasValues = summary.invoiceAmount > 0 || summary.totalCost > 0;
  const trend = useMemo(() => {
    const buckets = new Map<
      string,
      { key: string; invoice: number; costBeforeVat: number; profit: number }
    >();
    for (const record of records) {
      const key = period === "all" ? record.invoice_date.slice(0, 7) : record.invoice_date;
      const point = buckets.get(key) ?? { key, invoice: 0, costBeforeVat: 0, profit: 0 };
      const calculation = calculateRecord(record);
      point.invoice += record.invoice_amount;
      point.costBeforeVat += calculation.subtotal;
      point.profit += calculation.profit;
      buckets.set(key, point);
    }
    return [...buckets.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((point) => ({
        ...point,
        margin: point.invoice === 0 ? 0 : (point.profit / point.invoice) * 100,
        label: new Intl.DateTimeFormat(
          "en",
          period === "all"
            ? { month: "short", year: "2-digit", timeZone: "UTC" }
            : { day: "numeric", month: "short", timeZone: "UTC" },
        ).format(new Date(`${point.key.length === 7 ? `${point.key}-01` : point.key}T00:00:00Z`)),
      }));
  }, [records, period]);
  const distribution = !hasValues
    ? [{ name: "No data", value: 1, color: "var(--muted)" }]
    : isLoss
      ? [{ name: "Cost before VAT", value: summary.subtotal, color: "var(--chart-2)" }]
      : [
          { name: "Cost before VAT", value: summary.subtotal, color: "var(--chart-2)" },
          { name: "Net profit", value: summary.profit, color: "var(--success)" },
        ].filter((item) => item.value > 0);

  return (
    <div
      className={`grid min-w-0 gap-4 ${aside ? "xl:grid-cols-[minmax(0,1.65fr)_minmax(260px,.9fr)_minmax(245px,.85fr)]" : "xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]"}`}
    >
      <section className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card transition-shadow duration-200 hover:shadow-lift">
        <div className="flex items-center gap-2 border-b bg-surface/70 px-4 py-3">
          <span className="bg-brand-gradient h-4 w-1 rounded-full" aria-hidden />
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            Financial insights
          </h3>
          <span className="ml-auto hidden text-[11px] text-muted-foreground sm:inline">
            Amounts in AED
          </span>
        </div>
        <div className="p-4 sm:p-5">
          <div
            role="tablist"
            aria-label="Financial chart views"
            className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface p-1"
          >
            {chartTabs.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  activeTab === key
                    ? "bg-white text-primary shadow-sm"
                    : "text-muted-foreground hover:bg-white/70 hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {activeTab === "cost"
                  ? "Cost analysis"
                  : activeTab === "profit"
                    ? "Profit trend"
                    : activeTab === "mix"
                      ? "Margin breakdown"
                      : "Revenue, cost & margin trend"}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {period === "all" ? "Monthly totals" : "Daily totals"} · AED. Hover over the chart
                for details.
              </p>
            </div>
            <div className="rounded-xl border bg-card px-3 py-2 text-right shadow-sm">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Net {isLoss ? "loss" : "profit"}
              </p>
              <p
                className={`tabular mt-0.5 text-sm font-semibold ${isLoss ? "text-destructive" : "text-success"}`}
              >
                {formatMoney(summary.profit)}
              </p>
            </div>
          </div>
          <div
            className="relative h-72 min-w-0 sm:h-80"
            role="img"
            aria-label="Invoice amount, cost including VAT, and net profit or loss by reporting date"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={trend}
                margin={{ top: 8, right: 4, bottom: 8, left: 0 }}
                barGap={4}
              >
                <defs>
                  <linearGradient id="pl-invoice-gradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-4)" stopOpacity={1} />
                    <stop offset="100%" stopColor="var(--chart-4)" stopOpacity={0.68} />
                  </linearGradient>
                  <linearGradient id="pl-cost-gradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={1} />
                    <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.68} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 6"
                  strokeOpacity={0.8}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  minTickGap={24}
                  dy={8}
                />
                <YAxis
                  yAxisId="money"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  tickFormatter={compactAmount}
                  width={48}
                />
                <YAxis
                  yAxisId="margin"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  tickFormatter={(value: number) => `${value}%`}
                  width={42}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--muted)", fillOpacity: 0.35 }}
                  formatter={(value: number, name: string) =>
                    name === "Margin" ? formatPercent(value) : formatMoney(value)
                  }
                />
                <ReferenceLine y={0} yAxisId="money" stroke="var(--border)" />
                <Bar
                  dataKey="invoice"
                  name="Invoice amount"
                  fill="url(#pl-invoice-gradient)"
                  hide={activeTab === "cost" || activeTab === "profit" || activeTab === "mix"}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                  isAnimationActive
                  animationDuration={750}
                  yAxisId="money"
                />
                <Bar
                  dataKey="costBeforeVat"
                  name="Cost before VAT"
                  fill="url(#pl-cost-gradient)"
                  hide={activeTab === "profit"}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                  isAnimationActive
                  animationDuration={850}
                  yAxisId="money"
                />
                <Bar
                  dataKey="profit"
                  name="Net profit / loss"
                  hide={activeTab === "cost"}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                  isAnimationActive
                  animationDuration={950}
                  yAxisId="money"
                >
                  {trend.map((point) => (
                    <Cell
                      key={point.key}
                      fill={point.profit < 0 ? "var(--destructive)" : "var(--success)"}
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="margin"
                  name="Margin"
                  hide={activeTab === "cost"}
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "var(--card)", stroke: "var(--primary)", strokeWidth: 2 }}
                  activeDot={{
                    r: 5,
                    fill: "var(--primary)",
                    stroke: "var(--card)",
                    strokeWidth: 2,
                  }}
                  isAnimationActive
                  animationDuration={1000}
                  yAxisId="margin"
                />
              </ComposedChart>
            </ResponsiveContainer>
            {!hasValues && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="rounded-full border bg-card/90 px-4 py-2 text-sm text-muted-foreground shadow-sm backdrop-blur">
                  No financial data for this period
                </span>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 border-t pt-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-chart-4" />
              Invoice amount
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-chart-2" />
              Cost before VAT
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-success" />
              Profit / loss
            </span>
            <span className="flex items-center gap-2">
              <span className="h-[2px] w-3 rounded bg-primary" />
              Margin %
            </span>
          </div>
        </div>
      </section>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card transition-shadow duration-200 hover:shadow-lift">
        <div className="flex items-center gap-2 border-b bg-surface/70 px-4 py-3">
          <span className="bg-brand-gradient h-4 w-1 rounded-full" aria-hidden />
          <h3 className="text-[12px] font-semibold uppercase tracking-wider text-primary">
            Cost &amp; profit mix
          </h3>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">
            Cost before VAT and net profit for {period === "all" ? "all time" : "this period"}.
          </p>
          <div
            className="relative mx-auto mt-1 h-64 w-full max-w-80"
            role="img"
            aria-label={`Invoice amount ${formatMoney(summary.invoiceAmount)}; cost before VAT ${formatMoney(summary.subtotal)}; ${isLoss ? "loss" : "profit"} ${formatMoney(summary.profit)}; margin ${formatPercent(summary.margin)}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={77}
                  outerRadius={103}
                  paddingAngle={distribution.length > 1 ? 4 : 0}
                  startAngle={90}
                  endAngle={-270}
                  isAnimationActive
                  animationDuration={900}
                  stroke="var(--card)"
                  strokeWidth={4}
                  cornerRadius={6}
                >
                  {distribution.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>
                {hasValues && (
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: number) => formatMoney(value)}
                  />
                )}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Invoice amount
              </span>
              <span className="tabular mt-1 text-lg font-bold tracking-tight text-foreground">
                {formatMoney(summary.invoiceAmount)}
              </span>
              <span className="mt-1 text-[11px] text-muted-foreground">
                {formatPercent(summary.margin)} margin
              </span>
            </div>
          </div>
          <dl className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card px-3 py-2.5 text-sm">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-chart-2" />
                Cost before VAT
              </dt>
              <dd className="tabular font-medium">{formatMoney(summary.subtotal)}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card px-3 py-2.5 text-sm">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <span
                  className={`h-2 w-2 rounded-full ${isLoss ? "bg-destructive" : "bg-chart-2"}`}
                />
                {isLoss ? "Loss" : "Net profit"}
              </dt>
              <dd
                className={`tabular font-semibold ${isLoss ? "text-destructive" : "text-success"}`}
              >
                {formatMoney(summary.profit)}
              </dd>
            </div>
          </dl>
          {isLoss && (
            <p className="mt-3 rounded-lg bg-destructive/5 px-3 py-2 text-xs text-destructive">
              Costs exceed invoice revenue by {formatMoney(Math.abs(summary.profit))}.
            </p>
          )}
        </div>
      </section>
      {aside}
    </div>
  );
}
