"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardToolbar,
} from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import CategoryDonutChart from "@/components/charts/CategoryDonutChart";
import SpendingBarChart from "@/components/charts/SpendingBarChart";
import CategoryBarChart from "@/components/charts/CategoryBarChart";
import { BarChart3, PieChart, Filter } from "lucide-react";
import { getDashboardData, type DashboardData } from "@/app/actions";
import {
  CategoryData,
  PlaidAccount,
  TimeSeriesData,
  TransactionFilters,
} from "@/types";
import {
  ANALYTICS_TRANSACTION_LIMIT,
  formatCurrency,
  getCurrentYearRange,
  toDateString,
} from "@/lib/utils";
import {
  processCategoryData,
  processTimeSeriesData,
  calculateCreditCardMetrics,
} from "@/lib/chartUtils";
import PageHeader from "@/components/ui/page-header";
import { Container } from "@/components/ui/container";
import { DashboardSkeleton } from "@/components/ui/skeleton";

const COMPARE_STORAGE_KEY = "compare-page-state";
const COMPARE_MODES = [
  { value: "date" as const, label: "Date range" },
  { value: "card" as const, label: "Card" },
  { value: "merchant" as const, label: "Merchant" },
  { value: "category" as const, label: "Category" },
];

type CompareBy = "date" | "card" | "merchant" | "category";

interface CompareFormState {
  mode: CompareBy;
  leftStart: string;
  leftEnd: string;
  rightStart: string;
  rightEnd: string;
  sharedStart: string;
  sharedEnd: string;
  leftAccountIds: string[];
  rightAccountIds: string[];
  sharedAccountIds: string[];
  leftCategory: string;
  rightCategory: string;
  sharedCategory: string;
  leftSearch: string;
  rightSearch: string;
}

function getDefaultFormState(): CompareFormState {
  const year = getCurrentYearRange();
  const now = new Date();
  const today = toDateString(now);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  return {
    mode: "date",
    leftStart: toDateString(lastMonth),
    leftEnd: toDateString(lastMonthEnd),
    rightStart: year.startDate,
    rightEnd: today,
    sharedStart: year.startDate,
    sharedEnd: today,
    leftAccountIds: [],
    rightAccountIds: [],
    sharedAccountIds: [],
    leftCategory: "",
    rightCategory: "",
    sharedCategory: "",
    leftSearch: "",
    rightSearch: "",
  };
}

function formStateFromSearchParams(
  params: URLSearchParams,
): Partial<CompareFormState> {
  const get = (k: string) => params.get(k) ?? undefined;
  const getList = (k: string) => {
    const v = params.get(k);
    return v
      ? v
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      : undefined;
  };
  return {
    mode: (get("mode") as CompareBy) || undefined,
    leftStart: get("leftStart"),
    leftEnd: get("leftEnd"),
    rightStart: get("rightStart"),
    rightEnd: get("rightEnd"),
    sharedStart: get("sharedStart"),
    sharedEnd: get("sharedEnd"),
    leftAccountIds: getList("leftAccountIds"),
    rightAccountIds: getList("rightAccountIds"),
    sharedAccountIds: getList("sharedAccountIds"),
    leftCategory: get("leftCategory") ?? undefined,
    rightCategory: get("rightCategory") ?? undefined,
    sharedCategory: get("sharedCategory") ?? undefined,
    leftSearch: get("leftSearch") ?? undefined,
    rightSearch: get("rightSearch") ?? undefined,
  };
}

function formStateToParams(state: CompareFormState): URLSearchParams {
  const p = new URLSearchParams();
  p.set("mode", state.mode);
  if (state.leftStart) p.set("leftStart", state.leftStart);
  if (state.leftEnd) p.set("leftEnd", state.leftEnd);
  if (state.rightStart) p.set("rightStart", state.rightStart);
  if (state.rightEnd) p.set("rightEnd", state.rightEnd);
  if (state.sharedStart) p.set("sharedStart", state.sharedStart);
  if (state.sharedEnd) p.set("sharedEnd", state.sharedEnd);
  if (state.leftAccountIds?.length)
    p.set("leftAccountIds", state.leftAccountIds.join(","));
  if (state.rightAccountIds?.length)
    p.set("rightAccountIds", state.rightAccountIds.join(","));
  if (state.sharedAccountIds?.length)
    p.set("sharedAccountIds", state.sharedAccountIds.join(","));
  if (state.leftCategory) p.set("leftCategory", state.leftCategory);
  if (state.rightCategory) p.set("rightCategory", state.rightCategory);
  if (state.sharedCategory) p.set("sharedCategory", state.sharedCategory);
  if (state.leftSearch) p.set("leftSearch", state.leftSearch);
  if (state.rightSearch) p.set("rightSearch", state.rightSearch);
  return p;
}

function buildFiltersFromForm(
  state: CompareFormState,
  side: "left" | "right",
  accounts: PlaidAccount[],
): TransactionFilters {
  const base: TransactionFilters = {
    limit: ANALYTICS_TRANSACTION_LIMIT,
    offset: 0,
    sortBy: "date",
    sortOrder: "desc",
  };

  if (state.mode === "date") {
    base.startDate = side === "left" ? state.leftStart : state.rightStart;
    base.endDate = side === "left" ? state.leftEnd : state.rightEnd;
    if (state.sharedCategory) base.category = state.sharedCategory;
    if (state.sharedAccountIds?.length)
      base.accountIds = state.sharedAccountIds;
  } else if (state.mode === "card") {
    base.startDate = state.sharedStart;
    base.endDate = state.sharedEnd;
    if (state.sharedCategory) base.category = state.sharedCategory;
    const ids = side === "left" ? state.leftAccountIds : state.rightAccountIds;
    if (ids?.length) base.accountIds = ids;
  } else if (state.mode === "merchant") {
    base.startDate = state.sharedStart;
    base.endDate = state.sharedEnd;
    if (state.sharedCategory) base.category = state.sharedCategory;
    if (state.sharedAccountIds?.length)
      base.accountIds = state.sharedAccountIds;
    base.search = side === "left" ? state.leftSearch : state.rightSearch;
  } else {
    base.startDate = state.sharedStart;
    base.endDate = state.sharedEnd;
    if (state.sharedAccountIds?.length)
      base.accountIds = state.sharedAccountIds;
    const cat = side === "left" ? state.leftCategory : state.rightCategory;
    if (cat) base.category = cat;
  }

  return base;
}

export default function CompareClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formState, setFormState] = useState<CompareFormState>(() => {
    const defaults = getDefaultFormState();
    if (typeof window === "undefined") return defaults;
    const fromUrl = formStateFromSearchParams(
      new URLSearchParams(searchParams.toString()),
    );
    const hasUrlParams = searchParams.toString().length > 0;
    if (hasUrlParams) {
      return { ...defaults, ...fromUrl } as CompareFormState;
    }
    try {
      const stored = localStorage.getItem(COMPARE_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<CompareFormState>;
        return { ...defaults, ...parsed } as CompareFormState;
      }
    } catch (_) {}
    return defaults;
  });

  const [accounts, setAccounts] = useState<PlaidAccount[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [compareLoading, setCompareLoading] = useState(false);
  const [leftData, setLeftData] = useState<DashboardData | null>(null);
  const [rightData, setRightData] = useState<DashboardData | null>(null);
  const [chartView, setChartView] = useState<"pie" | "bar">("pie");

  const syncUrl = useCallback(
    (state: CompareFormState) => {
      const params = formStateToParams(state);
      const q = params.toString();
      const path = q ? `/compare?${q}` : "/compare";
      router.replace(path, { scroll: false });
    },
    [router],
  );

  const persistToStorage = useCallback((state: CompareFormState) => {
    try {
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }, []);

  const updateForm = useCallback((updates: Partial<CompareFormState>) => {
    setFormState((prev) => ({ ...prev, ...updates }));
  }, []);

  // Sync URL and localStorage when form state changes (after commit, never during render)
  const isMountedRef = useRef(false);
  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      return;
    }
    syncUrl(formState);
    persistToStorage(formState);
  }, [formState, syncUrl, persistToStorage]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getDashboardData({
        ...getCurrentYearRange(),
        limit: 1,
      });
      if (cancelled) return;
      if (result && !("error" in result)) {
        setAccounts(result.accounts);
        const cats = result.categories?.map((c) => c.category) ?? [];
        setCategoryOptions([...new Set(cats)].sort());
      }
      setInitialLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runCompare = useCallback(async () => {
    setCompareLoading(true);
    setLeftData(null);
    setRightData(null);
    try {
      const leftFilters = buildFiltersFromForm(formState, "left", accounts);
      const rightFilters = buildFiltersFromForm(formState, "right", accounts);
      const [leftResult, rightResult] = await Promise.all([
        getDashboardData(leftFilters),
        getDashboardData(rightFilters),
      ]);
      if (leftResult && !("error" in leftResult)) setLeftData(leftResult);
      if (rightResult && !("error" in rightResult)) setRightData(rightResult);
      persistToStorage(formState);
      syncUrl(formState);
    } catch (e) {
      console.error("Compare failed:", e);
    } finally {
      setCompareLoading(false);
    }
  }, [formState, accounts, persistToStorage, syncUrl]);

  if (initialLoading) {
    return (
      <div className="transition-colors duration-200">
        <PageHeader
          title="Compare"
          description="Side-by-side transaction analytics"
        />
        <Container className="pb-20">
          <DashboardSkeleton />
        </Container>
      </div>
    );
  }

  const leftMetrics = leftData?.transactions
    ? calculateCreditCardMetrics(leftData.transactions)
    : null;
  const rightMetrics = rightData?.transactions
    ? calculateCreditCardMetrics(rightData.transactions)
    : null;
  const leftCategoryData = leftData?.transactions
    ? processCategoryData(leftData.transactions)
    : [];
  const rightCategoryData = rightData?.transactions
    ? processCategoryData(rightData.transactions)
    : [];
  const leftTimeSeries = leftData?.transactions
    ? processTimeSeriesData(
        leftData.transactions,
        formState.mode === "date" ? formState.leftStart : formState.sharedStart,
        formState.mode === "date" ? formState.leftEnd : formState.sharedEnd,
      )
    : [];
  const rightTimeSeries = rightData?.transactions
    ? processTimeSeriesData(
        rightData.transactions,
        formState.mode === "date"
          ? formState.rightStart
          : formState.sharedStart,
        formState.mode === "date" ? formState.rightEnd : formState.sharedEnd,
      )
    : [];

  const leftTotal = leftMetrics?.totalSpending ?? 0;
  const rightTotal = rightMetrics?.totalSpending ?? 0;
  const diff = rightTotal - leftTotal;
  const diffPct =
    leftTotal > 0
      ? (diff / leftTotal) * 100
      : rightTotal > 0
        ? undefined
        : undefined; // N/A when no left data or both empty

  return (
    <div className="transition-colors duration-200">
      <PageHeader
        title="Compare"
        description="Side-by-side transaction analytics by date range, card, merchant, or category"
      />

      <Container className="pb-20">
        {/* One config card instead of three stacked ones (mode selector,
            Side A, Side B, shared filters) — each with its own heading,
            description and padding. The mode picker moves into the header as
            a segmented control, matching the pie/bar toggles used elsewhere. */}
        <Card className="mb-8">
          <CardHeader
            action={
              <CardToolbar>
                {COMPARE_MODES.map(({ value, label }) => (
                  <Button
                    key={value}
                    variant={formState.mode === value ? "default" : "ghost"}
                    size="sm"
                    onClick={() => updateForm({ mode: value })}
                  >
                    {label}
                  </Button>
                ))}
              </CardToolbar>
            }
          >
            <CardTitle className="text-lg">Compare</CardTitle>
            <CardDescription>
              {formState.mode === "date" && "Two date ranges, side by side"}
              {formState.mode === "card" && "Two sets of cards, side by side"}
              {formState.mode === "merchant" &&
                "Two merchant searches, side by side"}
              {formState.mode === "category" && "Two categories, side by side"}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="space-y-3">
                <p className="eyebrow">Side A</p>
                {formState.mode === "date" && (
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      type="date"
                      aria-label="Side A start date"
                      value={formState.leftStart?.split("T")[0] ?? ""}
                      onChange={(e) =>
                        updateForm({ leftStart: e.target.value })
                      }
                    />
                    <Input
                      type="date"
                      aria-label="Side A end date"
                      value={formState.leftEnd?.split("T")[0] ?? ""}
                      onChange={(e) => updateForm({ leftEnd: e.target.value })}
                    />
                  </div>
                )}
                {formState.mode === "card" && (
                  <div className="flex flex-wrap gap-2">
                    {accounts.map((acc) => {
                      const selected =
                        formState.leftAccountIds?.includes(acc.id) ?? false;
                      return (
                        <Button
                          key={acc.id}
                          type="button"
                          variant={selected ? "default" : "outline"}
                          size="sm"
                          className="rounded-full text-xs"
                          onClick={() => {
                            const ids = formState.leftAccountIds ?? [];
                            const next = selected
                              ? ids.filter((id) => id !== acc.id)
                              : [...ids, acc.id];
                            updateForm({ leftAccountIds: next });
                          }}
                        >
                          {acc.name}
                          {acc.mask
                            ? ` \u2022\u2022\u2022\u2022${acc.mask}`
                            : ""}
                        </Button>
                      );
                    })}
                  </div>
                )}
                {formState.mode === "merchant" && (
                  <Input
                    placeholder="Search merchant..."
                    value={formState.leftSearch ?? ""}
                    onChange={(e) => updateForm({ leftSearch: e.target.value })}
                  />
                )}
                {formState.mode === "category" && (
                  <Select
                    value={formState.leftCategory || "all"}
                    onValueChange={(v) =>
                      updateForm({ leftCategory: v === "all" ? "" : v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All categories</SelectItem>
                      {categoryOptions.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-3 sm:border-l sm:border-border sm:pl-6">
                <p className="eyebrow">Side B</p>
                {formState.mode === "date" && (
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      type="date"
                      aria-label="Side B start date"
                      value={formState.rightStart?.split("T")[0] ?? ""}
                      onChange={(e) =>
                        updateForm({ rightStart: e.target.value })
                      }
                    />
                    <Input
                      type="date"
                      aria-label="Side B end date"
                      value={formState.rightEnd?.split("T")[0] ?? ""}
                      onChange={(e) => updateForm({ rightEnd: e.target.value })}
                    />
                  </div>
                )}
                {formState.mode === "card" && (
                  <div className="flex flex-wrap gap-2">
                    {accounts.map((acc) => {
                      const selected =
                        formState.rightAccountIds?.includes(acc.id) ?? false;
                      return (
                        <Button
                          key={acc.id}
                          type="button"
                          variant={selected ? "default" : "outline"}
                          size="sm"
                          className="rounded-full text-xs"
                          onClick={() => {
                            const ids = formState.rightAccountIds ?? [];
                            const next = selected
                              ? ids.filter((id) => id !== acc.id)
                              : [...ids, acc.id];
                            updateForm({ rightAccountIds: next });
                          }}
                        >
                          {acc.name}
                          {acc.mask
                            ? ` \u2022\u2022\u2022\u2022${acc.mask}`
                            : ""}
                        </Button>
                      );
                    })}
                  </div>
                )}
                {formState.mode === "merchant" && (
                  <Input
                    placeholder="Search merchant..."
                    value={formState.rightSearch ?? ""}
                    onChange={(e) =>
                      updateForm({ rightSearch: e.target.value })
                    }
                  />
                )}
                {formState.mode === "category" && (
                  <Select
                    value={formState.rightCategory || "all"}
                    onValueChange={(v) =>
                      updateForm({ rightCategory: v === "all" ? "" : v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All categories</SelectItem>
                      {categoryOptions.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            {/* Applies to both sides at once — only shown when the mode above
                doesn't already cover it, so a category-mode compare doesn't
                also ask for a shared category. */}
            <div className="space-y-3 border-t border-border pt-4">
              <p className="eyebrow">Applies to both sides</p>
              <div className="flex flex-wrap items-end gap-3">
                {formState.mode !== "date" && (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs text-ink-subtle">From</label>
                      <Input
                        type="date"
                        className="w-40"
                        value={formState.sharedStart?.split("T")[0] ?? ""}
                        onChange={(e) =>
                          updateForm({ sharedStart: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-ink-subtle">To</label>
                      <Input
                        type="date"
                        className="w-40"
                        value={formState.sharedEnd?.split("T")[0] ?? ""}
                        onChange={(e) =>
                          updateForm({ sharedEnd: e.target.value })
                        }
                      />
                    </div>
                  </>
                )}
                {formState.mode !== "category" && (
                  <div className="space-y-1">
                    <label className="text-xs text-ink-subtle">Category</label>
                    <Select
                      value={formState.sharedCategory || "all"}
                      onValueChange={(v) =>
                        updateForm({ sharedCategory: v === "all" ? "" : v })
                      }
                    >
                      <SelectTrigger className="w-44">
                        <SelectValue placeholder="All categories" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All categories</SelectItem>
                        {categoryOptions.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c.replace(/_/g, " ")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {formState.mode !== "card" && (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant={
                        !formState.sharedAccountIds?.length
                          ? "default"
                          : "outline"
                      }
                      size="sm"
                      className="rounded-full text-xs"
                      onClick={() => updateForm({ sharedAccountIds: [] })}
                    >
                      All cards
                    </Button>
                    {accounts.map((acc) => {
                      const selected =
                        formState.sharedAccountIds?.includes(acc.id) ?? false;
                      return (
                        <Button
                          key={acc.id}
                          type="button"
                          variant={selected ? "default" : "outline"}
                          size="sm"
                          className="rounded-full text-xs"
                          onClick={() => {
                            const ids = formState.sharedAccountIds ?? [];
                            const next = selected
                              ? ids.filter((id) => id !== acc.id)
                              : [...ids, acc.id];
                            updateForm({ sharedAccountIds: next });
                          }}
                        >
                          {acc.name}
                          {acc.mask
                            ? ` \u2022\u2022\u2022\u2022${acc.mask}`
                            : ""}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Sticky so the action stays reachable while the three config panels
            are being filled in — it used to sit at the bottom of a long scroll,
            below everything it acts on. */}
        <div className="sticky bottom-4 z-10 mb-8 flex justify-center">
          <Button
            onClick={runCompare}
            disabled={compareLoading}
            size="lg"
            className="gap-2 shadow-float transition-opacity disabled:opacity-70"
          >
            <Filter className="h-4 w-4 shrink-0" />
            {compareLoading ? "Comparing\u2026" : "Compare"}
          </Button>
        </div>

        {/* Comparison summary row */}
        {(leftData || rightData) && (
          <Card className="mb-8 shadow-lift">
            <CardContent className="grid grid-cols-2 gap-6 p-6 sm:grid-cols-3">
              {/* Was `text-2xl sm:font-display text-3xl` — two conflicting
                  sizes and a responsive prefix on a component class. */}
              <div>
                <p className="eyebrow">Side A total</p>
                <p className="tabular mt-1.5 font-display text-3xl leading-none text-ink">
                  {leftData ? formatCurrency(leftTotal) : "\u2014"}
                </p>
                {leftMetrics && (
                  <p className="mt-2 text-xs text-ink-subtle">
                    {leftMetrics.transactionCount} transactions
                  </p>
                )}
              </div>

              <div>
                <p className="eyebrow">Side B total</p>
                <p className="tabular mt-1.5 font-display text-3xl leading-none text-ink">
                  {rightData ? formatCurrency(rightTotal) : "\u2014"}
                </p>
                {rightMetrics && (
                  <p className="mt-2 text-xs text-ink-subtle">
                    {rightMetrics.transactionCount} transactions
                  </p>
                )}
              </div>

              <div className="col-span-2 border-t border-border pt-4 sm:col-span-1 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                <p className="eyebrow">Difference</p>
                <p
                  className={`tabular mt-1.5 font-display text-3xl leading-none ${
                    diff > 0
                      ? "text-negative-ink"
                      : diff < 0
                        ? "text-positive-ink"
                        : "text-ink"
                  }`}
                >
                  {diff >= 0 ? "+" : "\u2212"}
                  {formatCurrency(Math.abs(diff))}
                </p>
                <p className="mt-2 text-xs text-ink-subtle">
                  {diffPct !== undefined
                    ? `${diff >= 0 ? "+" : ""}${diffPct.toFixed(1)}% vs Side A`
                    : "No Side A baseline"}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Side-by-side results. The two columns were byte-for-byte
            identical apart from which half of the state they read. */}
        {(leftData || rightData) && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <ComparisonSide
              title="Side A"
              hasData={!!leftData}
              metrics={leftMetrics}
              categoryData={leftCategoryData}
              timeSeries={leftTimeSeries}
              chartView={chartView}
              onChartViewChange={setChartView}
            />
            <ComparisonSide
              title="Side B"
              hasData={!!rightData}
              metrics={rightMetrics}
              categoryData={rightCategoryData}
              timeSeries={rightTimeSeries}
              chartView={chartView}
              onChartViewChange={setChartView}
            />
          </div>
        )}
      </Container>
    </div>
  );
}

type CompareMetrics = ReturnType<typeof calculateCreditCardMetrics>;

interface ComparisonSideProps {
  title: string;
  hasData: boolean;
  metrics: CompareMetrics | null | undefined;
  categoryData: CategoryData[];
  timeSeries: TimeSeriesData[];
  chartView: "pie" | "bar";
  onChartViewChange: (view: "pie" | "bar") => void;
}

/**
 * One half of the comparison. Figures go through StatCard rather than the
 * hand-rolled `text-2xl font-bold text-primary-ink` tiles this replaced —
 * those coloured every number ochre or sage regardless of meaning, which is
 * the decoration-as-information pattern the design system exists to prevent.
 */
function ComparisonSide({
  title,
  hasData,
  metrics,
  categoryData,
  timeSeries,
  chartView,
  onChartViewChange,
}: ComparisonSideProps) {
  return (
    <div className="space-y-6">
      <h2 className="font-display text-lg text-ink">{title}</h2>

      {!hasData ? (
        <p className="text-sm text-ink-subtle">No data for this side.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Total spending"
              value={formatCurrency(metrics?.totalSpending ?? 0)}
              tone="negative"
            />
            <StatCard
              label="Avg transaction"
              value={formatCurrency(metrics?.averageTransaction ?? 0)}
            />
            <StatCard
              label="Largest"
              value={formatCurrency(metrics?.largestTransaction ?? 0)}
            />
            <StatCard
              label="Transactions"
              value={metrics?.transactionCount ?? 0}
            />
          </div>

          <Card>
            <CardHeader
              action={
                <CardToolbar>
                  <Button
                    variant={chartView === "pie" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => onChartViewChange("pie")}
                    aria-label="Donut view"
                    aria-pressed={chartView === "pie"}
                  >
                    <PieChart className="h-4 w-4" />
                  </Button>
                  <Button
                    variant={chartView === "bar" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => onChartViewChange("bar")}
                    aria-label="Bar view"
                    aria-pressed={chartView === "bar"}
                  >
                    <BarChart3 className="h-4 w-4" />
                  </Button>
                </CardToolbar>
              }
            >
              <CardTitle className="text-lg">By category</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                {chartView === "pie" ? (
                  <CategoryDonutChart data={categoryData} totalLabel="spent" />
                ) : (
                  <CategoryBarChart data={categoryData} />
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Spending over time</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <SpendingBarChart data={timeSeries} />
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
