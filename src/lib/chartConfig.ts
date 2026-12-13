import { ChartOptions, ChartType } from "chart.js";

const FALLBACK_SANS =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Chart chrome reads the same CSS custom properties as the rest of the app,
 * so there is one source of truth for color. Falls back to literals during SSR.
 */
const cssRgb = (name: string, fallback: string): string => {
  if (typeof window === "undefined") return fallback;
  const v = getComputedStyle(document.body)
    .getPropertyValue(`--${name}`)
    .trim();
  return v ? `rgb(${v})` : fallback;
};

/** next/font emits a hashed family name into --font-sans; canvas can't read vars. */
export const chartFont = (): string => {
  if (typeof window === "undefined") return FALLBACK_SANS;
  const v = getComputedStyle(document.body)
    .getPropertyValue("--font-sans")
    .trim();
  return v ? `${v}, ${FALLBACK_SANS}` : FALLBACK_SANS;
};

/**
 * Categorical series colors — warm editorial, generated in OKLCH and validated
 * for CVD separation, chroma, and 3:1 contrast on the card surface.
 * Order is deliberate: adjacent pairs are maximally separable.
 *
 * Assign in fixed order and NEVER cycle. Series beyond the 7th fold into
 * `other` (see seriesColor) rather than repeating a hue, which is what the
 * previous iOS palette did — it silently reused its first five colors at
 * index 10+, so two categories could share one color.
 */
export const CHART_COLORS = {
  categorical: [
    "#C45643", // rust
    "#1292AD", // teal
    "#AD6D0E", // ochre
    "#5877D3", // indigo
    "#85820E", // olive
    "#B0589F", // plum
    "#309448", // sage
  ],
  other: "#938A7B", // warm neutral — the "Other" bucket, never a series hue
  semantic: {
    income: "#435C33", // positive-ink
    expense: "#B04A2F", // negative
    budget: "#B4762A", // primary
    neutral: "#938A7B",
  },
};

/** The aggregated tail bucket. Shared with collapseTail() in chartUtils. */
export const OTHER_LABEL = "Other";

/** Fixed-order assignment; anything past the ramp is the neutral Other bucket. */
export const seriesColor = (index: number): string =>
  index < CHART_COLORS.categorical.length
    ? CHART_COLORS.categorical[index]
    : CHART_COLORS.other;

/**
 * Like seriesColor, but the aggregated tail always takes the neutral hue no
 * matter where it lands in the order — collapseTail can emit "Other" at index
 * 3, and a categorical hue there would imply it is a category like the rest.
 */
export const categoryColor = (label: string, index: number): string =>
  label === OTHER_LABEL ? CHART_COLORS.other : seriesColor(index);

/**
 * Arc chrome for pie/doughnut datasets.
 *
 * `borderAlign: "inner"` is the load-bearing part. With Chart.js's default
 * "center" the stroke straddles the arc edge and overlaps its neighbour, so a
 * slice narrower than ~2x borderWidth gets painted over from both sides and its
 * colour never renders at all. Drawing the border inside the arc, at 1px, and
 * getting the visual gap from `spacing` instead, keeps thin slices visible.
 */
export const arcStyle = () => ({
  borderWidth: 1,
  borderColor: cssRgb("surface", "#FFFDF8"),
  borderAlign: "inner" as const,
  spacing: 2,
  hoverOffset: 8,
});

export const getThemeColors = () => ({
  background: cssRgb("surface", "#FFFDF8"),
  surface: cssRgb("surface-sunken", "#F3EEE3"),
  text: {
    primary: cssRgb("ink", "#2A2621"),
    secondary: cssRgb("ink-muted", "#6E6558"),
    muted: cssRgb("ink-subtle", "#938A7B"),
  },
  border: cssRgb("border", "#E8E0D2"),
  grid: cssRgb("border", "#E8E0D2"),
  tooltip: {
    background: cssRgb("ink", "#2A2621"),
    border: cssRgb("ink", "#2A2621"),
    text: cssRgb("surface", "#FFFDF8"),
  },
  legend: {
    text: cssRgb("ink-muted", "#6E6558"),
  },
});

/**
 * Shared chart chrome. Generic in the chart type so a caller can spread it into
 * ChartOptions<'bar'> / <'pie'>: Chart.js parameterises plugin options by chart
 * type, and an unparameterised spread trips variance on tooltip callbacks.
 * `base` keeps the object literal contextually typed; the cast is the one
 * unavoidable seam, kept here rather than at every call site.
 */
export const getCommonChartOptions = <
  T extends ChartType = ChartType,
>(): Partial<ChartOptions<T>> => {
  const colors = getThemeColors();
  const family = chartFont();

  const base: Partial<ChartOptions> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom" as const,
        labels: {
          color: colors.legend.text,
          padding: 18,
          usePointStyle: true,
          boxWidth: 8,
          font: { size: 12, family, weight: 500 },
          generateLabels: (chart) => {
            const data = chart.data;
            if (data.labels && data.datasets && data.datasets[0]) {
              return data.labels.map((label, index) => ({
                text: String(label),
                fillStyle: seriesColor(index),
                strokeStyle: seriesColor(index),
                pointStyle: "circle" as const,
                pointRadius: 5,
                pointHoverRadius: 7,
                index,
              }));
            }
            return [];
          },
        },
      },
      tooltip: {
        backgroundColor: colors.tooltip.background,
        titleColor: colors.tooltip.text,
        bodyColor: colors.tooltip.text,
        borderColor: colors.tooltip.border,
        borderWidth: 0,
        cornerRadius: 10,
        displayColors: true,
        padding: 12,
        titleFont: { size: 13, weight: 600, family },
        bodyFont: { size: 13, family },
        callbacks: {
          label: function (context: any) {
            const label = context.label || "";
            const value = context.parsed;
            return `${label}: $${Number(value).toFixed(2)}`;
          },
        },
      },
    },
    elements: {
      // Thin marks; a surface-colored ring separates overlapping marks.
      point: {
        radius: 0,
        hoverRadius: 5,
        borderWidth: 2,
        borderColor: colors.background,
      },
      line: { tension: 0.35, borderWidth: 2 },
      bar: { borderRadius: 4, borderSkipped: false },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { color: colors.border },
        ticks: {
          color: colors.text.muted,
          font: { size: 11, family },
          padding: 8,
          maxRotation: 0,
          autoSkipPadding: 16,
        },
      },
      y: {
        grid: { color: colors.grid },
        border: { display: false },
        ticks: {
          color: colors.text.muted,
          font: { size: 11, family },
          padding: 10,
          maxTicksLimit: 6,
          callback: function (value: any) {
            return `$${Number(value).toFixed(0)}`;
          },
        },
      },
    },
  };

  return base as Partial<ChartOptions<T>>;
};
