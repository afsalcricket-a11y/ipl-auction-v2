import { useEffect, useMemo, useState } from 'react';
import { Bot, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
import { audio } from '../lib/audio';
import { haptics } from '../lib/haptics';
import {
    computePlayerMarketGuide,
    persistShortlistSnapshot,
} from '../lib/scoutIntel';
import {
    resolveBasePriceCr,
    resolveSetNumber,
    useAuctionStore,
} from '../store/useAuctionStore';
import { formatCr, type Player } from '../types/auction';
import { getCountryCode, PlayerPhoto } from './PlayerPhoto';

type RoleFilter = 'ALL' | 'BAT' | 'WK' | 'AR' | 'BOWL';

interface ShortlistPlannerModalProps {
    open: boolean;
    players: Player[];
    initialQuery?: string;
    onClose: () => void;
}

function matchesRole(roleRaw: string | undefined, filter: RoleFilter): boolean {
    if (filter === 'ALL') return true;
    const r = (roleRaw || '').toUpperCase();
    if (filter === 'WK') return r.includes('WK');
    if (filter === 'AR') return r === 'AR' || r.includes('ALL');
    if (filter === 'BOWL') return r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN');
    return r === 'BAT' || (r.includes('BAT') && !r.includes('WK'));
}

export function ShortlistPlannerModal({
    open,
    players,
    initialQuery = '',
    onClose,
}: ShortlistPlannerModalProps) {
    const watchlist = useAuctionStore((s) => s.watchlist);
    const watchMax = useAuctionStore((s) => s.watchMax);
    const autoBidEnabled = useAuctionStore((s) => s.autoBidEnabled ?? {});
    const toggleWatch = useAuctionStore((s) => s.toggleWatch);
    const setWatchMaxPrice = useAuctionStore((s) => s.setWatchMaxPrice);
    const setProxyBid = useAuctionStore((s) => s.setProxyBid);

    const [viewTab, setViewTab] = useState<'all' | 'shortlist'>('all');
    const [query, setQuery] = useState(initialQuery);
    const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
    const [setFilter, setSetFilter] = useState<number | 'ALL'>('ALL');

    useEffect(() => {
        if (open) {
            setQuery(initialQuery);
            if (initialQuery) setViewTab('all');
        }
    }, [open, initialQuery]);

    // Persist shortlist changes to localStorage automatically
    useEffect(() => {
        if (!open) return;
        persistShortlistSnapshot({ watchlist, watchMax, autoBidEnabled });
    }, [open, watchlist, watchMax, autoBidEnabled]);

    const availableSets = useMemo(() => {
        const setNums = new Set<number>();
        for (const p of players) setNums.add(resolveSetNumber(p));
        return Array.from(setNums).sort((a, b) => a - b);
    }, [players]);

    const shortlistedPlayers = useMemo(
        () => players.filter((p) => Boolean(watchlist[String(p.id)])),
        [players, watchlist]
    );

    const totalCommittedBudget = useMemo(() => {
        return shortlistedPlayers.reduce((sum, p) => {
            const cap = Number(watchMax[String(p.id)] || 0);
            return sum + (cap > 0 ? cap : computePlayerMarketGuide(p).fairValue);
        }, 0);
    }, [shortlistedPlayers, watchMax]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const baseList = viewTab === 'shortlist' ? shortlistedPlayers : players;
        return baseList
            .filter((p) => {
                if (!matchesRole(p.role, roleFilter)) return false;
                if (setFilter !== 'ALL' && resolveSetNumber(p) !== setFilter) return false;
                if (q) {
                    const hay = `${p.name} ${p.country} ${p.team26 || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            })
            .sort(
                (a, b) =>
                    Number(Boolean(watchlist[String(b.id)])) -
                    Number(Boolean(watchlist[String(a.id)])) ||
                    resolveSetNumber(a) - resolveSetNumber(b) ||
                    Number(b.rating ?? 80) - Number(a.rating ?? 80)
            );
    }, [players, shortlistedPlayers, viewTab, query, roleFilter, setFilter, watchlist]);

    if (!open) return null;

    const handleAutoFillFairCaps = () => {
        audio.click();
        haptics.tap();
        for (const p of shortlistedPlayers) {
            const pidStr = String(p.id);
            const guide = computePlayerMarketGuide(p);
            const currentCap = Number(watchMax[pidStr] || 0);
            if (currentCap <= 0) {
                setWatchMaxPrice(pidStr, guide.fairValue);
            }
        }
    };

    const handleClearAll = () => {
        audio.click();
        haptics.tap();
        for (const p of shortlistedPlayers) {
            const pidStr = String(p.id);
            setProxyBid(pidStr, 0, false);
            toggleWatch(pidStr);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                className="ipl-panel-accent flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-4 py-3">
                    <div>
                        <div className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                            WAR-ROOM SCOUTING &amp; PRE-SET AUTO-BID PLANNER
                        </div>
                        <h3 className="font-broadcast text-3xl leading-none font-bold text-white">
                            SHORTLIST TARGETS ({shortlistedPlayers.length})
                        </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        {shortlistedPlayers.length > 0 && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleAutoFillFairCaps}
                                    className="hud-btn-secondary inline-flex items-center gap-1 border-[#00b8ff]/50 px-2.5 py-1.5 font-mono text-[10px] text-[#00b8ff]"
                                >
                                    <Sparkles className="h-3 w-3" />
                                    AUTO-SET FAIR CAPS
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClearAll}
                                    className="hud-btn-secondary inline-flex items-center gap-1 border-rose-500/45 px-2.5 py-1.5 font-mono text-[10px] text-rose-300"
                                >
                                    <Trash2 className="h-3 w-3" />
                                    CLEAR
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="hud-btn-secondary p-1.5 text-slate-300 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* VIEW TABS + BUDGET SUMMARY */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/25 bg-[#051230] px-4 py-2 font-mono text-[11px]">
                    <div className="flex items-center gap-1.5 font-black">
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setViewTab('all');
                            }}
                            className={`rounded-sm px-3 py-1 uppercase transition ${viewTab === 'all'
                                    ? 'bg-[#00b8ff] text-[#041024]'
                                    : 'bg-[#061533] text-slate-300 hover:text-white'
                                }`}
                        >
                            ALL POOL ({players.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setViewTab('shortlist');
                            }}
                            className={`inline-flex items-center gap-1 rounded-sm px-3 py-1 uppercase transition ${viewTab === 'shortlist'
                                    ? 'bg-[#f5c542] text-[#041024]'
                                    : 'bg-[#061533] text-slate-300 hover:text-white'
                                }`}
                        >
                            <Star className="h-3 w-3 fill-current" />
                            MY SHORTLIST ({shortlistedPlayers.length})
                        </button>
                    </div>

                    <div className="tabular-nums text-[10px] text-slate-300">
                        PLANNED BUDGET:{' '}
                        <b
                            className={
                                totalCommittedBudget > 120 ? 'text-rose-400' : 'text-[#f5c542]'
                            }
                        >
                            {formatCr(totalCommittedBudget)}
                        </b>{' '}
                        / ₹120.00 Cr
                    </div>
                </div>

                {/* FILTERS */}
                <div className="flex flex-wrap items-center gap-2 border-b border-[#3898ff]/20 bg-[#040d21]/90 px-4 py-2">
                    <div className="relative min-w-[180px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search player, country, or previous team..."
                            className="w-full rounded-sm border border-[#3898ff]/35 bg-[#061533] py-1.5 pr-3 pl-8 text-xs font-semibold text-white outline-none focus:border-[#00b8ff]"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1 font-mono text-[10px] font-black">
                        {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as RoleFilter[]).map((rf) => (
                            <button
                                key={rf}
                                type="button"
                                onClick={() => setRoleFilter(rf)}
                                className={`rounded-sm border px-2 py-1 ${roleFilter === rf
                                        ? 'border-[#00b8ff] bg-[#00b8ff]/20 text-[#00b8ff]'
                                        : 'border-white/10 bg-[#061533] text-slate-400 hover:text-white'
                                    }`}
                            >
                                {rf}
                            </button>
                        ))}
                    </div>

                    <select
                        value={setFilter}
                        onChange={(e) =>
                            setSetFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                        }
                        className="rounded-sm border border-[#3898ff]/35 bg-[#061533] px-2 py-1 font-mono text-[10px] font-bold text-white outline-none"
                    >
                        <option value="ALL">ALL SETS</option>
                        {availableSets.map((s) => (
                            <option key={s} value={s}>
                                SET {s}
                            </option>
                        ))}
                    </select>
                </div>

                {/* PLAYER ROWS */}
                <div className="flex-1 divide-y divide-[#3898ff]/15 overflow-y-auto px-3 py-2">
                    {filtered.length === 0 ? (
                        <div className="py-12 text-center font-mono text-xs text-[var(--text-muted)]">
                            {viewTab === 'shortlist'
                                ? 'No shortlisted players yet. Switch to ALL POOL and tap ⭐ on your dream targets!'
                                : 'No players match your search.'}
                        </div>
                    ) : (
                        filtered.slice(0, 120).map((p) => {
                            const pidStr = String(p.id);
                            const starred = Boolean(watchlist[pidStr]);
                            const savedCap = Number(watchMax[pidStr] || 0);
                            const autoOn = Boolean(autoBidEnabled[pidStr]);
                            const guide = computePlayerMarketGuide(p);
                            const baseCr = resolveBasePriceCr(p);
                            const setNo = resolveSetNumber(p);

                            return (
                                <div
                                    key={pidStr}
                                    className={`flex flex-wrap items-center justify-between gap-2.5 rounded-sm px-2 py-2 transition ${starred ? 'bg-[#0b2354]/65' : 'hover:bg-white/[0.03]'
                                        }`}
                                >
                                    <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                audio.click();
                                                haptics.tap();
                                                if (starred) {
                                                    setProxyBid(pidStr, 0, false);
                                                    toggleWatch(pidStr);
                                                } else {
                                                    toggleWatch(pidStr);
                                                    if (savedCap <= 0) {
                                                        setWatchMaxPrice(pidStr, guide.fairValue);
                                                    }
                                                }
                                            }}
                                            title={
                                                starred
                                                    ? 'Remove from shortlist'
                                                    : 'Add to shortlist targets'
                                            }
                                            className={`rounded-sm border p-1.5 transition ${starred
                                                    ? 'border-[#f5c542] bg-[#f5c542]/20 text-[#f5c542]'
                                                    : 'border-white/15 bg-[#061533] text-slate-400 hover:border-[#f5c542] hover:text-[#f5c542]'
                                                }`}
                                        >
                                            <Star
                                                className={`h-3.5 w-3.5 ${starred ? 'fill-current' : ''
                                                    }`}
                                            />
                                        </button>

                                        <PlayerPhoto
                                            player={p}
                                            className="h-10 w-10"
                                            showBadge={false}
                                        />

                                        <div className="min-w-0">
                                            <div className="truncate text-xs font-extrabold text-white">
                                                {p.name}
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[9px] text-[var(--text-muted)]">
                                                <span className="rounded-sm bg-[#f5c542]/15 px-1 text-[#f5c542]">
                                                    {p.role}
                                                </span>
                                                <span>{getCountryCode(p.country)}</span>
                                                <span>· S{setNo}</span>
                                                <span>· OVR {p.rating ?? 80}</span>
                                                <span>· Base {formatCr(baseCr)}</span>
                                                <span className="text-[#00b8ff]">
                                                    · Est {formatCr(guide.fairValue)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* MAX BID CAP & PRE-SET AUTO-BID CONTROLS */}
                                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                                        <span className="text-[9px] text-slate-400">MAX CR</span>
                                        <input
                                            type="number"
                                            step={0.5}
                                            min={baseCr}
                                            max={120}
                                            value={savedCap > 0 ? savedCap : ''}
                                            placeholder={guide.fairValue.toFixed(1)}
                                            onChange={(e) => {
                                                const val = Number(e.target.value);
                                                if (!starred && val > 0) toggleWatch(pidStr);
                                                setWatchMaxPrice(
                                                    pidStr,
                                                    Number.isFinite(val) ? val : 0
                                                );
                                            }}
                                            className="w-18 rounded-sm border border-[#3898ff]/45 bg-[#040d21] px-2 py-1 tabular-nums text-xs font-black text-[#f5c542] outline-none focus:border-[#00b8ff]"
                                        />

                                        <button
                                            type="button"
                                            onClick={() => {
                                                audio.click();
                                                haptics.tap();
                                                const cap =
                                                    savedCap > 0 ? savedCap : guide.fairValue;
                                                setProxyBid(pidStr, cap, !autoOn);
                                            }}
                                            title="Pre-arm hands-free Proxy Auto-Bid up to your Max Cr when this player comes on the block"
                                            className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-[10px] font-black uppercase transition ${autoOn
                                                    ? 'border-[#00b8ff] bg-[#00b8ff] text-[#041024]'
                                                    : 'border-[#00b8ff]/45 bg-[#061533] text-[#00b8ff] hover:bg-[#00b8ff]/20'
                                                }`}
                                        >
                                            <Bot className="h-3 w-3" />
                                            {autoOn ? 'AUTO: ON' : 'AUTO'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}