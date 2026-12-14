/**
 * Pairs a newly posted charge with the pending charge it replaced.
 *
 * A pending transaction's date is the day the purchase happened; the posted
 * one that replaces it carries the (later) posting date. Plaid normally links
 * the two with pending_transaction_id and reports authorized_date, but some
 * issuers (Capital One, Discover) send neither. Without a pair, the purchase
 * day is lost once the pending row is removed.
 *
 * Matching is deliberately conservative — a pair is only accepted when it is
 * unambiguous in both directions. A missing purchase date is better than a
 * wrong one, because other projects read it as fact.
 */

/** Longest gap between buying something and the charge posting. */
export const MAX_POSTING_LAG_DAYS = 10;
/** Posted amount may differ from pending by this fraction (tips, holds). */
export const AMOUNT_TOLERANCE = 0.25;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Shortest name prefix trusted as "the same merchant" (e.g. "tstharaz"). */
const MIN_NAME_PREFIX = 6;

export interface ChargeForMatching {
  /** Plaid transaction_id. */
  id: string;
  accountId: string;
  /** UTC midnight of the transaction's date. */
  date: Date;
  amount: number;
  name: string;
  merchantName: string | null;
  merchantEntityId: string | null;
}

function normalize(value: string | null): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isSameMerchant(
  a: ChargeForMatching,
  b: ChargeForMatching,
): boolean {
  // Plaid's merchant id is decisive when both sides have one.
  if (a.merchantEntityId && b.merchantEntityId) {
    return a.merchantEntityId === b.merchantEntityId;
  }

  const merchantA = normalize(a.merchantName);
  const merchantB = normalize(b.merchantName);
  if (merchantA && merchantA === merchantB) return true;

  // Raw descriptors often grow a suffix once posted
  // ("TST* HARAZ COFFEE" → "TST* HARAZ COFFEE - COLL").
  const nameA = normalize(a.name);
  const nameB = normalize(b.name);
  if (!nameA || !nameB) return false;
  if (nameA === nameB) return true;
  const [shorter, longer] =
    nameA.length <= nameB.length ? [nameA, nameB] : [nameB, nameA];
  return shorter.length >= MIN_NAME_PREFIX && longer.startsWith(shorter);
}

function isPlausiblePair(
  pending: ChargeForMatching,
  posted: ChargeForMatching,
): boolean {
  if (pending.accountId !== posted.accountId) return false;

  const lagDays = Math.round(
    (posted.date.getTime() - pending.date.getTime()) / DAY_MS,
  );
  if (lagDays < 0 || lagDays > MAX_POSTING_LAG_DAYS) return false;

  // Same direction (a charge doesn't post as a refund) and close in size.
  if (Math.sign(pending.amount) !== Math.sign(posted.amount)) return false;
  if (
    Math.abs(posted.amount - pending.amount) >
    AMOUNT_TOLERANCE * Math.abs(pending.amount)
  ) {
    return false;
  }

  return isSameMerchant(pending, posted);
}

/**
 * Returns posted id → the pending charge it replaced, for pairs where the
 * posted charge matches exactly one pending charge AND that pending charge
 * matches no other posted charge. Everything else is left unmatched.
 */
export function matchPendingToPosted(
  posted: ChargeForMatching[],
  pending: ChargeForMatching[],
): Map<string, ChargeForMatching> {
  const candidates = new Map<string, ChargeForMatching[]>();
  const claims = new Map<string, number>();

  for (const p of posted) {
    const matches = pending.filter((c) => isPlausiblePair(c, p));
    candidates.set(p.id, matches);
    for (const c of matches) {
      claims.set(c.id, (claims.get(c.id) ?? 0) + 1);
    }
  }

  const pairs = new Map<string, ChargeForMatching>();
  for (const [postedId, matches] of candidates) {
    if (matches.length === 1 && claims.get(matches[0].id) === 1) {
      pairs.set(postedId, matches[0]);
    }
  }
  return pairs;
}
