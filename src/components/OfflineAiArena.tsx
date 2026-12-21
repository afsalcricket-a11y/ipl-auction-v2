import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    Clock,
    FastForward,
    Gavel,
    Pause,
    Plane,
    Play,
    RotateCcw,
    SkipForward,
    Trophy,
    Users,
    WifiOff,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { auditSquad, evaluateFranchiseBid } from '../lib/aiBrain';
import {
    normalizePlayerName,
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
import { getCountryCode, PlayerPhoto, TeamShield } from './PlayerPhoto';
import { FranchiseOverviewModal, type FranchiseOverviewData } from './FranchiseViews';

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
        // fallback
    }
    return Math.floor(Math.random() * max);
}

function deduplicatePlayers(list: Player[]): Player[] {
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const out: Player[] = [];

    for (const p of list) {
        const key = String(p.id);
        const nKey = normalizePlayerName(p.name);
        if (!key || seenIds.has(key) || (nKey && seenNames.has(nKey))) continue;
        seenIds.add(key);
        if (nKey) seenNames.add(nKey);
        out.push(p);
    }
    return out;
}

function buildShuffledSetPool(source: Player[]): Player[] {
    const bySet = new Map<number, Player[]>();
    for (const p of deduplicatePlayers(source)) {
        const setNum = resolveSetNumber(p);
        const list = bySet.get(setNum) ?? [];
        const base = resolveBasePriceCr(p);
        list.push({ ...p, base, base_price: base, set_no: setNum, set_order: setNum });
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

function splitName(fullName: string): { first: string; last: string } {
    const parts = (fullName || 'Player').trim().split(/\s+/);
    if (parts.length <= 1) return { first: '', last: parts[0] || '' };
    return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

function computeRatings(player: Player): { ovr: number; bat: number; bowl: number } {
    const raw = player as Player & Record<string, any>;
    const ovr = Number(player.rating ?? 82);
    const r = (player.role || '').toUpperCase();
    const isAr = r === 'AR' || r.includes('ALL');
    const isBowl = r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN');
    const bat =
        Number(raw.bat_ovr ?? raw.bat_rating) ||
        (isAr ? ovr : isBowl ? Math.max(28, ovr - 40) : Math.min(99, ovr + 1));
    const bowl =
        Number(raw.bowl_ovr ?? raw.bowl_rating) ||
        (isBowl ? Math.min(99, ovr + 1) : isAr ? Math.max(50, ovr - 5) : Math.max(22, ovr - 48));
    return { ovr, bat, bowl };
}

export function OfflineAiArena({ onExit }: { onExit: () => void }) {
    const playersMap = useAuctionStore((s) => s.playersMap);

    const [myTeam, setMyTeam] = useState<TeamCode>('CSK');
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
        player: Player;
        team?: TeamCode;
        price?: number;
        setCompleted?: boolean;
        nextSetLabel?: string;
        isSetSkip?: boolean;
    } | null>(null);
    const [franchiseModal, setFranchiseModal] = useState<{
        open: boolean;
        team: TeamCode | null;
        mode: 'overview' | 'squad';
    }>({ open: false, team: null, mode: 'overview' });

    const finalizingLotRef = useRef(false);
    const nextLotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearNextLotTimer = useCallback(() => {
        if (nextLotTimerRef.current) {
            clearTimeout(nextLotTimerRef.current);
            nextLotTimerRef.current = null;
        }
    }, []);

    useEffect(() => () => clearNextLotTimer(), [clearNextLotTimer]);

    const uniqueCatalog = useMemo(() => {
        const loaded = deduplicatePlayers(Object.values(playersMap));
        return loaded.length ? loaded : OFFLINE_FALLBACK_POOL;
    }, [playersMap]);

    const startOfflineAuction = () => {
        clearNextLotTimer();
        finalizingLotRef.current = false;
        audio.click();

        const others = TEAMS.filter((t) => t !== myTeam);
        const chosenTeams: TeamCode[] =
            teamCount === 10 ? [...TEAMS] : [myTeam, others[0], others[1]];
        setActiveTeams(chosenTeams);

        const shuffledPool = buildShuffledSetPool(uniqueCatalog);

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
        setFranchiseModal({ open: false, team: null, mode: 'overview' });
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
                    player: playerObj,
                    team: winningTeam,
                    price: finalBid,
                    setCompleted,
                    nextSetLabel,
                });
            } else {
                audio.unsold();
                setBanner({
                    kind: 'unsold',
                    player: playerObj,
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

    useEffect(() => {
        if (!started || paused || !currentPlayer || banner) return;
        const timer = setInterval(() => {
            setTimeLeft((prev) => Math.max(0, Number((prev - 0.1).toFixed(1))));
        }, 100);
        return () => clearInterval(timer);
    }, [started, paused, currentPlayer, banner]);

    useEffect(() => {
        if (!started || paused || !currentPlayer || banner) return;
        if (timeLeft <= 0 && !finalizingLotRef.current) {
            finalizeCurrentLot(bidder, curBid, currentPlayer, index);
        }
    }, [started, paused, currentPlayer, banner, timeLeft, bidder, curBid, index, finalizeCurrentLot]);

    useEffect(() => {
        if (!started || paused || !currentPlayer || banner || finalizingLotRef.current) return;

        const delay = bidder === null ? 210 + Math.random() * 140 : 270 + Math.random() * 180;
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
                ...prev.slice(0, 9),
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

    const franchiseOverviewList = useMemo<FranchiseOverviewData[]>(() => {
        return activeTeams.map((team) => ({
            team,
            purse: purses[team],
            isAi: team !== myTeam,
            squad: sold
                .filter((s) => s.team === team)
                .map((s) => ({
                    pid: s.pid,
                    price: s.price,
                    player: pool.find((p) => String(p.id) === String(s.pid)),
                })),
        }));
    }, [activeTeams, purses, sold, pool, myTeam]);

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
            { team: myTeam, amount: nb, note: `${myTeam} bid ${nb.toFixed(2)} Cr` },
            ...prev.slice(0, 9),
        ]);
        setTimeLeft(timerSec);
    };

    const handleInstantSkip = () => {
        if (!currentPlayer || banner || finalizingLotRef.current) return;
        audio.click();
        finalizeCurrentLot(bidder, curBid, currentPlayer, index);
    };

    const handleSkipSet = () => {
        if (!currentPlayer || banner || finalizingLotRef.current) return;
        clearNextLotTimer();
        finalizingLotRef.current = true;
        audio.click();

        const curSetNum = resolveSetNumber(currentPlayer);
        let nextIdx = index + 1;
        while (nextIdx < pool.length && resolveSetNumber(pool[nextIdx]) === curSetNum) {
            nextIdx++;
        }

        const nextSetPlayer = pool[nextIdx] ?? null;
        const nextSetNum = nextSetPlayer ? resolveSetNumber(nextSetPlayer) : null;

        setBanner({
            kind: 'unsold',
            player: { ...currentPlayer, name: `SET ${curSetNum} SKIPPED` },
            setCompleted: true,
            nextSetLabel: nextSetPlayer
                ? nextSetPlayer.set_name || `Set ${nextSetNum}`
                : 'AUCTION COMPLETE',
            isSetSkip: true,
        });

        nextLotTimerRef.current = setTimeout(() => {
            nextLotTimerRef.current = null;
            setBanner(null);
            setBidTape([]);
            setIndex(nextIdx);
            if (nextSetPlayer) {
                setCurBid(resolveBasePriceCr(nextSetPlayer));
                setBidder(null);
                setTimeLeft(timerSec);
            }
            finalizingLotRef.current = false;
        }, 950);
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
                <div className="ipl-panel-accent space-y-4 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 pb-3">
                        <button
                            type="button"
                            onClick={handleExit}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            HOME
                        </button>
                        <span className="ipl-skew-both inline-flex items-center gap-1.5 bg-[#00b8ff] px-3 py-0.5 font-mono text-[10px] font-black text-[#041024]">
                            <WifiOff className="h-3 w-3" />
                            OFFLINE BROADCAST ARENA
                        </span>
                    </div>

                    <div>
                        <h2 className="font-broadcast text-4xl leading-none font-bold italic text-white">
                            IPL <span className="text-[#f5c542]">OFFLINE VS AI</span> AUCTION
                        </h2>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                            Autonomous franchise AI bidding with player headshots, set-by-set
                            unpredictable random draws, and zero latency.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <div className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                                Table Configuration
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setTeamCount(10)}
                                    className={`rounded-sm border p-2.5 text-left transition ${teamCount === 10
                                            ? 'border-[#00b8ff] bg-[#0e4d94]/70 text-white'
                                            : 'border-[#3898ff]/25 bg-[#061533] text-slate-300'
                                        }`}
                                >
                                    <div className="font-mono text-xs font-black">10 TEAMS</div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                        You + 9 AI Franchises
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTeamCount(3)}
                                    className={`rounded-sm border p-2.5 text-left transition ${teamCount === 3
                                            ? 'border-[#00b8ff] bg-[#0e4d94]/70 text-white'
                                            : 'border-[#3898ff]/25 bg-[#061533] text-slate-300'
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
                            <div className="font-mono text-[10px] font-black tracking-widest text-[#00b8ff] uppercase">
                                Hammer Clock
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                {([5, 8, 10] as const).map((sec) => (
                                    <button
                                        key={sec}
                                        type="button"
                                        onClick={() => setTimerSec(sec)}
                                        className={`rounded-sm border py-2.5 text-center font-mono text-xs font-black transition ${timerSec === sec
                                                ? 'border-[#00b8ff] bg-[#0e4d94]/70 text-white'
                                                : 'border-[#3898ff]/25 bg-[#061533] text-slate-400'
                                            }`}
                                    >
                                        {sec} SEC
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="font-mono text-[10px] font-black tracking-widest text-slate-200 uppercase">
                            Select Your Franchise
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
                                    className={`flex items-center gap-2 rounded-sm border p-2.5 text-left transition ${myTeam === t
                                            ? 'border-[#f5c542] bg-[#0e4d94]/80 ring-1 ring-[#f5c542]/60'
                                            : 'border-[#3898ff]/25 bg-[#061533] opacity-80 hover:opacity-100'
                                        }`}
                                >
                                    <TeamShield team={t} size="sm" />
                                    <div className="min-w-0">
                                        <div className="font-mono text-xs font-black text-white">
                                            {t}
                                        </div>
                                        <div className="truncate text-[9px] text-slate-300">
                                            {TEAM_NAMES[t]}
                                        </div>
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
                        ENTER BROADCAST FLOOR ({uniqueCatalog.length} PLAYERS)
                    </button>
                </div>
            </div>
        );
    }

    // ==================== LIVE BROADCAST STAGE ====================
    const currentBase = currentPlayer ? resolveBasePriceCr(currentPlayer) : 0.5;
    const currentSetNum = currentPlayer ? resolveSetNumber(currentPlayer) : 1;
    const totalSets = Math.max(1, ...pool.map((p) => resolveSetNumber(p)));
    const remainingTotal = Math.max(0, pool.length - index);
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
    const isCurrentOs = Boolean(
        currentPlayer &&
        (Boolean(currentPlayer.is_overseas) ||
            (currentPlayer.country || '').toLowerCase() !== 'india')
    );

    const squadFull = myAudit.total >= 25;
    const osFull = isCurrentOs && myAudit.os >= 8;
    const bidBlocked =
        paused || bidder === myTeam || squadFull || osFull || purses[myTeam] < nextBid;

    const bidCtaLabel =
        bidder === myTeam
            ? 'LEADING BID'
            : squadFull
                ? 'SQUAD FULL (25)'
                : osFull
                    ? 'OVERSEAS FULL (8)'
                    : purses[myTeam] < nextBid
                        ? 'LOW PURSE'
                        : `BID ${formatCr(nextBid)}`;

    const nameParts = splitName(currentPlayer?.name || '');
    const ratings = currentPlayer ? computeRatings(currentPlayer) : { ovr: 82, bat: 82, bowl: 45 };

    return (
        <div className="mx-auto max-w-6xl space-y-2.5 px-2 py-3 pb-24 sm:px-4">
            {/* TOP MASTHEAD */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="font-broadcast text-3xl leading-none font-bold italic text-white">
                        IPL
                    </span>
                    <span className="ipl-skew-both bg-[#00b8ff] px-2.5 py-0.5 font-mono text-[10px] font-black text-[#041024]">
                        AUCTION
                    </span>
                    <button
                        type="button"
                        onClick={handleExit}
                        className="hud-btn-secondary ml-1 inline-flex items-center gap-1 px-2.5 py-1 text-[10px]"
                    >
                        <ArrowLeft className="h-3 w-3" />
                        HOME
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() =>
                        setFranchiseModal({ open: true, team: myTeam, mode: 'overview' })
                    }
                    className="ipl-skew-left flex items-center gap-2.5 border border-[#00b8ff]/55 bg-[#081d45]/95 pr-3 pl-4 py-1 text-left transition hover:border-[#f5c542]"
                >
                    <TeamShield team={myTeam} size="sm" />
                    <div>
                        <div className="font-mono text-[9px] font-bold text-[#f5c542] uppercase">
                            Your Franchise
                        </div>
                        <div className="text-xs leading-tight font-extrabold text-white">
                            {TEAM_NAMES[myTeam]}
                        </div>
                    </div>
                    <span className="ml-1 h-6 w-1.5 bg-[#f5c542]" />
                </button>
            </div>

            {/* SUB-HEADER TELEMETRY STRIP */}
            <div className="ipl-panel flex flex-wrap items-center justify-between gap-2 overflow-hidden pr-3 text-[11px]">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="ipl-skew-right bg-[#00b8ff] px-3.5 py-1.5 font-mono text-[11px] font-black tracking-wider text-[#041024] uppercase">
                        ROUND 1 — {(currentPlayer?.set_name || `SET ${currentSetNum}`).toUpperCase()}
                    </span>
                    <span className="font-mono font-bold text-slate-200">
                        Set {currentSetNum} of {totalSets}
                    </span>
                    <span className="hidden text-white/25 sm:inline">|</span>
                    <span className="font-mono tabular-nums font-bold text-slate-200">
                        Lot {Math.min(index + 1, pool.length)} of {pool.length}
                    </span>
                    <span className="hidden text-white/25 sm:inline">|</span>
                    <span className="hidden font-mono tabular-nums text-slate-300 md:inline">
                        {remainingTotal} Remaining ({remainingInCurrentSet} in set)
                    </span>
                </div>
                <span className="font-mono text-[11px] font-black tracking-widest text-[#f5c542] uppercase">
                    {paused ? 'PAUSED' : currentPlayer ? 'ON THE BLOCK' : 'COMPLETE'}
                </span>
            </div>

            {/* MAIN TWO-COLUMN FLOOR */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* LEFT STAGE (8 COLS) */}
                <div className="space-y-3 lg:col-span-8">
                    {!currentPlayer ? (
                        <div className="ipl-panel-accent space-y-4 p-8 text-center">
                            <Trophy className="mx-auto h-12 w-12 text-[#f5c542]" />
                            <div className="font-broadcast text-5xl leading-none font-bold text-white">
                                AUCTION CONCLUDED
                            </div>
                            <p className="text-xs text-[var(--text-muted)]">
                                {TEAM_NAMES[myTeam]} acquired{' '}
                                <b className="text-white">{myAudit.total} players</b> with{' '}
                                <b className="text-[#f5c542]">{formatCr(purses[myTeam])}</b>{' '}
                                remaining.
                            </p>
                            <div className="flex flex-wrap justify-center gap-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setFranchiseModal({
                                            open: true,
                                            team: myTeam,
                                            mode: 'overview',
                                        })
                                    }
                                    className="paddle-btn px-6 py-3 text-xs"
                                >
                                    FRANCHISE OVERVIEW
                                </button>
                                <button
                                    type="button"
                                    onClick={startOfflineAuction}
                                    className="hud-btn-secondary px-6 py-3 text-xs"
                                >
                                    NEW AUCTION
                                </button>
                            </div>
                        </div>
                    ) : banner ? (
                        <div
                            className="ipl-panel-accent stamp-slam flex min-h-[260px] flex-col items-center justify-center gap-3 p-6 text-center"
                            style={{
                                borderColor: banner.isSetSkip
                                    ? '#f5c542'
                                    : banner.kind === 'sold' && banner.team
                                        ? TEAM_COLORS[banner.team]
                                        : '#ef4444',
                            }}
                        >
                            {banner.isSetSkip ? (
                                <div className="flex h-20 w-20 items-center justify-center rounded-sm border border-[#f5c542]/50 bg-[#061533] text-[#f5c542]">
                                    <SkipForward className="h-10 w-10" />
                                </div>
                            ) : (
                                <PlayerPhoto
                                    player={banner.player}
                                    teamAccent={banner.team ? TEAM_COLORS[banner.team] : '#ef4444'}
                                    className="h-28 w-28"
                                />
                            )}
                            <div
                                className={`ipl-skew-both px-5 py-1 font-mono text-xs font-black tracking-[0.2em] ${banner.isSetSkip
                                        ? 'bg-[#f5c542] text-[#041024]'
                                        : banner.kind === 'sold'
                                            ? 'bg-emerald-500 text-[#041024]'
                                            : 'bg-rose-600 text-white'
                                    }`}
                            >
                                {banner.isSetSkip
                                    ? 'SET SKIPPED'
                                    : banner.kind === 'sold'
                                        ? 'HAMMER DOWN — SOLD'
                                        : 'PASSED — UNSOLD'}
                            </div>
                            <div className="font-broadcast text-5xl leading-none font-bold text-white">
                                {banner.player.name}
                            </div>
                            {banner.kind === 'sold' && banner.team && (
                                <div className="flex items-center gap-2 font-mono text-base font-black text-[#f5c542]">
                                    <TeamShield team={banner.team} size="sm" />
                                    <span>
                                        {TEAM_NAMES[banner.team].toUpperCase()} ·{' '}
                                        {formatCr(banner.price || 0)}
                                    </span>
                                </div>
                            )}
                            {banner.setCompleted && banner.nextSetLabel && (
                                <div className="rounded-sm bg-[#00b8ff]/20 px-3 py-1 font-mono text-[11px] font-black text-[#00b8ff] uppercase">
                                    MOVING TO {banner.nextSetLabel}
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* 1. PLAYER SPOTLIGHT CARD */}
                            <div
                                className={`ipl-panel-accent p-3.5 sm:p-4 ${bidTape.length >= 5 ? 'war-pulse' : ''
                                    }`}
                            >
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-stretch">
                                    <PlayerPhoto
                                        player={currentPlayer}
                                        teamAccent={bidder ? TEAM_COLORS[bidder] : undefined}
                                        className="mx-auto h-44 w-44 sm:mx-0 sm:h-48 sm:w-44"
                                    />

                                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                                        <div>
                                            {nameParts.first && (
                                                <div className="text-lg leading-tight font-semibold italic text-slate-200">
                                                    {nameParts.first}
                                                </div>
                                            )}
                                            <h3 className="font-broadcast text-5xl leading-[0.9] font-bold italic text-white sm:text-6xl">
                                                {nameParts.last}
                                            </h3>
                                            <div className="mt-1.5 h-0.5 w-24 bg-[#00b8ff]" />

                                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                                <span className="ipl-skew-right bg-[#f5c542] px-3 py-0.5 font-mono text-[11px] font-black tracking-wide text-[#041024] uppercase">
                                                    {currentPlayer.role}
                                                </span>
                                                {isCurrentOs && (
                                                    <Plane className="h-4 w-4 text-white" />
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-3 space-y-1.5 text-xs text-slate-200">
                                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                                                <span>
                                                    BASE:{' '}
                                                    <b className="tabular-nums text-white">
                                                        {formatCr(currentBase)}
                                                    </b>
                                                </span>
                                                <span>|</span>
                                                <span>
                                                    PREV:{' '}
                                                    <b className="text-[#00b8ff]">
                                                        {currentPlayer.team26 ||
                                                            currentPlayer.prev_team ||
                                                            'OPEN POOL'}
                                                    </b>
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2.5 pt-0.5 font-mono text-xs font-black tracking-wider text-white uppercase">
                                                <span className="rounded-sm border border-[#3898ff]/50 bg-[#082252] px-2 py-0.5 text-[10px] text-[#00b8ff]">
                                                    {getCountryCode(currentPlayer.country)}
                                                </span>
                                                <span>{currentPlayer.country}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* RATING (OVR) / BAT / BOWL BOX */}
                                    <div className="flex shrink-0 flex-row items-center justify-around rounded-sm border border-[#3898ff]/45 bg-[#051029]/90 px-4 py-3 text-center sm:w-36 sm:flex-col sm:justify-center">
                                        <div>
                                            <div className="font-mono text-[10px] font-black tracking-wider text-[#f5c542]">
                                                RATING (OVR)
                                            </div>
                                            <div className="font-broadcast tabular-nums text-6xl leading-none font-bold text-white">
                                                {ratings.ovr}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3 border-l border-white/10 pl-4 sm:mt-3 sm:w-full sm:border-t sm:border-l-0 sm:pt-2.5 sm:pl-0">
                                            <div>
                                                <div className="font-mono text-[8px] font-bold text-slate-400">
                                                    BAT (OVR)
                                                </div>
                                                <div className="font-broadcast tabular-nums text-3xl leading-none font-bold text-[#f5c542]">
                                                    {ratings.bat}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="font-mono text-[8px] font-bold text-slate-400">
                                                    BOWL (OVR)
                                                </div>
                                                <div className="font-broadcast tabular-nums text-3xl leading-none font-bold text-[#f5c542]">
                                                    {ratings.bowl}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* 2. CURRENT BID & CYAN TIMER BAR */}
                            <div className="ipl-panel-accent overflow-hidden">
                                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                                    <div className="flex items-center gap-4">
                                        {bidder ? (
                                            <TeamShield team={bidder} size="lg" />
                                        ) : (
                                            <span className="flex h-12 w-12 items-center justify-center rounded-sm border border-[#3898ff]/40 bg-[#061533] text-[#f5c542]">
                                                <Gavel className="h-6 w-6" />
                                            </span>
                                        )}

                                        <div>
                                            <div className="font-mono text-[10px] font-black tracking-widest text-[var(--text-muted)] uppercase">
                                                {bidder ? 'CURRENT BID' : 'OPENING BASE PRICE'}
                                            </div>
                                            <div className="font-broadcast tabular-nums text-5xl leading-none font-bold text-[#f5c542] sm:text-6xl">
                                                {curBid.toFixed(2)} Cr
                                            </div>
                                            <div className="font-mono text-xs font-bold text-slate-200">
                                                {bidder
                                                    ? `Leading: ${bidder}${bidder === myTeam ? ' (YOU)' : ''
                                                    }`
                                                    : 'Awaiting Opening Paddle'}
                                            </div>
                                        </div>
                                    </div>

                                    <div className={`text-right ${isUrgent ? 'timer-urgent' : ''}`}>
                                        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-widest text-[var(--text-muted)] uppercase">
                                            <Clock className="h-3.5 w-3.5 text-[#00b8ff]" />
                                            TIME LEFT
                                        </div>
                                        <div className="font-broadcast tabular-nums text-5xl leading-none font-bold text-[#00b8ff] sm:text-6xl">
                                            {timeLeft.toFixed(1)} s
                                        </div>
                                    </div>
                                </div>

                                <div className="h-1.5 w-full bg-[#030b1c]">
                                    <div
                                        className={`h-full transition-all duration-100 ${isUrgent
                                                ? 'bg-rose-500'
                                                : 'bg-gradient-to-r from-[#00b8ff] to-[#f5c542]'
                                            }`}
                                        style={{ width: `${clockPct}%` }}
                                    />
                                </div>
                            </div>

                            {/* 3. BID HISTORY PANEL */}
                            <div className="ipl-panel overflow-hidden">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 bg-[#07193c] pr-3">
                                    <span className="ipl-skew-right bg-[#f5c542] px-4 py-1 font-mono text-[11px] font-black tracking-wider text-[#041024] uppercase">
                                        BID HISTORY
                                    </span>
                                    <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                                        Lot {Math.min(index + 1, pool.length)} of {pool.length} •{' '}
                                        {remainingTotal} remaining • Set {currentSetNum}
                                    </span>
                                </div>
                                <div className="p-3">
                                    {bidTape.length === 0 ? (
                                        <div className="font-mono text-xs text-[var(--text-muted)]">
                                            Awaiting opening paddle at {formatCr(currentBase)}...
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                                            {bidTape
                                                .slice(0, 6)
                                                .reverse()
                                                .map((b, idx, arr) => {
                                                    const isLatest = idx === arr.length - 1;
                                                    return (
                                                        <div
                                                            key={`${b.team}-${b.amount}-${idx}`}
                                                            className={`rounded-sm px-2.5 py-1 font-mono tabular-nums text-xs ${isLatest
                                                                    ? 'bg-[#3f3414]/90 font-black text-[#f5c542] ring-1 ring-[#f5c542]/45'
                                                                    : 'text-slate-200'
                                                                }`}
                                                        >
                                                            {b.team} bid {b.amount.toFixed(2)} Cr
                                                        </div>
                                                    );
                                                })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* RIGHT SIDEBAR: FRANCHISES LEADERBOARD (4 COLS) */}
                <aside className="ipl-panel-accent flex flex-col overflow-hidden lg:col-span-4">
                    <div className="grid grid-cols-12 border-b border-[#3898ff]/35 bg-[#07193c] px-3 py-2.5 font-mono text-[10px] font-black tracking-wider uppercase">
                        <span className="col-span-5 text-white">FRANCHISES</span>
                        <span className="col-span-3 text-right text-[#f5c542]">PURSE</span>
                        <span className="col-span-2 text-right text-[#f5c542]">SQUAD</span>
                        <span className="col-span-2 text-right text-[#f5c542]">OS</span>
                    </div>

                    <div className="divide-y divide-[#3898ff]/15">
                        {activeTeams.map((t) => {
                            const roster = sold
                                .filter((s) => s.team === t)
                                .map((s) => pool.find((p) => String(p.id) === String(s.pid)))
                                .filter((p): p is Player => Boolean(p));
                            const audit = auditSquad(roster);
                            const isLead = bidder === t;
                            const isMine = myTeam === t;

                            return (
                                <button
                                    key={t}
                                    type="button"
                                    onClick={() =>
                                        setFranchiseModal({ open: true, team: t, mode: 'overview' })
                                    }
                                    className={`relative grid w-full grid-cols-12 items-center px-3 py-2 text-left transition ${isLead
                                            ? 'bg-[#12453b]/90 ring-1 ring-inset ring-emerald-400/60'
                                            : isMine
                                                ? 'bg-[#0b2759]/80 hover:bg-[#0f3473]'
                                                : 'hover:bg-[#0b214a]/75'
                                        }`}
                                >
                                    {isMine && (
                                        <span className="absolute top-1 bottom-1 left-0.5 w-1 rounded-full bg-[#f5c542]" />
                                    )}
                                    <div className="col-span-5 flex items-center gap-2">
                                        <TeamShield team={t} size="sm" />
                                        <span className="font-mono text-xs font-black text-white">
                                            {t}
                                        </span>
                                    </div>
                                    <span className="col-span-3 text-right font-mono tabular-nums text-xs font-black text-[#f5c542]">
                                        {purses[t].toFixed(2)} Cr
                                    </span>
                                    <span className="col-span-2 text-right font-mono tabular-nums text-xs font-bold text-white">
                                        {audit.total}
                                    </span>
                                    <span className="col-span-2 text-right font-mono tabular-nums text-xs font-bold text-slate-300">
                                        {audit.os}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() =>
                            setFranchiseModal({ open: true, team: myTeam, mode: 'overview' })
                        }
                        className="mt-auto border-t border-[#3898ff]/30 bg-[#061533] py-2 font-mono text-[10px] font-black tracking-wider text-[#00b8ff] uppercase hover:bg-[#0c2659]"
                    >
                        CLICK ANY FRANCHISE FOR OVERVIEW &amp; SQUAD
                    </button>
                </aside>
            </div>

            {/* FIXED BOTTOM BROADCAST ACTION BAR */}
            <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#3898ff]/40 bg-[#040d21]/96 px-2.5 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                        type="button"
                        disabled={bidBlocked || !currentPlayer || Boolean(banner)}
                        onClick={() => placeUserBid()}
                        className="paddle-btn flex flex-1 items-center justify-center gap-2 py-3 text-sm"
                    >
                        <Gavel className="h-4 w-4" />
                        {bidCtaLabel}
                    </button>

                    <button
                        type="button"
                        disabled={
                            bidBlocked ||
                            !currentPlayer ||
                            Boolean(banner) ||
                            purses[myTeam] < jumpOneBid
                        }
                        onClick={() => placeUserBid(jumpOneBid)}
                        className="hud-btn-secondary hidden px-3 py-3 font-mono text-xs md:inline-flex"
                    >
                        +1 CR ({jumpOneBid.toFixed(2)})
                    </button>

                    <button
                        type="button"
                        disabled={
                            bidBlocked ||
                            !currentPlayer ||
                            Boolean(banner) ||
                            purses[myTeam] < jumpTwoBid
                        }
                        onClick={() => placeUserBid(jumpTwoBid)}
                        className="hud-btn-secondary hidden px-3 py-3 font-mono text-xs lg:inline-flex"
                    >
                        +2 CR ({jumpTwoBid.toFixed(2)})
                    </button>

                    <button
                        type="button"
                        disabled={!currentPlayer || Boolean(banner)}
                        onClick={handleInstantSkip}
                        title="Finish current lot immediately"
                        className="hud-btn-secondary inline-flex items-center gap-1 px-3 py-3 font-mono text-xs text-slate-200"
                    >
                        <FastForward className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">FINISH LOT</span>
                    </button>

                    <button
                        type="button"
                        disabled={!currentPlayer || Boolean(banner)}
                        onClick={handleSkipSet}
                        title="Skip all remaining players in this set and jump to the next set"
                        className="hud-btn-secondary inline-flex items-center gap-1 border-[#f5c542]/55 px-3 py-3 font-mono text-xs text-[#f5c542]"
                    >
                        <SkipForward className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">SKIP SET</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setPaused((p) => !p);
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-3 py-3 font-mono text-xs"
                    >
                        {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                        <span className="hidden sm:inline">{paused ? 'RESUME' : 'PAUSE'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            setFranchiseModal({ open: true, team: myTeam, mode: 'overview' })
                        }
                        className="hud-btn-secondary inline-flex items-center gap-1 px-3 py-3 font-mono text-xs"
                    >
                        <Users className="h-3.5 w-3.5 text-[#00b8ff]" />
                        <span className="hidden sm:inline">FRANCHISES</span>
                    </button>

                    <button
                        type="button"
                        onClick={startOfflineAuction}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-3 font-mono text-xs"
                        title="Reset Auction"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {franchiseModal.open && (
                <FranchiseOverviewModal
                    franchises={franchiseOverviewList}
                    myTeam={myTeam}
                    initialTeam={franchiseModal.team}
                    initialMode={franchiseModal.mode}
                    onClose={() => setFranchiseModal((s) => ({ ...s, open: false }))}
                />
            )}
        </div>
    );
}