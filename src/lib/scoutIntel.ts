import { resolveBasePriceCr, resolveSetNumber } from './aiBrain';
import type { Player } from '../types/auction';

export type ScoutVerdict = 'STEAL' | 'BARGAIN' | 'FAIR' | 'STRETCH' | 'OVERPAY';

export interface MarketScoutSignal {
    status: ScoutVerdict;
    label: string;
    fairValue: number;
    hardCap: number;
    badgeClass: string;
    detail: string;
}

export interface ShortlistSnapshot {
    watchlist: Record<string, boolean>;
    watchMax: Record<string, number>;
    autoBidEnabled: Record<string, boolean>;
}

const SHORTLIST_STORAGE_KEY = 'ipl_shortlist_v1';

export function computePlayerMarketGuide(player?: Player | null): {
    fairValue: number;
    hardCap: number;
    base: number;
} {
    if (!player) return { fairValue: 1.0, hardCap: 2.0, base: 0.5 };
    const base = resolveBasePriceCr(player);
    const setOrd = resolveSetNumber(player);
    const rawRating = Number(player.rating ?? 80);
    const rating = Number.isFinite(rawRating) ? rawRating : 80;

    let fairValue = Math.max(base, 0.5 + Math.max(0, rating - 68) * 0.12);
    let hardCap = Math.max(base * 2.2, 1.75);

    if (rating >= 94 || (setOrd === 1 && rating >= 91)) {
        fairValue = 16.5 + Math.max(0, rating - 93) * 1.35;
        hardCap = 25.5;
    } else if (rating >= 90 || setOrd === 1) {
        fairValue = 12.5 + Math.max(0, rating - 89) * 1.15;
        hardCap = 21.0;
    } else if (rating >= 86 || setOrd === 2) {
        fairValue = 8.25 + Math.max(0, rating - 85) * 1.0;
        hardCap = 15.5;
    } else if (rating >= 82 || setOrd <= 4) {
        fairValue = 4.5 + Math.max(0, rating - 81) * 0.85;
        hardCap = 10.5;
    } else if (rating >= 78 || setOrd <= 7) {
        fairValue = 2.0 + Math.max(0, rating - 77) * 0.55;
        hardCap = 6.25;
    } else if (rating >= 74) {
        fairValue = Math.max(base * 1.4, 0.9 + Math.max(0, rating - 73) * 0.25);
        hardCap = 3.25;
    }

    const roundQuarter = (n: number) => Number((Math.round(n * 4) / 4).toFixed(2));
    return {
        fairValue: Math.max(base, roundQuarter(fairValue)),
        hardCap: Math.max(base, roundQuarter(hardCap)),
        base,
    };
}

export function getMarketScoutSignal(
    player: Player | null | undefined,
    currentBidCr: number
): MarketScoutSignal {
    const { fairValue, hardCap, base } = computePlayerMarketGuide(player);
    const bid = Number.isFinite(currentBidCr) && currentBidCr > 0 ? currentBidCr : base;
    const ratio = bid / Math.max(0.25, fairValue);

    if (ratio <= 0.58) {
        return {
            status: 'STEAL',
            label: 'STEAL VALUE',
            fairValue,
            hardCap,
            badgeClass: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300',
            detail: `Way below ~₹${fairValue.toFixed(2)} Cr market value`,
        };
    }

    if (ratio <= 0.88) {
        return {
            status: 'BARGAIN',
            label: 'BARGAIN',
            fairValue,
            hardCap,
            badgeClass: 'border-[#00b8ff]/70 bg-[#00b8ff]/15 text-[#00b8ff]',
            detail: `Under ~₹${fairValue.toFixed(2)} Cr estimate`,
        };
    }

    if (ratio <= 1.15) {
        return {
            status: 'FAIR',
            label: 'FAIR VALUE',
            fairValue,
            hardCap,
            badgeClass: 'border-[#f5c542]/70 bg-[#f5c542]/15 text-[#f5c542]',
            detail: `Right on ~₹${fairValue.toFixed(2)} Cr market range`,
        };
    }

    if (bid <= hardCap) {
        return {
            status: 'STRETCH',
            label: 'STRETCH',
            fairValue,
            hardCap,
            badgeClass: 'border-orange-400/70 bg-orange-500/20 text-orange-300',
            detail: `Above ₹${fairValue.toFixed(2)} Cr value — proceed with caution`,
        };
    }

    return {
        status: 'OVERPAY',
        label: 'OVERPAY',
        fairValue,
        hardCap,
        badgeClass: 'border-rose-500/80 bg-rose-500/20 text-rose-300',
        detail: `Exceeds ₹${hardCap.toFixed(2)} Cr ceiling — consider passing`,
    };
}

export function persistShortlistSnapshot(snapshot: ShortlistSnapshot): void {
    try {
        localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
        // ignore quota errors
    }
}

export function loadShortlistSnapshot(): ShortlistSnapshot | null {
    try {
        const raw = localStorage.getItem(SHORTLIST_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<ShortlistSnapshot>;
        return {
            watchlist: parsed.watchlist && typeof parsed.watchlist === 'object' ? parsed.watchlist : {},
            watchMax: parsed.watchMax && typeof parsed.watchMax === 'object' ? parsed.watchMax : {},
            autoBidEnabled:
                parsed.autoBidEnabled && typeof parsed.autoBidEnabled === 'object'
                    ? parsed.autoBidEnabled
                    : {},
        };
    } catch {
        return null;
    }
}