import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ArrowLeft,
    Bot,
    FastForward,
    Gavel,
    Pause,
    Play,
    Radio,
    RotateCcw,
    Shield,
    TrendingUp,
    Trophy,
    Users,
    WifiOff,
    X,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { auditSquad, evaluateFranchiseBid } from '../lib/aiBrain';
import {
    resolveBasePriceCr,
    resolveSetNumber,
    useAuctionStore,
} from '../store/useAuctionStore';
import {
    formatCr,
    nextBidIncrement,
    TEAM_COLORS,
    TEAM_NAMES,
    TEAMS,
    type Player,
    type TeamCode,
} from '../types/auction';

interface OfflineSold {
    pid: number | string;
    team: TeamCode;
    price: number;
}

interface BidTapeItem {
    team: TeamCode;
    amount: number;
    note: string;
}

const OFFLINE_FALLBACK_POOL: Player[] = [
    { id: 1, name: 'Virat Kohli', role: 'Batter', country: 'India', base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 96, team26: 'RCB' },
    { id: 2, name: 'Jasprit Bumrah', role: 'Bowler (pace)', country: 'India', base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 97, team26: 'MI' },
    { id: 3, name: 'Heinrich Klaasen', role: 'WK-Batter', country: 'South Africa', is_overseas: true, base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 93, team26: 'SRH' },
    { id: 4, name: 'Rashid Khan', role: 'Bowler (spin)', country: 'Afghanistan', is_overseas: true, base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 95, team26: 'GT' },
    { id: 5, name: 'Hardik Pandya', role: 'All-rounder', country: 'India', base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 92, team26: 'MI' },
    { id: 6, name: 'Suryakumar Yadav', role: 'Batter', country: 'India', base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 94, team26: 'MI' },
    { id: 7, name: 'Rishabh Pant', role: 'WK-Batter', country: 'India', base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 92, team26: 'LSG' },
    { id: 8, name: 'Pat Cummins', role: 'Bowler (pace)', country: 'Australia', is_overseas: true, base: 2, set_order: 1, set_name: 'Marquee Set 1', rating: 92, team26: 'SRH' },
    { id: 9, name: 'Ravindra Jadeja', role: 'All-rounder', country: 'India', base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 91, team26: 'CSK' },
    { id: 10, name: 'Yashasvi Jaiswal', role: 'Batter', country: 'India', base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 91, team26: 'RR' },
    { id: 11, name: 'Nicholas Pooran', role: 'WK-Batter', country: 'West Indies', is_overseas: true, base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 91, team26: 'LSG' },
    { id: 12, name: 'Arshdeep Singh', role: 'Bowler (pace)', country: 'India', base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 90, team26: 'PBKS' },
    { id: 13, name: 'Kuldeep Yadav', role: 'Bowler (spin)', country: 'India', base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 90, team26: 'DC' },
    { id: 14, name: 'Sunil Narine', role: 'All-rounder', country: 'West Indies', is_overseas: true, base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 92, team26: 'KKR' },
    { id: 15, name: 'KL Rahul', role: 'WK-Batter', country: 'India', base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 90, team26: 'DC' },
    { id: 16, name: 'Trent Boult', role: 'Bowler (pace)', country: 'New Zealand', is_overseas: true, base: 2, set_order: 2, set_name: 'Marquee Set 2', rating: 90, team26: 'MI' },
];

const INITIAL_PURSES: Record<TeamCode, number> = {
    CSK: 120,
    MI: 120,
    RCB: 120,
    KKR: 120,
    DC: 120,
    SRH: 120,
    RR: 120,
    PBKS: 120,
    GT: 120,
    LSG: 120,
};

function secureRandomIndex(max: number): number {
    if (max <= 1) return 0;
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            const buf = new Uint32Array(1);
            crypto.getRandomValues(buf);
            return buf[0] % max;
        }
    } catch {
        // fallback below
    }
    return Math.floor(Math.random() * max);
}

// Keep sets strictly sequential (Set 1 -> Set 2 -> ...), randomize every player inside each set
function buildShuffledSetPool(source: Player[]): Player[] {
    const bySet = new Map<number, Player[]>();
    for (const p of source) {
        const setNum = resolveSetNumber(p);
        const list = bySet.get(setNum) ?? [];
        list.push({
            ...p,
            base: resolveBasePriceCr(p),
            base_price: resolveBasePriceCr(p),
            set_no: setNum,
            set_order: setNum,
        });
        bySet.set(setNum, list);
    }

    const ordered: Player[] = [];
    for (const setNum of Array.from(bySet.keys()).sort((a, b) => a - b)) {
        const group = [...(bySet.get(setNum) ?? [])];
        for (let i = group.length - 1; i > 0; i--) {
            const j = secureRandomIndex(i + 1);
            const tmp = group[i];
            group[i] = group[j];
            group[j] = tmp;
        }
        ordered.push(...group);
    }
    return ordered;
}

export function OfflineAiArena({ onExit }: { onExit: () => void }) {
    const playersMap = useAuctionStore((s) => s.playersMap);

    const [myTeam, setMyTeam] = useState<TeamCode>('RCB');
    const [teamCount, setTeamCount] = useState<3 | 10>(10);
    const [timerSec, setTimerSec] = useState<5 | 8 | 10>(5);
    const [started, setStarted] = useState(false);
    const [paused, setPaused] = useState(false);

    const [activeTeams, setActiveTeams] = useState<TeamCode[]>([...TEAMS]);
    const [pool, setPool] = useState<Player[]>([]);
    const [index, setIndex] = useState(0);
    const [curBid, setCurBid] = useState(0);
    const [bidder, setBidder] = useState<TeamCode | null>(null);
    const [timeLeft, setTimeLeft] = useState(5.0);
    const [purses, setPurses] = useState<Record<TeamCode, number>>({ ...INITIAL_PURSES });
    const [sold, setSold] = useState<OfflineSold[]>([]);
    const [bidTape, setBidTape] = useState<BidTapeItem[]>([]);
    const [banner, setBanner] = useState<{
        kind: 'sold' | 'unsold';
        player: string;
        team?: TeamCode;
        price?: number;
        setCompleted?: boolean;
        nextSetLabel?: string;
    } | null>(null);
    const [inspectTeam, setInspectTeam] = useState<TeamCode | null>(null);

    // Refs to prevent double-finalization or stale timers jumping a newly displayed lot
    const finalizingLotRef = useRef(false);
    const nextLotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearNextLotTimer = useCallback(() => {
        if (nextLotTimerRef.current) {
            clearTimeout(nextLotTimerRef.current);
            nextLotTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => clearNextLotTimer();
    }, [clearNextLotTimer]);

    const startOfflineAuction = () => {
        clearNextLotTimer();
        finalizingLotRef.current = false;
        audio.click();

        const others = TEAMS.filter((t) => t !== myTeam);
        const chosenTeams: TeamCode[] =
            teamCount === 10 ? [...TEAMS] : [myTeam, others[0], others[1]];
        setActiveTeams(chosenTeams);

        const seenIds = new Set<string>();
        const deduped = Object.values(playersMap).filter((p) => {
            const key = String(p.id);
            if (!key || seenIds.has(key)) return false;
            seenIds.add(key);
            return true;
        });

        const shuffledPool = buildShuffledSetPool(
            deduped.length ? deduped : OFFLINE_FALLBACK_POOL
        );

        setPool(shuffledPool);
        setIndex(0);
        setCurBid(shuffledPool[0] ? resolveBasePriceCr(shuffledPool[0]) : 0.5);
        setBidder(null);
        setTimeLeft(timerSec);
        setPurses({ ...INITIAL_PURSES });
        setSold([]);
        setBidTape([]);
        setBanner(null);
        setPaused(false);
        setInspectTeam(null);
        setStarted(true);
    };

    const currentPlayer = pool[index] ?? null;

    const finalizeCurrentLot = useCallback(
        (winningTeam: TeamCode | null, finalBid: number, playerObj: Player, lotIdx: number) => {
            if (finalizingLotRef.current) return;
            finalizingLotRef.current = true;
            clearNextLotTimer();

            const curSetNum = resolveSetNumber(playerObj);
            const nxtPlayer = pool[lotIdx + 1] ?? null;
            const nxtSetNum = nxtPlayer ? resolveSetNumber(nxtPlayer) : null;
            const setCompleted = Boolean(nxtSetNum !== null && nxtSetNum !== curSetNum);
            const nextSetLabel = nxtPlayer
                ? nxtPlayer.set_name || `Set ${nxtSetNum}`
                : undefined;

            if (winningTeam) {
                audio.sold();
                setPurses((ps) => ({
                    ...ps,
                    [winningTeam]: Math.max(0, Number((ps[winningTeam] - finalBid).toFixed(2))),
                }));
                setSold((s) => [...s, { pid: playerObj.id, team: winningTeam, price: finalBid }]);
                setBanner({
                    kind: 'sold',
                    player: playerObj.name,
                    team: winningTeam,
                    price: finalBid,
                    setCompleted,
                    nextSetLabel,
                });
            } else {
                audio.unsold();
                setBanner({
                    kind: 'unsold',
                    player: playerObj.name,
                    setCompleted,
                    nextSetLabel,
                });
            }

            nextLotTimerRef.current = setTimeout(() => {
                nextLotTimerRef.current = null;
                const nxtIdx = lotIdx + 1;
                const upcoming = pool[nxtIdx] ?? null;
                setBanner(null);
                setBidTape([]);
                setIndex(nxtIdx);
                if (upcoming) {
                    setCurBid(resolveBasePriceCr(upcoming));
                    setBidder(null);
                    setTimeLeft(timerSec);
                }
                finalizingLotRef.current = false;
            }, 1250);
        },
        [clearNextLotTimer, pool, timerSec]
    );

    // 1. Pure countdown interval (never calls side-effects inside state updater)
    useEffect(() => {
        if (!started || paused || !currentPlayer || banner) return;

        const timer = setInterval(() => {
            setTimeLeft((prev) => Math.max(0, Number((prev - 0.1).toFixed(1))));
        }, 100);

        return () => clearInterval(timer);
    }, [started, paused, currentPlayer, banner]);

    // 2. Single guarded lot completion when hammer hits 0.0s
    useEffect(() => {
        if (!started || paused || !currentPlayer || banner) return;
        if (timeLeft <= 0 && !finalizingLotRef.current) {
            finalizeCurrentLot(bidder, curBid, currentPlayer, index);
        }
    }, [started, paused, currentPlayer, banner, timeLeft, bidder, curBid, index, finalizeCurrentLot]);

    // 3. Autonomous Franchise AI Bidding Engine
    useEffect(() => {
        if (!started || paused || !currentPlayer || banner || finalizingLotRef.current) return;

        const delay = bidder === null ? 200 + Math.random() * 140 : 260 + Math.random() * 180;
        const t = setTimeout(() => {
            if (finalizingLotRef.current) return;
            const bots = activeTeams.filter((b) => b !== myTeam && b !== bidder);
            if (!bots.length) return;

            const remainingPlayersCount = Math.max(0, pool.length - index - 1);
            const baseVal = resolveBasePriceCr(currentPlayer);

            const candidates = bots
                .map((bot) => {
                    const rosterPlayers = sold
                        .filter((s) => s.team === bot)
                        .map((s) => pool.find((p) => String(p.id) === String(s.pid)))
                        .filter((p): p is Player => Boolean(p));

                    return {
                        bot,
                        ...evaluateFranchiseBid({
                            team: bot,
                            player: currentPlayer,
                            purse: purses[bot],
                            rosterPlayers,
                            currentBid: bidder ? curBid : baseVal,
                            currentBidder: bidder,
                            remainingPlayersCount,
                        }),
                    };
                })
                .filter((c) => c.shouldBid)
                .sort((a, b) => b.maxValuation - a.maxValuation);

            if (!candidates.length) return;

            const topTwo = candidates.slice(0, 2);
            const chosen = topTwo[secureRandomIndex(topTwo.length)];

            audio.bid();
            setCurBid(chosen.nextBid);
            setBidder(chosen.bot);
            setBidTape((prev) => [
                { team: chosen.bot, amount: chosen.nextBid, note: chosen.reason },
                ...prev.slice(0, 5),
            ]);
            setTimeLeft(timerSec);
        }, delay);

        return () => clearTimeout(t);
    }, [
        started,
        paused,
        currentPlayer,
        banner,
        bidder,
        curBid,
        myTeam,
        activeTeams,
        purses,
        sold,
        pool,
        index,
        timerSec,
    ]);

    const myRosterPlayers = sold
        .filter((s) => s.team === myTeam)
        .map((s) => pool.find((p) => String(p.id) === String(s.pid)))
        .filter((p): p is Player => Boolean(p));
    const myAudit = auditSquad(myRosterPlayers);

    const placeUserBid = (explicitAmount?: number) => {
        if (!currentPlayer || paused || banner || finalizingLotRef.current || bidder === myTeam) {
            return;
        }
        const isPlayerOs =
            Boolean(currentPlayer.is_overseas) ||
            (currentPlayer.country || '').toLowerCase() !== 'india';
        if (myAudit.total >= 25 || (isPlayerOs && myAudit.os >= 8)) return;

        const baseAmt = resolveBasePriceCr(currentPlayer);
        const nb =
            typeof explicitAmount === 'number'
                ? Number(Math.max(baseAmt, explicitAmount).toFixed(2))
                : bidder
                    ? Number((curBid + nextBidIncrement(curBid)).toFixed(2))
                    : baseAmt;

        if (purses[myTeam] < nb) return;

        audio.bid();
        setCurBid(nb);
        setBidder(myTeam);
        setBidTape((prev) => [
            { team: myTeam, amount: nb, note: `${myTeam} (YOUR TABLE) raised paddle` },
            ...prev.slice(0, 5),
        ]);
        setTimeLeft(timerSec);
    };

    const handleInstantSkip = () => {
        if (!currentPlayer || banner || finalizingLotRef.current) return;
        audio.click();
        finalizeCurrentLot(bidder, curBid, currentPlayer, index);
    };

    const handleExit = () => {
        clearNextLotTimer();
        finalizingLotRef.current = false;
        onExit();
    };

    // ==================== PRE-AUCTION SETUP SCREEN ====================
    if (!started) {
        return (
            <div className="mx-auto max-w-3xl space-y-4 px-3 py-4 pb-12">
                <div className="hud-panel-gold hud-chamfer hud-scanline space-y-4 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <button
                            type="button"
                            onClick={handleExit}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            EXIT
                        </button>
                        <span className="inline-flex items-center gap-1.5 rounded-sm bg-cyan-500/15 px-2.5 py-1 font-mono text-[10px] font-black text-cyan-300 ring-1 ring-cyan-400/40">
                            <WifiOff className="h-3 w-3" />
                            OFFLINE BROADCAST SIMULATOR
                        </span>
                    </div>

                    <div>
                        <h2 className="font-broadcast text-4xl leading-none font-bold text-white">
                            OFFLINE <span className="text-amber-400">VS AI</span> WAR-ROOM
                        </h2>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                            Compete against autonomous franchise AI models with unpredictable
                            set-by-set random draws, locked base prices, and zero latency.
                        </p>
                    </div>

                    {/* FORMAT & TIMER CONTROLS */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <div className="text-[10px] font-black tracking-widest text-amber-300 uppercase">
                                Table Configuration
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setTeamCount(10)}
                                    className={`rounded-sm border p-2.5 text-left transition ${teamCount === 10
                                            ? 'border-amber-400 bg-amber-500/15 text-white'
                                            : 'border-white/10 bg-black/40 text-slate-300'
                                        }`}
                                >
                                    <div className="font-mono text-xs font-black">10 TEAMS</div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                        You + 9 AI Bots
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTeamCount(3)}
                                    className={`rounded-sm border p-2.5 text-left transition ${teamCount === 3
                                            ? 'border-amber-400 bg-amber-500/15 text-white'
                                            : 'border-white/10 bg-black/40 text-slate-300'
                                        }`}
                                >
                                    <div className="font-mono text-xs font-black">3 TEAMS</div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                        Fast 3-Way Duel
                                    </div>
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <div className="text-[10px] font-black tracking-widest text-cyan-300 uppercase">
                                Hammer Clock
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                {([5, 8, 10] as const).map((sec) => (
                                    <button
                                        key={sec}
                                        type="button"
                                        onClick={() => setTimerSec(sec)}
                                        className={`rounded-sm border py-2.5 text-center font-mono text-xs font-black transition ${timerSec === sec
                                                ? 'border-cyan-400 bg-cyan-500/20 text-white'
                                                : 'border-white/10 bg-black/40 text-slate-400'
                                            }`}
                                    >
                                        {sec} SEC
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* FRANCHISE SELECTION GRID */}
                    <div className="space-y-1.5">
                        <div className="text-[10px] font-black tracking-widest text-slate-300 uppercase">
                            Select Your Franchise Table
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                            {TEAMS.map((t) => (
                                <button
                                    key={t}
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setMyTeam(t);
                                    }}
                                    style={{ borderTop: `3px solid ${TEAM_COLORS[t]}` }}
                                    className={`rounded-sm border p-2.5 text-left transition ${myTeam === t
                                            ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/60'
                                            : 'border-white/10 bg-black/45 opacity-75 hover:opacity-100'
                                        }`}
                                >
                                    <span
                                        className="rounded-sm px-2 py-0.5 font-mono text-xs font-black text-white"
                                        style={{ backgroundColor: TEAM_COLORS[t] }}
                                    >
                                        {t}
                                    </span>
                                    <div className="mt-1.5 truncate text-[10px] font-bold text-slate-300">
                                        {TEAM_NAMES[t]}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={startOfflineAuction}
                        className="paddle-btn flex w-full items-center justify-center gap-2 py-3.5 text-sm"
                    >
                        <Gavel className="h-4 w-4" />
                        ENTER BROADCAST FLOOR (
                        {Object.keys(playersMap).length || OFFLINE_FALLBACK_POOL.length} PLAYERS)
                    </button>
                </div>
            </div>
        );
    }

    // ==================== LIVE BROADCAST STAGE ====================
    const currentBase = currentPlayer ? resolveBasePriceCr(currentPlayer) : 0.5;
    const currentSetNum = currentPlayer ? resolveSetNumber(currentPlayer) : 1;
    const remainingInCurrentSet = currentPlayer
        ? pool.slice(index + 1).filter((p) => resolveSetNumber(p) === currentSetNum).length
        : 0;

    const nextBid = bidder
        ? Number((curBid + nextBidIncrement(curBid)).toFixed(2))
        : currentBase;
    const jumpOneBid = Number((Math.max(curBid, nextBid) + 1).toFixed(2));
    const jumpTwoBid = Number((Math.max(curBid, nextBid) + 2).toFixed(2));
    const isUrgent = timeLeft <= 2.0 && !paused && !banner;
    const clockPct = Math.max(0, Math.min(100, (timeLeft / timerSec) * 100));
    const activeLeadColor = bidder ? TEAM_COLORS[bidder] : '#f0b43a';
    const isCurrentOs =
        Boolean(currentPlayer?.is_overseas) ||
        (currentPlayer?.country || '').toLowerCase() !== 'india';

    const squadFull = myAudit.total >= 25;
    const osFull = isCurrentOs && myAudit.os >= 8;
    const bidBlocked =
        paused || bidder === myTeam || squadFull || osFull || purses[myTeam] < nextBid;

    const bidCtaLabel =
        bidder === myTeam
            ? 'LEADING BID — STANDING BY'
            : squadFull
                ? 'SQUAD FULL (25/25)'
                : osFull
                    ? 'OVERSEAS FULL (8/8)'
                    : purses[myTeam] < nextBid
                        ? 'INSUFFICIENT PURSE'
                        : `RAISE PADDLE · ${formatCr(nextBid)}`;

    const inspectedRoster = inspectTeam
        ? sold
            .filter((s) => s.team === inspectTeam)
            .map((s) => ({
                ...s,
                player: pool.find((p) => String(p.id) === String(s.pid)),
            }))
        : [];

    return (
        <div className="mx-auto max-w-6xl space-y-3 px-2 py-3 pb-14 sm:px-4">
            {/* TOP BROADCAST TICKER BAR */}
            <div className="hud-panel flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handleExit}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        EXIT
                    </button>
                    <span className="inline-flex items-center gap-1.5 rounded-sm bg-rose-600/20 px-2 py-1 font-mono text-[10px] font-black text-rose-400 ring-1 ring-rose-500/40">
                        <span className="live-dot h-1.5 w-1.5 rounded-full bg-rose-500" />
                        {paused ? 'PAUSED' : 'ON AIR'}
                    </span>
                    <span className="hidden font-mono text-[11px] font-bold text-slate-300 sm:inline">
                        {currentPlayer
                            ? `${currentPlayer.set_name || `SET ${currentSetNum}`} (${remainingInCurrentSet} LEFT)`
                            : 'COMPLETED'}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <span className="rounded-sm bg-black/50 px-2.5 py-1 font-mono tabular-nums text-[11px] font-black text-amber-300">
                        LOT {Math.min(index + 1, pool.length)} / {pool.length}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setPaused((p) => !p);
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px]"
                    >
                        {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                        {paused ? 'RESUME' : 'PAUSE'}
                    </button>
                    <button
                        type="button"
                        onClick={startOfflineAuction}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px]"
                    >
                        <RotateCcw className="h-3 w-3" />
                        RESET
                    </button>
                </div>
            </div>

            {/* MAIN BROADCAST FLOOR (PLAYER PLATE + BIDDING PODIUM) */}
            {!currentPlayer ? (
                <div className="hud-panel-gold hud-chamfer space-y-3 p-8 text-center">
                    <Trophy className="mx-auto h-10 w-10 text-amber-400" />
                    <div className="font-broadcast text-5xl leading-none font-bold text-white">
                        AUCTION CONCLUDED
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                        {TEAM_NAMES[myTeam]} acquired{' '}
                        <b className="text-white">{myAudit.total} players</b> with{' '}
                        <b className="text-emerald-400">{formatCr(purses[myTeam])}</b> remaining.
                        Click any franchise below to audit final squads.
                    </p>
                    <button
                        type="button"
                        onClick={startOfflineAuction}
                        className="paddle-btn px-8 py-3 text-xs"
                    >
                        START NEW AUCTION
                    </button>
                </div>
            ) : banner ? (
                <div
                    className="hud-panel-gold hud-chamfer stamp-slam flex flex-col items-center justify-center gap-2 p-10 text-center"
                    style={{
                        borderColor:
                            banner.kind === 'sold' && banner.team
                                ? TEAM_COLORS[banner.team]
                                : '#e11d48',
                    }}
                >
                    <div
                        className="rounded-sm px-4 py-1 font-mono text-xs font-black tracking-[0.25em] text-white uppercase"
                        style={{
                            backgroundColor:
                                banner.kind === 'sold' && banner.team
                                    ? TEAM_COLORS[banner.team]
                                    : '#e11d48',
                        }}
                    >
                        {banner.kind === 'sold' ? 'HAMMER DOWN — SOLD' : 'PASSED — UNSOLD'}
                    </div>
                    <div className="font-broadcast text-5xl leading-none font-bold text-white sm:text-6xl">
                        {banner.player}
                    </div>
                    {banner.kind === 'sold' && banner.team && (
                        <div className="font-mono tabular-nums text-lg font-black text-amber-300">
                            ACQUIRED BY {TEAM_NAMES[banner.team].toUpperCase()} ·{' '}
                            {formatCr(banner.price || 0)}
                        </div>
                    )}
                    {banner.setCompleted && banner.nextSetLabel && (
                        <div className="mt-1 rounded-sm border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 font-mono text-[11px] font-black text-cyan-200 uppercase">
                            SET COMPLETED · MOVING TO {banner.nextSetLabel}
                        </div>
                    )}
                </div>
            ) : (
                <div
                    className={`hud-panel-gold hud-chamfer overflow-hidden transition-colors duration-200 ${bidTape.length >= 4 ? 'war-pulse' : ''
                        }`}
                    style={{ borderColor: activeLeadColor }}
                >
                    {/* DYNAMIC FRANCHISE ACCENT TOP RAIL */}
                    <div
                        className="h-1 w-full transition-colors duration-200"
                        style={{ backgroundColor: activeLeadColor }}
                    />

                    <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12">
                        {/* LEFT: TV LOWER-THIRD PLAYER PLATE (6 COLS) */}
                        <div className="flex flex-col justify-between space-y-4 lg:col-span-6">
                            <div>
                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-black">
                                    <span className="rounded-sm bg-amber-400/20 px-2 py-0.5 text-amber-300">
                                        SET {currentSetNum} · {remainingInCurrentSet} LEFT
                                    </span>
                                    <span className="rounded-sm bg-white/10 px-2 py-0.5 text-slate-200 uppercase">
                                        {currentPlayer.role}
                                    </span>
                                    <span
                                        className={`rounded-sm px-2 py-0.5 ${isCurrentOs
                                                ? 'bg-sky-500/20 text-sky-300'
                                                : 'bg-emerald-500/15 text-emerald-300'
                                            }`}
                                    >
                                        {isCurrentOs ? `OVERSEAS · ${currentPlayer.country}` : 'INDIA'}
                                    </span>
                                </div>

                                <h3 className="font-broadcast mt-2 text-5xl leading-[0.95] font-bold text-white sm:text-6xl">
                                    {currentPlayer.name}
                                </h3>

                                <div className="mt-3 grid grid-cols-3 gap-2">
                                    <div className="hud-tile px-3 py-2">
                                        <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                            BASE PRICE
                                        </div>
                                        <div className="font-mono tabular-nums text-sm font-black text-white">
                                            {formatCr(currentBase)}
                                        </div>
                                    </div>
                                    <div className="hud-tile px-3 py-2">
                                        <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                            SCOUT OVR
                                        </div>
                                        <div className="font-mono tabular-nums text-sm font-black text-amber-300">
                                            {currentPlayer.rating ?? 82} / 99
                                        </div>
                                    </div>
                                    <div className="hud-tile px-3 py-2">
                                        <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                            PREV FRANCHISE
                                        </div>
                                        <div className="font-mono text-sm font-black text-cyan-300">
                                            {currentPlayer.team26 || currentPlayer.prev_team || 'POOL'}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* LIVE BID TAPE FEED */}
                            <div className="rounded-sm border border-white/10 bg-black/45 p-3">
                                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-black text-slate-400">
                                    <span className="inline-flex items-center gap-1">
                                        <TrendingUp className="h-3 w-3 text-cyan-400" />
                                        LIVE BIDDING TAPE
                                    </span>
                                    <span>{bidTape.length} BIDS ON LOT</span>
                                </div>
                                {bidTape.length === 0 ? (
                                    <div className="font-mono text-[11px] text-slate-500">
                                        Awaiting opening paddle at {formatCr(currentBase)}...
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        {bidTape.slice(0, 4).map((b, i) => (
                                            <div
                                                key={`${b.team}-${b.amount}-${i}`}
                                                className={`flex items-center justify-between font-mono text-[11px] ${i === 0 ? 'font-black text-white' : 'text-slate-400'
                                                    }`}
                                            >
                                                <span className="flex items-center gap-1.5 truncate">
                                                    <span
                                                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                                                        style={{
                                                            backgroundColor: TEAM_COLORS[b.team],
                                                        }}
                                                    />
                                                    <span className="truncate">{b.note}</span>
                                                </span>
                                                <span className="tabular-nums text-emerald-400">
                                                    {formatCr(b.amount)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* RIGHT: LIVE BIDDING PODIUM & PADDLE CONTROLS (6 COLS) */}
                        <div className="flex flex-col justify-between space-y-4 rounded-sm border border-white/10 bg-black/40 p-4 lg:col-span-6">
                            {/* CURRENT BID + LED TIMER */}
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <div className="font-mono text-[10px] font-black tracking-widest text-[var(--text-muted)] uppercase">
                                        {bidder ? 'CURRENT HIGHEST BID' : 'OPENING BASE BID'}
                                    </div>
                                    <div className="font-broadcast tabular-nums text-6xl leading-none font-bold text-emerald-400">
                                        {formatCr(curBid)}
                                    </div>
                                    <div className="mt-1.5 flex items-center gap-2">
                                        {bidder ? (
                                            <>
                                                <span
                                                    className="rounded-sm px-2.5 py-0.5 font-mono text-xs font-black text-white"
                                                    style={{ backgroundColor: TEAM_COLORS[bidder] }}
                                                >
                                                    {bidder}
                                                </span>
                                                <span className="text-xs font-bold text-slate-200">
                                                    {bidder === myTeam
                                                        ? 'YOU HOLD THE PADDLE'
                                                        : `${TEAM_NAMES[bidder]} LEADING`}
                                                </span>
                                            </>
                                        ) : (
                                            <span className="font-mono text-xs font-bold text-amber-300">
                                                NO PADDLE RAISED YET
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* LED COUNTDOWN BOX */}
                                <div
                                    className={`min-w-[92px] rounded-sm border px-3 py-2 text-center ${isUrgent
                                            ? 'timer-urgent'
                                            : 'border-amber-400/60 bg-slate-950/90 text-amber-300'
                                        }`}
                                >
                                    <div className="font-mono text-[9px] font-black tracking-widest opacity-80">
                                        HAMMER
                                    </div>
                                    <div className="font-broadcast tabular-nums text-4xl leading-none font-bold">
                                        {timeLeft.toFixed(1)}s
                                    </div>
                                </div>
                            </div>

                            {/* TIMER PROGRESS BAR */}
                            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
                                <div
                                    className={`h-full transition-all duration-100 ${isUrgent
                                            ? 'bg-rose-500'
                                            : 'bg-gradient-to-r from-amber-400 to-cyan-400'
                                        }`}
                                    style={{ width: `${clockPct}%` }}
                                />
                            </div>

                            {/* USER FRANCHISE TELEMETRY */}
                            <div className="flex items-center justify-between rounded-sm border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[11px]">
                                <span className="flex items-center gap-1.5 font-bold text-white">
                                    <span
                                        className="rounded-sm px-1.5 py-0.5 text-[10px] font-black text-white"
                                        style={{ backgroundColor: TEAM_COLORS[myTeam] }}
                                    >
                                        {myTeam}
                                    </span>
                                    SQ {myAudit.total}/25 · OS {myAudit.os}/8
                                </span>
                                <span className="tabular-nums font-black text-emerald-400">
                                    {formatCr(purses[myTeam])}
                                </span>
                            </div>

                            {/* PRIMARY BID PADDLE + QUICK JUMP + SKIP */}
                            <div className="space-y-2">
                                <button
                                    type="button"
                                    disabled={bidBlocked}
                                    onClick={() => placeUserBid()}
                                    className="paddle-btn flex w-full items-center justify-center gap-2 py-4 text-base"
                                >
                                    <Gavel className="h-5 w-5" />
                                    {bidCtaLabel}
                                </button>

                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        disabled={bidBlocked || purses[myTeam] < jumpOneBid}
                                        onClick={() => placeUserBid(jumpOneBid)}
                                        className="hud-btn-secondary py-2 font-mono text-[11px]"
                                    >
                                        JUMP {formatCr(jumpOneBid)}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={bidBlocked || purses[myTeam] < jumpTwoBid}
                                        onClick={() => placeUserBid(jumpTwoBid)}
                                        className="hud-btn-secondary py-2 font-mono text-[11px]"
                                    >
                                        JUMP {formatCr(jumpTwoBid)}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleInstantSkip}
                                        className="hud-btn-secondary inline-flex items-center justify-center gap-1 py-2 font-mono text-[11px] text-amber-300"
                                    >
                                        <FastForward className="h-3.5 w-3.5" />
                                        FINISH LOT
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* OWNERS' TABLE STRIP (CLICK ANY FRANCHISE TO INSPECT LIVE SQUAD) */}
            <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-widest text-slate-300 uppercase">
                        <Radio className="h-3.5 w-3.5 text-cyan-400" />
                        OWNERS&apos; TABLE TELEMETRY — TAP ANY FRANCHISE TO AUDIT SQUAD
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                        {sold.length} PLAYERS SOLD
                    </span>
                </div>

                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {activeTeams.map((t) => {
                        const roster = sold
                            .filter((s) => s.team === t)
                            .map((s) => pool.find((p) => String(p.id) === String(s.pid)))
                            .filter((p): p is Player => Boolean(p));
                        const audit = auditSquad(roster);
                        const isLeading = bidder === t;
                        const isSelected = inspectTeam === t;

                        return (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setInspectTeam((cur) => (cur === t ? null : t))}
                                style={{
                                    borderTop: `3px solid ${TEAM_COLORS[t]}`,
                                    boxShadow: isLeading
                                        ? `0 0 18px -4px ${TEAM_COLORS[t]}`
                                        : undefined,
                                }}
                                className={`hud-panel min-w-[122px] shrink-0 p-2.5 text-left transition ${isSelected
                                        ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                                        : isLeading
                                            ? 'border-amber-400'
                                            : 'hover:border-white/25'
                                    }`}
                            >
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1 font-mono text-xs font-black text-white">
                                        {t !== myTeam ? (
                                            <Bot className="h-3 w-3 text-cyan-400" />
                                        ) : (
                                            <Shield className="h-3 w-3 text-amber-400" />
                                        )}
                                        {t}
                                    </span>
                                    {isLeading && (
                                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                                    )}
                                </div>
                                <div className="mt-1 font-mono tabular-nums text-xs font-black text-emerald-400">
                                    {formatCr(purses[t])}
                                </div>
                                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                    SQ {audit.total}/25 · OS {audit.os}/8
                                </div>
                                <div className="mt-1 flex gap-1 font-mono text-[9px] text-slate-400">
                                    <span>{audit.bat + audit.wk}B</span>
                                    <span>·</span>
                                    <span>{audit.ar}A</span>
                                    <span>·</span>
                                    <span>{audit.pace + audit.spin}W</span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* LIVE FRANCHISE SQUAD INSPECTOR DRAWER */}
            {inspectTeam && (
                <div className="hud-panel-gold hud-chamfer p-4">
                    <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                        <div className="flex items-center gap-2">
                            <span
                                className="rounded-sm px-2.5 py-0.5 font-mono text-xs font-black text-white"
                                style={{ backgroundColor: TEAM_COLORS[inspectTeam] }}
                            >
                                {inspectTeam}
                            </span>
                            <span className="text-sm font-black text-white uppercase">
                                {TEAM_NAMES[inspectTeam]} — Live Squad Sheet
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setInspectTeam(null)}
                            className="rounded-sm border border-white/15 bg-black/50 p-1 text-slate-300 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    {inspectedRoster.length === 0 ? (
                        <div className="flex items-center gap-2 font-mono text-xs text-slate-400">
                            <Users className="h-4 w-4" />
                            No players signed by {inspectTeam} yet. Purse:{' '}
                            {formatCr(purses[inspectTeam])}.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                            {inspectedRoster.map((item) => (
                                <div
                                    key={`${item.team}-${item.pid}`}
                                    className="flex items-center justify-between rounded-sm border border-white/10 bg-black/45 px-3 py-2 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="truncate font-bold text-white">
                                            {item.player?.name || `Player #${item.pid}`}
                                        </div>
                                        <div className="font-mono text-[10px] text-[var(--text-muted)]">
                                            {item.player?.role || 'Player'} ·{' '}
                                            {item.player?.country || 'India'}
                                        </div>
                                    </div>
                                    <span className="ml-2 shrink-0 font-mono tabular-nums font-black text-emerald-400">
                                        {formatCr(item.price)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}