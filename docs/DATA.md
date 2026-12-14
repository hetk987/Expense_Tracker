# Data reference

How the expense tracker stores Plaid data, written for other projects that
read it (e.g. a browser extension that suggests which card to use at checkout).

The database is PostgreSQL (Supabase). The schema lives in
[`prisma/schema.prisma`](../prisma/schema.prisma) and changes only through
versioned migrations in [`prisma/migrations/`](../prisma/migrations), so its
history is reviewable and other projects can pin against it.

> **Secrets.** `PlaidItem.accessToken` (and the deprecated
> `PlaidAccount.accessToken`) are live Plaid credentials. Nothing outside this
> app's server should ever select them. Use a read-only database role that has
> no access to those columns, or expose an API that omits them.

## Tables

```
PlaidItem 1───* PlaidAccount 1───* PlaidTransaction
                      │
                      └───* Budget 1───* BudgetAlert
```

### `PlaidItem`: one bank login

| Column | Meaning |
|---|---|
| `itemId` | Plaid `item_id` (unique) |
| `institutionId`, `institutionName` | e.g. `ins_3`, "Chase" |
| `status` | `OK`, `LOGIN_REQUIRED` (the user must reconnect on the Cards page), or `ERROR` |
| `errorCode` | Last Plaid `error_code` when `status` isn't `OK` |
| `lastSyncedAt` | Last successful `/transactions/sync` |
| `cursor` | Sync cursor. Internal; null means the Item has never been synced |
| `accessToken` | **Secret.** See above |

If `status` isn't `OK`, that Item's transactions are going stale. Check this
before trusting recent-history signals.

### `PlaidAccount`: one card or bank account

| Column | Meaning |
|---|---|
| `id` | Internal id (what `PlaidTransaction.accountId` points to) |
| `plaidAccountId` | Plaid `account_id` |
| `name` | Name as the bank reports it, e.g. "Sapphire" |
| `officialName` | Bank's product name, e.g. "Sapphire Preferred". **Use this to look up the card's rewards rules** |
| `mask` | Last 4 digits |
| `type` / `subtype` | e.g. `credit` / `credit card` |
| `institutionId` | Same as the Item's |
| `itemRef` | → `PlaidItem.id` |
| `color` | UI color only |

### `PlaidTransaction`

**Sign convention (Plaid's):** `amount > 0` is money **out** (a purchase).
`amount < 0` is money in (a refund, credit or payment received).

| Column | Source | Notes |
|---|---|---|
| `plaidTransactionId` | `transaction_id` | Unique |
| `accountId` | | → `PlaidAccount.id` |
| `amount`, `currency` | `amount`, `iso_currency_code` | Decimal(12,2) |
| `date` | `date` | The day it **posted**. Stored as UTC midnight; treat it as a calendar date |
| `authorizedDate` | `authorized_date`, else the matched pending charge's `date` | The day the purchase was **made**. Prefer this for "when did I buy it" and for quarterly categories. It can be days earlier than `date`, so a late-March purchase can post in April (Discover/Freedom-style rotations). Often NULL — see below |
| `name` | `name` | Raw-ish descriptor, e.g. "WM SUPERCENTER #1700" |
| `merchantName` | `merchant_name` | Cleaned merchant, e.g. "Walmart". **Owner-editable** |
| `category` | PFC primary | **Display category, owner-editable.** Budgets and charts use it |
| `pfcPrimary` / `pfcDetailed` / `pfcConfidence` | `personal_finance_category.*` | **Plaid's raw categories, never edited.** `pfcDetailed` is what separates e.g. `FOOD_AND_DRINK_GROCERIES` from `FOOD_AND_DRINK_RESTAURANT` |
| `merchantCategoryCode` | `merchant_category_code` | **ISO 18245 MCC**, e.g. `5411` grocery, `5812` restaurants. Plaid marks it beta: mostly card transactions, coverage varies by bank, and values can change |
| `merchantEntityId` | `merchant_entity_id` | Stable Plaid id for the merchant (chain level). Groups "Walmart" and "WM SUPERCENTER #1700" |
| `website` | `website`, falling back to the merchant counterparty's | Merchant domain, e.g. `walmart.com`. **The join key from a browser tab to past purchases** |
| `counterparties` | `counterparties[]` (verbatim JSON) | See below |
| `storeNumber`, `city`, `region` | `location.*` | MCC can differ store by store |
| `pending` | `pending` | Pending rows are replaced (under a new id) when they post |
| `pendingTransactionId` | `pending_transaction_id` | On a posted row, the pending row it replaced |
| `paymentChannel` | `payment_channel` | `online`, `in store`, `other` |
| `transactionType` | `transaction_type` | Deprecated by Plaid (`digital`, `place`, `special`, `unresolved`) |
| `categoryIcon` | PFC icon URL | UI only |
| `userEditedAt` | | Set when the owner edited the row in the app. Sync then leaves the editable columns (name, merchant, category, amount, date, pending, channel, type) alone, but still refreshes every Plaid enrichment column |

**Where `authorizedDate` comes from.** Plaid only sends `authorized_date` when the issuer reports it; Capital One and Discover mostly don't (as of Dec 2026 only Lyft rides had it). When it is missing, the sync recovers the purchase day from the pending charge: a pending transaction's `date` is the day it happened, and when it posts Plaid removes it and adds the posted one. If Plaid links the two (`pending_transaction_id`) that link is used; otherwise the sync pairs them itself — same card, same merchant (`merchantEntityId`, else merchant name or descriptor prefix), posted 0–10 days later, amount within 25% — and only when the pair is unambiguous both ways. Anything else stays NULL rather than guessed, so use `coalesce("authorizedDate", date)` and treat NULL as "posting date only". This works only for charges the app saw while pending (from 2026-12-13 on); older rows have no recoverable purchase date.

#### Counterparties and intermediaries

`counterparties` is Plaid's array as-is. Example:

```json
[
  { "name": "DoorDash", "type": "marketplace", "website": "doordash.com", "entity_id": "…", "confidence_level": "HIGH" },
  { "name": "Chipotle", "type": "merchant",    "website": "chipotle.com", "entity_id": "…", "confidence_level": "HIGH" }
]
```

When a purchase goes through a marketplace or payment intermediary, the
**MCC usually belongs to whoever ran the card** (often the intermediary), not
the restaurant or store you think of. For "which card should I use on this
site?", match on the site's domain against every counterparty `website`, and
see which MCC that path produced in the past.

`type` values include `merchant`, `marketplace`, `payment_app`,
`payment_terminal`, `financial_institution`, and `income_source`.

### `Budget`, `BudgetAlert`

These belong to the app and are irrelevant to card selection.
`Budget.targetValue` holds a `category` value for `CATEGORY` budgets.

## Spending conventions

- **Spend** means `amount > 0` and `category <> 'LOAN_PAYMENTS'`. LOAN_PAYMENTS
  is how Plaid tags the checking-side debit that pays a card bill, and counting
  it would double count the card charges it pays off.
- Transfers (`TRANSFER_IN` / `TRANSFER_OUT`) aren't excluded automatically; the
  sign decides.

## Freshness and history

- Sync uses Plaid `/transactions/sync` with a cursor per Item. It runs on
  Plaid's `SYNC_UPDATES_AVAILABLE` webhook and on the app's Sync button.
  Removed transactions (e.g. pending rows that posted) are deleted.
- New links request 730 days of history. Cards linked before this change only
  have about 90 days before their link date, plus everything since.
  Re-linking is the only way to get more for an existing card.

## Example queries

Which MCCs has a website produced, per card?

```sql
SELECT a."officialName", a.mask, t."merchantCategoryCode", count(*) AS n,
       max(coalesce(t."authorizedDate", t.date)) AS last_seen
FROM "PlaidTransaction" t
JOIN "PlaidAccount" a ON a.id = t."accountId"
WHERE t.amount > 0
  AND (t.website = 'walmart.com'
       OR t.counterparties @> '[{"website": "walmart.com"}]')
GROUP BY 1, 2, 3
ORDER BY n DESC;
```

Most common MCC per merchant (chain level):

```sql
SELECT DISTINCT ON ("merchantEntityId")
       "merchantEntityId", "merchantName", website, "merchantCategoryCode", count(*) AS n
FROM "PlaidTransaction"
WHERE "merchantEntityId" IS NOT NULL AND "merchantCategoryCode" IS NOT NULL
GROUP BY 1, 2, 3, 4
ORDER BY "merchantEntityId", n DESC;
```

MCC coverage by card (the field is beta):

```sql
SELECT a."officialName", a.mask,
       count(*) FILTER (WHERE t."merchantCategoryCode" IS NOT NULL) AS with_mcc,
       count(*) AS total
FROM "PlaidTransaction" t JOIN "PlaidAccount" a ON a.id = t."accountId"
WHERE t.amount > 0
GROUP BY 1, 2;
```
