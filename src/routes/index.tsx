import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Building2, RefreshCw } from "lucide-react";
import { useMemo } from "react";
import {
  FinancialDashboardPanels,
  FinancialInsightsCard,
} from "@/components/app/FinancialDashboardPanels";
import { PageHeader } from "@/components/app/PageHeader";
import { ProfitLossChart } from "@/components/app/ProfitLossChart";
import { ProfitLossSummaryCards } from "@/components/app/ProfitLossSummaryCards";
import { Button } from "@/components/ui/button";
import { useProfitLossRecords } from "@/lib/profit-loss-queries";
import {
  currentMonthKey,
  filterProfitLossByPeriod,
  formatMonth,
  summarizeProfitLoss,
} from "@/lib/profit-loss";

type DashboardSearch = { month?: string };

function shiftMonth(month: string, offset: number): string {
  const normalizedMonth =
    /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : currentMonthKey();
  const [, yearText, monthText] = /^(\d{4})-(\d{2})$/.exec(normalizedMonth) ?? [];
  if (!yearText || !monthText) return currentMonthKey();
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const shifted = new Date(Date.UTC(year, monthNumber - 1 + offset, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const Route = createFileRoute("/")({
  ssr: false,
  validateSearch: (search): DashboardSearch => {
    const month = search["month"];
      return typeof month === "string" &&
        (month === "all" || /^\d{4}-(0[1-9]|1[0-2])$/.test(month))
        ? { month }
        : {};
  },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Profit & Margin Analytics — AIN General Trading LLC" },
      {
        name: "description",
        content: "Monthly invoice, cost, profit and margin overview for AIN General Trading LLC.",
      },
      { property: "og:title", content: "Profit & Margin Analytics — AIN General Trading LLC" },
      {
        property: "og:description",
        content: "Monthly Profit & Loss overview based on saved financial records.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const {
    data: records = [],
    isLoading,
    isFetching,
    isError,
    error,
    refresh,
  } = useProfitLossRecords();
  const selectedMonth = search.month ?? "all";
  const comparisonMonth = selectedMonth === "all" ? currentMonthKey() : selectedMonth;
  const availableMonths = useMemo(
    () =>
      [...new Set([
        currentMonthKey(),
        ...records.map((record) => record.invoice_date.slice(0, 7)),
      ])].sort((a, b) => b.localeCompare(a)),
    [records],
  );
  const periodRecords = useMemo(
    () => filterProfitLossByPeriod(records, selectedMonth),
    [records, selectedMonth],
  );
  const summary = useMemo(() => summarizeProfitLoss(periodRecords), [periodRecords]);
  const previousMonth = shiftMonth(comparisonMonth, -1);
  const previousSummary = useMemo(
    () => summarizeProfitLoss(filterProfitLossByPeriod(records, previousMonth)),
    [records, previousMonth],
  );
  const trendSummaries = useMemo(
    () =>
      Array.from({ length: 6 }, (_, index) => {
        const month = shiftMonth(comparisonMonth, index - 5);
        return summarizeProfitLoss(filterProfitLossByPeriod(records, month));
      }),
    [records, comparisonMonth],
  );

  return (
    <div className="mx-auto max-w-[1740px] space-y-5 px-4 py-6 sm:px-6 lg:px-7">
      <PageHeader
        eyebrow="Financial overview"
        title="Profit & Margin Analytics"
        description={
          selectedMonth === "all"
            ? "All Time overview. Values are calculated from your standalone Profit & Loss records."
            : `Monthly overview for ${formatMonth(selectedMonth)}. Values are calculated from your standalone Profit & Loss records.`
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              aria-label="Refresh financial data"
              title="Refresh financial data"
              disabled={isFetching}
              onClick={() => void refresh()}
              className="h-10 w-10 rounded-xl border-border/70 bg-card p-0 shadow-sm"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </Button>
            <div className="hidden items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2 text-xs font-medium text-muted-foreground shadow-sm lg:flex">
              <Building2 className="h-4 w-4 text-primary" />
              Company-wide records
            </div>
            <label className="relative flex h-10 w-44 cursor-pointer items-center gap-2 rounded-xl border border-border/70 bg-card px-3 text-sm font-medium text-foreground shadow-sm">
              <CalendarDays className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{formatMonth(selectedMonth)}</span>
              <span className="sr-only">Dashboard reporting period</span>
              <select
                aria-label="Dashboard reporting period"
                value={selectedMonth}
                onChange={(event) => {
                  void navigate({
                    search: { month: event.target.value === "all" ? "all" : event.target.value },
                  });
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                <option value="all">All Time</option>
                {availableMonths.map((month) => (
                  <option key={month} value={month}>
                    {formatMonth(month)}
                  </option>
                ))}
              </select>
            </label>
            <Button asChild variant="brand" className="h-10 rounded-xl px-4 shadow-sm">
              <Link to="/profitloss" search={{ month: selectedMonth }}>
                View Full Details <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </>
        }
      />

      {isError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {error instanceof Error ? error.message : "Profit & Loss records could not be loaded."}
        </div>
      ) : (
        <>
          {isLoading ? (
            <p
              role="status"
              className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground shadow-card"
            >
              Loading Profit & Loss records…
            </p>
          ) : (
            <>
              <ProfitLossSummaryCards
                summary={summary}
                previousSummary={previousSummary}
                trendSummaries={trendSummaries}
              />
              <ProfitLossChart
                summary={summary}
                records={periodRecords}
                period={selectedMonth}
                aside={
                  <FinancialInsightsCard
                    summary={summary}
                    previousSummary={previousSummary}
                    trendSummaries={trendSummaries}
                  />
                }
              />
              <FinancialDashboardPanels
                records={records}
                selectedMonth={selectedMonth}
                summary={summary}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
