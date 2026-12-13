"use client";

import { useEffect } from "react";
import { X, AlertTriangle, Trash2, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmText: string;
  cancelText?: string;
  type?: "danger" | "warning" | "info";
  loading?: boolean;
  accountName?: string;
  isBulkAction?: boolean;
}

export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText,
  cancelText = "Cancel",
  type = "danger",
  loading = false,
  accountName,
  isBulkAction = false,
}: ConfirmationModalProps) {
  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      // Prevent body scroll when modal is open
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getTypeStyles = () => {
    switch (type) {
      case "danger":
        return {
          icon: Trash2,
          iconBg: "bg-negative-tint",
          iconColor: "text-negative-ink",
          alertBg: "bg-negative-tint",
          alertBorder: "border-negative",
          alertText: "text-negative-ink",
          alertSubtext: "text-negative-ink",
          buttonVariant: "destructive" as const,
        };
      case "warning":
        return {
          icon: AlertTriangle,
          iconBg: "bg-warning-tint",
          iconColor: "text-warning-ink",
          alertBg: "bg-warning-tint",
          alertBorder: "border-warning",
          alertText: "text-warning-ink",
          alertSubtext: "text-warning-ink",
          buttonVariant: "default" as const,
        };
      default:
        return {
          icon: CreditCard,
          iconBg: "bg-primary-tint",
          iconColor: "text-primary-ink",
          alertBg: "bg-primary-tint",
          alertBorder: "border-primary",
          alertText: "text-primary-ink",
          alertSubtext: "text-primary-ink",
          buttonVariant: "default" as const,
        };
    }
  };

  const styles = getTypeStyles();
  const IconComponent = styles.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/40 transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-surface shadow-float">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 ${styles.iconBg} rounded-full flex items-center justify-center`}
            >
              <IconComponent className={`w-5 h-5 ${styles.iconColor}`} />
            </div>
            <div>
              <h3 className="font-display text-lg text-ink">{title}</h3>
              <p className="text-sm text-ink-muted mt-1">{description}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-ink-subtle hover:text-ink-muted transition-colors"
            disabled={loading}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Account Info */}
          {accountName && (
            <div className="mb-4 p-4 bg-surface-sunken rounded-lg">
              <div className="flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-ink-subtle" />
                <div>
                  <p className="font-medium text-ink">
                    {isBulkAction ? "All Linked Accounts" : accountName}
                  </p>
                  <p className="text-sm text-ink-subtle">
                    {isBulkAction
                      ? "All accounts will be unlinked"
                      : "This account will be unlinked"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Warning Alert */}
          <div
            className={`flex items-start gap-3 p-4 ${styles.alertBg} ${styles.alertBorder} rounded-lg`}
          >
            <AlertTriangle
              className={`w-5 h-5 ${styles.iconColor} mt-0.5 flex-shrink-0`}
            />
            <div>
              <p className={`text-sm font-medium ${styles.alertText}`}>
                This action cannot be undone
              </p>
              <p className={`text-xs ${styles.alertSubtext} mt-1`}>
                {isBulkAction
                  ? "All transaction data from all accounts will be permanently deleted."
                  : "All associated transaction data will be permanently deleted."}
              </p>
            </div>
          </div>

          {/* Additional Info */}
          <div className="mt-4 p-3 bg-surface-sunken rounded-lg">
            <p className="text-xs text-ink-muted">
              <strong>What happens:</strong> The account connection will be
              removed, all transaction history will be deleted, and you&apos;ll need
              to re-link the account if you want to track it again.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-border">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelText}
          </Button>
          <Button
            variant={styles.buttonVariant}
            onClick={onConfirm}
            disabled={loading}
            className="min-w-[120px]"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-surface border-t-transparent rounded-full animate-spin" />
                Unlinking...
              </div>
            ) : (
              confirmText
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
