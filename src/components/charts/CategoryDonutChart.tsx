"use client";

import { useMemo, useRef, useState } from "react";
import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  ChartOptions,
} from "chart.js";
import type { Chart } from "chart.js";
import { CategoryData } from "@/types";
import {
  arcStyle,
  categoryColor,
  chartFont,
  getThemeColors,
} from "@/lib/chartConfig";
import { collapseTail } from "@/lib/chartUtils";
import { formatCurrency } from "@/lib/utils";
import { ChartEmptyOrError } from "@/components/charts/ChartPlaceholder";
import RankedLegend from "@/components/charts/RankedLegend";

ChartJS.register(ArcElement, Tooltip, Legend);

interface CategoryDonutChartProps {
  data: CategoryData[];
  /** Word for what the center total counts, e.g. "spent". */
  totalLabel?: string;
  /**
   * Explicit per-slice colors, index-aligned to `data` (the by-card chart uses
   * each card's own swatch). Supplying them also disables tail-folding, since
   * folding would break the alignment and a handful of cards has no tail.
   */
  colors?: string[];
}

export default function CategoryDonutChart({
  data,
  totalLabel = "total",
  colors,
}: CategoryDonutChartProps) {
  const chartRef = useRef<Chart<"doughnut"> | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const slices = useMemo(() => {
    const valid = (data ?? []).filter(
      (item) =>
        item &&
        item.category &&
        typeof item.amount === "number" &&
        item.amount > 0,
    );
    return colors ? valid : collapseTail(valid);
  }, [data, colors]);

  const total = useMemo(
    () => slices.reduce((sum, item) => sum + item.amount, 0),
    [slices],
  );

  const sliceColors = useMemo(
    () =>
      slices.map((item, i) =>
        colors
          ? (colors[i] ?? categoryColor(item.category, i))
          : categoryColor(item.category, i),
      ),
    [slices, colors],
  );

  if (slices.length === 0) {
    return (
      <ChartEmptyOrError
        type="empty"
        message="No data available"
        subMessage="Sync transactions to see a breakdown"
      />
    );
  }

  const theme = getThemeColors();
  const family = chartFont();

  const chartData = {
    labels: slices.map((item) => item.category),
    datasets: [
      {
        data: slices.map((item) => item.amount),
        backgroundColor: sliceColors,
        ...arcStyle(),
      },
    ],
  };

  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    // The hole holds the total; the ranked list beside it holds the labels.
    cutout: "64%",
    layout: { padding: 4 },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: theme.tooltip.background,
        titleColor: theme.tooltip.text,
        bodyColor: theme.tooltip.text,
        borderWidth: 0,
        cornerRadius: 10,
        displayColors: true,
        padding: 12,
        titleFont: { size: 13, weight: 600, family },
        bodyFont: { size: 13, family },
        callbacks: {
          label: (context) => {
            const value =
              typeof context.parsed === "number" ? context.parsed : 0;
            const share = total > 0 ? (value / total) * 100 : 0;
            return ` ${formatCurrency(value)} (${share.toFixed(1)}%)`;
          },
        },
      },
    },
    onHover: (_event, elements) => {
      setActiveIndex(elements.length > 0 ? elements[0].index : null);
    },
  };

  // Hovering a legend row drives the arc, so the two halves stay one object.
  const handleLegendHover = (index: number | null) => {
    setActiveIndex(index);
    const chart = chartRef.current;
    if (!chart) return;
    chart.setActiveElements(index === null ? [] : [{ datasetIndex: 0, index }]);
    chart.update("none");
  };

  return (
    <div className="flex h-full w-full flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative mx-auto aspect-square h-40 shrink-0 sm:mx-0 sm:h-full">
        <Doughnut ref={chartRef} data={chartData} options={options} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular font-display text-xl leading-none text-ink">
            {formatCurrency(total)}
          </span>
          <span className="eyebrow mt-1.5">{totalLabel}</span>
        </div>
      </div>

      <RankedLegend
        items={slices.map((item, i) => ({
          label: item.category,
          color: sliceColors[i],
          amount: item.amount,
          percentage: total > 0 ? (item.amount / total) * 100 : 0,
        }))}
        activeIndex={activeIndex}
        onHover={handleLegendHover}
      />
    </div>
  );
}
