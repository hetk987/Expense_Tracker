import { PlaidAccount } from '@/types';
import { CHART_COLORS } from '@/lib/chartConfig';

/**
 * Card swatches are derived from the validated chart ramp rather than defined
 * separately, so the two palettes cannot drift apart. Users see these on
 * /accounts; they also drive transaction-row left borders and per-card slices.
 */
export const CARD_COLORS = [
    { name: 'Rust', value: CHART_COLORS.categorical[0] },
    { name: 'Teal', value: CHART_COLORS.categorical[1] },
    { name: 'Ochre', value: CHART_COLORS.categorical[2] },
    { name: 'Indigo', value: CHART_COLORS.categorical[3] },
    { name: 'Olive', value: CHART_COLORS.categorical[4] },
    { name: 'Plum', value: CHART_COLORS.categorical[5] },
    { name: 'Sage', value: CHART_COLORS.categorical[6] },
    { name: 'Stone', value: CHART_COLORS.other },
] as const;

const DEFAULT_COLOR = CHART_COLORS.other;

/**
 * Deterministic fallback color for accounts that haven't had one picked yet,
 * so the palette stays stable across reloads without a DB write.
 */
function fallbackColor(accountId: string): string {
    let hash = 0;
    for (let i = 0; i < accountId.length; i++) {
        hash = (hash << 5) - hash + accountId.charCodeAt(i);
        hash |= 0;
    }
    const index = Math.abs(hash) % CARD_COLORS.length;
    return CARD_COLORS[index].value;
}

export function getAccountColor(account: Pick<PlaidAccount, 'id' | 'color'> | undefined | null): string {
    if (!account) return DEFAULT_COLOR;
    return account.color || fallbackColor(account.id);
}

export function buildAccountColorMap(accounts: Pick<PlaidAccount, 'id' | 'color'>[]): Record<string, string> {
    return accounts.reduce<Record<string, string>>((map, account) => {
        map[account.id] = getAccountColor(account);
        return map;
    }, {});
}
