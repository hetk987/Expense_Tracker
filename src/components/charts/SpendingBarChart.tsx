"use client";

import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  ChartOptions,
} from "chart.js";
import { TimeSeriesData } from "@/types";
import { CHART_COLORS, getCommonChartOptions } from "@/lib/chartConfig";
import { formatCurrency } from "@/lib/utils";
import { ChartEmptyOrError } from "@/components/charts/ChartPlaceholder";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

interface SpendingBarChartProps {
  data: TimeSeriesData[];
}

/**
 * Spend per bucket over time. Granularity is decided upstream by
 * processTimeSeriesData, which rolls long ranges up to weeks or months — this
 * component just draws whatever buckets it is handed.
 */
export default function SpendingBarChart({ data }: SpendingBarChartProps) {
  const bars = (data ?? []).filter(
    (item) => item && item.date && typeof item.amount === "number",
  );

  if (bars.length === 0) {
    return (
      <ChartEmptyOrError
        type="empty"
        message="No trend data available"
        subMessage="Sync transactions to see spending over time"
      />
    );
  }

  const common = getCommonChartOptions<"bar">();

  const chartData = {
    labels: bars.map((item) => item.date),
    datasets: [
      {
        label: "Spending",
        data: bars.map((item) => Math.abs(item.amount)),
        backgroundColor: CHART_COLORS.semantic.expense,
        borderWidth: 0,
        borderRadius: 3,
        borderSkipped: false as const,
        maxBarThickness: 28,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    ...common,
    plugins: {
      ...common.plugins,
      // One series named "Spending" above a 260px chart explains nothing and
      // costs ~40px of plot height.
      legend: { display: false },
      tooltip: {
        ...common.plugins?.tooltip,
        callbacks: {
          label: (context) =>
            ` ${formatCurrency(Number(context.parsed.y) || 0)}`,
        },
      },
    },
  };

  return (
    <div className="h-full w-full">
      <Bar data={chartData} options={options} />
    </div>
  );
}
