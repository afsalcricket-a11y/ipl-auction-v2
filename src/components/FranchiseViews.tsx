import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Shield, Users, X } from 'lucide-react';
import {
    formatCr,
    TEAM_COLORS,
    TEAM_NAMES,
    TEAMS,
    type Player,
    type TeamCode,
} from '../types/auction';
import { PlayerPhoto, TeamShield } from './PlayerPhoto';

export interface FranchiseSquadEntry {
    pid: number | string;
    price: number;
    isRetained?: boolean;
    player?: Player;
}

export interface FranchiseOverviewData {
    team: TeamCode;
    purse: number;
    rtm?: number;
    isAi?: boolean;
    squad: FranchiseSquadEntry[];
}

type RoleFilter = 'ALL' | 'BAT' | 'BOWL' | 'AR' | 'WK';
type SortMode = 'price' | 'ovr' | 'name';

function classifyRole(roleRaw?: string): 'BAT' | 'BOWL' | 'AR' | 'WK' {
    const r = (roleRaw || '').toUpperCase();
    if (r.includes('WK') || r.includes('KEEP')) return 'WK';
    if (r === 'AR' || r.includes('ALL')) return 'AR';
    if (r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN')) return 'BOWL';
    return 'BAT';
}

function getPlayerBatBowlOvr(player?: Player): { ovr: number; bat: number; bowl: number } {
    const raw = player as (Player & Record<string, any>) | undefined;
    const ovr = Number(player?.rating ?? 80);
    const kind = classifyRole(player?.role);
    const bat =
        Number(raw?.bat_ovr ?? raw?.bat_rating) ||
        (kind === 'BAT' || kind === 'WK'
            ? Math.min(99, ovr + 2)
            : kind === 'AR'
                ? ovr
                : Math.max(25, ovr - 42));
    const bowl =
        Number(raw?.bowl_ovr ?? raw?.bowl_rating) ||
        (kind === 'BOWL'
            ? Math.min(99, ovr + 2)
            : kind === 'AR'
                ? Math.max(45, ovr - 4)
                : Math.max(20, ovr - 48));
    return { ovr, bat, bowl };
}

export function FranchiseOverviewModal({
    franchises,
    myTeam,
    initialTeam,
    initialMode = 'overview',
    onClose,
}: {
    franchises: FranchiseOverviewData[];
    myTeam: TeamCode | null;
    initialTeam?: TeamCode | null;
    initialMode?: 'overview' | 'squad';
    onClose: () => void;
}) {
    const [selectedTeam, setSelectedTeam] = useState<TeamCode>(
        initialTeam || myTeam || franchises[0]?.team || TEAMS[0]
    );
    const [viewMode, setViewMode] = useState<'overview' | 'squad'>(initialMode);
    const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
    const [sortBy, setSortBy] = useState<SortMode>('price');
    const [selectedPid, setSelectedPid] = useState<string | null>(null);

    const activeData =
        franchises.find((f) => f.team === selectedTeam) ?? franchises[0];

    const roleCounts = useMemo(() => {
        const c = { BAT: 0, BOWL: 0, AR: 0, WK: 0, OS: 0 };
        for (const item of activeData?.squad ?? []) {
            c[classifyRole(item.player?.role)]++;
            const isOs =
                Boolean(item.player?.is_overseas) ||
                Boolean(
                    item.player?.country &&
                    item.player.country.toLowerCase() !== 'india'
                );
            if (isOs) c.OS++;
        }
        return c;
    }, [activeData]);

    const filteredSquad = useMemo(() => {
        const list = (activeData?.squad ?? []).filter((item) =>
            roleFilter === 'ALL' ? true : classifyRole(item.player?.role) === roleFilter
        );
        return [...list].sort((a, b) => {
            if (sortBy === 'price') return b.price - a.price;
            if (sortBy === 'ovr')
                return Number(b.player?.rating ?? 78) - Number(a.player?.rating ?? 78);
            return (a.player?.name || '').localeCompare(b.player?.name || '');
        });
    }, [activeData, roleFilter, sortBy]);

    const inspectedEntry =
        filteredSquad.find((x) => String(x.pid) === selectedPid) ?? filteredSquad[0] ?? null;
    const inspectedRatings = getPlayerBatBowlOvr(inspectedEntry?.player);

    const spent = Math.max(0, Number((120 - (activeData?.purse ?? 120)).toFixed(2)));
    const topExpensive = [...(activeData?.squad ?? [])]
        .sort((a, b) => b.price - a.price)
        .slice(0, 6);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020817]/92 p-2 backdrop-blur-sm sm:p-4">
            <div className="ipl-panel-accent flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden">
                {/* TOP BROADCAST HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#06132e] px-4 py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                            <span className="font-broadcast text-2xl leading-none font-bold italic text-white">
                                IPL
                            </span>
                            <span className="ipl-skew-both bg-[#00b8ff] px-2.5 py-0.5 font-mono text-[10px] font-black text-[#041024]">
                                AUCTION
                            </span>
                        </div>
                        <span className="h-5 w-px bg-white/20" />
                        <h2 className="font-broadcast text-2xl leading-none font-bold tracking-wide text-white sm:text-3xl">
                            {viewMode === 'overview'
                                ? 'FRANCHISE OVERVIEW'
                                : `SQUAD — ${TEAM_NAMES[selectedTeam]}`}
                        </h2>
                    </div>

                    <div className="flex items-center gap-2">
                        {viewMode === 'squad' && (
                            <button
                                type="button"
                                onClick={() => setViewMode('overview')}
                                className="hud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                OVERVIEW
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-sm border border-[#3898ff]/40 bg-[#0a1d44] p-1.5 text-slate-200 hover:border-white hover:text-white"
                            title="Close"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* BODY */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                    {viewMode === 'overview' ? (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            {/* LEFT: 10-FRANCHISE TABLE */}
                            <div className="ipl-panel overflow-hidden lg:col-span-7">
                                <div className="grid grid-cols-12 border-b border-[#3898ff]/30 bg-[#081b40] px-3 py-2 font-mono text-[10px] font-black tracking-wider text-[#f5c542] uppercase">
                                    <span className="col-span-6">FRANCHISE</span>
                                    <span className="col-span-2 text-right">PURSE LEFT</span>
                                    <span className="col-span-2 text-right">SQUAD</span>
                                    <span className="col-span-2 text-right">OVERSEAS</span>
                                </div>

                                <div className="divide-y divide-[#3898ff]/15">
                                    {franchises.map((f) => {
                                        const isSelected = f.team === selectedTeam;
                                        const isMe = f.team === myTeam;
                                        const osCount = f.squad.filter(
                                            (x) =>
                                                Boolean(x.player?.is_overseas) ||
                                                Boolean(
                                                    x.player?.country &&
                                                    x.player.country.toLowerCase() !== 'india'
                                                )
                                        ).length;

                                        return (
                                            <button
                                                key={f.team}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedTeam(f.team);
                                                    setSelectedPid(null);
                                                }}
                                                onDoubleClick={() => setViewMode('squad')}
                                                className={`grid w-full grid-cols-12 items-center px-3 py-2.5 text-left transition ${isSelected
                                                        ? 'bg-[#0e4d94]/85 ring-1 ring-inset ring-[#00b8ff]'
                                                        : 'hover:bg-[#0d2452]/70'
                                                    }`}
                                            >
                                                <div className="col-span-6 flex items-center gap-2.5 min-w-0">
                                                    <TeamShield team={f.team} size="sm" />
                                                    <span className="truncate font-mono text-xs font-black tracking-wide text-white uppercase">
                                                        {TEAM_NAMES[f.team]}
                                                        {isMe && (
                                                            <span className="ml-1.5 text-[#f5c542]">
                                                                (YOU)
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                                <span className="col-span-2 text-right font-mono tabular-nums text-xs font-black text-[#f5c542]">
                                                    {f.purse.toFixed(2)} Cr
                                                </span>
                                                <span className="col-span-2 text-right font-mono tabular-nums text-xs font-bold text-white">
                                                    {f.squad.length}/25
                                                </span>
                                                <span className="col-span-2 text-right font-mono tabular-nums text-xs font-bold text-slate-200">
                                                    {osCount}/8
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* RIGHT: SELECTED FRANCHISE TELEMETRY */}
                            <div className="ipl-panel flex flex-col justify-between space-y-4 p-4 lg:col-span-5">
                                <div className="space-y-4">
                                    {/* FRANCHISE HEADER */}
                                    <div
                                        className="flex items-center gap-3 border-b border-[#3898ff]/30 pb-3"
                                        style={{
                                            borderBottomColor: `${TEAM_COLORS[selectedTeam]}88`,
                                        }}
                                    >
                                        <TeamShield team={selectedTeam} size="lg" />
                                        <div className="min-w-0">
                                            <div className="font-broadcast truncate text-3xl leading-none font-bold italic text-white">
                                                {TEAM_NAMES[selectedTeam]}
                                            </div>
                                            <div className="mt-0.5 font-mono text-[10px] text-[#00b8ff]">
                                                {selectedTeam === myTeam
                                                    ? 'YOUR FRANCHISE TABLE'
                                                    : activeData?.isAi
                                                        ? 'AI CONTROLLED FRANCHISE'
                                                        : 'OPPONENT FRANCHISE'}
                                            </div>
                                        </div>
                                    </div>

                                    {/* PURSE BREAKDOWN */}
                                    <div className="divide-y divide-[#3898ff]/20 font-mono text-xs">
                                        <div className="flex justify-between py-1.5">
                                            <span className="text-[var(--text-muted)]">
                                                Starting Purse
                                            </span>
                                            <span className="tabular-nums font-bold text-white">
                                                120.00 Cr
                                            </span>
                                        </div>
                                        <div className="flex justify-between py-1.5">
                                            <span className="text-[var(--text-muted)]">Spent</span>
                                            <span className="tabular-nums font-bold text-white">
                                                {spent.toFixed(2)} Cr
                                            </span>
                                        </div>
                                        <div className="flex justify-between py-1.5">
                                            <span className="text-[var(--text-muted)]">
                                                Remaining
                                            </span>
                                            <span className="tabular-nums font-black text-[#f5c542]">
                                                {(activeData?.purse ?? 120).toFixed(2)} Cr
                                            </span>
                                        </div>
                                        <div className="flex justify-between py-1.5">
                                            <span className="text-[var(--text-muted)]">Squad</span>
                                            <span className="tabular-nums font-bold text-white">
                                                {activeData?.squad.length ?? 0} players (18 to 25)
                                            </span>
                                        </div>
                                    </div>

                                    {/* 4 ROLE COUNT BOXES */}
                                    <div className="grid grid-cols-4 gap-2 text-center">
                                        {[
                                            { label: 'BATTERS', count: roleCounts.BAT },
                                            { label: 'BOWLERS', count: roleCounts.BOWL },
                                            { label: 'ALL-ROUND', count: roleCounts.AR },
                                            { label: 'KEEPERS', count: roleCounts.WK },
                                        ].map((box) => (
                                            <div
                                                key={box.label}
                                                className="rounded-sm border border-[#f5c542]/55 bg-[#051129] py-2"
                                            >
                                                <div className="font-mono text-[8px] font-black tracking-wider text-slate-300">
                                                    {box.label}
                                                </div>
                                                <div className="font-broadcast tabular-nums text-3xl leading-none font-bold text-white">
                                                    {box.count}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* MOST EXPENSIVE PLAYERS */}
                                    <div>
                                        <div className="ipl-skew-right mb-2 inline-block bg-[#f5c542] px-3 py-0.5 font-mono text-[10px] font-black tracking-wider text-[#041024] uppercase">
                                            MOST EXPENSIVE PLAYERS
                                        </div>
                                        {topExpensive.length === 0 ? (
                                            <p className="font-mono text-xs text-[var(--text-muted)]">
                                                No players signed yet.
                                            </p>
                                        ) : (
                                            <div className="space-y-1">
                                                {topExpensive.map((item) => (
                                                    <div
                                                        key={`${selectedTeam}-${item.pid}`}
                                                        className="flex items-center justify-between border-b border-white/5 py-1 text-xs"
                                                    >
                                                        <span className="truncate font-semibold text-white">
                                                            {item.player?.name ||
                                                                `Player #${item.pid}`}
                                                            {item.isRetained && (
                                                                <span className="ml-1.5 rounded-sm bg-[#00b8ff]/20 px-1 font-mono text-[9px] font-black text-[#00b8ff]">
                                                                    RET
                                                                </span>
                                                            )}
                                                        </span>
                                                        <span className="font-mono tabular-nums font-black text-[#f5c542]">
                                                            {item.price.toFixed(2)} Cr
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setViewMode('squad')}
                                    className="paddle-btn flex w-full items-center justify-center gap-1.5 py-2.5 text-xs"
                                >
                                    <Users className="h-4 w-4" />
                                    VIEW FULL {selectedTeam} SQUAD SHEET
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    ) : (
                        /* ==================== SQUAD DETAIL SCREEN (IMAGE 3) ==================== */
                        <div className="space-y-3">
                            {/* QUICK FRANCHISE SWITCHER + FILTERS */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="no-scrollbar flex gap-1 overflow-x-auto">
                                    {franchises.map((f) => (
                                        <button
                                            key={f.team}
                                            type="button"
                                            onClick={() => {
                                                setSelectedTeam(f.team);
                                                setSelectedPid(null);
                                            }}
                                            className={`rounded-sm border px-2.5 py-1 font-mono text-[10px] font-black transition ${f.team === selectedTeam
                                                    ? 'border-[#00b8ff] bg-[#0e4d94] text-white'
                                                    : 'border-[#3898ff]/25 bg-[#061533] text-slate-300 hover:border-[#00b8ff]/60'
                                                }`}
                                        >
                                            {f.team}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-black">
                                    {(['ALL', 'BAT', 'BOWL', 'AR', 'WK'] as RoleFilter[]).map(
                                        (rf) => (
                                            <button
                                                key={rf}
                                                type="button"
                                                onClick={() => setRoleFilter(rf)}
                                                className={`rounded-sm border px-2 py-1 ${roleFilter === rf
                                                        ? 'border-[#f5c542] bg-[#f5c542] text-[#041024]'
                                                        : 'border-[#3898ff]/25 bg-[#061533] text-slate-300'
                                                    }`}
                                            >
                                                {rf}
                                            </button>
                                        )
                                    )}
                                    <select
                                        value={sortBy}
                                        onChange={(e) => setSortBy(e.target.value as SortMode)}
                                        className="rounded-sm border border-[#3898ff]/35 bg-[#061533] px-2 py-1 text-white outline-none"
                                    >
                                        <option value="price">Sort: Price</option>
                                        <option value="ovr">Sort: OVR</option>
                                        <option value="name">Sort: Name</option>
                                    </select>
                                </div>
                            </div>

                            {/* 5 ROLE COUNTER HEADER BOXES */}
                            <div className="grid grid-cols-5 gap-2 text-center">
                                {[
                                    { label: 'BATTERS', val: roleCounts.BAT },
                                    { label: 'BOWLERS', val: roleCounts.BOWL },
                                    { label: 'ALL-ROUNDERS', val: roleCounts.AR },
                                    { label: 'KEEPERS', val: roleCounts.WK },
                                    { label: 'OVERSEAS', val: roleCounts.OS },
                                ].map((box) => (
                                    <div key={box.label} className="ipl-panel py-2">
                                        <div className="font-mono text-[9px] font-bold tracking-wider text-slate-300">
                                            {box.label}
                                        </div>
                                        <div className="font-broadcast tabular-nums text-3xl leading-none font-bold text-white">
                                            {box.val}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* SPLIT TABLE + PLAYER PROFILE INSPECTOR */}
                            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                                <div className="ipl-panel overflow-hidden lg:col-span-7">
                                    <div className="grid grid-cols-12 border-b border-[#3898ff]/30 bg-[#081b40] px-3 py-2 font-mono text-[10px] font-black text-[#00b8ff] uppercase">
                                        <span className="col-span-4">PLAYER</span>
                                        <span className="col-span-3">ROLE</span>
                                        <span className="col-span-1 text-center">OS</span>
                                        <span className="col-span-2 text-right">PRICE</span>
                                        <span className="col-span-2 text-right">OVR</span>
                                    </div>

                                    <div className="max-h-[46vh] divide-y divide-[#3898ff]/15 overflow-y-auto">
                                        {filteredSquad.length === 0 ? (
                                            <div className="p-6 text-center font-mono text-xs text-[var(--text-muted)]">
                                                No players matching this role filter yet.
                                            </div>
                                        ) : (
                                            filteredSquad.map((item) => {
                                                const active =
                                                    inspectedEntry &&
                                                    String(inspectedEntry.pid) ===
                                                    String(item.pid);
                                                const isOs =
                                                    Boolean(item.player?.is_overseas) ||
                                                    Boolean(
                                                        item.player?.country &&
                                                        item.player.country.toLowerCase() !==
                                                        'india'
                                                    );

                                                return (
                                                    <button
                                                        key={`${selectedTeam}-${item.pid}`}
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedPid(String(item.pid))
                                                        }
                                                        className={`grid w-full grid-cols-12 items-center px-3 py-2 text-left text-xs transition ${active
                                                                ? 'bg-[#0e4d94]/85 ring-1 ring-inset ring-[#00b8ff]'
                                                                : 'hover:bg-[#0d2452]/70'
                                                            }`}
                                                    >
                                                        <span className="col-span-4 truncate font-bold text-white">
                                                            {item.player?.name ||
                                                                `Player #${item.pid}`}
                                                        </span>
                                                        <span className="col-span-3 truncate text-[11px] text-slate-300">
                                                            {item.player?.role || 'Player'}
                                                        </span>
                                                        <span className="col-span-1 text-center font-mono text-[10px] font-black text-[#00b8ff]">
                                                            {isOs ? 'OS' : ''}
                                                        </span>
                                                        <span className="col-span-2 text-right font-mono tabular-nums font-bold text-[#f5c542]">
                                                            {item.price.toFixed(2)} Cr
                                                        </span>
                                                        <span className="col-span-2 text-right font-mono tabular-nums font-bold text-white">
                                                            {item.player?.rating ?? 80}
                                                        </span>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* RIGHT: PLAYER PROFILE CARD WITH PHOTO */}
                                <div className="ipl-panel p-4 lg:col-span-5">
                                    {inspectedEntry?.player ? (
                                        <div className="space-y-4">
                                            <div className="flex items-start gap-3">
                                                <PlayerPhoto
                                                    player={inspectedEntry.player}
                                                    teamAccent={TEAM_COLORS[selectedTeam]}
                                                    className="h-28 w-28"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-broadcast text-3xl leading-none font-bold text-[#f5c542]">
                                                        {inspectedEntry.player.name}
                                                    </div>
                                                    <div className="mt-1 text-xs font-semibold text-white">
                                                        {inspectedEntry.player.role} (
                                                        {inspectedEntry.player.country})
                                                    </div>
                                                    {inspectedEntry.isRetained && (
                                                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-sm bg-[#00b8ff]/20 px-2 py-0.5 font-mono text-[10px] font-black text-[#00b8ff]">
                                                            <Shield className="h-3 w-3" />
                                                            RETAINED
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-3 gap-2 text-center">
                                                <div className="rounded-sm border border-[#3898ff]/35 bg-[#051129] p-2">
                                                    <div className="font-mono text-[9px] text-slate-400">
                                                        OVERALL
                                                    </div>
                                                    <div className="font-broadcast text-3xl leading-none font-bold text-white">
                                                        {inspectedRatings.ovr}
                                                    </div>
                                                </div>
                                                <div className="rounded-sm border border-[#3898ff]/35 bg-[#051129] p-2">
                                                    <div className="font-mono text-[9px] text-slate-400">
                                                        BAT (OVR)
                                                    </div>
                                                    <div className="font-broadcast text-3xl leading-none font-bold text-[#f5c542]">
                                                        {inspectedRatings.bat}
                                                    </div>
                                                </div>
                                                <div className="rounded-sm border border-[#3898ff]/35 bg-[#051129] p-2">
                                                    <div className="font-mono text-[9px] text-slate-400">
                                                        BOWL (OVR)
                                                    </div>
                                                    <div className="font-broadcast text-3xl leading-none font-bold text-[#f5c542]">
                                                        {inspectedRatings.bowl}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="space-y-1.5 border-t border-[#3898ff]/25 pt-3 font-mono text-xs">
                                                <div className="flex justify-between">
                                                    <span className="text-[var(--text-muted)]">
                                                        Base Price
                                                    </span>
                                                    <span className="tabular-nums text-white">
                                                        {formatCr(
                                                            Number(
                                                                (inspectedEntry.player.base ??
                                                                    inspectedEntry.player
                                                                        .base_price) ??
                                                                0.5
                                                            )
                                                        )}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-[var(--text-muted)]">
                                                        {inspectedEntry.isRetained
                                                            ? 'Retention Slab'
                                                            : 'Bought For'}
                                                    </span>
                                                    <span className="tabular-nums font-black text-[#f5c542]">
                                                        {formatCr(inspectedEntry.price)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex h-full items-center justify-center font-mono text-xs text-[var(--text-muted)]">
                                            Select a player to inspect full auction profile.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}