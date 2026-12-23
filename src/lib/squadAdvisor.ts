import type { Player } from '../types/auction';

export type PoolPreset = 'mega' | 'mini' | 'blitz';

export const POOL_PRESETS: {
    key: PoolPreset;
    label: string;
    countLabel: string;
    limit: number | null;
    duration: string;
    desc: string;
}[] = [
        {
            key: 'mega',
            label: 'MEGA',
            countLabel: 'FULL POOL',
            limit: null,
            duration: '45–60 min',
            desc: 'Complete 250+ player mega auction across all 14 sets.',
        },
        {
            key: 'mini',
            label: 'MINI',
            countLabel: '80 STARS',
            limit: 80,
            duration: '15–20 min',
            desc: 'Role-balanced top 80 players for a fast, competitive auction.',
        },
        {
            key: 'blitz',
            label: 'BLITZ',
            countLabel: '50 MARQUEE',
            limit: 50,
            duration: '8–10 min',
            desc: 'High-speed marquee sprint with the top 50 franchise stars.',
        },
    ];

export interface AdvisorCounts {
    total: number;
    os: number;
    bat: number;
    wk: number;
    ar: number;
    pace: number;
    spin: number;
}

export interface SquadAdvice {
    needs: string[];
    osLeft: number;
    slotsLeft: number;
    minRemaining: number;
    safeMax: number;
}

const DEFAULT_BASE_URL = 'https://afsalcricket-a11y.github.io/ipl-auction-v2/';

function classifyPresetRole(roleRaw?: string): 'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN' {
    const r = (roleRaw || '').toLowerCase();
    if (r.includes('wk') || r.includes('keep')) return 'WK';
    if (r.includes('all') || r === 'ar') return 'AR';
    if (r.includes('spin')) return 'SPIN';
    if (r.includes('bowl') || r.includes('pace')) return 'PACE';
    return 'BAT';
}

export function buildPresetPool(catalog: Player[], preset: PoolPreset): Player[] {
    const cfg = POOL_PRESETS.find((p) => p.key === preset);
    if (!cfg || !cfg.limit || catalog.length <= cfg.limit) {
        return [...catalog];
    }

    const limit = cfg.limit;
    const ranked = [...catalog].sort((a, b) => {
        const rDiff = Number(b.rating ?? 80) - Number(a.rating ?? 80);
        if (rDiff !== 0) return rDiff;
        const bDiff =
            Number((b.base ?? b.base_price) ?? 0.5) - Number((a.base ?? a.base_price) ?? 0.5);
        if (bDiff !== 0) return bDiff;
        return Number((a.set_order ?? a.set_no) ?? 99) - Number((b.set_order ?? b.set_no) ?? 99);
    });

    const quotas: Record<'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN', number> =
        preset === 'blitz'
            ? { BAT: 14, WK: 6, AR: 10, PACE: 13, SPIN: 7 }
            : { BAT: 22, WK: 10, AR: 16, PACE: 20, SPIN: 12 };

    const pickedIds = new Set<string>();
    const picked: Player[] = [];
    const roleCounts: Record<'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN', number> = {
        BAT: 0,
        WK: 0,
        AR: 0,
        PACE: 0,
        SPIN: 0,
    };

    for (const p of ranked) {
        if (picked.length >= limit) break;
        const key = String(p.id);
        const bucket = classifyPresetRole(p.role);
        if (roleCounts[bucket] < quotas[bucket]) {
            roleCounts[bucket]++;
            pickedIds.add(key);
            picked.push(p);
        }
    }

    for (const p of ranked) {
        if (picked.length >= limit) break;
        const key = String(p.id);
        if (!pickedIds.has(key)) {
            pickedIds.add(key);
            picked.push(p);
        }
    }

    return picked;
}

export function buildSquadAdvice(counts: AdvisorCounts, purse: number): SquadAdvice {
    const needs: string[] = [];

    if (counts.wk < 2) needs.push(`${2 - counts.wk} WK`);
    if (counts.pace < 4) needs.push(`${4 - counts.pace} PACE`);
    if (counts.spin < 2) needs.push(`${2 - counts.spin} SPIN`);
    if (counts.ar < 3) needs.push(`${3 - counts.ar} AR`);
    if (counts.bat < 5) needs.push(`${5 - counts.bat} BAT`);

    const minSquad = 18;
    const slotsLeft = Math.max(0, 25 - counts.total);
    const osLeft = Math.max(0, 8 - counts.os);
    const minRemaining = Math.max(0, minSquad - counts.total);
    const reserveSlots = Math.max(0, minSquad - counts.total - 1);
    const safeMax = Math.max(0, Number((Number(purse) - reserveSlots * 0.3).toFixed(2)));

    return {
        needs: needs.slice(0, 4),
        osLeft,
        slotsLeft,
        minRemaining,
        safeMax,
    };
}

export function buildInviteLink(roomCode: string): string {
    const clean = roomCode.trim().toUpperCase();
    try {
        if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
            const base = `${window.location.origin}${window.location.pathname}`;
            return `${base}?join=${encodeURIComponent(clean)}`;
        }
    } catch {
        // fallback below
    }
    return `${DEFAULT_BASE_URL}?join=${encodeURIComponent(clean)}`;
}

export function buildWhatsAppShareUrl(roomCode: string, roomName?: string): string {
    const clean = roomCode.trim().toUpperCase();
    const link = buildInviteLink(clean);
    const title = roomName?.trim() || 'IPL Mega Auction 2027';
    const text = `Join my ${title} room!\nRoom Code: ${clean}\nOne-tap join link: ${link}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function readJoinCodeFromUrl(): string {
    try {
        if (typeof window === 'undefined') return '';
        const params = new URLSearchParams(window.location.search);
        const raw = (params.get('join') || params.get('room') || '').trim().toUpperCase();
        return raw.length >= 4 && raw.length <= 6 ? raw : '';
    } catch {
        return '';
    }
}

export function clearJoinCodeFromUrl(): void {
    try {
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (url.searchParams.has('join') || url.searchParams.has('room')) {
            url.searchParams.delete('join');
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
    } catch {
        // ignore history errors
    }
}