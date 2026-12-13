"use client";

import { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  ChartOptions,
} from "chart.js";
import { CategoryData } from "@/types";
import {
  CHART_COLORS,
  chartFont,
  getCommonChartOptions,
  getThemeColors,
} from "@/lib/chartConfig";
import { collapseTail } from "@/lib/chartUtils";
import { formatCurrency } from "@/lib/utils";
import { ChartEmptyOrError } from "@/components/charts/ChartPlaceholder";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

interface CategoryBarChartProps {
  data: CategoryData[];
}

/**
 * Horizontal by design. The donut carries share-of-total; this view exists for
 * exact comparison, and bars running left-to-right let category names read
 * normally instead of at the 45-degree rotation a vertical axis forced.
 */
export default function CategoryBarChart({ data }: CategoryBarChartProps) {
  const bars = useMemo(() => {
    const valid = (data ?? []).filter(
      (item) =>
        item &&
        item.category &&
        typeof item.amount === "number" &&
        item.amount > 0,
    );
    return collapseTail(valid, { max: 8, minPercent: 0 });
  }, [data]);

  if (bars.length === 0) {
    return (
      <ChartEmptyOrError
        type="empty"
        message="No data available"
        subMessage="Sync transactions to see a breakdown"
      />
    );
  }

  const common = getCommonChartOptions<"bar">();
  const theme = getThemeColors();
  const family = chartFont();

  const chartData = {
    labels: bars.map((item) => item.category),
    datasets: [
      {
        label: "Amount",
        data: bars.map((item) => item.amount),
        // Bars encode magnitude and the axis already names each category, so
        // this is one hue — not the categorical ramp. Coloring every bar
        // differently would be decoration masquerading as information.
        backgroundColor: CHART_COLORS.semantic.budget,
        hoverBackgroundColor: CHART_COLORS.semantic.expense,
        borderWidth: 0,
        borderRadius: 3,
        borderSkipped: false as const,
        barThickness: "flex" as const,
        maxBarThickness: 22,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    ...common,
    indexAxis: "y",
    plugins: {
      ...common.plugins,
      legend: { display: false },
      tooltip: {
        ...common.plugins?.tooltip,
        callbacks: {
          label: (context) =>
            ` ${formatCurrency(Number(context.parsed.x) || 0)}`,
        },
      },
    },
    scales: {
      // Value axis is horizontal now, so the gridlines swap sides with it.
      x: {
        grid: { color: theme.grid },
        border: { display: false },
        ticks: {
          color: theme.text.muted,
          font: { size: 11, family },
          padding: 8,
          maxTicksLimit: 5,
          callback: (value) => `$${Number(value).toFixed(0)}`,
        },
      },
      y: {
        grid: { display: false },
        border: { color: theme.border },
        ticks: {
          color: theme.text.muted,
          font: { size: 12, family },
          padding: 8,
          crossAlign: "far" as const,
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
