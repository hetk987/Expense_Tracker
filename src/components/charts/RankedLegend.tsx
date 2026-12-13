"use client";

import { formatCurrency } from "@/lib/utils";

export interface RankedLegendItem {
  label: string;
  color: string;
  amount: number;
  percentage: number;
}

interface RankedLegendProps {
  items: RankedLegendItem[];
  /** Index of the row to highlight, driven by the chart's own hover. */
  activeIndex?: number | null;
  onHover?: (index: number | null) => void;
}

/**
 * The legend is the data table.
 *
 * A row of color chips under a chart makes the reader map hue back to arc and
 * then guess at magnitude. Naming the amount and the share outright means the
 * chart only has to carry proportion, which is the one thing arcs are good at.
 */
export default function RankedLegend({
  items,
  activeIndex,
  onHover,
}: RankedLegendProps) {
  return (
    <ul
      className="scrollbar-thin min-w-0 flex-1 space-y-px overflow-y-auto"
      onMouseLeave={() => onHover?.(null)}
    >
      {items.map((item, index) => (
        <li key={item.label}>
          <div
            onMouseEnter={() => onHover?.(index)}
            className={`flex items-baseline gap-2.5 rounded-md px-2 py-1.5 transition-colors ${
              activeIndex === index ? "bg-surface-sunken" : ""
            }`}
          >
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 translate-y-px rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-muted">
              {item.label}
            </span>
            <span className="tabular shrink-0 text-[13px] font-medium text-ink">
              {formatCurrency(item.amount)}
            </span>
            <span className="tabular w-10 shrink-0 text-right text-xs text-ink-subtle">
              {item.percentage.toFixed(0)}%
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
