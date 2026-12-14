import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Search, Star, X } from 'lucide-react';
import { audio } from '../lib/audio';
import { exportAuctionCsv } from '../lib/posters';
import { getSquad, useAuctionStore } from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_COLORS,
    TEAMS,
    type ModalTab,
    type Player,
    type TeamCode,
} from '../types/auction';

type FilterKey =
    | 'all'
    | 'watch'
    | 'capped'
    | 'unc'
    | 'ind'
    | 'os'
    | 'bat'
    | 'wk'
    | 'ar'
    | 'fast'
    | 'spin';

const FILTERS: Array<{
    key: FilterKey;
    label: string;
    test: (p: Player, wl: Record<string, boolean>) => boolean;
}> = [
        { key: 'all', label: 'All', test: () => true },
        { key: 'watch', label: '⭐ Starred', test: (p, wl) => Boolean(wl[String(p.id)]) },
        { key: 'capped', label: 'Capped', test: (p) => Boolean(p.set_order && p.set_order < 8) },
        { key: 'unc', label: 'Uncapped', test: (p) => (p.set_order || 99) >= 8 },
        { key: 'ind', label: 'Indian', test: (p) => p.country === 'India' },
        { key: 'os', label: 'Overseas', test: (p) => p.country !== 'India' },
        { key: 'bat', label: 'Batters', test: (p) => p.role === 'Batter' },
        { key: 'wk', label: 'WK', test: (p) => p.role === 'WK-Batter' },
        { key: 'ar', label: 'All-rounders', test: (p) => p.role === 'All-rounder' },
        { key: 'fast', label: 'Fast', test: (p) => p.role === 'Bowler (pace)' },
        { key: 'spin', label: 'Spin', test: (p) => p.role === 'Bowler (spin)' },
    ];

const ROLE_SHORT: Record<string, [string, string]> = {
    Batter: ['BAT', '#3b82f6'],
    'WK-Batter': ['WK', '#f59e0b'],
    'All-rounder': ['AR', '#8b5cf6'],
    'Bowler (pace)': ['PACE', '#ef4444'],
    'Bowler (spin)': ['SPIN', '#ec4899'],
};

function MiniRoleBadges({ player }: { player: Player }) {
    const [lbl, col] = ROLE_SHORT[player.role] ?? ['PL', '#64748b'];
    return (
        <span className="inline-flex shrink-0 items-center gap-1">
            <span
                className="rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: `${col}22`, color: col, borderColor: `${col}55` }}
            >
                {lbl}
            </span>
            <span className="text-[11px]">
                {player.country !== 'India' ? '✈️' : '🇮🇳'}
            </span>
        </span>
    );
}

export function PlayerModal() {
    const modalOpen = useAuctionStore((s) => s.modalOpen);
    const modalTab = useAuctionStore((s) => s.modalTab);
    const setModalOpen = useAuctionStore((s) => s.setModalOpen);
    const code = useAuctionStore((s) => s.code);
    const room = useAuctionStore((s) => s.room);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const watchlist = useAuctionStore((s) => s.watchlist);
    const watchMax = useAuctionStore((s) => s.watchMax);
    const toggleWatch = useAuctionStore((s) => s.toggleWatch);
    const setWatchMaxPrice = useAuctionStore((s) => s.setWatchMaxPrice);
    const openDialog = useAuctionStore((s) => s.openDialog);
    const pushToast = useAuctionStore((s) => s.pushToast);

    const [search, setSearch] = useState('');
    const [filterKey, setFilterKey] = useState<FilterKey>('all');

    const upcoming = useMemo(
        () =>
            roomPlayers
                .filter((x) => x.status === 'pending' && String(x.pid) !== String(room?.cur))
                .map((x) => playersMap[String(x.pid)])
                .filter((p): p is Player => Boolean(p)),
        [roomPlayers, playersMap, room?.cur]
    );

    const soldList = useMemo(
        () =>
            roomPlayers
                .filter((x) => x.status === 'sold' && playersMap[String(x.pid)])
                .sort((a, b) => String(b.sold_at || '').localeCompare(String(a.sold_at || ''))),
        [roomPlayers, playersMap]
    );

    const unsoldList = useMemo(
        () => roomPlayers.filter((x) => x.status === 'unsold' && playersMap[String(x.pid)]),
        [roomPlayers, playersMap]
    );

    const groupedUpcoming = useMemo(() => {
        const q = search.trim().toLowerCase();
        const activeFilter = FILTERS.find((f) => f.key === filterKey) ?? FILTERS[0];
        const groups: Record<number, { name: string; players: Player[] }> = {};

        upcoming
            .filter(
                (p) =>
                    activeFilter.test(p, watchlist) &&
                    (!q || `${p.name} ${p.country}`.toLowerCase().includes(q))
            )
            .forEach((p) => {
                const order = p.set_order || 1;
                if (!groups[order]) {
                    groups[order] = { name: p.set_name || `Set ${order}`, players: [] };
                }
                groups[order].players.push(p);
            });

        return Object.entries(groups)
            .map(([ord, g]) => ({
                order: Number(ord),
                name: g.name,
                players: g.players.sort((a, b) => a.name.localeCompare(b.name)),
            }))
            .sort((a, b) => a.order - b.order);
    }, [upcoming, search, filterKey, watchlist]);

    const records = useMemo(() => {
        if (!soldList.length) return null;
        const topBuy = soldList
            .slice()
            .sort((a, b) => Number(b.price) - Number(a.price))[0];
        const steals = soldList
            .filter((x) => {
                const p = playersMap[String(x.pid)];
                return p && (p.set_order || 9) <= 4 && Number(x.price) - Number(p.base) <= 0.5;
            })
            .sort(
                (a, b) =>
                    (playersMap[String(a.pid)]?.set_order || 9) -
                    (playersMap[String(b.pid)]?.set_order || 9)
            );
        const bigSpender = TEAMS.map((t) => {
            const s = getSquad(roomPlayers, t);
            return {
                team: t,
                spent: s.reduce<number>((acc, x) => acc + Number(x.price), 0),
                count: s.length,
            };
        })
            .filter((x) => x.count > 0)
            .sort((a, b) => b.spent - a.spent)[0];

        return { topBuy, steal: steals[0], bigSpender };
    }, [soldList, playersMap, roomPlayers]);

    const handleSetMaxBid = (p: Player) => {
        const curMax = watchMax[String(p.id)];
        openDialog({
            mode: 'prompt',
            title: `Private Max Bid — ${p.name}`,
            message: 'Set your personal ceiling (in Cr) so the stage warns you if bidding goes higher. Leave blank to clear.',
            inputType: 'number',
            placeholder: 'e.g. 14.5',
            defaultValue: curMax ? String(curMax) : '',
            confirmLabel: 'Save Limit',
            onConfirm: (val) => {
                const num = Number(val);
                if (!val || !val.trim() || Number.isNaN(num) || num <= 0) {
                    setWatchMaxPrice(p.id, 0);
                } else {
                    setWatchMaxPrice(p.id, num);
                }
            },
        });
    };

    return (
        <AnimatePresence>
            {modalOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setModalOpen(false)}
                    className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-xs"
                >
                    <motion.div
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                        onClick={(e) => e.stopPropagation()}
                        className="app-card-accent flex h-[86dvh] w-full max-w-[640px] flex-col rounded-t-2xl p-3"
                    >
                        {/* Header */}
                        <div className="flex items-center gap-2">
                            <h3 className="text-base font-extrabold">Auction Player Pool</h3>
                            <div className="flex-1" />
                            <button
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    exportAuctionCsv(code, roomPlayers, playersMap);
                                    pushToast('📥 Auction CSV exported!', 'success');
                                }}
                                className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-amber-300 active:scale-95"
                            >
                                <Download className="h-3.5 w-3.5" />
                                CSV
                            </button>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="app-soft rounded-lg p-1.5 active:scale-95"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Sub-tabs */}
                        <div className="my-2 grid grid-cols-3 gap-1.5">
                            {(
                                [
                                    ['up', 'Upcoming', upcoming.length],
                                    ['sold', 'Sold', soldList.length],
                                    ['un', 'Unsold', unsoldList.length],
                                ] as Array<[ModalTab, string, number]>
                            ).map(([tab, label, count]) => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setModalOpen(true, tab)}
                                    className={`rounded-xl py-2 text-xs font-extrabold active:scale-95 ${modalTab === tab
                                            ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950'
                                            : 'app-soft text-[var(--text-main)]'
                                        }`}
                                >
                                    {label} [{count}]
                                </button>
                            ))}
                        </div>

                        {/* Scrollable Body */}
                        <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
                            {modalTab === 'up' && (
                                <>
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
                                        <input
                                            type="text"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder="Search player name or country…"
                                            className="app-soft w-full rounded-xl py-2 pr-3 pl-9 text-xs font-semibold outline-none focus:border-amber-400"
                                        />
                                    </div>

                                    <div className="flex flex-wrap gap-1">
                                        {FILTERS.map((f) => {
                                            const count = upcoming.filter((p) =>
                                                f.test(p, watchlist)
                                            ).length;
                                            return (
                                                <button
                                                    key={f.key}
                                                    type="button"
                                                    onClick={() => {
                                                        audio.click();
                                                        setFilterKey(f.key);
                                                    }}
                                                    className={`rounded-lg px-2 py-1 text-[11px] font-bold active:scale-95 ${filterKey === f.key
                                                            ? 'bg-amber-400 text-slate-950'
                                                            : 'app-soft text-[var(--text-main)]'
                                                        }`}
                                                >
                                                    {f.label} {count}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {groupedUpcoming.length === 0 ? (
                                        <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                                            No matching players found.
                                        </p>
                                    ) : (
                                        groupedUpcoming.map((group) => (
                                            <div key={group.order} className="space-y-1">
                                                <div className="sticky top-0 z-10 rounded-lg bg-[#09122a]/95 px-2 py-1 text-xs font-extrabold text-amber-400">
                                                    Set {group.order}/14 • {group.name}{' '}
                                                    <span className="font-normal text-[var(--text-muted)]">
                                                        ({group.players.length} left)
                                                    </span>
                                                </div>
                                                {group.players.map((p) => {
                                                    const starred = Boolean(watchlist[String(p.id)]);
                                                    const maxLimit = watchMax[String(p.id)];
                                                    return (
                                                        <div
                                                            key={String(p.id)}
                                                            className="app-soft flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs"
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleWatch(p.id)}
                                                                className="shrink-0 p-0.5 active:scale-90"
                                                                title="Toggle Watchlist"
                                                            >
                                                                <Star
                                                                    className={`h-4 w-4 ${starred
                                                                            ? 'fill-amber-400 text-amber-400'
                                                                            : 'text-slate-400'
                                                                        }`}
                                                                />
                                                            </button>
                                                            <MiniRoleBadges player={p} />
                                                            <span className="min-w-0 flex-1 truncate font-bold">
                                                                {p.name}
                                                            </span>
                                                            {starred && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleSetMaxBid(p)}
                                                                    className="rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
                                                                >
                                                                    {maxLimit ? `Max ₹${maxLimit}Cr` : '+Max ₹'}
                                                                </button>
                                                            )}
                                                            <span className="shrink-0 font-extrabold text-emerald-400">
                                                                {formatCr(p.base)}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ))
                                    )}
                                </>
                            )}

                            {modalTab === 'sold' && (
                                <>
                                    {records && (
                                        <div className="app-card-accent space-y-1 rounded-xl p-2.5 text-xs">
                                            <div className="font-extrabold text-amber-400">
                                                🏅 Auction Highlights
                                            </div>
                                            <div>
                                                🔥 <b>Top Buy:</b>{' '}
                                                <span
                                                    className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                                    style={{
                                                        backgroundColor:
                                                            TEAM_COLORS[records.topBuy.team as TeamCode] || '#334',
                                                    }}
                                                >
                                                    {records.topBuy.team}
                                                </span>{' '}
                                                <b>{playersMap[String(records.topBuy.pid)]?.name}</b> —{' '}
                                                <b className="text-emerald-400">
                                                    {formatCr(records.topBuy.price)}
                                                </b>
                                            </div>
                                            {records.steal && (
                                                <div>
                                                    💎 <b>Value Steal:</b>{' '}
                                                    <b>{playersMap[String(records.steal.pid)]?.name}</b> (
                                                    {records.steal.team}) —{' '}
                                                    <b className="text-emerald-400">
                                                        {formatCr(records.steal.price)}
                                                    </b>
                                                </div>
                                            )}
                                            {records.bigSpender && (
                                                <div>
                                                    💰 <b>Highest Spend:</b> {records.bigSpender.team}{' '}
                                                    <b className="text-amber-400">
                                                        {formatCr(records.bigSpender.spent)}
                                                    </b>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {soldList.length === 0 ? (
                                        <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                                            No players sold yet.
                                        </p>
                                    ) : (
                                        soldList.map((row) => {
                                            const p = playersMap[String(row.pid)]!;
                                            return (
                                                <div
                                                    key={String(row.pid)}
                                                    className="app-soft flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs"
                                                >
                                                    <MiniRoleBadges player={p} />
                                                    <span className="min-w-0 flex-1 truncate font-bold">
                                                        {p.name}
                                                    </span>
                                                    {row.team && (
                                                        <span
                                                            className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                                            style={{ backgroundColor: TEAM_COLORS[row.team] }}
                                                        >
                                                            {row.team}
                                                        </span>
                                                    )}
                                                    <span className="font-extrabold text-emerald-400">
                                                        {formatCr(row.price)}
                                                    </span>
                                                </div>
                                            );
                                        })
                                    )}
                                </>
                            )}

                            {modalTab === 'un' &&
                                (unsoldList.length === 0 ? (
                                    <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                                        No unsold players yet.
                                    </p>
                                ) : (
                                    unsoldList.map((row) => {
                                        const p = playersMap[String(row.pid)]!;
                                        return (
                                            <div
                                                key={String(row.pid)}
                                                className="app-soft flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs"
                                            >
                                                <MiniRoleBadges player={p} />
                                                <span className="min-w-0 flex-1 truncate font-bold">
                                                    {p.name}
                                                </span>
                                                <span className="text-[var(--text-muted)]">
                                                    {formatCr(p.base)}
                                                </span>
                                            </div>
                                        );
                                    })
                                ))}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}