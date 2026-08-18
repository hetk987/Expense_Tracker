import { PlaidAccount } from '@/types';

// Legible in both light and dark themes.
export const CARD_COLORS = [
    { name: 'Blue', value: '#007AFF' },
    { name: 'Purple', value: '#AF52DE' },
    { name: 'Amber', value: '#FF9500' },
    { name: 'Green', value: '#34C759' },
    { name: 'Pink', value: '#FF2D92' },
    { name: 'Cyan', value: '#5AC8FA' },
    { name: 'Red', value: '#FF3B30' },
    { name: 'Yellow', value: '#FFCC02' },
] as const;

const DEFAULT_COLOR = '#8E8E93';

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
