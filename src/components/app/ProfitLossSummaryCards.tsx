import type { LucideIcon } from "lucide-react";
import {
  BadgePercent,
  Coins,
  Percent,
  Receipt,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import { formatMoney, formatPercent, type ProfitLossSummary } from "@/lib/profit-loss";
import { cn } from "@/lib/utils";

interface SummaryCardDefinition {
  key: string;
  label: string;
  value: string;
  icon: LucideIcon;
  iconTone: string;
  cardTone: string;
  accentTone: string;
  sparklineTone: string;
  trendKey: keyof ProfitLossSummary;
  negative?: boolean;
}

function sparklinePath(values: number[]): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100;
      const y = 28 - ((value - min) / range) * 24;
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

export function ProfitLossSummaryCards({
  summary,
  detailed = false,
  previousSummary,
  trendSummaries = [],
}: {
  summary: ProfitLossSummary;
  detailed?: boolean;
  previousSummary?: ProfitLossSummary;
  trendSummaries?: readonly ProfitLossSummary[];
}) {
  const cards: SummaryCardDefinition[] = [
    {
      key: "invoice",
      label: "Total Invoice Amount",
      value: formatMoney(summary.invoiceAmount),
      icon: Receipt,
      iconTone: "bg-blue-200 text-blue-900",
      cardTone: "border-blue-300 bg-blue-100 hover:border-blue-400",
      accentTone: "bg-blue-500",
      sparklineTone: "#3b82f6",
      trendKey: "invoiceAmount",
    },
    ...(detailed
      ? [
          {
            key: "subtotal",
            label: "Total Subtotal / Cost Before VAT",
            value: formatMoney(summary.subtotal),
            icon: Coins,
            iconTone: "bg-slate-200 text-slate-800",
            cardTone: "border-slate-300 bg-slate-100 hover:border-slate-400",
            accentTone: "bg-slate-500",
            sparklineTone: "#64748b",
            trendKey: "subtotal" as const,
          },
          {
            key: "vat",
            label: "Total VAT (5%)",
            value: formatMoney(summary.vat),
            icon: BadgePercent,
            iconTone: "bg-amber-200 text-amber-900",
            cardTone: "border-amber-300 bg-amber-100 hover:border-amber-400",
            accentTone: "bg-amber-500",
            sparklineTone: "#f59e0b",
            trendKey: "vat" as const,
          },
        ]
      : []),
    {
      key: "cost",
      label: "Total Cost Including VAT",
      value: formatMoney(summary.totalCost),
      icon: WalletCards,
      iconTone: "bg-orange-200 text-orange-900",
      cardTone: "border-orange-300 bg-orange-100 hover:border-orange-400",
      accentTone: "bg-orange-500",
      sparklineTone: "#f97316",
      trendKey: "totalCost",
    },
    {
      key: "profit",
      label: "Total Profit / Loss",
      value: formatMoney(summary.profit),
      icon: summary.profit < 0 ? TrendingDown : TrendingUp,
      iconTone: summary.profit < 0 ? "bg-red-200 text-red-800" : "bg-emerald-200 text-emerald-800",
      cardTone:
        summary.profit < 0
          ? "border-red-300 bg-red-100 hover:border-red-400"
          : "border-emerald-300 bg-emerald-100 hover:border-emerald-400",
      accentTone: summary.profit < 0 ? "bg-red-500" : "bg-emerald-500",
      sparklineTone: summary.profit < 0 ? "#ef4444" : "#10b981",
      trendKey: "profit",
      negative: summary.profit < 0,
    },
    {
      key: "margin",
      label: "Overall Profit Margin",
      value: formatPercent(summary.margin),
      icon: Percent,
      iconTone: summary.margin < 0 ? "bg-red-200 text-red-800" : "bg-indigo-200 text-indigo-800",
      cardTone:
        summary.margin < 0
          ? "border-red-300 bg-red-100 hover:border-red-400"
          : "border-indigo-300 bg-indigo-100 hover:border-indigo-400",
      accentTone: summary.margin < 0 ? "bg-red-500" : "bg-indigo-500",
      sparklineTone: summary.margin < 0 ? "#ef4444" : "#6366f1",
      trendKey: "margin",
      negative: summary.margin < 0,
    },
  ];

  const comparison = (key: keyof ProfitLossSummary) => {
    if (!previousSummary) return null;
    const previous = previousSummary[key];
    const current = summary[key];
    if (previous === 0) return null;
    if (key === "margin") {
      const points = current - previous;
      return { label: `${points > 0 ? "+" : ""}${points.toFixed(1)} pts`, positive: points >= 0 };
    }
    const change = ((current - previous) / Math.abs(previous)) * 100;
    return {
      label: `${change > 0 ? "+" : ""}${change.toFixed(1)}%`,
      positive: key === "profit" ? current >= previous : change >= 0,
    };
  };

  return (
    <div
      className={cn(
        "grid gap-3 sm:grid-cols-2",
        detailed ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-4",
      )}
    >
      {cards.map((card) => (
        <section
          key={card.key}
          className={cn(
            "group relative min-h-[130px] overflow-hidden rounded-2xl border p-4 shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-lift sm:p-5",
            !detailed && card.key === "invoice"
              ? "border-[#243765] bg-[linear-gradient(130deg,#14264f,#1a2e5e)] text-white hover:border-[#536da5]"
              : cn("text-foreground", card.cardTone),
          )}
        >
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 top-0 h-0.5",
              !detailed && card.key === "invoice"
                ? "bg-gradient-to-r from-brand via-brand/60 to-transparent"
                : card.accentTone,
            )}
          />
          <div className="flex items-start justify-between gap-3">
            <p
              className={cn(
                "text-xs font-semibold leading-5",
                !detailed && card.key === "invoice" ? "text-white/75" : "text-muted-foreground",
              )}
            >
              {card.label}
            </p>
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition duration-200 group-hover:scale-105",
                card.iconTone,
              )}
            >
              <card.icon className="h-4 w-4" />
            </span>
          </div>
          <p
            className={cn(
              "tabular mt-3 break-words text-lg font-semibold tracking-tight sm:text-xl",
              !detailed && card.key === "invoice"
                ? "text-white"
                : card.negative
                  ? "text-destructive"
                  : "text-foreground",
            )}
          >
            {card.value}
          </p>
          <div className="mt-2 flex min-w-0 items-end justify-between gap-2">
            <div className="min-w-0 text-[11px]">
              {comparison(card.trendKey) ? (
                <>
                  <span
                    className={cn(
                      "font-semibold",
                      comparison(card.trendKey)?.positive ? "text-emerald-600" : "text-red-600",
                    )}
                  >
                    {comparison(card.trendKey)?.label}
                  </span>
                  <span
                    className={cn(
                      "ml-1",
                      !detailed && card.key === "invoice"
                        ? "text-white/60"
                        : "text-muted-foreground",
                    )}
                  >
                    vs previous month
                  </span>
                </>
              ) : (
                <span
                  className={
                    !detailed && card.key === "invoice" ? "text-white/60" : "text-muted-foreground"
                  }
                >
                  {detailed ? "Reporting period total" : "Selected month"}
                </span>
              )}
            </div>
            {trendSummaries.length > 1 && (
              <svg
                aria-hidden="true"
                viewBox="0 0 100 32"
                preserveAspectRatio="none"
                className="h-8 w-20 shrink-0 overflow-visible"
              >
                <path
                  d={sparklinePath(trendSummaries.map((point) => point[card.trendKey]))}
                  fill="none"
                  stroke={card.sparklineTone}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
