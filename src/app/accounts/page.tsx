"use client";

import { useState, useEffect, useCallback } from "react";
import { usePlaidLink } from "react-plaid-link";
import AuthWrapper from "@/components/AuthWrapper";
import PageHeader from "@/components/ui/page-header";
import EmptyState from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { plaidApi } from "@/lib/api";
import { updateAccountColor } from "@/app/actions";
import { CARD_COLORS, getAccountColor } from "@/lib/accountColors";
import { PlaidAccount } from "@/types";
import {
  CreditCard,
  Plus,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  X,
} from "lucide-react";

interface UnlinkModalState {
  isOpen: boolean;
  accountId: string | null;
  accountName: string;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<PlaidAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [unlinking, setUnlinking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "linked" | "duplicate"; message: string } | null>(null);
  const [unlinkModal, setUnlinkModal] = useState<UnlinkModalState>({
    isOpen: false,
    accountId: null,
    accountName: "",
  });
  const [openSwatchFor, setOpenSwatchFor] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    try {
      const data = await plaidApi.getAccounts();
      setAccounts(data);
    } catch (err) {
      console.error("Error fetching accounts:", err);
      setError("Failed to load cards");
    } finally {
      setLoading(false);
    }
  }, []);

  const createLinkToken = useCallback(async () => {
    try {
      const response = await plaidApi.createLinkToken();
      setLinkToken(response.link_token);
    } catch (err) {
      console.error("Error creating link token:", err);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
    createLinkToken();
  }, [fetchAccounts, createLinkToken]);

  const onSuccess = async (publicToken: string) => {
    try {
      setLinking(true);
      setError(null);
      const response = await plaidApi.exchangePublicToken(publicToken);

      if (response.duplicateAccounts && response.duplicateAccounts.length > 0) {
        setBanner({
          type: "duplicate",
          message: `Already linked: ${response.duplicateAccounts.map((a) => a.name).join(", ")}`,
        });
      } else if (response.accounts && response.accounts.length > 0) {
        setBanner({
          type: "linked",
          message: `Linked ${response.accounts.map((a) => a.name).join(", ")}`,
        });
      }

      await fetchAccounts();
      await createLinkToken();
    } catch (err) {
      console.error("Error exchanging token:", err);
      setError("Failed to link card. Please try again.");
    } finally {
      setLinking(false);
    }
  };

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess,
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await plaidApi.syncTransactions();
      await fetchAccounts();
    } catch (err) {
      console.error("Error syncing accounts:", err);
      setError("Failed to sync transactions");
    } finally {
      setSyncing(false);
    }
  };

  const openUnlinkModal = (accountId: string, accountName: string) => {
    setUnlinkModal({ isOpen: true, accountId, accountName });
  };

  const closeUnlinkModal = () => {
    setUnlinkModal({ isOpen: false, accountId: null, accountName: "" });
  };

  const handleUnlinkConfirm = async () => {
    if (!unlinkModal.accountId) return;
    try {
      setUnlinking(unlinkModal.accountId);
      await plaidApi.unlinkAccount(unlinkModal.accountId);
      await fetchAccounts();
    } catch (err) {
      console.error("Error unlinking account:", err);
      setError("Failed to unlink card");
    } finally {
      setUnlinking(null);
      closeUnlinkModal();
    }
  };

  const handleColorPick = async (accountId: string, color: string) => {
    setOpenSwatchFor(null);
    setAccounts((prev) =>
      prev.map((a) => (a.id === accountId ? { ...a, color } : a))
    );
    try {
      await updateAccountColor(accountId, color);
    } catch (err) {
      console.error("Error updating card color:", err);
    }
  };

  return (
    <AuthWrapper>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <PageHeader
          title="Cards"
          description="Your linked cards"
          actions={
            <div className="flex items-center gap-3">
              <Button
                onClick={handleSync}
                disabled={syncing}
                variant="outline"
                className="gap-2"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Sync"}
              </Button>
              <Button
                onClick={() => ready && open()}
                disabled={!ready || linking}
                className="gap-2"
              >
                <Plus className="h-4 w-4" />
                Link a card
              </Button>
            </div>
          }
        />

        <div className="container mx-auto px-6 py-8 max-w-3xl">
          {banner && (
            <div
              className={`mb-6 flex items-center justify-between gap-3 p-4 rounded-xl border ${
                banner.type === "linked"
                  ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300"
                  : "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300"
              }`}
            >
              <div className="flex items-center gap-2">
                {banner.type === "linked" ? (
                  <CheckCircle className="h-5 w-5 shrink-0" />
                ) : (
                  <AlertCircle className="h-5 w-5 shrink-0" />
                )}
                <p className="text-sm font-medium">{banner.message}</p>
              </div>
              <button onClick={() => setBanner(null)} className="shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-16 text-gray-500 dark:text-gray-400">
              Loading cards...
            </div>
          ) : accounts.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No cards linked yet"
              description="Link your first card to start tracking expenses."
              action={{
                label: "Link a card",
                onClick: () => ready && open(),
              }}
            />
          ) : (
            <div className="space-y-3">
              {accounts.map((account) => {
                const color = getAccountColor(account);
                return (
                  <div
                    key={account.id}
                    className="flex items-center justify-between p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                    style={{ borderLeftColor: color, borderLeftWidth: 4 }}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${color}1A` }}
                      >
                        <CreditCard className="h-5 w-5" style={{ color }} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 dark:text-white truncate">
                          {account.name}
                        </p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          {account.mask ? `••••${account.mask}` : ""} • {account.type}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative">
                        <button
                          onClick={() =>
                            setOpenSwatchFor(openSwatchFor === account.id ? null : account.id)
                          }
                          className="w-6 h-6 rounded-full border-2 border-white dark:border-gray-800 shadow"
                          style={{ backgroundColor: color }}
                          title="Change color"
                        />
                        {openSwatchFor === account.id && (
                          <div className="absolute right-0 top-8 z-10 flex gap-1.5 p-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-apple-lg">
                            {CARD_COLORS.map((swatch) => (
                              <button
                                key={swatch.value}
                                onClick={() => handleColorPick(account.id, swatch.value)}
                                className="w-5 h-5 rounded-full"
                                style={{ backgroundColor: swatch.value }}
                                title={swatch.name}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openUnlinkModal(account.id, account.name)}
                        disabled={unlinking === account.id}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        {unlinking === account.id ? "Unlinking..." : "Unlink"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <ConfirmationModal
          isOpen={unlinkModal.isOpen}
          onClose={closeUnlinkModal}
          onConfirm={handleUnlinkConfirm}
          title={`Unlink ${unlinkModal.accountName}`}
          description={`Are you sure you want to unlink "${unlinkModal.accountName}"? This will permanently delete all associated transaction data.`}
          confirmText="Unlink Card"
          cancelText="Cancel"
          type="danger"
          loading={unlinking !== null}
          accountName={unlinkModal.accountName}
        />
      </div>
    </AuthWrapper>
  );
}
