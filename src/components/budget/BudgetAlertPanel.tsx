"use client";

import { useState, useEffect } from "react";
import { BudgetAlert } from "@/types";
import {
  getBudgetAlerts,
  markAlertAsRead,
  checkBudgetAlerts,
  sendWeeklySummary,
  resendAlertEmail,
} from "@/app/actions";
import { formatCurrency } from "@/lib/utils";
import { useUser } from "@clerk/nextjs";
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  X,
  Mail,
  Bell,
  BellOff,
  RefreshCw,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface BudgetAlertPanelProps {
  className?: string;
}

export default function BudgetAlertPanel({
  className = "",
}: BudgetAlertPanelProps) {
  const { user } = useUser();
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [emailTesting, setEmailTesting] = useState(false);
  const [resendingAlertId, setResendingAlertId] = useState<string | null>(null);

  // Get user email and name from Clerk
  const userEmail =
    user?.emailAddresses?.[0]?.emailAddress ||
    user?.primaryEmailAddress?.emailAddress ||
    "";
  const userName =
    user?.firstName && user?.lastName
      ? `${user.firstName} ${user.lastName}`
      : user?.firstName || user?.username || "User";

  useEffect(() => {
    loadAlerts();
  }, []);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const result = await getBudgetAlerts();
      const alertsData = Array.isArray(result) ? result : [];
      setAlerts(alertsData);
    } catch (error) {
      console.error("Error loading alerts:", error);
    } finally {
      setLoading(false);
    }
  };

  const refreshAlerts = async () => {
    setRefreshing(true);
    await loadAlerts();
    setRefreshing(false);
  };

  const markAlertAsReadHandler = async (alertId: string) => {
    try {
      const result = await markAlertAsRead(alertId);
      if (result && !("error" in result) && result.success) {
        setAlerts((prev) =>
          prev.map((alert) =>
            alert.id === alertId ? { ...alert, isRead: true } : alert,
          ),
        );
      }
    } catch (error) {
      console.error("Error marking alert as read:", error);
    }
  };

  const checkAlerts = async () => {
    try {
      setRefreshing(true);
      const result = await checkBudgetAlerts();
      if (result && "error" in result) {
        alert(result.error);
        return;
      }
      await loadAlerts();
      if (result && !("error" in result)) {
        if (result.alerts.length > 0) {
          alert(
            `${result.message}\n\n${result.alerts.length} email${result.alerts.length > 1 ? "s" : ""} sent.`,
          );
        } else {
          alert(
            `${result.message}\n\nNo emails sent - no budgets meet alert criteria or alerts were already sent recently.`,
          );
        }
      }
    } catch (error) {
      console.error("Error checking alerts:", error);
      alert("Failed to check alerts");
    } finally {
      setRefreshing(false);
    }
  };

  const sendWeeklySummaryHandler = async () => {
    try {
      setEmailTesting(true);
      const result = await sendWeeklySummary();
      if (result && "error" in result) {
        alert(result.error);
        return;
      }
      if (result && !("error" in result)) alert(result.message);
    } catch (error) {
      console.error("Error sending weekly summary:", error);
      alert(
        "Failed to send weekly summary. Make sure you have budgets created.",
      );
    } finally {
      setEmailTesting(false);
    }
  };

  const resendAlertEmailHandler = async (alertId: string) => {
    try {
      setResendingAlertId(alertId);
      const result = await resendAlertEmail(alertId);
      if (result && "error" in result) {
        alert(result.error);
        return;
      }
      if (result && !("error" in result)) alert(result.message);
    } catch (error: unknown) {
      console.error("Error resending alert email:", error);
      alert("Failed to resend alert email");
    } finally {
      setResendingAlertId(null);
    }
  };

  const getAlertIcon = (alertType: string) => {
    switch (alertType) {
      case "EXCEEDED":
        return <AlertTriangle className="w-5 h-5 text-negative" />;
      case "WARNING":
        return <AlertTriangle className="w-5 h-5 text-warning" />;
      case "APPROACHING":
        return <Clock className="w-5 h-5 text-primary" />;
      default:
        return <Bell className="w-5 h-5 text-ink-subtle" />;
    }
  };

  const getAlertColor = (alertType: string, isRead: boolean) => {
    const opacity = isRead ? "opacity-60" : "";
    switch (alertType) {
      case "EXCEEDED":
        return `border-negative bg-negative-tint ${opacity}`;
      case "WARNING":
        return `border-warning bg-warning-tint ${opacity}`;
      case "APPROACHING":
        return `border-primary bg-primary-tint ${opacity}`;
      default:
        return `border-border bg-surface-sunken ${opacity}`;
    }
  };

  const formatAlertMessage = (alert: BudgetAlert) => {
    const budgetName = alert.budget?.name || "Unknown Budget";
    switch (alert.alertType) {
      case "EXCEEDED":
        return `${budgetName} budget exceeded (${alert.percentage}%)`;
      case "WARNING":
        return `${budgetName} budget warning (${alert.percentage}%)`;
      case "APPROACHING":
        return `${budgetName} budget approaching limit (${alert.percentage}%)`;
      default:
        return `${budgetName} budget alert`;
    }
  };

  if (loading) {
    return (
      <div
        className={`${className} bg-surface rounded-lg p-6 border border-border `}
      >
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-border rounded w-1/3"></div>
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-16 bg-border rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${className} bg-surface rounded-lg p-6 border border-border `}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-ink-muted" />
          <h3 className="font-display text-lg text-ink">Budget Alerts</h3>
          {alerts.filter((a) => !a.isRead).length > 0 && (
            <span className="bg-negative text-surface text-xs px-2 py-1 rounded-full">
              {alerts.filter((a) => !a.isRead).length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={refreshAlerts}
            disabled={refreshing}
            className="p-2 text-ink-subtle hover:text-ink-muted rounded-lg hover:bg-surface-sunken transition-colors"
            title="Refresh alerts"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Email Testing Section */}
      <div className="mb-6 p-4 bg-surface-sunken rounded-lg">
        <h4 className="text-sm font-medium text-ink mb-3">
          Email Notifications
        </h4>
        {userEmail ? (
          <div className="mb-3">
            <p className="text-xs text-ink-muted mb-2">
              Emails will be sent to:{" "}
              <span className="font-medium text-ink">{userEmail}</span>
            </p>
            <p className="text-xs text-ink-muted">
              Name: <span className="font-medium text-ink">{userName}</span>
            </p>
          </div>
        ) : (
          <p className="text-xs text-warning-ink mb-3">
            Unable to load your email address. Please ensure you're signed in.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={checkAlerts}
            disabled={refreshing || !userEmail}
            className="flex items-center gap-2 px-3 py-2 bg-primary-ink text-surface rounded-lg hover:bg-primary-ink disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          >
            {refreshing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            Check & Send Alerts
          </button>
          <button
            onClick={sendWeeklySummaryHandler}
            disabled={emailTesting || !userEmail}
            className="flex items-center gap-2 px-3 py-2 bg-positive text-surface rounded-lg hover:bg-positive disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          >
            {emailTesting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            Send Weekly Summary
          </button>
        </div>
      </div>

      {/* Alerts List */}
      {alerts.length > 0 ? (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className={`border rounded-lg p-4 transition-all duration-200 ${getAlertColor(
                alert.alertType,
                alert.isRead,
              )}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  {getAlertIcon(alert.alertType)}
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h4
                        className={`font-medium text-ink ${
                          alert.isRead ? "opacity-60" : ""
                        }`}
                      >
                        {formatAlertMessage(alert)}
                      </h4>
                      {!alert.isRead && (
                        <span className="w-2 h-2 bg-primary-ink rounded-full"></span>
                      )}
                    </div>
                    <p
                      className={`text-sm text-ink-muted ${
                        alert.isRead ? "opacity-60" : ""
                      }`}
                    >
                      Amount: {formatCurrency(alert.amount)} •{" "}
                      {formatDistanceToNow(new Date(alert.triggeredAt), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => resendAlertEmailHandler(alert.id)}
                    disabled={resendingAlertId === alert.id || !userEmail}
                    className="p-1 text-ink-subtle hover:text-primary-ink rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Resend email"
                  >
                    {resendingAlertId === alert.id ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                  </button>
                  {!alert.isRead && (
                    <button
                      onClick={() => markAlertAsReadHandler(alert.id)}
                      className="p-1 text-ink-subtle hover:text-positive-ink rounded transition-colors"
                      title="Mark as read"
                    >
                      <CheckCircle className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8">
          <BellOff className="w-12 h-12 text-ink-subtle mx-auto mb-3" />
          <h4 className="text-ink font-medium mb-2">No alerts</h4>
          <p className="text-ink-muted text-sm">
            You're all caught up! No budget alerts at the moment.
          </p>
        </div>
      )}
    </div>
  );
}
