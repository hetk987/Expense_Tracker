import "server-only";
import {
  Products,
  CountryCode,
  TransactionsUpdateStatus,
  type AccountBase,
  type LinkTokenCreateRequest,
  type RemovedTransaction,
  type Transaction as PlaidApiTransaction,
} from "plaid";
import { Prisma, type PlaidItem } from "@prisma/client";
import { prisma } from "./prismaClient";
import { plaidClient, plaidErrorCode, plaidErrorMessage } from "./plaidClient";
import { matchPendingToPosted, type ChargeForMatching } from "./pendingMatch";
import { OWNER_ID } from "./owner";
import { utcDayStart, utcDayEnd, ANALYTICS_TRANSACTION_LIMIT } from "./utils";
import {
  filterOutCreditCardPaymentsPartial,
  NON_SPEND_CATEGORIES,
} from "./chartUtils";
import type {
  ItemSyncResult,
  SyncSummary,
  TransactionFilters,
  UpdateTransactionPayload,
} from "@/types";

export const TRANSACTION_LIMITS = {
  /** Default page size when a caller doesn't ask for one. */
  DEFAULT: 1000,
  /** Analytics views (dashboard, analytics tab, compare) load a whole range. */
  ANALYTICS: ANALYTICS_TRANSACTION_LIMIT,
} as const;
const PAGINATION = { DEFAULT_OFFSET: 0 } as const;

/**
 * Every account field that is safe to send to the browser. Anything that
 * returns an account — directly or nested under a transaction — must select
 * through this, never `include: { account: true }`, which would also carry the
 * legacy `accessToken` column into the client payload.
 */
export const ACCOUNT_PUBLIC_SELECT = {
  id: true,
  plaidAccountId: true,
  name: true,
  officialName: true,
  mask: true,
  type: true,
  subtype: true,
  institutionId: true,
  color: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PlaidAccountSelect;

/** Item fields safe for the client (status for the Cards page). No token. */
const ITEM_PUBLIC_SELECT = {
  id: true,
  institutionName: true,
  status: true,
  errorCode: true,
  lastSyncedAt: true,
} satisfies Prisma.PlaidItemSelect;

/** Plaid error codes that mean the user has to re-authenticate in Link. */
const LOGIN_REQUIRED_CODES = new Set([
  "ITEM_LOGIN_REQUIRED",
  "PENDING_EXPIRATION",
  "PENDING_DISCONNECT",
]);

/** Plaid's "2026-12-13" → the UTC-midnight instant we store dates as. */
function plaidDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

/**
 * Columns Plaid owns. Refreshed on every sync even when the owner has edited
 * the row, because they are raw enrichment the owner never edits.
 */
function plaidOwnedFields(t: PlaidApiTransaction) {
  const counterparties = t.counterparties ?? [];
  // Transaction-level website is null for some intermediated purchases where
  // the merchant counterparty still carries it.
  const merchantCounterparty = counterparties.find(
    (c) => c.type === "merchant",
  );

  return {
    currency: t.iso_currency_code ?? t.unofficial_currency_code ?? "USD",
    categoryIcon: t.personal_finance_category_icon_url ?? null,
    merchantCategoryCode: t.merchant_category_code ?? null,
    merchantEntityId: t.merchant_entity_id ?? null,
    website: t.website ?? merchantCounterparty?.website ?? null,
    counterparties:
      counterparties.length > 0
        ? (counterparties as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
    pfcPrimary: t.personal_finance_category?.primary ?? null,
    pfcDetailed: t.personal_finance_category?.detailed ?? null,
    pfcConfidence: t.personal_finance_category?.confidence_level ?? null,
    // Only when Plaid has one. Many issuers never send it, and the purchase
    // date recovered from the pending charge must survive later updates.
    ...(t.authorized_date
      ? { authorizedDate: plaidDate(t.authorized_date) }
      : {}),
    storeNumber: t.location?.store_number ?? null,
    city: t.location?.city ?? null,
    region: t.location?.region ?? null,
    pendingTransactionId: t.pending_transaction_id ?? null,
  };
}

/**
 * Columns the owner can edit in the transaction modal. Taken from Plaid on
 * create, and on later syncs only while the row has no userEditedAt.
 */
function editableFields(t: PlaidApiTransaction) {
  return {
    amount: t.amount,
    date: plaidDate(t.date),
    name: t.name,
    merchantName: t.merchant_name ?? null,
    category: t.personal_finance_category?.primary || "Uncategorized",
    pending: t.pending,
    paymentChannel: t.payment_channel,
    // Plaid's (deprecated) transaction_type — previously this column was
    // mistakenly filled with payment_channel.
    transactionType: t.transaction_type ?? null,
  };
}

/** A stored pending row that a newly posted charge replaced. */
type ReplacedPendingRow = {
  plaidTransactionId: string;
  accountId: string;
  date: Date;
  amount: Prisma.Decimal;
  name: string;
  merchantName: string | null;
  merchantEntityId: string | null;
  category: string;
  pending: boolean;
  userEditedAt: Date | null;
};

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/** Runs fn over items with bounded concurrency (keeps the pool from flooding). */
async function forEachLimited<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<unknown>,
) {
  for (const group of chunk(items, limit)) {
    await Promise.all(group.map(fn));
  }
}

export class PlaidService {
  /**
   * Updates a single transaction with the provided fields.
   * This operates only on our local database copy and does not call Plaid.
   * Marks the row as owner-edited so later syncs keep these values.
   */
  static async updateTransaction(
    id: string,
    updates: Partial<UpdateTransactionPayload>,
  ) {
    const existing = await prisma.plaidTransaction.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Transaction not found");
    }

    const {
      amount,
      name,
      merchantName,
      category,
      date,
      pending,
      paymentChannel,
      transactionType,
    } = updates;

    const data: Prisma.PlaidTransactionUpdateInput = {};
    if (typeof amount === "number" && Number.isFinite(amount)) {
      data.amount = amount;
    }
    if (typeof name === "string") data.name = name;
    if (typeof merchantName === "string") data.merchantName = merchantName;
    if (typeof category === "string") data.category = category;
    if (typeof date === "string" && date) data.date = utcDayStart(date);
    if (typeof pending === "boolean") data.pending = pending;
    if (typeof paymentChannel === "string") {
      data.paymentChannel = paymentChannel;
    }
    if (typeof transactionType === "string") {
      data.transactionType = transactionType;
    }

    if (Object.keys(data).length > 0) {
      data.userEditedAt = new Date();
    }

    return prisma.plaidTransaction.update({
      where: { id },
      data,
      include: { account: { select: ACCOUNT_PUBLIC_SELECT } },
    });
  }

  /**
   * Deletes a single transaction from our local database. A later sync only
   * recreates it if Plaid reports it as newly added (e.g. after a cursor reset).
   */
  static async deleteTransaction(id: string) {
    await prisma.plaidTransaction.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Creates a Link token. With `itemRef` (our PlaidItem.id) it opens Link in
   * update mode to repair that login; otherwise it links a new institution.
   */
  static async createLinkToken(itemRef?: string): Promise<string> {
    const base = {
      user: { client_user_id: OWNER_ID || "owner" },
      client_name: "Expense Tracker",
      country_codes: [CountryCode.Us],
      language: "en",
      webhook: process.env.PLAID_WEBHOOK_URL,
    };

    let request: LinkTokenCreateRequest;
    if (itemRef) {
      const item = await prisma.plaidItem.findUnique({
        where: { id: itemRef },
      });
      if (!item) throw new Error("Item not found");
      // Update mode: access_token instead of products.
      request = { ...base, access_token: item.accessToken };
    } else {
      request = {
        ...base,
        products: [Products.Transactions],
        // Default is 90 days. 730 is the maximum; it only applies at link
        // time, so it can't be raised later for an existing Item.
        transactions: { days_requested: 730 },
      };
    }

    const response = await plaidClient.linkTokenCreate(request);
    return response.data.link_token;
  }

  /**
   * Exchanges a public token (from Plaid Link) for an access token, records
   * the Item and its new accounts, and runs a first sync.
   *
   * Returns only client-safe account fields — never the access token.
   */
  static async exchangePublicToken(publicToken: string) {
    const exchange = await plaidClient.itemPublicTokenExchange({
      public_token: publicToken,
    });
    const accessToken = exchange.data.access_token;
    const plaidItemId = exchange.data.item_id;

    const [itemResponse, accountsResponse] = await Promise.all([
      plaidClient.itemGet({ access_token: accessToken }),
      plaidClient.accountsGet({ access_token: accessToken }),
    ]);
    const institutionId = itemResponse.data.item.institution_id || "unknown";
    const institutionName = itemResponse.data.item.institution_name ?? null;
    const plaidAccounts = accountsResponse.data.accounts;

    // account_id is unique per Item, so re-linking the same card creates a
    // new account_id. Match on institution + mask + name as well.
    const known = await prisma.plaidAccount.findMany({
      select: {
        ...ACCOUNT_PUBLIC_SELECT,
      },
    });
    const isDuplicate = (a: (typeof plaidAccounts)[number]) =>
      known.find(
        (k) =>
          k.plaidAccountId === a.account_id ||
          (!!a.mask &&
            k.institutionId === institutionId &&
            k.mask === a.mask &&
            k.name === a.name),
      );

    const duplicateAccounts = plaidAccounts
      .map(isDuplicate)
      .filter((k): k is (typeof known)[number] => !!k);
    const newAccounts = plaidAccounts.filter((a) => !isDuplicate(a));

    if (newAccounts.length === 0) {
      // Nothing new: don't keep (and keep paying for) a second Item.
      await plaidClient
        .itemRemove({ access_token: accessToken })
        .catch((error) =>
          console.error(
            "Failed to remove duplicate Item:",
            plaidErrorMessage(error),
          ),
        );
      return { accounts: [], duplicateAccounts };
    }

    const item = await prisma.plaidItem.create({
      data: {
        itemId: plaidItemId,
        accessToken,
        institutionId,
        institutionName,
      },
    });

    const createdAccounts = await prisma.$transaction(
      newAccounts.map((account) =>
        prisma.plaidAccount.create({
          data: {
            plaidAccountId: account.account_id,
            name: account.name,
            officialName: account.official_name,
            mask: account.mask,
            type: account.type,
            subtype: account.subtype,
            institutionId,
            itemRef: item.id,
          },
          select: ACCOUNT_PUBLIC_SELECT,
        }),
      ),
    );

    console.log(
      `Linked ${institutionName ?? institutionId}: ${createdAccounts.length} new account(s), ${duplicateAccounts.length} already linked`,
    );

    // Right after linking Plaid usually reports NOT_READY and the
    // SYNC_UPDATES_AVAILABLE webhook follows; syncing now is still cheap and
    // picks up anything that is already available.
    await this.syncItem(item);

    return {
      accounts: createdAccounts,
      duplicateAccounts:
        duplicateAccounts.length > 0 ? duplicateAccounts : undefined,
    };
  }

  /**
   * Fetches all accounts with their Item's connection status.
   * Never selects an access token.
   */
  static async getAccounts() {
    return prisma.plaidAccount.findMany({
      orderBy: { name: "asc" },
      select: {
        ...ACCOUNT_PUBLIC_SELECT,
        item: { select: ITEM_PUBLIC_SELECT },
      },
    });
  }

  /**
   * Updates the display color for an account
   */
  static async updateAccountColor(accountId: string, color: string) {
    return prisma.plaidAccount.update({
      where: { id: accountId },
      data: { color },
      select: ACCOUNT_PUBLIC_SELECT,
    });
  }

  /**
   * Gets a page of transactions plus aggregated spending stats.
   */
  static async getTransactionsWithStats(filters: TransactionFilters = {}) {
    const where = this.buildWhereClause(filters);

    const [transactions, total, stats] = await Promise.all([
      // The list itself intentionally includes loan/card payments — only
      // the stats aggregate below excludes them from "spending".
      prisma.plaidTransaction.findMany({
        where,
        include: { account: { select: ACCOUNT_PUBLIC_SELECT } },
        orderBy: this.buildOrderBy(filters),
        take: filters.limit || TRANSACTION_LIMITS.DEFAULT,
        skip: filters.offset || PAGINATION.DEFAULT_OFFSET,
      }),

      // Row count for pagination: every transaction the list can show.
      prisma.plaidTransaction.count({ where }),

      prisma.plaidTransaction.aggregate({
        where: {
          ...where,
          amount: { gt: 0 }, // Only expenses
          // Transfers and debt paydown aren't discretionary spending.
          // Mirrors NON_SPEND_CATEGORIES / isCreditCardPayment in
          // chartUtils.ts — kept as one shared list so the category
          // strings can't drift out of sync between the two again.
          NOT: { category: { in: Array.from(NON_SPEND_CATEGORIES) } },
        },
        _count: true,
        _sum: { amount: true },
        _avg: { amount: true },
        _max: { amount: true },
      }),
    ]);

    return {
      transactions,
      total,
      stats: {
        totalCount: stats._count,
        totalSpending: Math.abs(Number(stats._sum.amount || 0)),
        averageAmount: Math.abs(Number(stats._avg.amount || 0)),
        largestAmount: Math.abs(Number(stats._max.amount || 0)),
      },
    };
  }

  /**
   * Builds where clause for database queries
   */
  private static buildWhereClause(
    filters: TransactionFilters,
  ): Prisma.PlaidTransactionWhereInput {
    const where: Prisma.PlaidTransactionWhereInput = {};

    if (filters.accountIds && filters.accountIds.length > 0) {
      where.accountId = { in: filters.accountIds };
    } else if (filters.accountId) {
      where.accountId = filters.accountId;
    }

    if (filters.startDate || filters.endDate) {
      where.date = {
        ...(filters.startDate && { gte: utcDayStart(filters.startDate) }),
        ...(filters.endDate && { lte: utcDayEnd(filters.endDate) }),
      };
    }

    if (filters.category && filters.category !== "all") {
      where.category = filters.category;
    }

    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: "insensitive" } },
        { merchantName: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    if (filters.status && filters.status !== "all") {
      where.pending = filters.status === "pending";
    }

    return where;
  }

  /**
   * Builds order by clause for database queries
   */
  private static buildOrderBy(
    filters: TransactionFilters,
  ): Prisma.PlaidTransactionOrderByWithRelationInput[] {
    const direction = filters.sortOrder;
    // id as a tiebreaker keeps paging stable across rows that share a date.
    switch (filters.sortBy) {
      case "amount":
        return [{ amount: direction || "desc" }, { id: "asc" }];
      case "name":
        return [{ name: direction || "asc" }, { id: "asc" }];
      case "date":
      default:
        return [{ date: direction || "desc" }, { id: "asc" }];
    }
  }

  /**
   * Gets all unique categories from transactions with optional filtering
   * Excludes credit card payments from spending calculations
   */
  static async getCategories(filters: TransactionFilters = {}) {
    const where = this.buildWhereClause({
      accountId: filters.accountId,
      accountIds: filters.accountIds,
      startDate: filters.startDate,
      endDate: filters.endDate,
    });

    const rows = await prisma.plaidTransaction.findMany({
      where: { ...where, amount: { gt: 0 } },
      select: {
        id: true,
        amount: true,
        name: true,
        merchantName: true,
        category: true,
      },
    });

    const filteredTransactions = filterOutCreditCardPaymentsPartial(
      rows.map((t) => ({ ...t, amount: Number(t.amount) })),
    );

    const categoryMap = new Map<
      string,
      { count: number; totalAmount: number }
    >();
    filteredTransactions.forEach((transaction) => {
      const category = transaction.category || "Uncategorized";
      const current = categoryMap.get(category) || {
        count: 0,
        totalAmount: 0,
      };
      categoryMap.set(category, {
        count: current.count + 1,
        totalAmount: current.totalAmount + Math.abs(transaction.amount),
      });
    });

    return Array.from(categoryMap.entries())
      .map(([category, stats]) => ({
        category,
        count: stats.count,
        totalAmount: stats.totalAmount,
        averageAmount: stats.count > 0 ? stats.totalAmount / stats.count : 0,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }

  // ---------------------------------------------------------------------------
  // Sync
  // ---------------------------------------------------------------------------

  /**
   * Syncs every linked Item (or just one, by our PlaidItem.id) through
   * /transactions/sync. Per-Item failures are recorded on the Item and
   * reported in the summary instead of being swallowed.
   */
  static async syncTransactions(itemRef?: string): Promise<SyncSummary> {
    await this.migrateLegacyAccounts();

    const items = await prisma.plaidItem.findMany({
      where: itemRef ? { id: itemRef } : undefined,
      orderBy: { createdAt: "asc" },
    });

    const results: ItemSyncResult[] = [];
    for (const item of items) {
      results.push(await this.syncItem(item));
    }

    return { ok: results.every((r) => r.ok), items: results };
  }

  /**
   * Accounts linked before PlaidItem existed carry their own accessToken and
   * no itemRef. Group them by token, look the Item up once, and attach them.
   * Runs before every sync, so it heals production automatically and is a
   * no-op once every account has an Item.
   */
  private static async migrateLegacyAccounts() {
    const legacy = await prisma.plaidAccount.findMany({
      where: { itemRef: null, accessToken: { not: null } },
      select: { id: true, accessToken: true },
    });
    if (legacy.length === 0) return;

    const tokens = Array.from(
      new Set(legacy.map((a) => a.accessToken as string)),
    );

    for (const accessToken of tokens) {
      try {
        const { data } = await plaidClient.itemGet({
          access_token: accessToken,
        });
        const item = await prisma.plaidItem.upsert({
          where: { itemId: data.item.item_id },
          create: {
            itemId: data.item.item_id,
            accessToken,
            institutionId: data.item.institution_id || "unknown",
            institutionName: data.item.institution_name ?? null,
          },
          update: {},
        });

        await prisma.plaidAccount.updateMany({
          where: { accessToken, itemRef: null },
          data: { itemRef: item.id },
        });

        // Backfill the card's product name. Fails harmlessly when the Item
        // needs re-authentication; the next successful sync can't fill it,
        // but a re-link will.
        try {
          const accounts = await plaidClient.accountsGet({
            access_token: accessToken,
          });
          await Promise.all(
            accounts.data.accounts.map((a) =>
              prisma.plaidAccount.updateMany({
                where: { plaidAccountId: a.account_id },
                data: { officialName: a.official_name },
              }),
            ),
          );
        } catch (error) {
          console.warn(
            "Could not backfill official account names:",
            plaidErrorMessage(error),
          );
        }

        console.log(
          `Migrated legacy accounts to Item ${data.item.institution_name ?? data.item.item_id}`,
        );
      } catch (error) {
        console.error(
          "Failed to migrate legacy accounts for an access token:",
          plaidErrorMessage(error),
        );
      }
    }
  }

  /**
   * Pulls every page of updates since the Item's cursor. Plaid requires the
   * whole loop to restart from the original cursor if the data changes
   * mid-pagination, so nothing is written until the loop completes.
   */
  private static async fetchSyncUpdates(
    accessToken: string,
    cursor: string | null,
  ) {
    for (let attempt = 1; ; attempt++) {
      const added: PlaidApiTransaction[] = [];
      const modified: PlaidApiTransaction[] = [];
      const removed: RemovedTransaction[] = [];
      let nextCursor = cursor ?? undefined;
      let updateStatus: TransactionsUpdateStatus | undefined;
      let accounts: AccountBase[] = [];

      try {
        let hasMore = true;
        while (hasMore) {
          const { data } = await plaidClient.transactionsSync({
            access_token: accessToken,
            cursor: nextCursor,
            count: 500,
          });
          added.push(...data.added);
          modified.push(...data.modified);
          removed.push(...data.removed);
          hasMore = data.has_more;
          nextCursor = data.next_cursor;
          updateStatus = data.transactions_update_status;
          accounts = data.accounts ?? accounts;
        }
        return {
          added,
          modified,
          removed,
          nextCursor,
          updateStatus,
          accounts,
        };
      } catch (error) {
        if (
          plaidErrorCode(error) ===
            "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" &&
          attempt < 3
        ) {
          console.warn("Transactions changed mid-pagination; restarting sync");
          continue;
        }
        throw error;
      }
    }
  }

  /**
   * Syncs one Item and records its status. Never throws for Plaid errors —
   * the failure is stored on the Item and returned in the result.
   */
  static async syncItem(item: PlaidItem): Promise<ItemSyncResult> {
    const result: ItemSyncResult = {
      itemId: item.id,
      institutionName: item.institutionName,
      ok: false,
      added: 0,
      modified: 0,
      removed: 0,
      stalePendingDeleted: 0,
      postedNotReturned: 0,
    };

    try {
      const accounts = await prisma.plaidAccount.findMany({
        where: { itemRef: item.id },
        select: { id: true, plaidAccountId: true },
      });
      const accountMap = new Map(
        accounts.map((a) => [a.plaidAccountId, a.id]),
      );

      const isInitialSync = !item.cursor;
      const updates = await this.fetchSyncUpdates(
        item.accessToken,
        item.cursor,
      );

      // Brand-new Item with no data yet: don't advance the cursor or
      // reconcile against an empty result.
      if (
        updates.updateStatus === TransactionsUpdateStatus.NotReady &&
        updates.added.length === 0 &&
        updates.modified.length === 0 &&
        updates.removed.length === 0
      ) {
        result.ok = true;
        return result;
      }

      await this.refreshAccountDetails(updates.accounts);

      const applied = await this.applySyncUpdates(updates, accountMap);
      Object.assign(result, applied);

      if (isInitialSync && updates.added.length > 0) {
        Object.assign(
          result,
          await this.reconcileInitialSync(
            accounts.map((a) => a.id),
            updates.added,
          ),
        );
      }

      await prisma.plaidItem.update({
        where: { id: item.id },
        data: {
          cursor: updates.nextCursor ?? item.cursor,
          lastSyncedAt: new Date(),
          status: "OK",
          errorCode: null,
        },
      });

      result.ok = true;
      console.log(
        `Synced ${item.institutionName ?? item.itemId}: +${result.added} ~${result.modified} -${result.removed}` +
          (isInitialSync
            ? `, ${result.stalePendingDeleted} stale pending removed, ${result.postedNotReturned} posted rows not returned by Plaid`
            : ""),
      );
    } catch (error) {
      const code = plaidErrorCode(error);
      result.error = plaidErrorMessage(error);
      console.error(
        `Sync failed for ${item.institutionName ?? item.itemId}:`,
        result.error,
      );
      if (code) {
        await prisma.plaidItem
          .update({
            where: { id: item.id },
            data: {
              status: LOGIN_REQUIRED_CODES.has(code)
                ? "LOGIN_REQUIRED"
                : "ERROR",
              errorCode: code,
            },
          })
          .catch(() => undefined);
      }
    }

    return result;
  }

  /**
   * /transactions/sync returns the Item's accounts on every call. Use them to
   * keep the card's product name current — free, and it covers accounts whose
   * Item couldn't be read during the legacy migration (e.g. a broken login
   * that was later reconnected).
   */
  private static async refreshAccountDetails(accounts: AccountBase[]) {
    await Promise.all(
      accounts
        .filter((a) => a.official_name)
        .map((a) =>
          prisma.plaidAccount.updateMany({
            where: {
              plaidAccountId: a.account_id,
              // NULL never equals anything in SQL, so match it explicitly.
              OR: [
                { officialName: null },
                { officialName: { not: a.official_name } },
              ],
            },
            data: { officialName: a.official_name },
          }),
        ),
    );
  }

  /**
   * Writes one batch of /transactions/sync updates.
   * - added: created (or refreshed if the row already exists).
   * - modified: updated only if the row still exists, so a transaction the
   *   owner deleted is not resurrected.
   * - removed: deleted.
   * Rows with userEditedAt keep their editable columns; Plaid-owned
   * enrichment (MCC, website, PFC, …) is always refreshed.
   */
  private static async applySyncUpdates(
    updates: {
      added: PlaidApiTransaction[];
      modified: PlaidApiTransaction[];
      removed: RemovedTransaction[];
    },
    accountMap: Map<string, string>,
  ) {
    // Later entries win if Plaid sends the same id twice across pages.
    const incoming = new Map<
      string,
      { t: PlaidApiTransaction; isAdded: boolean }
    >();
    for (const t of updates.added) {
      if (accountMap.has(t.account_id)) {
        incoming.set(t.transaction_id, { t, isAdded: true });
      }
    }
    for (const t of updates.modified) {
      if (accountMap.has(t.account_id)) {
        const prev = incoming.get(t.transaction_id);
        incoming.set(t.transaction_id, { t, isAdded: prev?.isAdded ?? false });
      }
    }

    const ids = Array.from(incoming.keys());
    const existing = new Map<string, { userEditedAt: Date | null }>();
    for (const group of chunk(ids, 1000)) {
      const rows = await prisma.plaidTransaction.findMany({
        where: { plaidTransactionId: { in: group } },
        select: { plaidTransactionId: true, userEditedAt: true },
      });
      rows.forEach((r) => existing.set(r.plaidTransactionId, r));
    }

    const replaced = await this.findReplacedPendingRows(
      incoming,
      existing,
      updates.removed,
      accountMap,
    );

    const toCreate: Prisma.PlaidTransactionCreateManyInput[] = [];
    const toUpdate: Array<{
      plaidTransactionId: string;
      data: Prisma.PlaidTransactionUpdateManyMutationInput;
    }> = [];

    let added = 0;
    let modified = 0;

    for (const [id, { t, isAdded }] of incoming) {
      const row = existing.get(id);
      if (row) {
        toUpdate.push({
          plaidTransactionId: id,
          data: row.userEditedAt
            ? plaidOwnedFields(t)
            : { ...editableFields(t), ...plaidOwnedFields(t) },
        });
        if (isAdded) added++;
        else modified++;
      } else if (isAdded) {
        const before = replaced.get(id);
        toCreate.push({
          plaidTransactionId: id,
          accountId: accountMap.get(t.account_id)!,
          ...editableFields(t),
          ...plaidOwnedFields(t),
          // The pending charge's date is the day of purchase.
          ...(before && !t.authorized_date && before.date <= plaidDate(t.date)
            ? { authorizedDate: before.date }
            : {}),
          // Labels the owner gave the pending charge carry over.
          ...(before?.userEditedAt
            ? {
                name: before.name,
                merchantName: before.merchantName,
                category: before.category,
                userEditedAt: new Date(),
              }
            : {}),
        });
        added++;
      }
      // Modified but no longer in our DB: the owner deleted it. Leave it out.
    }

    for (const group of chunk(toCreate, 500)) {
      await prisma.plaidTransaction.createMany({
        data: group,
        skipDuplicates: true,
      });
    }

    await forEachLimited(toUpdate, 10, ({ plaidTransactionId, data }) =>
      prisma.plaidTransaction.updateMany({
        where: { plaidTransactionId },
        data,
      }),
    );

    let removed = 0;
    const removedIds = updates.removed.map((r) => r.transaction_id);
    for (const group of chunk(removedIds, 1000)) {
      const res = await prisma.plaidTransaction.deleteMany({
        where: { plaidTransactionId: { in: group } },
      });
      removed += res.count;
    }

    return { added, modified, removed };
  }

  /**
   * When a pending charge posts, Plaid removes it and adds the posted charge
   * under a new transaction_id. Returns, per newly posted transaction id, the
   * pending row it replaced — read before this batch's removals are applied.
   *
   * Uses Plaid's pending_transaction_id when present. Otherwise falls back to
   * matchPendingToPosted against the pending rows removed in this batch
   * (same card, same merchant, posted 0–10 days later, amount within 25%,
   * unambiguous both ways).
   */
  private static async findReplacedPendingRows(
    incoming: Map<string, { t: PlaidApiTransaction; isAdded: boolean }>,
    existing: Map<string, unknown>,
    removed: RemovedTransaction[],
    accountMap: Map<string, string>,
  ) {
    const newlyPosted = Array.from(incoming.values())
      .filter(
        ({ t, isAdded }) =>
          isAdded && !t.pending && !existing.has(t.transaction_id),
      )
      .map(({ t }) => t);
    if (newlyPosted.length === 0) {
      return new Map<string, ReplacedPendingRow>();
    }

    const linkedIds = newlyPosted
      .map((t) => t.pending_transaction_id)
      .filter((id): id is string => !!id);
    const lookupIds = Array.from(
      new Set([...linkedIds, ...removed.map((r) => r.transaction_id)]),
    );

    const rows = new Map<string, ReplacedPendingRow>();
    for (const group of chunk(lookupIds, 1000)) {
      const found = await prisma.plaidTransaction.findMany({
        where: { plaidTransactionId: { in: group } },
        select: {
          plaidTransactionId: true,
          accountId: true,
          date: true,
          amount: true,
          name: true,
          merchantName: true,
          merchantEntityId: true,
          category: true,
          pending: true,
          userEditedAt: true,
        },
      });
      found.forEach((r) => rows.set(r.plaidTransactionId, r));
    }

    const result = new Map<string, ReplacedPendingRow>();
    const unlinked: PlaidApiTransaction[] = [];
    for (const t of newlyPosted) {
      const linked = t.pending_transaction_id
        ? rows.get(t.pending_transaction_id)
        : undefined;
      if (linked) result.set(t.transaction_id, linked);
      else unlinked.push(t);
    }

    const claimed = new Set(
      Array.from(result.values()).map((r) => r.plaidTransactionId),
    );
    const ourAccountIds = new Set(accountMap.values());
    const removedPending = Array.from(rows.values()).filter(
      (r) =>
        r.pending &&
        ourAccountIds.has(r.accountId) &&
        !claimed.has(r.plaidTransactionId),
    );
    if (unlinked.length === 0 || removedPending.length === 0) return result;

    const toCharge = (r: ReplacedPendingRow): ChargeForMatching => ({
      id: r.plaidTransactionId,
      accountId: r.accountId,
      date: r.date,
      amount: Number(r.amount),
      name: r.name,
      merchantName: r.merchantName,
      merchantEntityId: r.merchantEntityId,
    });
    const pairs = matchPendingToPosted(
      unlinked.map((t) => ({
        id: t.transaction_id,
        // Plaid's account id → ours, to compare with the stored pending rows.
        accountId: accountMap.get(t.account_id)!,
        date: plaidDate(t.date),
        amount: t.amount,
        name: t.name,
        merchantName: t.merchant_name ?? null,
        merchantEntityId: t.merchant_entity_id ?? null,
      })),
      removedPending.map(toCharge),
    );

    for (const [postedId, pendingCharge] of pairs) {
      result.set(postedId, rows.get(pendingCharge.id)!);
    }
    if (pairs.size > 0) {
      console.log(
        `Matched ${pairs.size} posted charge(s) to their pending version`,
      );
    }
    return result;
  }

  /**
   * A first sync replays the Item's full history. The old /transactions/get
   * sync never deleted anything, so a pending row whose posted version came
   * in under a new transaction_id was left behind and double-counted.
   *
   * Those stale *pending* rows (not returned by the full replay) are deleted.
   * Posted rows that weren't returned are only counted and logged: they are
   * candidates for review, not something to delete automatically.
   */
  private static async reconcileInitialSync(
    accountIds: string[],
    added: PlaidApiTransaction[],
  ) {
    if (accountIds.length === 0) {
      return { stalePendingDeleted: 0, postedNotReturned: 0 };
    }

    const seen = new Set(added.map((t) => t.transaction_id));
    const rows = await prisma.plaidTransaction.findMany({
      where: { accountId: { in: accountIds } },
      select: { id: true, plaidTransactionId: true, pending: true },
    });
    const missing = rows.filter((r) => !seen.has(r.plaidTransactionId));
    const stalePending = missing.filter((r) => r.pending).map((r) => r.id);

    let stalePendingDeleted = 0;
    for (const group of chunk(stalePending, 1000)) {
      const res = await prisma.plaidTransaction.deleteMany({
        where: { id: { in: group }, pending: true },
      });
      stalePendingDeleted += res.count;
    }

    return {
      stalePendingDeleted,
      postedNotReturned: missing.length - stalePending.length,
    };
  }

  /**
   * Handles a verified Plaid webhook. Returns whether transaction data
   * changed, so the caller knows whether to re-check budget alerts.
   */
  static async handleWebhook(webhook: {
    webhook_type?: string;
    webhook_code?: string;
    item_id?: string;
    error?: { error_code?: string } | null;
  }): Promise<{ synced: boolean }> {
    const { webhook_type, webhook_code, item_id } = webhook;
    console.log(`Plaid webhook ${webhook_type}/${webhook_code}`);
    if (!item_id) return { synced: false };

    let item = await prisma.plaidItem.findUnique({
      where: { itemId: item_id },
    });
    if (!item) {
      // Possibly an Item still on legacy per-account tokens.
      await this.migrateLegacyAccounts();
      item = await prisma.plaidItem.findUnique({ where: { itemId: item_id } });
    }
    if (!item) {
      console.warn("Webhook for an unknown Item; ignoring");
      return { synced: false };
    }

    if (
      webhook_type === "TRANSACTIONS" &&
      webhook_code === "SYNC_UPDATES_AVAILABLE"
    ) {
      const result = await this.syncItem(item);
      return { synced: result.ok };
    }

    if (webhook_type === "ITEM") {
      switch (webhook_code) {
        case "ERROR": {
          const code = webhook.error?.error_code ?? "ITEM_ERROR";
          await prisma.plaidItem.update({
            where: { id: item.id },
            data: {
              status: LOGIN_REQUIRED_CODES.has(code)
                ? "LOGIN_REQUIRED"
                : "ERROR",
              errorCode: code,
            },
          });
          break;
        }
        case "PENDING_EXPIRATION":
        case "PENDING_DISCONNECT":
          await prisma.plaidItem.update({
            where: { id: item.id },
            data: { status: "LOGIN_REQUIRED", errorCode: webhook_code },
          });
          break;
        case "LOGIN_REPAIRED": {
          await prisma.plaidItem.update({
            where: { id: item.id },
            data: { status: "OK", errorCode: null },
          });
          const result = await this.syncItem(item);
          return { synced: result.ok };
        }
      }
    }

    // Plaid only starts sending SYNC_UPDATES_AVAILABLE once /transactions/sync
    // has been called for an Item. Until then, existing Items still get the
    // legacy codes (DEFAULT_UPDATE etc.) — use one to run that first sync.
    // After that the legacy codes are redundant and ignored.
    if (webhook_type === "TRANSACTIONS" && !item.cursor) {
      const result = await this.syncItem(item);
      return { synced: result.ok };
    }

    return { synced: false };
  }

  /**
   * Unlinks an account and deletes its transactions. When it was the last
   * account on its Item, the Item is removed at Plaid too — otherwise Plaid
   * keeps billing for it.
   */
  static async unlinkAccount(accountId: string) {
    if (!accountId || accountId.trim() === "") {
      throw new Error("Invalid account ID provided");
    }

    const account = await prisma.plaidAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        name: true,
        itemRef: true,
        linkTokenId: true,
        accessToken: true,
        item: { select: { id: true, accessToken: true } },
      },
    });
    if (!account) {
      throw new Error("Account not found");
    }

    const result = await prisma.$transaction(async (tx) => {
      const deletedTransactions = await tx.plaidTransaction.deleteMany({
        where: { accountId },
      });
      await tx.plaidAccount.delete({ where: { id: accountId } });

      // Legacy link-token rows: clean up once nothing references them.
      if (account.linkTokenId) {
        const remaining = await tx.plaidAccount.count({
          where: { linkTokenId: account.linkTokenId },
        });
        if (remaining === 0) {
          await tx.plaidLinkToken.deleteMany({
            where: { id: account.linkTokenId },
          });
        }
      }

      return {
        success: true,
        message: `Successfully unlinked account: ${account.name}`,
        deletedTransactions: deletedTransactions.count,
        accountName: account.name,
      };
    });

    // Remove the Plaid Item once no account of ours uses it.
    const accessToken = account.item?.accessToken ?? account.accessToken;
    const remainingOnItem = account.item
      ? await prisma.plaidAccount.count({ where: { itemRef: account.item.id } })
      : await prisma.plaidAccount.count({
          where: { accessToken: account.accessToken },
        });

    if (accessToken && remainingOnItem === 0) {
      try {
        await plaidClient.itemRemove({ access_token: accessToken });
      } catch (error) {
        console.error("Failed to remove Plaid Item:", plaidErrorMessage(error));
      }
      if (account.item) {
        await prisma.plaidItem.delete({ where: { id: account.item.id } });
      }
    }

    console.log(`Unlinked account ${account.name}`);
    return result;
  }
}
