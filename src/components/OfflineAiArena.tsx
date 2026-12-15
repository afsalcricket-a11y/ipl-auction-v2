import { useEffect, useState } from 'react';
import { ArrowLeft, Bot, Gavel, RotateCcw, WifiOff } from 'lucide-react';
import { audio } from '../lib/audio';
import { auditSquad, evaluateFranchiseBid } from '../lib/aiBrain';
import { useAuctionStore } from '../store/useAuctionStore';
import {
    formatCr,
    nextBidIncrement,
    TEAM_COLORS,
    TEAMS,
    type Player,
    type TeamCode,
} from '../types/auction';

interface OfflineSold {
    pid: number | string;
    team: TeamCode;
    price: number;
}

const OFFLINE_FALLBACK_POOL: Player[] = [
    { id: 1, name: 'Virat Kohli', role: 'Batter', country: 'India', base: 2, set_order: 1, set_name: 'Marquee', rating: 96 },
    { id: 2, name: 'Jasprit Bumrah', role: 'Bowler (pace)', country: 'India', base: 2, set_order: 1, set_name: 'Marquee', rating: 97 },
    { id: 3, name: 'Heinrich Klaasen', role: 'WK-Batter', country: 'South Africa', is_overseas: true, base: 2, set_order: 1, set_name: 'Marquee', rating: 93 },
    { id: 4, name: 'Rashid Khan', role: 'Bowler (spin)', country: 'Afghanistan', is_overseas: true, base: 2, set_order: 1, set_name: 'Marquee', rating: 95 },
    { id: 5, name: 'Hardik Pandya', role: 'All-rounder', country: 'India', base: 2, set_order: 1, set_name: 'Marquee', rating: 92 },
    { id: 6, name: 'Suryakumar Yadav', role: 'Batter', country: 'India', base: 2, set_order: 1, set_name: 'Marquee', rating: 94 },
    { id: 7, name: 'Rishabh Pant', role: 'WK-Batter', country: 'India', base: 2, set_order: 1, set_name: 'Marquee', rating: 92 },
    { id: 8, name: 'Pat Cummins', role: 'Bowler (pace)', country: 'Australia', is_overseas: true, base: 2, set_order: 1, set_name: 'Marquee', rating: 92 },
    { id: 9, name: 'Ravindra Jadeja', role: 'All-rounder', country: 'India', base: 2, set_order: 2, set_name: 'Set 2', rating: 91 },
    { id: 10, name: 'Yashasvi Jaiswal', role: 'Batter', country: 'India', base: 2, set_order: 2, set_name: 'Set 2', rating: 91 },
    { id: 11, name: 'Nicholas Pooran', role: 'WK-Batter', country: 'West Indies', is_overseas: true, base: 2, set_order: 2, set_name: 'Set 2', rating: 91 },
    { id: 12, name: 'Arshdeep Singh', role: 'Bowler (pace)', country: 'India', base: 2, set_order: 2, set_name: 'Set 2', rating: 90 },
    { id: 13, name: 'Kuldeep Yadav', role: 'Bowler (spin)', country: 'India', base: 2, set_order: 2, set_name: 'Set 2', rating: 90 },
    { id: 14, name: 'Sunil Narine', role: 'All-rounder', country: 'West Indies', is_overseas: true, base: 2, set_order: 2, set_name: 'Set 2', rating: 92 },
    { id: 15, name: 'KL Rahul', role: 'WK-Batter', country: 'India', base: 2, set_order: 2, set_name: 'Set 2', rating: 90 },
    { id: 16, name: 'Trent Boult', role: 'Bowler (pace)', country: 'New Zealand', is_overseas: true, base: 2, set_order: 2, set_name: 'Set 2', rating: 90 },
];

export function OfflineAiArena({ onExit }: { onExit: () => void }) {
    const playersMap = useAuctionStore((s) => s.playersMap);

    const [myTeam, setMyTeam] = useState<TeamCode>('CSK');
    const [teamCount, setTeamCount] = useState<3 | 10>(10);
    const [started, setStarted] = useState(false);

    const [activeTeams, setActiveTeams] = useState<TeamCode[]>([...TEAMS]);
    const [pool, setPool] = useState<Player[]>([]);
    const [index, setIndex] = useState(0);
    const [curBid, setCurBid] = useState(0);
    const [bidder, setBidder] = useState<TeamCode | null>(null);
    const [timeLeft, setTimeLeft] = useState(5.0);
    const [purses, setPurses] = useState<Record<TeamCode, number>>({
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
    });
    const [sold, setSold] = useState<OfflineSold[]>([]);
    const [banner, setBanner] = useState<string | null>(null);
    const [aiNote, setAiNote] = useState<string | null>(null);

    const startOfflineAuction = () => {
        audio.click();
        const others = TEAMS.filter((t) => t !== myTeam);
        const chosenTeams: TeamCode[] =
            teamCount === 10 ? [...TEAMS] : [myTeam, others[0], others[1]];
        setActiveTeams(chosenTeams);

        const seenIds = new Set<string>();
        const allLoaded = Object.values(playersMap)
            .filter((p) => {
                const key = String(p.id);
                if (!key || seenIds.has(key)) return false;
                seenIds.add(key);
                return true;
            })
            .sort(
                (a, b) =>
                    (a.set_order || 99) - (b.set_order || 99) ||
                    String(a.id).localeCompare(String(b.id), undefined, { numeric: true })
            );

        const fallbackPool: Player[] = allLoaded.length ? allLoaded : OFFLINE_FALLBACK_POOL;

        setPool(fallbackPool);
        setIndex(0);
        setCurBid(Number(fallbackPool[0].base ?? fallbackPool[0].base_price ?? 0.5));
        setBidder(null);
        setTimeLeft(5.0);
        setPurses({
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
        });
        setSold([]);
        setBanner(null);
        setAiNote(null);
        setStarted(true);
    };

    const currentPlayer = pool[index] ?? null;

    useEffect(() => {
        if (!started || !currentPlayer || banner) return;

        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                const next = Math.max(0, Number((prev - 0.1).toFixed(1)));
                if (next <= 0) {
                    clearInterval(timer);
                    if (bidder) {
                        audio.sold();
                        setPurses((ps) => ({
                            ...ps,
                            [bidder]: Number((ps[bidder] - curBid).toFixed(2)),
                        }));
                        setSold((s) => [
                            ...s,
                            { pid: currentPlayer.id, team: bidder, price: curBid },
                        ]);
                        setBanner(
                            `🔨 SOLD! ${bidder} buys ${currentPlayer.name} for ${formatCr(curBid)}`
                        );
                    } else {
                        audio.unsold();
                        setBanner(`❌ UNSOLD: ${currentPlayer.name}`);
                    }
                    setTimeout(() => {
                        const nxtIdx = index + 1;
                        const nxtPlayer = pool[nxtIdx];
                        setBanner(null);
                        setAiNote(null);
                        setIndex(nxtIdx);
                        if (nxtPlayer) {
                            setCurBid(Number(nxtPlayer.base ?? nxtPlayer.base_price ?? 0.5));
                            setBidder(null);
                            setTimeLeft(5.0);
                        }
                    }, 1150);
                }
                return next;
            });
        }, 100);

        return () => clearInterval(timer);
    }, [started, currentPlayer, banner, bidder, curBid, pool, index]);

    // Instant Self-Analyzing Franchise AI Bidding Engine
    useEffect(() => {
        if (!started || !currentPlayer || banner) return;

        const delay = bidder === null ? 150 + Math.random() * 100 : 220 + Math.random() * 140;
        const t = setTimeout(() => {
            const bots = activeTeams.filter((b) => b !== myTeam && b !== bidder);
            if (!bots.length) return;

            const remainingPlayersCount = Math.max(0, pool.length - index - 1);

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
                            currentBid: curBid,
                            currentBidder: bidder,
                            remainingPlayersCount,
                        }),
                    };
                })
                .filter((c) => c.shouldBid)
                .sort((a, b) => b.maxValuation - a.maxValuation);

            if (!candidates.length) return;

            const topTwo = candidates.slice(0, 2);
            const chosen = topTwo[Math.floor(Math.random() * topTwo.length)];

            audio.bid();
            setCurBid(chosen.nextBid);
            setBidder(chosen.bot);
            setAiNote(chosen.reason);
            setTimeLeft(5.0);
        }, delay);

        return () => clearTimeout(t);
    }, [
        started,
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
    ]);

    const handleMyBid = () => {
        if (!currentPlayer || banner || bidder === myTeam) return;
        const baseAmt = Number(currentPlayer.base ?? currentPlayer.base_price ?? 0.5);
        const nb = bidder
            ? Number((curBid + nextBidIncrement(curBid)).toFixed(2))
            : baseAmt;
        const myCount = sold.filter((s) => s.team === myTeam).length;
        if (myCount >= 25 || purses[myTeam] < nb) return;
        audio.bid();
        setCurBid(nb);
        setBidder(myTeam);
        setAiNote(`${myTeam} (You) raised the bid`);
        setTimeLeft(5.0);
    };

    if (!started) {
        return (
            <div className="app-card-accent space-y-3 rounded-2xl p-4">
                <div className="flex items-center justify-between">
                    <button
                        type="button"
                        onClick={onExit}
                        className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                    </button>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
                        <WifiOff className="h-3 w-3" />
                        OFFLINE VS AI MODE
                    </span>
                </div>

                <h2 className="font-display text-3xl font-bold text-amber-400">
                    🤖 Offline vs AI Arena
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                    Play solo against self-analyzing AI franchises that track their own
                    role gaps, overseas quotas, and purse balance. Choose 10 teams or 3
                    teams:
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                        type="button"
                        onClick={() => setTeamCount(10)}
                        className={`rounded-xl border-2 p-2.5 text-left font-bold ${teamCount === 10
                            ? 'border-amber-400 bg-amber-400/15'
                            : 'app-soft'
                            }`}
                    >
                        <div>🏟️ 10 Teams (Full IPL)</div>
                        <div className="text-[11px] font-normal text-[var(--text-muted)]">
                            You + 9 Smart AI Bots
                        </div>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTeamCount(3)}
                        className={`rounded-xl border-2 p-2.5 text-left font-bold ${teamCount === 3
                            ? 'border-amber-400 bg-amber-400/15'
                            : 'app-soft'
                            }`}
                    >
                        <div>⚡ 3 Teams (Fast Duel)</div>
                        <div className="text-[11px] font-normal text-[var(--text-muted)]">
                            You + 2 Smart AI Bots
                        </div>
                    </button>
                </div>

                <div className="text-xs font-bold text-[var(--text-muted)]">
                    Pick Your Franchise:
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                    {TEAMS.map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => setMyTeam(t)}
                            style={{ backgroundColor: TEAM_COLORS[t] }}
                            className={`rounded-xl py-2.5 text-xs font-extrabold text-white ${myTeam === t ? 'ring-2 ring-amber-300' : 'opacity-65'
                                }`}
                        >
                            {t}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={startOfflineAuction}
                    className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3.5 text-sm font-extrabold text-slate-950"
                >
                    ▶ Start Offline vs AI ({Object.keys(playersMap).length || OFFLINE_FALLBACK_POOL.length} Players)
                </button>
            </div>
        );
    }

    const nextBid = bidder
        ? Number((curBid + nextBidIncrement(curBid)).toFixed(2))
        : Number(currentPlayer?.base ?? currentPlayer?.base_price ?? 0.2);

    return (
        <div className="space-y-3">
            <div className="app-card flex items-center justify-between rounded-2xl p-2.5 text-xs">
                <button
                    type="button"
                    onClick={onExit}
                    className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Exit Offline
                </button>
                <span className="font-extrabold text-amber-400">
                    Lot {Math.min(index + 1, pool.length)}/{pool.length}
                </span>
                <button
                    type="button"
                    onClick={startOfflineAuction}
                    className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold"
                >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restart
                </button>
            </div>

            {/* Active Teams Purse & Squad Composition Strip */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 text-xs">
                {activeTeams.map((t) => {
                    const roster = sold
                        .filter((s) => s.team === t)
                        .map((s) => pool.find((p) => String(p.id) === String(s.pid)))
                        .filter((p): p is Player => Boolean(p));
                    const audit = auditSquad(roster);

                    return (
                        <div
                            key={t}
                            className="app-card min-w-[104px] shrink-0 rounded-xl p-2 text-center"
                            style={{ borderTop: `3px solid ${TEAM_COLORS[t]}` }}
                        >
                            <div className="flex items-center justify-center gap-1 font-extrabold">
                                {t !== myTeam && <Bot className="h-3 w-3 text-amber-400" />}
                                {t}
                            </div>
                            <div className="font-bold text-emerald-400">
                                {formatCr(purses[t])}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                                {audit.total}/25 · OS {audit.os}/8
                            </div>
                            <div className="text-[9px] text-slate-400">
                                {audit.bat + audit.wk}B · {audit.ar}A · {audit.pace + audit.spin}W
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Live Stage */}
            {!currentPlayer ? (
                <div className="app-card-accent space-y-2 rounded-2xl p-5 text-center">
                    <div className="font-display text-3xl font-bold text-amber-400">
                        🏆 Offline AI Auction Complete!
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                        {myTeam} drafted {sold.filter((s) => s.team === myTeam).length}{' '}
                        players with {formatCr(purses[myTeam])} remaining.
                    </p>
                    <button
                        type="button"
                        onClick={startOfflineAuction}
                        className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-950"
                    >
                        Play Again
                    </button>
                </div>
            ) : banner ? (
                <div className="app-card-accent rounded-2xl border-emerald-400 p-6 text-center text-base font-extrabold text-emerald-300">
                    {banner}
                </div>
            ) : (
                <div className="app-card-accent space-y-3 rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                                Set {currentPlayer.set_order || 1} · {currentPlayer.role} ·{' '}
                                {currentPlayer.country !== 'India' ? '✈️ OS' : '🇮🇳 IND'}
                            </span>
                            <h3 className="font-display mt-1 text-4xl leading-none font-bold">
                                {currentPlayer.name}
                            </h3>
                            <div className="mt-1 text-xs text-[var(--text-muted)]">
                                Base {formatCr(currentPlayer.base)}
                            </div>
                            {aiNote && (
                                <div className="mt-1 text-[11px] font-semibold text-amber-300/90">
                                    🧠 {aiNote}
                                </div>
                            )}
                        </div>

                        <div className="text-right">
                            <div className="font-display text-4xl leading-none font-bold text-emerald-400">
                                {formatCr(curBid)}
                            </div>
                            <div className="mt-1 flex items-center justify-end gap-1.5">
                                {bidder && (
                                    <span
                                        className="rounded px-2 py-1 text-xs font-extrabold text-white"
                                        style={{ backgroundColor: TEAM_COLORS[bidder] }}
                                    >
                                        {bidder}
                                    </span>
                                )}
                                <span className="font-display rounded-lg border border-amber-400 bg-[#091430] px-2.5 py-0.5 text-2xl font-bold text-amber-300">
                                    {timeLeft.toFixed(1)}s
                                </span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={bidder === myTeam || purses[myTeam] < nextBid}
                        onClick={handleMyBid}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3.5 text-base font-extrabold text-slate-950 active:scale-[0.98] disabled:opacity-45"
                    >
                        <Gavel className="h-5 w-5" />
                        {bidder === myTeam ? '✅ You Lead' : `BID ${formatCr(nextBid)}`}
                    </button>
                </div>
            )}
        </div>
    );
}