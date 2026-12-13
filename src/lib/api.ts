import axios from "axios";
import {
  LinkTokenResponse,
  ExchangeTokenRequest,
  ExchangeTokenResponse,
  PlaidAccount,
  SyncSummary,
} from "@/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Client API for Plaid and account operations that must stay as HTTP routes
 * (link token, exchange token, sync, unlink). Dashboard and budget data use
 * server actions instead.
 */
export const plaidApi = {
  /** With itemId (our PlaidItem.id), opens Link in update mode to repair it. */
  createLinkToken: async (itemId?: string): Promise<LinkTokenResponse> => {
    const response = await api.post<LinkTokenResponse>(
      "/api/plaid/create-link-token",
      itemId ? { itemId } : {},
    );
    return response.data;
  },

  exchangePublicToken: async (
    publicToken: string,
  ): Promise<ExchangeTokenResponse> => {
    const response = await api.post<ExchangeTokenResponse>(
      "/api/plaid/exchange-token",
      {
        public_token: publicToken,
      } as ExchangeTokenRequest,
    );
    return response.data;
  },

  getAccounts: async (): Promise<PlaidAccount[]> => {
    const response = await api.get<PlaidAccount[]>("/api/plaid/accounts");
    return response.data;
  },

  /**
   * Syncs every Item (or one). Resolves with a per-Item summary; `ok` is false
   * when any Item failed — callers should surface that, not report success.
   */
  syncTransactions: async (itemId?: string): Promise<SyncSummary> => {
    const response = await api.post<SyncSummary>(
      "/api/plaid/sync",
      itemId ? { itemId } : {},
    );
    return response.data;
  },

  unlinkAccount: async (
    accountId: string,
  ): Promise<{
    success: boolean;
    message: string;
    deletedTransactions: number;
    accountName: string;
  }> => {
    const response = await api.delete(
      `/api/plaid/accounts/unlink?accountId=${encodeURIComponent(accountId)}`,
    );
    return response.data;
  },
};

/** One readable line for a sync that had failures, or null if it was clean. */
export function describeSyncFailures(summary: SyncSummary): string | null {
  const failed = summary.items.filter((i) => !i.ok);
  if (failed.length === 0) return null;
  const names = failed
    .map((i) => i.institutionName ?? "a linked bank")
    .join(", ");
  return `Couldn't sync ${names}. Check the Cards page — the bank may need you to reconnect.`;
}

export default api;
