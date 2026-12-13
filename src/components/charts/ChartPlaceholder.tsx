import { LucideIcon, AlertTriangle, BarChart3 } from "lucide-react";

export function ChartLoadingSpinner() {
  return (
    <div className="h-full flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );
}

type ChartEmptyOrErrorProps = {
  type: "error" | "empty";
  message: string;
  subMessage?: string;
  icon?: LucideIcon;
};

const defaultIcons = {
  error: AlertTriangle,
  empty: BarChart3,
};

const defaultSubMessages = {
  error: "Try refreshing the page",
  empty: "Sync transactions to see your data",
};

export function ChartEmptyOrError({
  type,
  message,
  subMessage,
  icon: Icon = defaultIcons[type],
}: ChartEmptyOrErrorProps) {
  const isError = type === "error";
  return (
    <div className="h-full flex items-center justify-center">
      <div className="text-center">
        <div
          className={`w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center ${
            isError ? "bg-negative-tint" : "bg-surface-sunken"
          }`}
        >
          <Icon
            className={`h-8 w-8 ${
              isError ? "text-negative" : "text-ink-subtle"
            }`}
          />
        </div>
        <p className="text-ink-subtle text-sm">{message}</p>
        <p className="text-xs text-ink-subtle mt-1">
          {subMessage ?? defaultSubMessages[type]}
        </p>
      </div>
    </div>
  );
}

export function ChartErrorFallback() {
  return (
    <div className="h-full flex items-center justify-center">
      <ChartEmptyOrError
        type="error"
        message="Chart failed to render"
        subMessage="Try refreshing the page"
      />
    </div>
  );
}
