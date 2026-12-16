import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
    AlertTriangle,
    Bot,
    Crown,
    Flame,
    Gavel,
    List,
    Lock,
    Pause,
    Radio,
    Shield,
    TrendingUp,
    Trophy,
    Users,
    X,
    Zap,
} from 'lucide-react';
import { audio } from '../lib/audio';
import {
    getActivePlan,
    getCapHit,
    getSafeBid,
    getSquad,
    getTeamCounts,
    getTeamRtm,
    useAuctionStore,
} from '../store/useAuctionStore';
import {
    formatCr,
    nextBidIncrement,
    TEAM_COLORS,
    TEAM_NAMES,
    TEAMS,
    type Player,
    type Room,
    type TeamCode,
} from '../types/auction';

const ROLE_BADGE: Record<string, [string, string]> = {
    Batter: ['BAT', '#38bdf8'],
    BAT: ['BAT', '#38bdf8'],
    'WK-Batter': ['WK', '#f59e0b'],
    WK: ['WK', '#f59e0b'],
    'All-rounder': ['AR', '#a78bfa'],
    AR: ['AR', '#a78bfa'],
    'Bowler (pace)': ['PACE', '#f43f5e'],
    'Bowler (spin)': ['SPIN', '#ec4899'],
    BOWL: ['BOWL', '#f43f5e'],
};

function RolePills({ player }: { player: Player }) {
    const [label, color] = ROLE_BADGE[player.role] ?? ['PLAYER', '#94a3b8'];
    const isOs =
        Boolean(player.is_overseas) ||
        Boolean(player.country && player.country.toLowerCase() !== 'india');

    return (
        <span className="inline-flex items-center gap-1.5 font-mono">
            <span
                className="rounded-sm border px-2 py-0.5 text-[10px] font-black tracking-wider"
                style={{
                    backgroundColor: `${color}1f`,
                    color,
                    borderColor: `${color}55`,
                }}
            >
                {label}
            </span>
            <span
                className={`rounded-sm border px-2 py-0.5 text-[10px] font-black tracking-wider ${isOs
                        ? 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                        : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    }`}
            >
                {isOs ? `OS · ${player.country.toUpperCase()}` : 'IND'}
            </span>
        </span>
    );
}

// ==================== MID-AUCTION FRANCHISE TAKEOVER BAR ====================
function MidJoinPicker() {
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const retention = useAuctionStore((s) => s.retention);
    const getMyMember = useAuctionStore((s) => s.getMyMember);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const pickTeam = useAuctionStore((s) => s.pickTeam);

    const [claiming, setClaiming] = useState<TeamCode | null>(null);

    if (
        !room ||
        !getMyMember() ||
        getMyTeam() ||
        room.status === 'lobby' ||
        room.status === 'ended'
    ) {
        return null;
    }

    const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
    const free = TEAMS.filter(
        (t) => !members.some((m) => m.team === t && !m.removed)
    );
    if (!free.length) return null;

    return (
        <div className="hud-panel-gold hud-chamfer mb-3 space-y-2.5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300 ring-1 ring-emerald-400/40">
                        <Radio className="h-3 w-3" />
                        MID-AUCTION ENTRY
                    </span>
                    <span className="text-xs font-black tracking-wide text-white uppercase">
                        {isAiRoom
                            ? 'Take Over an Active AI Franchise'
                            : 'Claim an Open Franchise Table'}
                    </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {free.length} SEATS AVAILABLE
                </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {free.map((t) => {
                    const rt = roomTeams.find((x) => x.team === t);
                    const purse = Number(rt?.purse ?? 120);
                    const counts = getTeamCounts(roomPlayers, playersMap, t, retention);

                    return (
                        <button
                            key={t}
                            type="button"
                            disabled={claiming !== null}
                            style={{ borderTop: `3px solid ${TEAM_COLORS[t]}` }}
                            onClick={async () => {
                                setClaiming(t);
                                try {
                                    audio.click();
                                    await pickTeam(t);
                                } finally {
                                    setClaiming(null);
                                }
                            }}
                            className="hud-tile flex flex-col items-start p-2 text-left active:scale-95 disabled:opacity-50"
                        >
                            <div className="flex w-full items-center justify-between">
                                <span
                                    className="rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-black text-white"
                                    style={{ backgroundColor: TEAM_COLORS[t] }}
                                >
                                    {t}
                                </span>
                                {isAiRoom && (
                                    <span className="font-mono text-[9px] font-black text-cyan-300">
                                        AI
                                    </span>
                                )}
                            </div>
                            <div className="mt-1 font-mono tabular-nums text-[11px] font-black text-emerald-400">
                                {formatCr(purse)}
                            </div>
                            <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                {claiming === t
                                    ? 'CLAIMING...'
                                    : `SQ ${counts.total}/25 · OS ${counts.os}/8`}
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

// ==================== LATE RETENTION CARD (MID-AUCTION UNSOLD ONLY) ====================
function LateRetentionCard() {
    const room = useAuctionStore((s) => s.room);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const retLock = useAuctionStore((s) => s.retLock);
    const lateRetOpen = useAuctionStore((s) => s.lateRetOpen);
    const latePicks = useAuctionStore((s) => s.latePicks);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const toggleLatePick = useAuctionStore((s) => s.toggleLatePick);
    const commitLateRetention = useAuctionStore((s) => s.commitLateRetention);
    const lockRetention = useAuctionStore((s) => s.lockRetention);
    const setLateRetOpen = useAuctionStore((s) => s.setLateRetOpen);

    const [saving, setSaving] = useState(false);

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

    const myRt = roomTeams.find((rt) => rt.team === myTeam);
    if (
        myRt?.ret_done ||
        retLock.some((x) => x.team === myTeam) ||
        getSquad(roomPlayers, myTeam).length > 0
    ) {
        return null;
    }

    // Only show franchise players who are strictly unauctioned (not sold, not live, not retained)
    const avail = Object.values(playersMap).filter((p) => {
        const pidStr = String(p.id);
        const belongsToTeam =
            p.team26 === myTeam || p.cur_team === myTeam || p.prev_team === myTeam;
        if (!belongsToTeam) return false;
        if (room.cur && String(room.cur) === pidStr) return false;
        return roomPlayers.some(
            (rp) =>
                (String(rp.pid) === pidStr || String(rp.player_id) === pidStr) &&
                rp.status === 'pending' &&
                !rp.is_retained &&
                !rp.team
        );
    });

    if (!avail.length && !lateRetOpen) return null;

    const plan = getActivePlan(room, selectedRetPlan);
    const picks = latePicks.slice(0, 6);
    const cost = picks.reduce<number>((acc, pid, idx) => {
        const pl = playersMap[String(pid)];
        return acc + getCapHit(plan, idx, pl);
    }, 0);
    const rtmLeft = Math.max(0, 6 - picks.length);

    return (
        <div className="hud-panel-gold hud-chamfer mb-3 space-y-2.5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono font-black text-white uppercase">
                    <Lock className="h-3.5 w-3.5 text-amber-400" />
                    Late Retention Desk — {myTeam}
                </span>
                <span className="font-mono tabular-nums text-[11px] font-black text-amber-400">
                    {picks.length}/6 RET · {rtmLeft} RTM CARDS
                </span>
            </div>

            <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {avail.length ? (
                    avail.map((p) => {
                        const idx = picks.findIndex((x) => String(x) === String(p.id));
                        const selected = idx > -1;
                        const slotCost = selected ? getCapHit(plan, idx, p) : 0;

                        return (
                            <button
                                key={String(p.id)}
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                    audio.click();
                                    toggleLatePick(p.id);
                                }}
                                className={`rounded-sm border px-2.5 py-1.5 font-mono text-[11px] font-bold transition active:scale-95 ${selected
                                        ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                                        : 'border-white/12 bg-black/45 text-slate-200 hover:border-cyan-400/50'
                                    }`}
                            >
                                {selected ? `S${idx + 1} (₹${slotCost}Cr) · ` : '+ '}
                                {p.name}
                            </button>
                        );
                    })
                ) : (
                    <span className="text-xs text-[var(--text-muted)]">
                        No unauctioned franchise players remain. Confirm to lock all 6 RTM cards.
                    </span>
                )}
            </div>

            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                        setSaving(true);
                        try {
                            audio.click();
                            await commitLateRetention();
                        } finally {
                            setSaving(false);
                        }
                    }}
                    className="paddle-btn flex-1 px-3 py-2 text-xs"
                >
                    {saving
                        ? 'SAVING...'
                        : `Confirm Retentions (${picks.length} · ₹${cost}Cr · ${rtmLeft} RTM)`}
                </button>
                <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                        setSaving(true);
                        try {
                            audio.click();
                            setLateRetOpen(false);
                            await lockRetention();
                        } finally {
                            setSaving(false);
                        }
                    }}
                    className="hud-btn-secondary px-3.5 py-2 text-[11px]"
                >
                    Skip (6 RTMs)
                </button>
            </div>
        </div>
    );
}

// ==================== RTM CHALLENGE CONTROL SHEET ====================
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
            <div className="mt-3 space-y-2.5 rounded-sm border border-amber-400/80 bg-amber-950/30 p-3.5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-black tracking-wider text-amber-300 uppercase">
                        <Zap className="h-4 w-4" />
                        RTM Stage 1 — {room.rtm_team} Challenge Window
                    </div>
                    <span className="font-mono tabular-nums text-[10px] font-bold text-slate-300">
                        WINNING BID: {formatCr(curBid)}
                    </span>
                </div>

                <p className="text-xs text-[var(--text-muted)]">
                    <b className="text-white">{room.bidder}</b> holds the highest bid at{' '}
                    <b className="text-emerald-400">{formatCr(curBid)}</b>.{' '}
                    <b className="text-amber-300">{room.rtm_team}</b> can match/raise via RTM or
                    decline.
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
                                    className="hud-btn-secondary px-2.5 py-1.5 font-mono text-[11px] active:scale-95"
                                >
                                    {delta === 0 ? `MATCH ${formatCr(curBid)}` : `+${delta} CR`}
                                </button>
                            ))}
                            <input
                                type="number"
                                step={0.25}
                                min={curBid}
                                value={raiseVal}
                                onChange={(e) => setRaiseVal(e.target.value)}
                                className="w-24 rounded-sm border border-amber-400/50 bg-black/65 px-2.5 py-1.5 font-mono tabular-nums text-xs font-black text-amber-300 outline-none"
                            />
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => void rtmRaise(Number(raiseVal))}
                                className="paddle-btn flex-1 py-2.5 text-xs"
                            >
                                Exercise RTM at {formatCr(Number(raiseVal) || curBid)}
                            </button>
                            <button
                                type="button"
                                onClick={() => void rtmRespond(false)}
                                className="hud-btn-secondary px-4 py-2.5 text-xs"
                            >
                                Decline
                            </button>
                        </div>
                    </>
                ) : (
                    <p className="font-mono text-[11px] font-bold text-amber-200/80 uppercase">
                        Standby — Awaiting {room.rtm_team} RTM decision...
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="mt-3 space-y-2.5 rounded-sm border border-emerald-400/80 bg-emerald-950/30 p-3.5">
            <div className="flex items-center gap-1.5 font-mono text-xs font-black tracking-wider text-emerald-300 uppercase">
                <Zap className="h-4 w-4" />
                RTM Stage 2 — {room.bidder} Final Match Decision
            </div>
            <p className="text-xs text-[var(--text-muted)]">
                <b className="text-amber-300">{room.rtm_team}</b> countered with an RTM price of{' '}
                <b className="tabular-nums text-emerald-400">{formatCr(curBid)}</b>.
            </p>
            {myTeam === room.bidder ? (
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => void rtmRespond(true)}
                        className="flex-1 rounded-sm bg-emerald-500 py-2.5 font-mono text-xs font-black tracking-wider text-slate-950 uppercase transition hover:brightness-110 active:scale-95"
                    >
                        Accept &amp; Sign ({formatCr(curBid)})
                    </button>
                    <button
                        type="button"
                        onClick={() => void rtmRespond(false)}
                        className="hud-btn-secondary px-4 py-2.5 text-xs"
                    >
                        Yield to {room.rtm_team}
                    </button>
                </div>
            ) : (
                <p className="font-mono text-[11px] font-bold text-emerald-200/80 uppercase">
                    Standby — Awaiting {room.bidder} final verdict...
                </p>
            )}
        </div>
    );
}

// ==================== LIVE ONLINE BROADCAST STAGE ====================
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
    const getTeamPurse = useAuctionStore((s) => s.getTeamPurse);
    const isTeamAi = useAuctionStore((s) => s.isTeamAi);
    const placeBid = useAuctionStore((s) => s.placeBid);
    const setModalOpen = useAuctionStore((s) => s.setModalOpen);
    const setActiveTab = useAuctionStore((s) => s.setActiveTab);

    const [inspectTeam, setInspectTeam] = useState<TeamCode | null>(null);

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
                        Math.min(100, (left / 1200) * 100)
                    )}%`;
                }
                if (Boolean(target) && left <= 0 && r.status === 'live' && r.phase !== 'retention') {
                    void st.pullRoomFast();
                }
                lastKeyRef.current = '';
                lastTickSecRef.current = null;
                document.title =
                    r.status === 'ended'
                        ? 'AUCTION ENDED | IPL Mega Auction'
                        : 'IPL Mega Auction 2027';
                return;
            }

            const paused = r.status === 'paused';
            const key = `${r.cur}|${r.bidder || ''}|${r.rtm_stage || 0}|${r.ends_at || ''}`;
            const maxMs = ((r.rtm_on ? 7 : r.bid_sec) || 8) * 1000;
            let rawLeft = paused
                ? Number(r.left_ms || 0)
                : r.ends_at
                    ? Date.parse(String(r.ends_at)) - st.serverNow()
                    : maxMs;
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
                rtmSecRef.current.textContent = paused ? 'PAUSED' : `${sec}s`;
            }

            if (urgent) {
                if (lastTickSecRef.current !== sec) {
                    lastTickSecRef.current = sec;
                    audio.tick(sec);
                }
            } else {
                lastTickSecRef.current = null;
            }

            if (!paused && Boolean(r.ends_at) && rawLeft <= 0) {
                void st.pullRoomFast();
            }

            const p = st.playersMap[String(r.cur)];
            if (p) {
                const displayAmt = Number(r.bidder ? r.bid : (p.base ?? p.base_price) ?? 0);
                const prefix = paused
                    ? '[PAUSED] '
                    : `[${String(Math.max(0, sec)).padStart(2, '0')}s] `;
                const rtmTag = r.rtm_on ? 'RTM ' : '';
                const nextTitle = `${prefix}${rtmTag}${formatCr(displayAmt)} - ${p.name}`;
                if (document.title !== nextTitle) document.title = nextTitle;
            }
        };

        rafId = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(rafId);
    }, []);

    if (!room) return null;

    const myTeam = getMyTeam();
    const activePlan = getActivePlan(room, selectedRetPlan);
    const soldTotal = roomPlayers.filter((rp) => rp.status === 'sold').length;
    const inspectedSquad = inspectTeam
        ? getSquad(roomPlayers, inspectTeam, playersMap, retention)
        : [];

    if (room.status === 'ended') {
        return (
            <div className="hud-panel-gold hud-chamfer hud-scanline space-y-3 p-8 text-center">
                <Trophy className="mx-auto h-10 w-10 text-amber-400" />
                <div className="font-broadcast text-5xl leading-none font-bold text-white">
                    AUCTION <span className="text-amber-400">CONCLUDED</span>
                </div>
                <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
                    All player sets are finalized. Open the Squads &amp; Telemetry desk to review
                    franchise ratings, pick your Playing XI, or run the season simulator.
                </p>
                <button
                    type="button"
                    onClick={() => setActiveTab('sq')}
                    className="paddle-btn mt-2 px-7 py-3 text-xs"
                >
                    Open Squads &amp; Leaderboard
                </button>
            </div>
        );
    }

    const player = room.cur ? playersMap[String(room.cur)] : null;

    // ==================== SOLD / UNSOLD / TRANSITION PLATE ====================
    if (!player) {
        const resPlayerName = room.res_pid ? playersMap[String(room.res_pid)]?.name ?? '' : '';
        const isSold = room.res_kind === 'sold';
        const isUnsold = room.res_kind === 'unsold';
        const winnerTeam = room.res_team as TeamCode | null;
        const winnerColor = winnerTeam ? TEAM_COLORS[winnerTeam] : '#10b981';

        const nextPending = roomPlayers
            .filter(
                (x) =>
                    x.status === 'pending' &&
                    !x.is_retained &&
                    !x.team &&
                    String(x.pid) !== String(room.cur)
            )
            .map((x) => playersMap[String(x.pid)])
            .filter((x): x is Player => Boolean(x))
            .sort(
                (a, b) =>
                    Number((a.set_order ?? a.set_no) ?? 1) -
                    Number((b.set_order ?? b.set_no) ?? 1)
            )[0];
        const nextSetName = nextPending
            ? nextPending.set_name || `Set ${(nextPending.set_order ?? nextPending.set_no) ?? 1}`
            : 'Auction complete';

        return (
            <div className="space-y-3 pb-24">
                <MidJoinPicker />
                <LateRetentionCard />

                <motion.div
                    key={`${room.res_kind}_${room.res_pid}`}
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                    className="hud-panel-gold hud-chamfer stamp-slam space-y-3 p-7 text-center"
                    style={{
                        borderColor: isSold
                            ? winnerColor
                            : isUnsold
                                ? '#e11d48'
                                : 'rgba(240, 180, 58, 0.55)',
                    }}
                >
                    {isSold ? (
                        <>
                            <div
                                className="mx-auto inline-flex items-center gap-1.5 rounded-sm px-4 py-1 font-mono text-xs font-black tracking-[0.22em] text-white uppercase"
                                style={{ backgroundColor: winnerColor }}
                            >
                                <Gavel className="h-3.5 w-3.5" />
                                HAMMER DOWN — SOLD
                            </div>
                            <div className="font-broadcast text-5xl leading-none font-bold text-white sm:text-6xl">
                                {resPlayerName}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-sm font-black">
                                {winnerTeam && (
                                    <span
                                        className="rounded-sm px-2.5 py-0.5 text-xs text-white"
                                        style={{ backgroundColor: winnerColor }}
                                    >
                                        {winnerTeam}
                                    </span>
                                )}
                                <span className="text-slate-300">
                                    {winnerTeam ? TEAM_NAMES[winnerTeam].toUpperCase() : 'FRANCHISE'}
                                </span>
                                <span className="tabular-nums text-emerald-400">
                                    {formatCr(room.res_price ?? 0)}
                                </span>
                            </div>
                        </>
                    ) : isUnsold ? (
                        <>
                            <div className="mx-auto inline-flex items-center gap-1.5 rounded-sm bg-rose-600 px-4 py-1 font-mono text-xs font-black tracking-[0.22em] text-white uppercase">
                                PASSED — UNSOLD
                            </div>
                            <div className="font-broadcast text-5xl leading-none font-bold text-white">
                                {resPlayerName}
                            </div>
                        </>
                    ) : (
                        <div className="inline-flex items-center gap-2 font-mono text-xs font-black tracking-widest text-amber-300 uppercase">
                            <Radio className="h-4 w-4 animate-pulse" />
                            PREPARING NEXT RANDOM DRAW — {nextSetName}
                        </div>
                    )}

                    {room.res_setdone && (
                        <div className="font-mono text-[11px] font-bold text-cyan-300 uppercase">
                            SET COMPLETE · NEXT UP: {nextSetName}
                        </div>
                    )}

                    <div className="mx-auto mt-2 h-1.5 max-w-md overflow-hidden rounded-sm bg-black/50">
                        <div
                            ref={resBarRef}
                            className="h-full w-full bg-gradient-to-r from-cyan-400 via-amber-400 to-emerald-400"
                        />
                    </div>

                    {room.status === 'paused' && (
                        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-amber-300 uppercase">
                            <Pause className="h-3.5 w-3.5" />
                            AUCTION PAUSED BY HOST
                        </div>
                    )}
                </motion.div>
            </div>
        );
    }

    // ==================== ACTIVE LOT CALCULATIONS ====================
    const baseVal = Number((player.base ?? player.base_price) ?? 0.5);
    const curVal = Number(room.bidder ? room.bid : baseVal);
    const nextBid = room.bidder
        ? Number((Number(room.bid) + nextBidIncrement(Number(room.bid))).toFixed(2))
        : baseVal;
    const jumpOneBid = Number((Math.max(curVal, nextBid) + 1).toFixed(2));
    const leadingCol = room.bidder ? TEAM_COLORS[room.bidder] : '#f0b43a';
    const isLeading = Boolean(myTeam && room.bidder === myTeam);
    const watched = Boolean(watchlist[String(player.id)]);
    const wLimit = Number(watchMax[String(player.id)] || 0);
    const overLimit = watched && wLimit > 0 && curVal > wLimit;
    const isWar = Boolean(room.bidder) && (Number(room.bid) >= 10 || lotBids.length >= 6);

    const setOrder = Number((player.set_order ?? player.set_no) ?? 1);
    const leftInSet = roomPlayers.filter((x) => {
        if (x.status !== 'pending' || x.is_retained || Boolean(x.team)) return false;
        const pl = playersMap[String(x.pid)];
        const sNum = Number(((pl?.set_order ?? pl?.set_no) ?? x.set_no) ?? 1);
        return sNum === setOrder;
    }).length;

    const origTeam = (player.team26 || player.cur_team || player.prev_team || null) as TeamCode | null;
    const origActive = Boolean(
        origTeam && members.some((m) => m.team === origTeam && !m.removed)
    );
    const origRtm = origTeam ? getTeamRtm(roomTeams, origTeam, retention, activePlan) : 0;

    const myPurse = myTeam ? getTeamPurse(myTeam) : 0;
    const mySafeBid = myTeam
        ? getSafeBid(roomTeams, roomPlayers, playersMap, myTeam, retention)
        : 0;
    const myCounts = myTeam
        ? getTeamCounts(roomPlayers, playersMap, myTeam, retention)
        : null;

    const isPlayerOs =
        Boolean(player.is_overseas) ||
        Boolean(player.country && player.country.toLowerCase() !== 'india');
    const squadFull = Boolean(myCounts && myCounts.total >= 25);
    const osFull = Boolean(isPlayerOs && myCounts && myCounts.os >= 8);

    const btnDisabled =
        isBidding ||
        !myTeam ||
        room.status !== 'live' ||
        isLeading ||
        Boolean(room.rtm_on) ||
        squadFull ||
        osFull ||
        myPurse < nextBid;

    const jumpDisabled = btnDisabled || myPurse < jumpOneBid;

    const btnLabel =
        room.status === 'paused'
            ? 'AUCTION PAUSED'
            : !myTeam
                ? 'CLAIM A FRANCHISE TO BID'
                : isLeading
                    ? 'LEADING BID — STANDING BY'
                    : squadFull
                        ? 'SQUAD FULL (25/25)'
                        : osFull
                            ? 'OVERSEAS FULL (8/8)'
                            : isBidding
                                ? 'PLACING BID...'
                                : myPurse < nextBid
                                    ? 'INSUFFICIENT PURSE'
                                    : `RAISE PADDLE · ${formatCr(nextBid)}`;

    const myRtmTurn =
        Boolean(room.rtm_on) &&
        Boolean(myTeam) &&
        ((Number(room.rtm_stage || 1) === 1 && myTeam === room.rtm_team) ||
            (Number(room.rtm_stage || 1) === 2 && myTeam === room.bidder));

    return (
        <div className="space-y-3 pb-28">
            <MidJoinPicker />
            <LateRetentionCard />

            {/* PRIMARY BROADCAST FLOOR CARD */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={String(player.id)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.16 }}
                    className={`hud-panel-gold hud-chamfer overflow-hidden transition-colors duration-200 ${isWar ? 'war-pulse' : ''
                        }`}
                    style={{
                        borderColor: leadingCol,
                        backgroundImage: room.bidder
                            ? `radial-gradient(circle at top right, ${leadingCol}26, var(--surface-2) 68%)`
                            : undefined,
                    }}
                >
                    {/* DYNAMIC FRANCHISE ACCENT RAIL */}
                    <div
                        className="h-1 w-full transition-colors duration-200"
                        style={{ backgroundColor: leadingCol }}
                    />

                    <div className="space-y-3 p-4">
                        {/* STATUS HEADER STRIP */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-black">
                                <span className="inline-flex items-center gap-1.5 rounded-sm bg-rose-600/20 px-2 py-0.5 text-rose-400 ring-1 ring-rose-500/40">
                                    <span className="live-dot h-1.5 w-1.5 rounded-full bg-rose-500" />
                                    {room.status === 'paused' ? 'PAUSED' : 'ON AIR'}
                                </span>
                                {isWar && (
                                    <span className="inline-flex items-center gap-1 rounded-sm bg-gradient-to-r from-rose-600 to-amber-500 px-2 py-0.5 text-white">
                                        <Flame className="h-3 w-3" />
                                        BIDDING WAR
                                    </span>
                                )}
                                <span className="rounded-sm bg-amber-400/15 px-2 py-0.5 text-amber-300 ring-1 ring-amber-400/35">
                                    SET {setOrder}/14 · {(player.set_name || 'POOL').toUpperCase()} ({leftInSet} LEFT)
                                </span>
                            </div>

                            <RolePills player={player} />
                        </div>

                        {watched && (
                            <div
                                className={`flex items-center gap-2 rounded-sm border px-3 py-1.5 font-mono text-[11px] font-black uppercase ${overLimit
                                        ? 'border-rose-400 bg-rose-950/75 text-rose-200'
                                        : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
                                    }`}
                            >
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                {overLimit
                                    ? `WATCHLIST ALERT — EXCEEDS YOUR ${formatCr(wLimit)} CEILING`
                                    : `WATCHLIST TARGET${wLimit > 0 ? ` · MAX BUDGET ${formatCr(wLimit)}` : ''}`}
                            </div>
                        )}

                        {/* TWO-COLUMN BROADCAST STAGE (IDENTITY + PODIUM) */}
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            {/* LEFT: PLAYER LOWER-THIRD PLATE (7 COLS) */}
                            <div className="flex flex-col justify-between space-y-3 lg:col-span-7">
                                <div>
                                    <h2 className="font-broadcast text-5xl leading-[0.94] font-bold tracking-wide text-white sm:text-6xl">
                                        {player.name}
                                    </h2>

                                    <div className="mt-3 grid grid-cols-3 gap-2">
                                        <div className="hud-tile px-3 py-2">
                                            <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                                BASE PRICE
                                            </div>
                                            <div className="font-mono tabular-nums text-sm font-black text-white">
                                                {formatCr(baseVal)}
                                            </div>
                                        </div>
                                        <div className="hud-tile px-3 py-2">
                                            <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                                SCOUT OVR
                                            </div>
                                            <div className="font-mono tabular-nums text-sm font-black text-amber-300">
                                                {player.rating ?? 82} / 99
                                            </div>
                                        </div>
                                        <div className="hud-tile px-3 py-2">
                                            <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                                PREVIOUS TEAM
                                            </div>
                                            <div className="flex items-center gap-1 font-mono text-sm font-black text-cyan-300">
                                                <span>{origTeam || 'POOL'}</span>
                                                {room.mode === 'm2' && origActive && origRtm > 0 && (
                                                    <span className="rounded-sm bg-amber-400/20 px-1 text-[9px] text-amber-300">
                                                        RTM {origRtm}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* LIVE BID TAPE */}
                                <div className="rounded-sm border border-white/10 bg-black/45 p-2.5">
                                    <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-black text-slate-400">
                                        <span className="inline-flex items-center gap-1">
                                            <TrendingUp className="h-3 w-3 text-cyan-400" />
                                            LIVE BIDDING TAPE
                                        </span>
                                        <span className="tabular-nums">{lotBids.length} BIDS</span>
                                    </div>
                                    {lotBids.length === 0 ? (
                                        <div className="font-mono text-[11px] text-slate-500">
                                            Awaiting opening paddle at {formatCr(baseVal)}...
                                        </div>
                                    ) : (
                                        <div className="space-y-1">
                                            {lotBids.slice(0, 4).map((b, i) => (
                                                <div
                                                    key={`${b.team}-${b.amount}-${b.ts}-${i}`}
                                                    className={`flex items-center justify-between font-mono text-[11px] ${i === 0
                                                            ? 'font-black text-white'
                                                            : 'text-slate-400'
                                                        }`}
                                                >
                                                    <span className="flex items-center gap-1.5">
                                                        <span
                                                            className="inline-block h-2 w-2 rounded-full"
                                                            style={{
                                                                backgroundColor:
                                                                    TEAM_COLORS[b.team],
                                                            }}
                                                        />
                                                        <span>
                                                            {b.team}{' '}
                                                            {b.team === myTeam
                                                                ? '(YOU)'
                                                                : isTeamAi(b.team)
                                                                    ? '(AI)'
                                                                    : ''}
                                                        </span>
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

                            {/* RIGHT: BID PODIUM & 60 FPS LED HAMMER CLOCK (5 COLS) */}
                            <div className="flex flex-col justify-between space-y-3 rounded-sm border border-white/10 bg-black/40 p-3.5 lg:col-span-5">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="font-mono text-[10px] font-black tracking-widest text-[var(--text-muted)] uppercase">
                                            {room.bidder ? 'CURRENT BID' : 'OPENING BASE'}
                                        </div>
                                        <motion.div
                                            key={`${room.bidder}_${curVal}`}
                                            initial={{ scale: 1.12 }}
                                            animate={{ scale: 1 }}
                                            transition={{
                                                type: 'spring',
                                                stiffness: 440,
                                                damping: 22,
                                            }}
                                            className="font-broadcast tabular-nums text-5xl leading-none font-bold text-emerald-400 sm:text-6xl"
                                        >
                                            {formatCr(curVal)}
                                        </motion.div>
                                    </div>

                                    <div
                                        ref={timerBoxRef}
                                        className="inline-flex min-w-[84px] flex-col items-center justify-center rounded-sm border border-amber-400/70 bg-slate-950/90 px-2.5 py-1.5 text-white tabular-nums"
                                    >
                                        <span className="font-mono text-[9px] font-black tracking-widest text-slate-400">
                                            {room.rtm_on ? 'RTM' : 'HAMMER'}
                                        </span>
                                        <span
                                            ref={timerTextRef}
                                            className="font-broadcast text-3xl leading-none font-bold text-amber-300"
                                        >
                                            {(room.bid_sec || 8).toFixed(1)}s
                                        </span>
                                    </div>
                                </div>

                                {/* LEADING FRANCHISE BANNER */}
                                <div className="flex items-center justify-between rounded-sm border border-white/10 bg-white/[0.03] px-3 py-2">
                                    {room.bidder ? (
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="rounded-sm px-2.5 py-0.5 font-mono text-xs font-black text-white"
                                                style={{ backgroundColor: leadingCol }}
                                            >
                                                {room.bidder}
                                            </span>
                                            <span className="text-xs font-bold text-white">
                                                {isLeading
                                                    ? 'YOUR TABLE LEADS'
                                                    : `${TEAM_NAMES[room.bidder]}`}
                                            </span>
                                        </div>
                                    ) : (
                                        <span className="font-mono text-[11px] font-bold text-amber-300 uppercase">
                                            NO PADDLE RAISED
                                        </span>
                                    )}
                                    {room.bidder && isTeamAi(room.bidder) && (
                                        <span className="inline-flex items-center gap-1 rounded-sm bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-cyan-300">
                                            <Bot className="h-2.5 w-2.5" />
                                            AI
                                        </span>
                                    )}
                                </div>

                                {/* 60 FPS COUNTDOWN BAR */}
                                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
                                    <div
                                        ref={progressBarRef}
                                        className="h-full w-full bg-gradient-to-r from-emerald-400 via-amber-400 to-cyan-400 will-change-[width]"
                                    />
                                </div>

                                {/* YOUR FRANCHISE PURSE STRIP */}
                                {myTeam && myCounts && (
                                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                                        <div className="rounded-sm border border-white/10 bg-black/50 px-2.5 py-1.5">
                                            <div className="text-[9px] text-[var(--text-muted)]">
                                                {myTeam} PURSE
                                            </div>
                                            <div className="tabular-nums font-black text-emerald-400">
                                                {formatCr(myPurse)}
                                            </div>
                                        </div>
                                        <div className="rounded-sm border border-white/10 bg-black/50 px-2.5 py-1.5">
                                            <div className="text-[9px] text-[var(--text-muted)]">
                                                SAFE MAX · SQ
                                            </div>
                                            <div className="tabular-nums font-black text-slate-200">
                                                {formatCr(mySafeBid)} · {myCounts.total}/25
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <RtmSheet room={room} />
                    </div>
                </motion.div>
            </AnimatePresence>

            {/* 10-FRANCHISE OWNERS' TABLE STRIP */}
            <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-widest text-slate-300 uppercase">
                        <Radio className="h-3.5 w-3.5 text-cyan-400" />
                        OWNERS&apos; TABLE TELEMETRY — TAP TO AUDIT SQUAD
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-slate-400">
                        {soldTotal} SOLD
                    </span>
                </div>

                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {TEAMS.map((t) => {
                        const purse = getTeamPurse(t);
                        const counts = getTeamCounts(roomPlayers, playersMap, t, retention);
                        const rtm = getTeamRtm(roomTeams, t, retention, activePlan);
                        const isAi = isTeamAi(t);
                        const isMine = myTeam === t;
                        const isLead = room.bidder === t;
                        const isSelected = inspectTeam === t;

                        return (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setInspectTeam((cur) => (cur === t ? null : t))}
                                style={{
                                    borderTop: `3px solid ${TEAM_COLORS[t]}`,
                                    boxShadow: isLead
                                        ? `0 0 18px -4px ${TEAM_COLORS[t]}`
                                        : undefined,
                                }}
                                className={`hud-panel min-w-[116px] shrink-0 p-2.5 text-left transition ${isSelected
                                        ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                                        : isLead
                                            ? 'border-amber-400'
                                            : 'hover:border-white/25'
                                    }`}
                            >
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1 font-mono text-xs font-black text-white">
                                        {isMine ? (
                                            <Crown className="h-3 w-3 text-amber-400" />
                                        ) : isAi ? (
                                            <Bot className="h-3 w-3 text-cyan-400" />
                                        ) : (
                                            <Shield className="h-3 w-3 text-slate-400" />
                                        )}
                                        {t}
                                    </span>
                                    {isLead && (
                                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                                    )}
                                </div>
                                <div className="mt-1 font-mono tabular-nums text-xs font-black text-emerald-400">
                                    {formatCr(purse)}
                                </div>
                                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                    SQ {counts.total}/25 · OS {counts.os}/8
                                </div>
                                {room.mode === 'm2' && (
                                    <div className="mt-0.5 font-mono text-[9px] font-bold text-amber-300">
                                        RTM {rtm}
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* LIVE FRANCHISE SQUAD INSPECTOR */}
            {inspectTeam && (
                <div className="hud-panel-gold hud-chamfer p-3.5">
                    <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
                        <div className="flex items-center gap-2">
                            <span
                                className="rounded-sm px-2 py-0.5 font-mono text-xs font-black text-white"
                                style={{ backgroundColor: TEAM_COLORS[inspectTeam] }}
                            >
                                {inspectTeam}
                            </span>
                            <span className="text-xs font-black tracking-wide text-white uppercase">
                                {TEAM_NAMES[inspectTeam]} — Live Roster ({inspectedSquad.length}/25)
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

                    {inspectedSquad.length === 0 ? (
                        <div className="flex items-center gap-2 font-mono text-xs text-slate-400">
                            <Users className="h-4 w-4" />
                            No players signed or retained by {inspectTeam} yet. Purse:{' '}
                            {formatCr(getTeamPurse(inspectTeam))}.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                            {inspectedSquad.map((item) => (
                                <div
                                    key={`${inspectTeam}-${item.pid}`}
                                    className="flex items-center justify-between rounded-sm border border-white/10 bg-black/45 px-3 py-2 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="truncate font-bold text-white">
                                                {item.player?.name || `Player #${item.pid}`}
                                            </span>
                                            {(item.is_retained || item.status === 'retained') && (
                                                <span className="rounded-sm bg-cyan-500/20 px-1 py-0.5 font-mono text-[8px] font-black text-cyan-300">
                                                    RET
                                                </span>
                                            )}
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

            {/* URGENT FLOATING RTM SPOTLIGHT BAR */}
            {myRtmTurn && (
                <div className="fixed right-2.5 bottom-20 left-2.5 z-40 mx-auto flex max-w-[680px] items-center justify-between gap-2 rounded-sm border border-amber-300 bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-slate-950 shadow-2xl">
                    <span className="flex items-center gap-1.5 font-mono text-xs font-black uppercase">
                        <Zap className="h-4 w-4 shrink-0" />
                        {Number(room.rtm_stage || 1) === 1
                            ? 'YOUR RTM TURN — RAISE & MATCH OR DECLINE'
                            : `FINAL DECISION — ACCEPT ${formatCr(room.bid)} OR YIELD`}
                    </span>
                    <span
                        ref={rtmSecRef}
                        className="font-broadcast tabular-nums text-3xl leading-none font-bold"
                    >
                        7s
                    </span>
                </div>
            )}

            {/* FIXED BOTTOM BROADCAST BID DOCK */}
            <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-amber-400/35 bg-[#040812]/95 px-2.5 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
                <div className="mx-auto flex max-w-[760px] items-center gap-2">
                    <button
                        type="button"
                        disabled={btnDisabled}
                        onClick={() => void placeBid()}
                        className="paddle-btn flex flex-1 items-center justify-center gap-2 py-3.5 text-sm sm:text-base"
                    >
                        <Gavel className="h-5 w-5" />
                        {btnLabel}
                    </button>

                    {myTeam && !room.rtm_on && (
                        <button
                            type="button"
                            disabled={jumpDisabled}
                            onClick={() => void placeBid(jumpOneBid)}
                            className="hud-btn-secondary hidden px-3.5 py-3.5 font-mono text-xs sm:inline-flex"
                            title={`Jump bid directly to ${formatCr(jumpOneBid)}`}
                        >
                            +1 CR ({formatCr(jumpOneBid)})
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setModalOpen(true, 'up')}
                        className="hud-btn-secondary inline-flex items-center gap-1.5 px-4 py-3.5 text-xs"
                    >
                        <List className="h-4 w-4 text-amber-400" />
                        POOL
                    </button>
                </div>
            </div>
        </div>
    );
}