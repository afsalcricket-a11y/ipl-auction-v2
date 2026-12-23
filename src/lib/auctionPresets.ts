import type { Player } from '../types/auction';

export type PoolPresetKey = 'mega' | 'mini' | 'blitz';

export interface PoolPresetOption {
    key: PoolPresetKey;
    label: string;
    shortLabel: string;
    targetCount: number | null;
    duration: string;
    desc: string;
}

export const POOL_PRESETS: PoolPresetOption[] = [
    {
        key: 'mega',
        label: 'FULL MEGA AUCTION',
        shortLabel: 'MEGA · ALL',
        targetCount: null,
        duration: '45–60 MIN',
        desc: 'Complete player pool across all sets',
    },
    {
        key: 'mini',
        label: 'MINI AUCTION (80)',
        shortLabel: 'MINI · 80',
        targetCount: 80,
        duration: '15–20 MIN',
        desc: 'Balanced top 80 stars & key role fillers',
    },
    {
        key: 'blitz',
        label: 'BLITZ SPRINT (50)',
        shortLabel: 'BLITZ · 50',
        targetCount: 50,
        duration: '8–10 MIN',
        desc: 'Fast-paced 50 marquee & elite starters',
    },
];

type RoleBucket = 'BAT' | 'WK' | 'AR' | 'BOWL';

function bucketRole(roleRaw?: string): RoleBucket {
    const r = (roleRaw || '').toUpperCase();
    if (r.includes('WK') || r.includes('KEEP')) return 'WK';
    if (r === 'AR' || r.includes('ALL')) return 'AR';
    if (r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN')) return 'BOWL';
    return 'BAT';
}

function readSetOrder(p: Player): number {
    const raw = p as Player & Record<string, any>;
    const val = Number((raw.set_order ?? raw.set_no) ?? 1);
    return Number.isFinite(val) && val > 0 ? val : 1;
}

function readBaseCr(p: Player): number {
    const val = Number((p.base ?? p.base_price) ?? 0.5);
    if (!Number.isFinite(val) || val <= 0) return 0.5;
    return val >= 20 ? val / 100 : val;
}

export function filterCatalogByPreset(
    catalog: Player[],
    preset: PoolPresetKey
): Player[] {
    if (preset === 'mega') return [...catalog];

    const target = preset === 'blitz' ? 50 : 80;
    if (catalog.length <= target) return [...catalog];

    // Guarantee balanced roles so 10 franchises never run out of keepers, pacers, or all-rounders
    const quotas: Record<RoleBucket, number> =
        preset === 'blitz'
            ? { BAT: 16, WK: 7, AR: 11, BOWL: 16 }
            : { BAT: 26, WK: 10, AR: 18, BOWL: 26 };

    const rankSort = (a: Player, b: Player) =>
        readSetOrder(a) - readSetOrder(b) ||
        Number(b.rating ?? 78) - Number(a.rating ?? 78) ||
        readBaseCr(b) - readBaseCr(a);

    const byRole: Record<RoleBucket, Player[]> = { BAT: [], WK: [], AR: [], BOWL: [] };
    for (const p of catalog) {
        byRole[bucketRole(p.role)].push(p);
    }

    const pickedIds = new Set<string>();
    const selected: Player[] = [];

    (['WK', 'AR', 'BOWL', 'BAT'] as RoleBucket[]).forEach((bucket) => {
        const sorted = [...byRole[bucket]].sort(rankSort);
        for (const p of sorted.slice(0, quotas[bucket])) {
            const idKey = String(p.id);
            if (pickedIds.has(idKey)) continue;
            pickedIds.add(idKey);
            selected.push(p);
        }
    });

    // Top up to exact target count with highest-priority remaining players
    if (selected.length < target) {
        const leftovers = catalog
            .filter((p) => !pickedIds.has(String(p.id)))
            .sort(rankSort);
        for (const p of leftovers) {
            if (selected.length >= target) break;
            pickedIds.add(String(p.id));
            selected.push(p);
        }
    }

    return selected.sort(rankSort);
}