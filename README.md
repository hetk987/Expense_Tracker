# Expense Tracker

A single-owner expense tracker. Cards are linked with Plaid, transactions sync
into Postgres, and the app shows spending, comparisons, budgets and email alerts.

It also serves as the data store for other projects. See
[docs/DATA.md](docs/DATA.md) for the schema, including the merchant-level fields
(MCC, website, counterparties, merchant entity id) that a card-recommendation
browser extension can read.

## Stack

- **Next.js 15** (App Router, server actions), **React 19**, **TypeScript**
- **Prisma 6** + **PostgreSQL** (Supabase), with versioned migrations in `prisma/migrations`
- **Plaid** (`plaid` Node SDK v50) using `/transactions/sync` with a cursor per Item, and verified webhooks
- **Clerk** for sign-in. Only the configured owner may use the app or its APIs
- **Resend** for budget alert and weekly summary emails, sent by Vercel Cron
- **Tailwind CSS**, **Chart.js**
- **pnpm**

## Getting started

```bash
pnpm install            # also runs `prisma generate`
cp .env.example .env    # or create .env; see the table below
pnpm prisma migrate deploy
pnpm dev
```

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Pooled Postgres URL used by the app |
| `DIRECT_URL` | Direct Postgres URL used by Prisma migrations |
| `PLAID_CLIENT_ID`, `PLAID_SECRET` | Plaid credentials for the chosen environment |
| `PLAID_ENV` | `sandbox` or `production` |
| `PLAID_WEBHOOK_URL` | Public URL of `/api/plaid/webhook` (set on new Link sessions) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk |
| `OWNER_USER_ID`, `OWNER_EMAIL`, `OWNER_NAME` | The single owner's Clerk user id, plus where alert emails go |
| `RESEND_API_KEY` | Resend. `FROM_EMAIL` / `FROM_NAME` are optional |
| `CRON_SECRET` | Bearer secret Vercel Cron sends to the `/api/budgets/*/cron` routes |

Don't set `NODE_ENV` in `.env`; Next.js manages it.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Dev server (Turbopack) |
| `pnpm build` | `prisma generate` + production build |
| `pnpm lint` | ESLint (flat config, `next/core-web-vitals` + `next/typescript`) |
| `pnpm prisma migrate dev --name <change>` | Create a migration after editing `schema.prisma` |
| `pnpm prisma migrate deploy` | Apply pending migrations (run before deploying code that needs them) |

## How sync works

- Each bank login is a `PlaidItem` with its own `/transactions/sync` cursor.
  Sync applies Plaid's `added`, `modified` and `removed` updates. When a pending
  transaction posts, it is replaced rather than duplicated.
- Sync runs on Plaid's `SYNC_UPDATES_AVAILABLE` webhook (verified with the
  `Plaid-Verification` JWT) and on the **Sync** buttons.
- Edits made in the app set `userEditedAt`. Later syncs then leave the
  editable columns alone, but still refresh Plaid's raw enrichment
  (`merchantCategoryCode`, `website`, `pfc*`, …).
- If a login breaks (`ITEM_LOGIN_REQUIRED`), the card is flagged on the Cards
  page. **Reconnect** opens Plaid Link in update mode.
- Unlinking a card's last account also removes the Item at Plaid, so it stops
  being billed.

## API routes

All routes require the signed-in owner, except the webhook (verified by
Plaid's signature) and the cron routes (verified by `CRON_SECRET`).

| Route | |
|---|---|
| `POST /api/plaid/create-link-token` | Body `{ itemId? }`. With `itemId`, returns an update-mode token |
| `POST /api/plaid/exchange-token` | Links a new Item and runs a first sync |
| `GET /api/plaid/accounts` | Accounts with Item status (never tokens) |
| `POST /api/plaid/sync` | Body `{ itemId? }`. Returns a per-Item summary |
| `DELETE /api/plaid/accounts/unlink?accountId=` | Unlinks one account |
| `POST /api/plaid/webhook` | Plaid webhooks |
| `GET /api/budgets/alerts/cron`, `GET /api/budgets/summary/weekly/cron` | Vercel Cron |

Dashboard, transaction and budget data use server actions (`src/app/actions.ts`).

## Deployment (Vercel)

1. Set the environment variables above in Vercel.
2. **Apply migrations before deploying code that depends on them:**
   `pnpm prisma migrate deploy` against the production `DIRECT_URL`.
3. Deploy. The cron schedules are in `vercel.json`.
