import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Flame, Gavel, List, Zap } from 'lucide-react';
import { audio } from '../lib/audio';
import {
    getActivePlan,
    getCapHit,
    getSquad,
    getTeamRtm,
    useAuctionStore,
} from '../store/useAuctionStore';
import {
    formatCr,
    nextBidIncrement,
    TEAM_COLORS,
    TEAMS,
    type Player,
    type Room,
    type TeamCode,
} from '../types/auction';

const ROLE_BADGE: Record<string, [string, string]> = {
    Batter: ['BAT', '#3b82f6'],
    'WK-Batter': ['WK', '#f59e0b'],
    'All-rounder': ['AR', '#8b5cf6'],
    'Bowler (pace)': ['PACE', '#ef4444'],
    'Bowler (spin)': ['SPIN', '#ec4899'],
};

function RolePills({ player }: { player: Player }) {
    const [label, color] = ROLE_BADGE[player.role] ?? ['PLAYER', '#64748b'];
    const isOs = player.country !== 'India';
    return (
        <span className="inline-flex items-center gap-1">
            <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                style={{
                    backgroundColor: `${color}22`,
                    color,
                    borderColor: `${color}55`,
                }}
            >
                {label}
            </span>
            <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${isOs
                        ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    }`}
            >
                {isOs ? '✈️ OS' : '🇮🇳 IND'}
            </span>
        </span>
    );
}

function MidJoinPicker() {
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const getMyMember = useAuctionStore((s) => s.getMyMember);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const pickTeam = useAuctionStore((s) => s.pickTeam);

    if (
        !room ||
        !getMyMember() ||
        getMyTeam() ||
        room.status === 'lobby' ||
        room.status === 'ended'
    ) {
        return null;
    }

    const free = TEAMS.filter(
        (t) => !members.some((m) => m.team === t && !m.removed)
    );
    if (!free.length) return null;

    return (
        <div className="app-card mb-2 rounded-2xl border-2 border-emerald-500 p-3">
            <div className="text-sm font-extrabold">
                🏏 Joined Mid-Auction? Pick Your Franchise!
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
                Select an open franchise to start bidding
                {room.mode === 'm2' ? ' and set your 2026 retentions + RTM cards' : ''}:
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {free.map((t) => (
                    <button
                        key={t}
                        type="button"
                        style={{ backgroundColor: TEAM_COLORS[t] }}
                        onClick={() => void pickTeam(t)}
                        className="rounded-xl py-2 text-xs font-extrabold text-white active:scale-95"
                    >
                        {t}
                    </button>
                ))}
            </div>
        </div>
    );
}

function LateRetentionCard() {
    const room = useAuctionStore((s) => s.room);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const retLock = useAuctionStore((s) => s.retLock);
    const lateRetOpen = useAuctionStore((s) => s.lateRetOpen);
    const latePicks = useAuctionStore((s) => s.latePicks);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const toggleLatePick = useAuctionStore((s) => s.toggleLatePick);
    const commitLateRetention = useAuctionStore((s) => s.commitLateRetention);
    const setLateRetOpen = useAuctionStore((s) => s.setLateRetOpen);

    const myTeam = getMyTeam();
    if (
        !room ||
        !myTeam ||
        room.mode !== 'm2' ||
        room.phase === 'retention' ||
        room.status === 'lobby' ||
        room.status === 'ended'
    ) {
        return null;
    }
    if (
        retLock.some((x) => x.team === myTeam) ||
        getSquad(roomPlayers, myTeam).length > 0
    ) {
        return null;
    }

    const avail = Object.values(playersMap).filter(
        (p) =>
            (p.team26 === myTeam || p.cur_team === myTeam) &&
            p.pool === 'v2' &&
            roomPlayers.some((rp) => String(rp.pid) === String(p.id) && rp.status === 'pending')
    );

    if (!avail.length && !lateRetOpen) return null;

    const slabs = getActivePlan(room, selectedRetPlan).slabs;
    const maxRet = slabs.length;
    const picks = latePicks.slice(0, maxRet);
    const cost = picks.reduce<number>(
        (acc, _, idx) => acc + Number(slabs[idx] ?? slabs[slabs.length - 1] ?? 0),
        0
    );
    const rtmLeft = 6 - picks.length;

    return (
        <div className="app-card mb-2 space-y-2 rounded-2xl border-2 border-amber-400 p-3">
            <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold">
                    🔒 Late Retention &amp; RTM ({myTeam})
                </span>
                <span className="font-extrabold text-amber-400">
                    RTM Cards: {rtmLeft}
                </span>
            </div>
            <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {avail.length ? (
                    avail.map((p) => {
                        const idx = picks.findIndex((x) => String(x) === String(p.id));
                        const selected = idx > -1;
                        return (
                            <button
                                key={String(p.id)}
                                type="button"
                                onClick={() => toggleLatePick(p.id)}
                                className={`rounded-lg border px-2 py-1 text-xs font-semibold active:scale-95 ${selected
                                        ? 'border-emerald-400 bg-emerald-900/70 text-white'
                                        : 'app-soft text-[var(--text-main)]'
                                    }`}
                            >
                                {selected ? `✅ #${idx + 1} (₹${slabs[idx]}Cr)` : '⬜'} {p.name}
                            </button>
                        );
                    })
                ) : (
                    <span className="text-xs text-[var(--text-muted)]">
                        No unauctioned franchise players left — lock in to claim all 6 RTM
                        cards.
                    </span>
                )}
            </div>
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => void commitLateRetention()}
                    className="flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 active:scale-95"
                >
                    🔒 Confirm ({picks.length} • ₹{cost}Cr • {rtmLeft} RTM)
                </button>
                <button
                    type="button"
                    onClick={() => setLateRetOpen(false)}
                    className="app-soft rounded-xl px-3 py-2 text-xs font-bold active:scale-95"
                >
                    Skip (6 RTMs)
                </button>
            </div>
        </div>
    );
}

function RtmSheet({ room }: { room: Room }) {
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const rtmRaise = useAuctionStore((s) => s.rtmRaise);
    const rtmRespond = useAuctionStore((s) => s.rtmRespond);

    const curBid = Number(room.bid || 0);
    const [raiseVal, setRaiseVal] = useState((curBid + 0.5).toFixed(2));

    useEffect(() => {
        setRaiseVal((Number(room.bid || 0) + 0.5).toFixed(2));
    }, [room.cur, room.bid, room.rtm_stage]);

    if (!room.rtm_on) return null;

    const myTeam = getMyTeam();
    const stage = Number(room.rtm_stage || 1);

    if (stage === 1) {
        return (
            <div className="mt-2.5 space-y-2 rounded-xl border-2 border-amber-400 bg-amber-950/35 p-3">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-amber-300">
                    <Zap className="h-4 w-4" />
                    RTM Stage 1 — {room.rtm_team}&apos;s Turn
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                    {room.bidder} won bidding at {formatCr(curBid)}. {room.rtm_team} can
                    match/raise or decline:
                </p>

                {myTeam === room.rtm_team ? (
                    <>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[0, 0.5, 1, 2].map((delta) => (
                                <button
                                    key={delta}
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setRaiseVal((curBid + delta).toFixed(2));
                                    }}
                                    className="app-soft rounded-lg px-2.5 py-1.5 text-xs font-bold active:scale-95"
                                >
                                    {delta === 0 ? `Match ${formatCr(curBid)}` : `+${delta} Cr`}
                                </button>
                            ))}
                            <input
                                type="number"
                                step={0.25}
                                min={curBid}
                                value={raiseVal}
                                onChange={(e) => setRaiseVal(e.target.value)}
                                className="app-soft w-24 rounded-lg px-2 py-1.5 text-xs font-extrabold"
                            />
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => void rtmRaise(Number(raiseVal))}
                                className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-sm font-extrabold text-slate-950 active:scale-95"
                            >
                                ⚡ Raise &amp; Use RTM
                            </button>
                            <button
                                type="button"
                                onClick={() => void rtmRespond(false)}
                                className="app-soft rounded-xl px-4 py-2.5 text-xs font-bold active:scale-95"
                            >
                                Decline
                            </button>
                        </div>
                    </>
                ) : (
                    <p className="text-xs font-semibold text-amber-200/80">
                        Waiting for {room.rtm_team} to decide…
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="mt-2.5 space-y-2 rounded-xl border-2 border-emerald-400 bg-emerald-950/35 p-3">
            <div className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-300">
                <Zap className="h-4 w-4" />
                RTM Stage 2 — {room.bidder}&apos;s Final Decision
            </div>
            <p className="text-xs text-[var(--text-muted)]">
                {room.rtm_team} raised the RTM price to{' '}
                <b className="text-emerald-400">{formatCr(curBid)}</b>!
            </p>
            {myTeam === room.bidder ? (
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => void rtmRespond(true)}
                        className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-extrabold text-slate-950 active:scale-95"
                    >
                        ✅ Accept ({formatCr(curBid)})
                    </button>
                    <button
                        type="button"
                        onClick={() => void rtmRespond(false)}
                        className="app-soft rounded-xl px-4 py-2.5 text-xs font-bold active:scale-95"
                    >
                        ❌ Give to {room.rtm_team}
                    </button>
                </div>
            ) : (
                <p className="text-xs font-semibold text-emerald-200/80">
                    Waiting for {room.bidder} to accept or reject…
                </p>
            )}
        </div>
    );
}

export function LiveStage() {
    const room = useAuctionStore((s) => s.room);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const members = useAuctionStore((s) => s.members);
    const retention = useAuctionStore((s) => s.retention);
    const watchlist = useAuctionStore((s) => s.watchlist);
    const watchMax = useAuctionStore((s) => s.watchMax);
    const lotBids = useAuctionStore((s) => s.lotBids);
    const isBidding = useAuctionStore((s) => s.isBidding);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const placeBid = useAuctionStore((s) => s.placeBid);
    const setModalOpen = useAuctionStore((s) => s.setModalOpen);
    const setActiveTab = useAuctionStore((s) => s.setActiveTab);

    // Refs updated at 60 FPS with ZERO React state re-renders
    const timerTextRef = useRef<HTMLSpanElement>(null);
    const timerBoxRef = useRef<HTMLDivElement>(null);
    const progressBarRef = useRef<HTMLDivElement>(null);
    const resBarRef = useRef<HTMLDivElement>(null);
    const rtmSecRef = useRef<HTMLSpanElement>(null);

    const lastKeyRef = useRef('');
    const lastShownMsRef = useRef(0);
    const lastTickSecRef = useRef<number | null>(null);

    useEffect(() => {
        let rafId = 0;

        const frame = () => {
            rafId = requestAnimationFrame(frame);
            const st = useAuctionStore.getState();
            const r = st.room;
            if (!r) return;

            if (!r.cur) {
                const target = r.next_at || r.res_until;
                const left = Math.max(
                    0,
                    target ? Date.parse(String(target)) - st.serverNow() : 0
                );
                if (resBarRef.current) {
                    resBarRef.current.style.width = `${Math.max(
                        0,
                        Math.min(100, (left / 1100) * 100)
                    )}%`;
                }
                if (left <= 0 && r.status === 'live' && r.phase !== 'retention') {
                    void st.pullRoomFast();
                }
                lastKeyRef.current = '';
                lastTickSecRef.current = null;
                document.title =
                    r.status === 'ended' ? '🏆 IPL Auction Game' : 'IPL Auction Game';
                return;
            }

            const paused = r.status === 'paused';
            const key = `${r.cur}|${r.bidder || ''}|${r.rtm_stage || 0}|${r.ends_at || ''}`;
            const maxMs = ((r.rtm_on ? 7 : r.bid_sec) || 6) * 1000;
            let rawLeft = paused
                ? Number(r.left_ms || 0)
                : r.ends_at
                    ? Date.parse(String(r.ends_at)) - st.serverNow()
                    : 0;
            rawLeft = Math.max(0, Math.min(maxMs, rawLeft));

            if (key === lastKeyRef.current && !paused) {
                rawLeft = Math.min(rawLeft, lastShownMsRef.current);
            }
            lastKeyRef.current = key;
            lastShownMsRef.current = rawLeft;

            const sec = Math.ceil(rawLeft / 1000);
            const urgent = !paused && !r.rtm_on && rawLeft > 0 && rawLeft <= 3000;

            if (timerTextRef.current) {
                timerTextRef.current.textContent = `${(rawLeft / 1000).toFixed(1)}s`;
            }
            if (timerBoxRef.current) {
                timerBoxRef.current.classList.toggle('timer-urgent', urgent);
            }
            if (progressBarRef.current) {
                progressBarRef.current.style.width = `${Math.min(
                    100,
                    (rawLeft / maxMs) * 100
                )}%`;
            }
            if (rtmSecRef.current) {
                rtmSecRef.current.textContent = paused ? '⏸' : `${sec}s`;
            }

            if (urgent) {
                if (lastTickSecRef.current !== sec) {
                    lastTickSecRef.current = sec;
                    audio.tick(sec);
                }
            } else {
                lastTickSecRef.current = null;
            }

            if (!paused && rawLeft <= 0) {
                void st.pullRoomFast();
            }

            const p = st.playersMap[String(r.cur)];
            if (p) {
                const displayAmt = Number(r.bidder ? r.bid : p.base ?? p.base_price ?? 0);
                const nextTitle = `${paused ? '(⏸) ' : `(${String(Math.max(0, sec)).padStart(2, '0')}s) `}${r.rtm_on ? '⚡ ' : ''
                    }${formatCr(displayAmt)} - ${p.name}`;
                if (document.title !== nextTitle) document.title = nextTitle;
            }
        };

        rafId = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(rafId);
    }, []);

    if (!room) return null;

    const myTeam = getMyTeam();

    if (room.status === 'ended') {
        return (
            <div className="app-card-accent rounded-2xl border-amber-400 p-5 text-center">
                <div className="font-display text-4xl font-bold text-amber-400">
                    🏆 AUCTION ENDED
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                    All sets completed! Open Squads (🧳) to view standings, build your
                    Playing XI, or simulate the IPL season.
                </p>
                <button
                    type="button"
                    onClick={() => setActiveTab('sq')}
                    className="mt-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 active:scale-95"
                >
                    Open Squads &amp; Leaderboard
                </button>
            </div>
        );
    }

    const player = room.cur ? playersMap[String(room.cur)] : null;

    // SOLD / UNSOLD / Transition Banner
    if (!player) {
        const resPlayerName = room.res_pid ? playersMap[String(room.res_pid)]?.name ?? '' : '';
        const isSold = room.res_kind === 'sold';
        const isUnsold = room.res_kind === 'unsold';

        const nextPending = roomPlayers
            .filter((x) => x.status === 'pending' && String(x.pid) !== String(room.cur))
            .map((x) => playersMap[String(x.pid)])
            .filter((x): x is Player => Boolean(x))
            .sort((a, b) => (a.set_order || 1) - (b.set_order || 1))[0];
        const nextSetName = nextPending
            ? nextPending.set_name || `Set ${nextPending.set_order || 1}`
            : 'Auction complete';

        return (
            <div>
                <MidJoinPicker />
                <LateRetentionCard />
                <motion.div
                    key={`${room.res_kind}_${room.res_pid}`}
                    initial={{ scale: 0.94, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className={`app-card-accent rounded-2xl p-5 text-center ${isSold
                            ? 'border-emerald-400'
                            : isUnsold
                                ? 'border-red-500'
                                : 'border-amber-400/50'
                        }`}
                >
                    {isSold ? (
                        <>
                            <motion.div
                                initial={{ scale: 1.5, rotate: -6, opacity: 0 }}
                                animate={{ scale: 1, rotate: -2, opacity: 1 }}
                                className="font-display inline-block rounded-xl border-3 border-emerald-400 px-5 py-0.5 text-4xl font-bold text-emerald-400"
                            >
                                🔨 SOLD!
                            </motion.div>
                            <div className="mt-2.5 text-base font-bold">
                                {room.res_team && (
                                    <span
                                        className="mr-1.5 rounded-md px-2 py-0.5 text-xs font-extrabold text-white"
                                        style={{ backgroundColor: TEAM_COLORS[room.res_team as TeamCode] }}
                                    >
                                        {room.res_team}
                                    </span>
                                )}
                                buys <b>{resPlayerName}</b> for{' '}
                                <span className="text-emerald-400">
                                    {formatCr(room.res_price ?? 0)}
                                </span>
                            </div>
                        </>
                    ) : isUnsold ? (
                        <>
                            <motion.div
                                initial={{ scale: 1.4, rotate: 4, opacity: 0 }}
                                animate={{ scale: 1, rotate: -2, opacity: 1 }}
                                className="font-display inline-block rounded-xl border-3 border-red-500 px-5 py-0.5 text-4xl font-bold text-red-400"
                            >
                                ❌ UNSOLD
                            </motion.div>
                            <div className="mt-2.5 text-base font-bold">{resPlayerName}</div>
                        </>
                    ) : (
                        <div className="text-sm font-extrabold text-amber-300">
                            ⚡ Next player coming up…
                        </div>
                    )}

                    {room.res_setdone && (
                        <div className="mt-2 text-xs font-bold text-amber-400">
                            ✅ Set Completed · Up Next: {nextSetName}
                        </div>
                    )}

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/35">
                        <div
                            ref={resBarRef}
                            className="h-full w-full bg-gradient-to-r from-emerald-400 via-amber-400 to-yellow-300"
                        />
                    </div>
                    {room.status === 'paused' && (
                        <p className="mt-2 text-xs text-[var(--text-muted)]">
                            ⏸ Paused by host
                        </p>
                    )}
                </motion.div>
            </div>
        );
    }

    // Active Lot Calculations
    const baseVal = Number(player.base ?? player.base_price ?? 0);
    const nextBid = room.bidder
        ? Number((Number(room.bid) + nextBidIncrement(Number(room.bid))).toFixed(2))
        : baseVal;
    const leadingCol = room.bidder ? TEAM_COLORS[room.bidder] : '#f5b935';
    const isLeading = Boolean(myTeam && room.bidder === myTeam);
    const watched = Boolean(watchlist[String(player.id)]);
    const wLimit = Number(watchMax[String(player.id)] || 0);
    const curVal = Number(room.bidder ? room.bid : baseVal);
    const overLimit = watched && wLimit > 0 && curVal > wLimit;
    const isWar = Boolean(room.bidder) && (Number(room.bid) >= 10 || lotBids.length >= 6);

    const setOrder = player.set_order || 1;
    const leftInSet = roomPlayers.filter(
        (x) =>
            x.status === 'pending' &&
            (playersMap[String(x.pid)]?.set_order || 1) === setOrder
    ).length;

    const origTeam = (player.team26 || player.cur_team || null) as TeamCode | null;
    const origActive = Boolean(
        origTeam && members.some((m) => m.team === origTeam && !m.removed)
    );
    const origRtm = origTeam
        ? getTeamRtm(roomTeams, origTeam, retention, getActivePlan(room, selectedRetPlan))
        : 0;

    const btnDisabled =
        isBidding ||
        !myTeam ||
        room.status !== 'live' ||
        isLeading ||
        Boolean(room.rtm_on);

    const btnLabel =
        room.status === 'paused'
            ? '⏸ Auction Paused'
            : !myTeam
                ? 'Pick a Franchise to Bid'
                : isLeading
                    ? '✅ You Lead'
                    : isBidding
                        ? '⏳ Placing Bid…'
                        : `BID ${formatCr(nextBid)}`;

    const myRtmTurn =
        Boolean(room.rtm_on) &&
        Boolean(myTeam) &&
        ((Number(room.rtm_stage || 1) === 1 && myTeam === room.rtm_team) ||
            (Number(room.rtm_stage || 1) === 2 && myTeam === room.bidder));

    return (
        <div>
            <MidJoinPicker />
            <LateRetentionCard />

            <AnimatePresence mode="wait">
                <motion.div
                    key={String(player.id)}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.18 }}
                    className={`app-card-accent rounded-2xl p-3.5 ${isWar ? 'war-pulse' : ''}`}
                    style={{
                        borderTopWidth: '3px',
                        borderTopColor: leadingCol,
                        backgroundImage: room.bidder
                            ? `radial-gradient(circle at top right, ${leadingCol}38, var(--surface-2) 72%)`
                            : undefined,
                    }}
                >
                    {watched && (
                        <div
                            className={`mb-2 flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${overLimit
                                    ? 'border-red-300 bg-red-900/80 text-red-100'
                                    : 'border-amber-300 bg-amber-900/75 text-amber-100'
                                }`}
                        >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {overLimit
                                ? `WATCHLIST TARGET — ABOVE YOUR ${formatCr(wLimit)} LIMIT!`
                                : `STAR WATCHLIST TARGET${wLimit > 0 ? ` (Max ${formatCr(wLimit)})` : ''}`}
                        </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                        {/* Left: Player Identity */}
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1">
                                {isWar && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-red-600 to-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                        <Flame className="h-3 w-3" />
                                        BIDDING WAR
                                    </span>
                                )}
                                <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                                    Set {setOrder}/14 • {player.set_name || 'Set'} ({leftInSet})
                                </span>
                                <RolePills player={player} />
                            </div>

                            <h2 className="font-display mt-1.5 text-4xl leading-[0.95] font-bold tracking-wide">
                                {player.name}
                            </h2>

                            <div className="mt-1 text-xs text-[var(--text-muted)]">
                                Base <b>{formatCr(baseVal)}</b>
                                {origTeam && (
                                    <>
                                        {' '}
                                        · 2026: <b className="text-[var(--text-main)]">{origTeam}</b>
                                        {room.mode === 'm2' && origActive && (
                                            <span className="ml-1 font-bold text-amber-400">
                                                (⚡ RTM {origRtm})
                                            </span>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Right: Bid Price + Team Badge + 60 FPS Countdown */}
                        <div className="shrink-0 text-right">
                            <div className="text-[10px] font-bold tracking-wider text-[var(--text-muted)]">
                                {room.bidder ? 'CURRENT BID' : 'BASE PRICE'}
                            </div>
                            <motion.div
                                key={`${room.bidder}_${curVal}`}
                                initial={{ scale: 1.16 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                                className="font-display text-4xl leading-none font-bold text-emerald-400"
                            >
                                {formatCr(curVal)}
                            </motion.div>

                            <div className="mt-1.5 flex items-center justify-end gap-1.5">
                                {room.bidder && (
                                    <span
                                        className="rounded-lg px-2.5 py-1.5 text-xs font-extrabold text-white shadow-md"
                                        style={{ backgroundColor: leadingCol }}
                                    >
                                        {room.bidder}
                                    </span>
                                )}
                                <div
                                    ref={timerBoxRef}
                                    className="inline-flex min-w-[74px] flex-col items-center justify-center rounded-xl border-2 border-amber-400 bg-[#091430] px-2.5 py-1 text-white tabular-nums"
                                >
                                    <span
                                        ref={timerTextRef}
                                        className="font-display text-2xl leading-none font-bold text-amber-300"
                                    >
                                        {(room.bid_sec || 6).toFixed(1)}s
                                    </span>
                                    <span className="text-[9px] font-bold tracking-widest text-slate-400">
                                        {room.rtm_on ? 'RTM' : 'TIMER'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 60 FPS Countdown Progress Bar */}
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-black/35">
                        <div
                            ref={progressBarRef}
                            className="h-full w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-yellow-300 will-change-[width]"
                        />
                    </div>

                    <RtmSheet room={room} />
                </motion.div>
            </AnimatePresence>

            {/* Urgent Floating RTM Spotlight Bar */}
            {myRtmTurn && (
                <div className="fixed right-2.5 bottom-20 left-2.5 z-40 mx-auto flex max-w-[620px] items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-slate-950 shadow-xl">
                    <span className="text-xs font-extrabold">
                        {Number(room.rtm_stage || 1) === 1
                            ? '⚡ YOUR RTM DECISION — raise & use RTM, or decline'
                            : `⚡ FINAL DECISION — accept ${formatCr(room.bid)} or reject`}
                    </span>
                    <span
                        ref={rtmSecRef}
                        className="font-display text-3xl leading-none font-bold"
                    >
                        7s
                    </span>
                </div>
            )}

            {/* Fixed Mobile Thumb-Zone Bid Dock */}
            <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-accent)] bg-[#060d20]/95 px-2.5 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] backdrop-blur-md">
                <div className="mx-auto flex max-w-[640px] items-center gap-2">
                    <button
                        type="button"
                        disabled={btnDisabled}
                        onClick={() => void placeBid()}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3.5 text-lg font-extrabold text-slate-950 shadow-lg shadow-emerald-500/30 transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                        <Gavel className="h-5 w-5" />
                        {btnLabel}
                    </button>

                    <button
                        type="button"
                        onClick={() => setModalOpen(true, 'up')}
                        className="app-soft flex items-center gap-1.5 rounded-xl px-4 py-3.5 text-sm font-bold active:scale-95"
                    >
                        <List className="h-4 w-4 text-amber-400" />
                        Players
                    </button>
                </div>
            </div>
        </div>
    );
}