"use client";

import { useState, useEffect, useCallback } from "react";
import { usePlaidLink } from "react-plaid-link";
import AuthWrapper from "@/components/AuthWrapper";
import PageHeader from "@/components/ui/page-header";
import EmptyState from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { plaidApi, describeSyncFailures } from "@/lib/api";
import { updateAccountColor } from "@/app/actions";
import { CARD_COLORS, getAccountColor } from "@/lib/accountColors";
import { PlaidAccount } from "@/types";
import { Badge } from "@/components/ui/badge";
import {
  CreditCard,
  Plus,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  X,
  Link2,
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
  const [banner, setBanner] = useState<{
    type: "linked" | "duplicate";
    message: string;
  } | null>(null);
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
    setError(null);
    try {
      const summary = await plaidApi.syncTransactions();
      await fetchAccounts();
      const failure = describeSyncFailures(summary);
      if (failure) setError(failure);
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
      prev.map((a) => (a.id === accountId ? { ...a, color } : a)),
    );
    try {
      await updateAccountColor(accountId, color);
    } catch (err) {
      console.error("Error updating card color:", err);
    }
  };

  return (
    <AuthWrapper>
      <div>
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
                <RefreshCw
                  className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
                />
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

        <Container className="pb-20">
          {banner && (
            <div
              className={`mb-6 flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                banner.type === "linked"
                  ? "bg-positive-tint border-positive text-positive-ink"
                  : "bg-warning-tint border-warning text-warning-ink"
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
            <div className="mb-6 rounded-2xl border border-negative bg-negative-tint p-4 text-sm text-negative-ink">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-16 text-ink-subtle">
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
            <Card className="divide-y divide-border">
              {accounts.map((account) => {
                const color = getAccountColor(account);
                return (
                  <div
                    key={account.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: `${color}1A` }}
                      >
                        <CreditCard className="h-4 w-4" style={{ color }} />
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate text-[14px] font-medium text-ink">
                          <span className="truncate">{account.name}</span>
                          {account.item && account.item.status !== "OK" && (
                            <Badge variant="warning">
                              <AlertCircle className="h-3 w-3" />
                              {account.item.status === "LOGIN_REQUIRED"
                                ? "Needs reconnect"
                                : "Sync error"}
                            </Badge>
                          )}
                        </p>
                        <p className="text-[12px] text-ink-subtle">
                          {[
                            account.officialName &&
                            account.officialName !== account.name
                              ? account.officialName
                              : null,
                            account.mask
                              ? `\u2022\u2022\u2022\u2022${account.mask}`
                              : null,
                            account.item?.institutionName ?? account.type,
                          ]
                            .filter(Boolean)
                            .join(" \u00b7 ")}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {account.item && account.item.status !== "OK" && (
                        <ReconnectButton
                          itemId={account.item.id}
                          onDone={async (message) => {
                            await fetchAccounts();
                            if (message) setError(message);
                          }}
                        />
                      )}
                      <div className="relative">
                        <button
                          onClick={() =>
                            setOpenSwatchFor(
                              openSwatchFor === account.id ? null : account.id,
                            )
                          }
                          className="h-6 w-6 rounded-full border-2 border-surface shadow"
                          style={{ backgroundColor: color }}
                          aria-label={`Change color for ${account.name}`}
                        />
                        {openSwatchFor === account.id && (
                          <div className="absolute right-0 top-8 z-10 flex gap-1.5 rounded-lg border border-border bg-surface p-2 shadow-lift">
                            {CARD_COLORS.map((swatch) => (
                              <button
                                key={swatch.value}
                                onClick={() =>
                                  handleColorPick(account.id, swatch.value)
                                }
                                className="h-5 w-5 rounded-full"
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
                        onClick={() =>
                          openUnlinkModal(account.id, account.name)
                        }
                        disabled={unlinking === account.id}
                        className="text-negative-ink hover:bg-negative-tint"
                      >
                        {unlinking === account.id ? "Unlinking..." : "Unlink"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </Container>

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

/**
 * Re-authenticates a broken bank login with Plaid Link in update mode, then
 * syncs that Item. Update mode needs no token exchange: the existing access
 * token keeps working once the user finishes Link.
 */
function ReconnectButton({
  itemId,
  onDone,
}: {
  itemId: string;
  onDone: (errorMessage: string | null) => void | Promise<void>;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { open, ready } = usePlaidLink({
    token,
    onSuccess: async () => {
      try {
        const summary = await plaidApi.syncTransactions(itemId);
        await onDone(describeSyncFailures(summary));
      } catch (err) {
        console.error("Error syncing after reconnect:", err);
        await onDone("Reconnected, but the sync failed. Try Sync again.");
      } finally {
        setToken(null);
        setBusy(false);
      }
    },
    onExit: () => {
      setToken(null);
      setBusy(false);
    },
  });

  // Open as soon as the update-mode token has loaded.
  useEffect(() => {
    if (token && ready) open();
  }, [token, ready, open]);

  const start = async () => {
    setBusy(true);
    try {
      const response = await plaidApi.createLinkToken(itemId);
      setToken(response.link_token);
    } catch (err) {
      console.error("Error creating update-mode link token:", err);
      setBusy(false);
      await onDone("Couldn't start reconnect. Please try again.");
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={start}
      disabled={busy}
      className="gap-1.5"
    >
      <Link2 className="h-3.5 w-3.5" />
      {busy ? "Opening..." : "Reconnect"}
    </Button>
  );
}
