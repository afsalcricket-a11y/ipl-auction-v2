import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
    AlertTriangle,
    Bot,
    ChevronDown,
    ChevronUp,
    Clock,
    FastForward,
    Flame,
    Gavel,
    History,
    List,
    Mic,
    MicOff,
    Pause,
    Plane,
    Play,
    Radio,
    RotateCcw,
    SkipForward,
    Star,
    TrendingUp,
    Trophy,
    Users,
    Volume2,
    VolumeX,
    X,
    XCircle,
    Zap,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { haptics } from '../lib/haptics';
import {
    announceBid,
    announceGoingOnce,
    announceLot,
    announceSold,
    announceUnsold,
    getVoiceEnabled,
    isVoiceSupported,
    setVoiceEnabled,
    stopVoice,
} from '../lib/voiceAuctioneer';
import {
    computePlayerMarketGuide,
    getMarketScoutSignal,
    loadShortlistSnapshot,
    persistShortlistSnapshot,
} from '../lib/scoutIntel';
import {
    buildSquadAdvice,
    getPlayerTacticalTags,
    loadScoutScore,
    PREDICTION_BANDS,
    resolveActualBand,
    saveScoutScore,
    type PredictionBand,
} from '../lib/squadAdvisor';
import {
    getActivePlan,
    getSquad,
    getTeamCounts,
    getTeamRtm,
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
    type Room,
    type TeamCode,
} from '../types/auction';
import { getCountryCode, PlayerPhoto, TeamShield } from './PlayerPhoto';
import { FranchiseOverviewModal, type FranchiseOverviewData } from './FranchiseViews';
import { LiveTeamInspector } from './LiveTeamInspector';
import {
    AuctionPoolDrawer,
    type PoolTrackerEntry,
    type PoolTrackerTab,
} from './AuctionPoolDrawer';
import { PostAuctionHub, type PostAuctionTab } from './PostAuctionHub';
import {
    LiveReactionsOverlay,
    ReactionBar,
    useLiveReactions,
} from './LiveReactionsOverlay';
import { ShortlistPlannerModal } from './ShortlistPlannerModal';
import { MastheadUtilityControls } from './QuickRulesModal';

function splitPlayerName(fullName: string): { first: string; last: string } {
    const parts = (fullName || 'Unknown Player').trim().split(/\s+/);
    if (parts.length <= 1) return { first: '', last: parts[0] || '' };
    return {
        first: parts.slice(0, -1).join(' '),
        last: parts[parts.length - 1],
    };
}

function getRatings(player: Player): { ovr: number; bat: number; bowl: number } {
    const raw = player as Player & Record<string, any>;
    const ovr = Number(player.rating ?? 82);
    const r = (player.role || '').toUpperCase();
    const isWk = r.includes('WK');
    const isAr = r === 'AR' || r.includes('ALL');
    const isBowl = r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN');
    const bat =
        Number(raw.bat_ovr ?? raw.bat_rating) ||
        (isAr ? ovr : isBowl ? Math.max(28, ovr - 40) : Math.min(99, ovr + 1));
    const bowl =
        Number(raw.bowl_ovr ?? raw.bowl_rating) ||
        (isBowl
            ? Math.min(99, ovr + 1)
            : isAr
                ? Math.max(50, ovr - 5)
                : isWk
                    ? 22
                    : Math.max(24, ovr - 46));
    return { ovr, bat, bowl };
}

// ==================== MID-AUCTION FRANCHISE TAKEOVER ====================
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
        <div className="ipl-panel-accent mb-2 space-y-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="ipl-skew-right bg-[#00b8ff] px-2.5 py-0.5 font-mono text-[10px] font-black text-[#041024]">
                        MID-AUCTION TAKEOVER
                    </span>
                    <span className="text-xs font-extrabold text-white uppercase">
                        {isAiRoom ? 'Claim an Active AI Franchise' : 'Select an Open Franchise'}
                    </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {free.length} OPEN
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
                            onClick={async () => {
                                setClaiming(t);
                                try {
                                    audio.click();
                                    await pickTeam(t);
                                } finally {
                                    setClaiming(null);
                                }
                            }}
                            className="hud-tile flex items-center gap-2 p-2 text-left active:scale-95 disabled:opacity-50"
                        >
                            <TeamShield team={t} size="sm" />
                            <div className="min-w-0">
                                <div className="font-mono tabular-nums text-[11px] font-black text-[#f5c542]">
                                    {purse.toFixed(2)} Cr
                                </div>
                                <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                    {claiming === t ? 'JOINING...' : `SQ ${counts.total}/25`}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

// ==================== LATE RETENTION LOCKED MID-AUCTION ====================
function LateRetentionCard() {
    return null;
}

// ==================== RTM CHALLENGE SHEET ====================
function RtmSheet({ room }: { room: Room }) {
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const isTeamAi = useAuctionStore((s) => s.isTeamAi);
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
    const rtmTeamIsAi = Boolean(room.rtm_team && isTeamAi(room.rtm_team as TeamCode));
    const bidderIsAi = Boolean(room.bidder && isTeamAi(room.bidder));
    const isPaused = room.status === 'paused';

    if (stage === 1) {
        return (
            <div className="ipl-panel border-[#f5c542] bg-[#1a1a08]/90 p-3 space-y-2">
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-black text-[#f5c542] uppercase">
                        <Zap className="h-4 w-4" />
                        RTM Stage 1 — {room.rtm_team}
                        {rtmTeamIsAi ? ' (AI)' : ''} Challenge Window
                    </span>
                    <span className="font-mono tabular-nums text-[10px] font-bold text-slate-300">
                        WINNING BID: {formatCr(curBid)}
                    </span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                    <b className="text-white">{room.bidder}</b> holds the highest bid at{' '}
                    <b className="text-[#f5c542]">{formatCr(curBid)}</b>.{' '}
                    <b className="text-[#00b8ff]">
                        {room.rtm_team}
                        {rtmTeamIsAi ? ' (AI)' : ''}
                    </b>{' '}
                    can match/raise or decline.
                </p>
                {myTeam === room.rtm_team ? (
                    <>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[0, 0.5, 1, 2].map((delta) => (
                                <button
                                    key={delta}
                                    type="button"
                                    disabled={isPaused}
                                    onClick={() => {
                                        audio.click();
                                        setRaiseVal((curBid + delta).toFixed(2));
                                    }}
                                    className="hud-btn-secondary px-2.5 py-1.5 font-mono text-[11px] disabled:opacity-40"
                                >
                                    {delta === 0 ? `MATCH ${formatCr(curBid)}` : `+${delta} CR`}
                                </button>
                            ))}
                            <input
                                type="number"
                                step={0.25}
                                min={curBid}
                                disabled={isPaused}
                                value={raiseVal}
                                onChange={(e) => setRaiseVal(e.target.value)}
                                className="w-24 rounded-sm border border-[#f5c542]/60 bg-[#040d21] px-2.5 py-1.5 font-mono tabular-nums text-xs font-black text-[#f5c542] outline-none disabled:opacity-40"
                            />
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                disabled={isPaused}
                                onClick={() => void rtmRaise(Number(raiseVal))}
                                className="paddle-btn flex-1 py-2.5 text-xs disabled:opacity-40"
                            >
                                Exercise RTM at {formatCr(Number(raiseVal) || curBid)}
                            </button>
                            <button
                                type="button"
                                disabled={isPaused}
                                onClick={() => void rtmRespond(false)}
                                className="hud-btn-secondary px-4 py-2.5 text-xs disabled:opacity-40"
                            >
                                Decline
                            </button>
                        </div>
                    </>
                ) : (
                    <p className="font-mono text-[11px] font-bold text-[#f5c542]/80 uppercase">
                        Standby — Awaiting {room.rtm_team}
                        {rtmTeamIsAi ? ' (AI)' : ''} decision...
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="ipl-panel border-emerald-400 bg-emerald-950/40 p-3 space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-xs font-black text-emerald-300 uppercase">
                <Zap className="h-4 w-4" />
                RTM Stage 2 — {room.bidder}
                {bidderIsAi ? ' (AI)' : ''} Final Verdict
            </div>
            <p className="text-xs text-[var(--text-muted)]">
                <b className="text-[#f5c542]">{room.rtm_team}</b> countered with{' '}
                <b className="tabular-nums text-emerald-400">{formatCr(curBid)}</b>.
            </p>
            {myTeam === room.bidder ? (
                <div className="flex gap-2">
                    <button
                        type="button"
                        disabled={isPaused}
                        onClick={() => void rtmRespond(true)}
                        className="flex-1 rounded-sm bg-emerald-500 py-2.5 font-mono text-xs font-black text-slate-950 uppercase disabled:opacity-40"
                    >
                        Accept &amp; Sign ({formatCr(curBid)})
                    </button>
                    <button
                        type="button"
                        disabled={isPaused}
                        onClick={() => void rtmRespond(false)}
                        className="hud-btn-secondary px-4 py-2.5 text-xs disabled:opacity-40"
                    >
                        Yield to {room.rtm_team}
                    </button>
                </div>
            ) : (
                <p className="font-mono text-[11px] font-bold text-emerald-200/80 uppercase">
                    Standby — Awaiting {room.bidder}
                    {bidderIsAi ? ' (AI)' : ''} decision...
                </p>
            )}
        </div>
    );
}

// ==================== MAIN BROADCAST LIVE STAGE ====================
export function LiveStage() {
    const room = useAuctionStore((s) => s.room);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const members = useAuctionStore((s) => s.members);
    const retention = useAuctionStore((s) => s.retention);
    const watchlist = useAuctionStore((s) => s.watchlist);
    const watchMax = useAuctionStore((s) => s.watchMax);
    const autoBidEnabled = useAuctionStore((s) => s.autoBidEnabled ?? {});
    const lotBids = useAuctionStore((s) => s.lotBids);
    const passedTeams = useAuctionStore((s) => s.passedTeams);
    const isBidding = useAuctionStore((s) => s.isBidding);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);
    const soundOn = useAuctionStore((s) => s.soundOn);
    const myName = useAuctionStore((s) => s.myName);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const getTeamPurse = useAuctionStore((s) => s.getTeamPurse);
    const isHost = useAuctionStore((s) => s.isHost);
    const isTeamAi = useAuctionStore((s) => s.isTeamAi);
    const placeBid = useAuctionStore((s) => s.placeBid);
    const passLot = useAuctionStore((s) => s.passLot);
    const pauseAuction = useAuctionStore((s) => s.pauseAuction);
    const resumeAuction = useAuctionStore((s) => s.resumeAuction);
    const skipPlayer = useAuctionStore((s) => s.skipPlayer);
    const skipSet = useAuctionStore((s) => s.skipSet);
    const toggleWatch = useAuctionStore((s) => s.toggleWatch);
    const setWatchMaxPrice = useAuctionStore((s) => s.setWatchMaxPrice);
    const setProxyBid = useAuctionStore((s) => s.setProxyBid);
    const startAcceleratedRound = useAuctionStore((s) => s.startAcceleratedRound);
    const pushToast = useAuctionStore((s) => s.pushToast);
    const setActiveTab = useAuctionStore((s) => s.setActiveTab);
    const toggleSound = useAuctionStore((s) => s.toggleSound);

    const [togglingPause, setTogglingPause] = useState(false);
    const [voiceOn, setVoiceOn] = useState(() => getVoiceEnabled());
    const [scoutScore, setScoutScore] = useState(() => loadScoutScore(room?.code));
    const [lotPrediction, setLotPrediction] = useState<{
        pid: string;
        band: PredictionBand;
    } | null>(null);
    const [skippingLot, setSkippingLot] = useState(false);
    const [skippingSet, setSkippingSet] = useState(false);
    const [proxyInput, setProxyInput] = useState('');
    const [proxyExpanded, setProxyExpanded] = useState(false);
    const [mobileSheet, setMobileSheet] = useState<'none' | 'teams' | 'history'>('none');
    const [shortlistModal, setShortlistModal] = useState<{ open: boolean; query: string }>({
        open: false,
        query: '',
    });
    const [selectedUnsoldIds, setSelectedUnsoldIds] = useState<string[]>([]);
    const [launchingAccel, setLaunchingAccel] = useState(false);
    const [poolDrawer, setPoolDrawer] = useState<{ open: boolean; tab: PoolTrackerTab }>({
        open: false,
        tab: 'upcoming',
    });
    const [finaleHub, setFinaleHub] = useState<{ open: boolean; tab: PostAuctionTab }>({
        open: false,
        tab: 'pitch',
    });
    const [franchiseModal, setFranchiseModal] = useState<{
        open: boolean;
        team: TeamCode | null;
        mode: 'overview' | 'squad';
    }>({ open: false, team: null, mode: 'overview' });

    const myTeam = getMyTeam();
    const { reactions, sendReaction } = useLiveReactions(
        room?.code ?? null,
        myTeam || myName || 'Manager'
    );

    const timerTextRef = useRef<HTMLSpanElement>(null);
    const timerBoxRef = useRef<HTMLDivElement>(null);
    const progressBarRef = useRef<HTMLDivElement>(null);
    const resBarRef = useRef<HTMLDivElement>(null);
    const rtmSecRef = useRef<HTMLSpanElement>(null);
    const scoutScoreRef = useRef(scoutScore);

    const lastKeyRef = useRef('');
    const lastShownMsRef = useRef(0);
    const lastTickSecRef = useRef<number | null>(null);
    const prevLotStateRef = useRef<{ cur: string; bidder: TeamCode | null; resPid: string }>({
        cur: '',
        bidder: null,
        resPid: '',
    });
    const voiceRef = useRef<{ cur: string; bidKey: string; resKey: string }>({
        cur: '',
        bidKey: '',
        resKey: '',
    });

    useEffect(() => {
        scoutScoreRef.current = scoutScore;
    }, [scoutScore]);

    // Hydrate saved shortlist from localStorage once if store shortlist is empty
    useEffect(() => {
        const st = useAuctionStore.getState();
        if (Object.keys(st.watchlist).length > 0) return;
        const saved = loadShortlistSnapshot();
        if (!saved) return;
        for (const [pid, isStarred] of Object.entries(saved.watchlist)) {
            if (!isStarred) continue;
            const cap = Number(saved.watchMax[pid] || 0);
            const auto = Boolean(saved.autoBidEnabled[pid]);
            if (auto && cap > 0) {
                st.setProxyBid(pid, cap, true);
            } else {
                st.toggleWatch(pid);
                if (cap > 0) st.setWatchMaxPrice(pid, cap);
            }
        }
    }, []);

    // Haptics feedback on outbid & hammer sold/unsold
    useEffect(() => {
        if (!room) return;
        const curStr = String(room.cur ?? '');
        const resPidStr = String(room.res_pid ?? '');
        const prev = prevLotStateRef.current;

        if (
            curStr &&
            curStr === prev.cur &&
            myTeam &&
            prev.bidder === myTeam &&
            room.bidder &&
            room.bidder !== myTeam
        ) {
            haptics.outbid();
        }

        if (resPidStr && resPidStr !== prev.resPid) {
            if (room.res_kind === 'sold') haptics.sold();
            else if (room.res_kind === 'unsold') haptics.unsold();
        }

        prevLotStateRef.current = { cur: curStr, bidder: room.bidder ?? null, resPid: resPidStr };
    }, [room?.cur, room?.bidder, room?.res_pid, room?.res_kind, myTeam]);

    // Live Voice Auctioneer announcements (auto-cancels stale speech on fast bids)
    useEffect(() => {
        if (!room || !voiceOn || !soundOn || room.status !== 'live') {
            if (room?.status === 'paused' || room?.status === 'ended') stopVoice();
            return;
        }
        const curStr = String(room.cur ?? '');
        const prev = voiceRef.current;

        if (curStr && curStr !== prev.cur) {
            const pl = playersMap[curStr];
            if (pl) announceLot(pl.name, resolveBasePriceCr(pl));
            voiceRef.current.cur = curStr;
            voiceRef.current.bidKey = '';
        }

        const bidKey = curStr && room.bidder ? `${curStr}:${room.bidder}:${room.bid}` : '';
        if (bidKey && bidKey !== prev.bidKey && room.bidder) {
            announceBid(TEAM_NAMES[room.bidder] || room.bidder, Number(room.bid || 0));
            voiceRef.current.bidKey = bidKey;
        }

        const resKey = room.res_pid && room.res_kind ? `${room.res_kind}:${room.res_pid}` : '';
        if (resKey && resKey !== prev.resKey) {
            const rPl = playersMap[String(room.res_pid)];
            if (rPl) {
                if (room.res_kind === 'sold' && room.res_team) {
                    const soldRow = useAuctionStore
                        .getState()
                        .roomPlayers.find((rp) => String(rp.pid) === String(room.res_pid));
                    announceSold(
                        rPl.name,
                        TEAM_NAMES[room.res_team as TeamCode] || String(room.res_team),
                        Number(room.res_price || 0),
                        Boolean(soldRow?.is_rtm)
                    );
                } else if (room.res_kind === 'unsold') {
                    announceUnsold(rPl.name);
                }
            }
            voiceRef.current.resKey = resKey;
        }
    }, [
        room?.cur,
        room?.bid,
        room?.bidder,
        room?.status,
        room?.res_pid,
        room?.res_kind,
        room?.res_price,
        room?.res_team,
        voiceOn,
        soundOn,
        playersMap,
    ]);

    useEffect(() => () => stopVoice(), []);

    // Sync Scout Prediction score when room changes
    useEffect(() => {
        if (room?.code) {
            setScoutScore(loadScoutScore(room.code));
        }
        setLotPrediction(null);
    }, [room?.code]);

    // Clear stale prediction if a different player comes on the block
    useEffect(() => {
        if (room?.cur && lotPrediction && String(room.cur) !== lotPrediction.pid) {
            setLotPrediction(null);
        }
    }, [room?.cur, lotPrediction]);

    // Auto-score passed-player Scout Price Prediction when the hammer drops
    useEffect(() => {
        if (!room?.code || !room.res_pid || !room.res_kind || !lotPrediction) return;
        if (String(room.res_pid) !== lotPrediction.pid) return;

        const actual = resolveActualBand(room.res_kind, room.res_price);
        const hit = actual === lotPrediction.band;
        const prevScore = scoutScoreRef.current;
        const nextStreak = hit ? prevScore.streak + 1 : 0;
        const earned = hit ? (nextStreak >= 3 ? 15 : 10) : 0;
        const updated = {
            points: prevScore.points + earned,
            hits: prevScore.hits + (hit ? 1 : 0),
            total: prevScore.total + 1,
            streak: nextStreak,
            bestStreak: Math.max(prevScore.bestStreak, nextStreak),
        };
        setScoutScore(updated);
        saveScoutScore(room.code, updated);
        setLotPrediction(null);
        pushToast(
            hit
                ? `SCOUT HIT! +${earned} PTS${nextStreak >= 2 ? ` (${nextStreak}x Streak!)` : ''}`
                : `Scout miss — final band was ${PREDICTION_BANDS.find((b) => b.key === actual)?.label}`,
            hit ? 'success' : 'info'
        );
    }, [room?.code, room?.res_pid, room?.res_kind, room?.res_price, lotPrediction, pushToast]);

    // 60 FPS Countdown Loop + Urgent Haptics + Voice "Going once / Going twice"
    useEffect(() => {
        let rafId = 0;

        const frame = () => {
            rafId = requestAnimationFrame(frame);
            const st = useAuctionStore.getState();
            const r = st.room;
            if (!r) return;

            if (!r.cur) {
                const target = r.next_at || r.res_until;
                const left =
                    r.status === 'paused'
                        ? 1200
                        : Math.max(0, target ? Date.parse(String(target)) - st.serverNow() : 0);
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
                        ? 'AUCTION ENDED | IPL Auction'
                        : r.status === 'paused'
                            ? '[PAUSED] IPL Auction 2027'
                            : 'IPL Auction 2027';
                return;
            }

            const paused = r.status === 'paused';
            const key = `${r.cur}|${r.bidder || ''}|${r.rtm_stage || 0}|${r.ends_at || ''}`;
            const maxMs = ((r.rtm_on ? 7 : r.bid_sec) || 8) * 1000;
            let rawLeft = paused
                ? Number(r.left_ms || st.pausedLeftMs || lastShownMsRef.current || maxMs)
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
                timerTextRef.current.textContent = `${(rawLeft / 1000).toFixed(1)} s`;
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
                    if (st.soundOn) audio.tick(sec);
                    if (st.soundOn && getVoiceEnabled()) announceGoingOnce(sec);
                    haptics.urgent();
                }
            } else {
                lastTickSecRef.current = null;
            }

            if (!paused && Boolean(r.ends_at) && rawLeft <= 0) {
                void st.pullRoomFast();
            }

            const p = st.playersMap[String(r.cur)];
            if (p) {
                const displayAmt = Number(r.bidder ? r.bid : resolveBasePriceCr(p));
                const nextTitle = `${paused ? '[PAUSED] ' : `[${String(Math.max(0, sec)).padStart(2, '0')}s] `}${formatCr(displayAmt)} - ${p.name}`;
                if (document.title !== nextTitle) document.title = nextTitle;
            }
        };

        rafId = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(rafId);
    }, []);

    // Sync Proxy Input & auto-collapse when lot changes
    useEffect(() => {
        setProxyExpanded(false);
        const curPid = room?.cur ? String(room.cur) : '';
        if (!curPid) {
            setProxyInput('');
            return;
        }
        const savedCap = Number(watchMax[curPid] || 0);
        if (savedCap > 0) {
            setProxyInput(savedCap.toFixed(2));
        } else {
            const p = playersMap[curPid];
            const guide = computePlayerMarketGuide(p);
            setProxyInput(guide.fairValue.toFixed(2));
        }
    }, [room?.cur, watchMax, playersMap]);

    // Hands-Free Proxy Auto-Bid Execution Loop
    useEffect(() => {
        if (!room || room.status !== 'live' || !room.cur || room.rtm_on) return;
        const myTeamCode = getMyTeam();
        if (!myTeamCode || room.bidder === myTeamCode || isBidding) return;
        if (passedTeams.includes(myTeamCode)) return;

        const pidStr = String(room.cur);
        if (!autoBidEnabled[pidStr]) return;

        const pl = playersMap[pidStr];
        if (!pl) return;

        const cap = Number(watchMax[pidStr] || 0);
        if (cap <= 0) return;

        const baseAmt = resolveBasePriceCr(pl);
        const requiredBid = room.bidder
            ? Number((Number(room.bid) + nextBidIncrement(Number(room.bid))).toFixed(2))
            : baseAmt;
        const myPurseNow = getTeamPurse(myTeamCode);
        const counts = getTeamCounts(roomPlayers, playersMap, myTeamCode, retention);
        const isOs =
            Boolean(pl.is_overseas) ||
            Boolean(pl.country && pl.country.toLowerCase() !== 'india');

        if (counts.total >= 25 || (isOs && counts.os >= 8) || requiredBid > myPurseNow) {
            setProxyBid(pidStr, cap, false);
            pushToast(`Auto-bid paused for ${pl.name} (purse or squad limit reached)`, 'warn');
            return;
        }

        if (requiredBid > cap) {
            setProxyBid(pidStr, cap, false);
            pushToast(
                `Auto-bid stopped: ${pl.name} passed your ${formatCr(cap)} ceiling`,
                'warn'
            );
            return;
        }

        const t = setTimeout(() => {
            const latest = useAuctionStore.getState();
            if (
                latest.room?.status === 'live' &&
                String(latest.room?.cur ?? '') === pidStr &&
                latest.room?.bidder !== myTeamCode &&
                latest.autoBidEnabled?.[pidStr] &&
                !latest.isBidding
            ) {
                haptics.bid();
                void latest.placeBid();
            }
        }, 420);

        return () => clearTimeout(t);
    }, [
        room?.cur,
        room?.bid,
        room?.bidder,
        room?.status,
        room?.rtm_on,
        autoBidEnabled,
        watchMax,
        isBidding,
        passedTeams,
        playersMap,
        roomPlayers,
        retention,
        getMyTeam,
        getTeamPurse,
        setProxyBid,
        pushToast,
    ]);

    // Desktop keyboard shortcuts (Space = Bid, P = Pass, F = Franchises, U = Pool Tracker, S = Shortlist)
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            const st = useAuctionStore.getState();
            const mt = st.getMyTeam();
            const alreadyPassed = Boolean(mt && st.passedTeams.includes(mt));
            const modalBlocking =
                franchiseModal.open ||
                poolDrawer.open ||
                finaleHub.open ||
                shortlistModal.open ||
                mobileSheet !== 'none';

            if (e.code === 'Space' && !modalBlocking) {
                e.preventDefault();
                if (!alreadyPassed && st.room?.status === 'live') {
                    haptics.bid();
                    void placeBid();
                }
            } else if (e.key.toLowerCase() === 'p' && !modalBlocking) {
                e.preventDefault();
                if (!alreadyPassed && st.room?.status === 'live') {
                    haptics.tap();
                    void passLot();
                }
            } else if (e.key.toLowerCase() === 'f') {
                setFranchiseModal((cur) => ({
                    open: !cur.open,
                    team: getMyTeam() || 'CSK',
                    mode: 'overview',
                }));
            } else if (e.key.toLowerCase() === 'u') {
                setPoolDrawer((cur) => ({ open: !cur.open, tab: 'upcoming' }));
            } else if (e.key.toLowerCase() === 's') {
                setShortlistModal((cur) => ({ open: !cur.open, query: '' }));
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [
        franchiseModal.open,
        poolDrawer.open,
        finaleHub.open,
        shortlistModal.open,
        mobileSheet,
        placeBid,
        passLot,
        getMyTeam,
    ]);

    const franchiseOverviewList = useMemo<FranchiseOverviewData[]>(() => {
        return TEAMS.map((team) => ({
            team,
            purse: getTeamPurse(team),
            rtm: getTeamRtm(roomTeams, team, retention, getActivePlan(room, selectedRetPlan)),
            isAi: isTeamAi(team),
            squad: getSquad(roomPlayers, team, playersMap, retention).map((rp) => ({
                pid: rp.pid,
                price: rp.price,
                isRetained: Boolean(rp.is_retained || rp.status === 'retained'),
                player: rp.player,
            })),
        }));
    }, [room, roomTeams, roomPlayers, playersMap, retention, selectedRetPlan, getTeamPurse, isTeamAi]);

    // Deduplicated unsold stars for Accelerated Round
    const unsoldStars = useMemo(() => {
        const seenNames = new Set<string>();
        const list: Player[] = [];
        for (const rp of roomPlayers) {
            if (rp.status !== 'unsold' || rp.is_retained || Boolean(rp.team)) continue;
            const pl = playersMap[String(rp.pid ?? rp.player_id)];
            if (!pl) continue;
            const nKey = normalizePlayerName(pl.name);
            if (!nKey || seenNames.has(nKey)) continue;
            seenNames.add(nKey);
            list.push(pl);
        }
        return list.sort((a, b) => Number(b.rating ?? 78) - Number(a.rating ?? 78));
    }, [roomPlayers, playersMap]);

    // Live Pool Tracker entries (Upcoming / Sold / Unsold + Photo Upload Studio)
    const poolTrackerEntries = useMemo<PoolTrackerEntry[]>(() => {
        const seen = new Set<string>();
        const out: PoolTrackerEntry[] = [];
        for (const rp of roomPlayers) {
            const pidStr = String((rp.pid ?? rp.player_id) ?? '');
            const pl = playersMap[pidStr];
            if (!pl) continue;
            const nKey = normalizePlayerName(pl.name) || pidStr;
            if (seen.has(nKey)) continue;
            seen.add(nKey);

            if (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained) {
                out.push({
                    player: pl,
                    status: 'sold',
                    team: rp.team ?? null,
                    price: Number((rp.price ?? rp.sold_price) ?? 0),
                    isRetained: Boolean(rp.is_retained || rp.status === 'retained'),
                });
            } else if (rp.status === 'unsold') {
                out.push({ player: pl, status: 'unsold' });
            } else if (rp.status === 'pending' || rp.status === 'upcoming') {
                out.push({ player: pl, status: 'upcoming' });
            }
        }
        return out;
    }, [roomPlayers, playersMap]);

    // Upcoming players available for Shortlist Planner
    const upcomingPoolPlayers = useMemo(
        () => poolTrackerEntries.filter((e) => e.status === 'upcoming').map((e) => e.player),
        [poolTrackerEntries]
    );

    const shortlistCount = useMemo(
        () => upcomingPoolPlayers.filter((p) => Boolean(watchlist[String(p.id)])).length,
        [upcomingPoolPlayers, watchlist]
    );

    // Rivalry Bidding-War detector (4+ consecutive bids traded between two franchises)
    const rivalryWar = useMemo(() => {
        if (lotBids.length < 4) return null;
        const t1 = lotBids[0]?.team;
        const t2 = lotBids[1]?.team;
        if (!t1 || !t2 || t1 === t2) return null;
        let streak = 0;
        for (const b of lotBids) {
            if (b.team === t1 || b.team === t2) streak++;
            else break;
        }
        return streak >= 4 ? { teamA: t1, teamB: t2, streak } : null;
    }, [lotBids]);

    if (!room) return null;

    const isPaused = room.status === 'paused';
    const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
    const activePlan = getActivePlan(room, selectedRetPlan);
    const totalPoolCount = roomPlayers.filter(
        (rp) => !rp.is_retained && rp.status !== 'retained'
    ).length;
    const completedLotsCount = roomPlayers.filter(
        (rp) => (rp.status === 'sold' && !rp.is_retained) || rp.status === 'unsold'
    ).length;
    const remainingLotsCount = Math.max(0, totalPoolCount - completedLotsCount);
    const totalSetsCount = Math.max(
        14,
        ...Object.values(playersMap).map((p) => resolveSetNumber(p))
    );

    const soldCount = poolTrackerEntries.filter((e) => e.status === 'sold').length;
    const unsoldCount = poolTrackerEntries.filter((e) => e.status === 'unsold').length;
    const upcomingCount = poolTrackerEntries.filter((e) => e.status === 'upcoming').length;

    const handleBidAction = (customAmount?: number) => {
        haptics.bid();
        void placeBid(customAmount);
    };

    const handleToggleSound = () => {
        haptics.tap();
        const nextMuted = soundOn;
        (audio as any).muted = nextMuted;
        (audio as any).enabled = !nextMuted;
        if (nextMuted) stopVoice();
        toggleSound();
    };

    // ==================== AUCTION ENDED + PHASE 3/4 FINALE STUDIO + ACCELERATED ROUND ====================
    if (room.status === 'ended') {
        const toggleUnsoldSelection = (pidStr: string) => {
            setSelectedUnsoldIds((prev) =>
                prev.includes(pidStr) ? prev.filter((x) => x !== pidStr) : [...prev, pidStr]
            );
        };

        return (
            <div className="mx-auto max-w-4xl space-y-4 py-6 pb-16">
                <div className="ipl-panel-accent space-y-4 p-8 text-center">
                    <Trophy className="mx-auto h-12 w-12 text-[#f5c542]" />
                    <div className="font-broadcast text-5xl leading-none font-bold text-white">
                        AUCTION <span className="text-[#f5c542]">CONCLUDED</span>
                    </div>
                    <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
                        All sets are complete. Build your Pitch Playing XI, watch a Ball-by-Ball
                        Match Thriller, check Auction Awards, or carry your squads into a 2028
                        Mini-Auction.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setFinaleHub({ open: true, tab: 'pitch' });
                            }}
                            className="paddle-btn px-6 py-3 text-xs"
                        >
                            PITCH XI · POSTER · PLAYOFFS
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setFinaleHub({ open: true, tab: 'thriller' });
                            }}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 border-rose-400/55 px-5 py-3 text-xs text-rose-300"
                        >
                            <Flame className="h-3.5 w-3.5" />
                            MATCH THRILLER
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setFinaleHub({ open: true, tab: 'carryover' });
                            }}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 border-cyan-400/55 px-5 py-3 text-xs text-cyan-300"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            2028 CARRYOVER
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setFinaleHub({ open: true, tab: 'awards' });
                            }}
                            className="hud-btn-secondary border-[#f5c542]/55 px-5 py-3 text-xs text-[#f5c542]"
                        >
                            AUCTION AWARDS
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                setFranchiseModal({
                                    open: true,
                                    team: myTeam || 'CSK',
                                    mode: 'overview',
                                })
                            }
                            className="hud-btn-secondary px-5 py-3 text-xs"
                        >
                            FRANCHISE OVERVIEW
                        </button>
                        <button
                            type="button"
                            onClick={() => setPoolDrawer({ open: true, tab: 'sold' })}
                            className="hud-btn-secondary px-5 py-3 text-xs text-[#00b8ff]"
                        >
                            SOLD ({soldCount}) / UNSOLD ({unsoldCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('sq')}
                            className="hud-btn-secondary px-5 py-3 text-xs"
                        >
                            SQUAD ROOM
                        </button>
                    </div>
                </div>

                {/* ACCELERATED UNSOLD ROUND LAUNCHER */}
                {unsoldStars.length > 0 && (
                    <div className="ipl-panel-accent space-y-3 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 pb-2.5">
                            <div>
                                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    OPTIONAL FINALE — ACCELERATED UNSOLD ROUND
                                </div>
                                <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                                    {unsoldStars.length} unsold players available to bring back at
                                    base price.
                                </div>
                            </div>

                            {isHost() && (
                                <div className="flex flex-wrap gap-1.5 font-mono text-[10px] font-black">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSelectedUnsoldIds(
                                                unsoldStars.slice(0, 15).map((p) => String(p.id))
                                            )
                                        }
                                        className="hud-btn-secondary px-2.5 py-1.5 text-[#00b8ff]"
                                    >
                                        TOP 15
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSelectedUnsoldIds(
                                                unsoldStars.map((p) => String(p.id))
                                            )
                                        }
                                        className="hud-btn-secondary px-2.5 py-1.5 text-[#f5c542]"
                                    >
                                        ALL ({unsoldStars.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedUnsoldIds([])}
                                        className="hud-btn-secondary px-2.5 py-1.5"
                                    >
                                        CLEAR
                                    </button>
                                </div>
                            )}
                        </div>

                        {isHost() ? (
                            <>
                                <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pr-1">
                                    {unsoldStars.slice(0, 80).map((p) => {
                                        const pidStr = String(p.id);
                                        const picked = selectedUnsoldIds.includes(pidStr);
                                        return (
                                            <button
                                                key={pidStr}
                                                type="button"
                                                onClick={() => {
                                                    audio.click();
                                                    toggleUnsoldSelection(pidStr);
                                                }}
                                                className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] font-bold transition ${picked
                                                    ? 'border-[#f5c542] bg-[#f5c542]/20 text-[#ffe07d]'
                                                    : 'border-[#3898ff]/30 bg-[#061533] text-slate-200 hover:border-[#00b8ff]'
                                                    }`}
                                            >
                                                {picked ? '✓ ' : '+ '}
                                                {p.name}{' '}
                                                <span className="text-[9px] text-[#00b8ff]">
                                                    ({p.rating ?? 80})
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <button
                                    type="button"
                                    disabled={launchingAccel}
                                    onClick={async () => {
                                        setLaunchingAccel(true);
                                        try {
                                            audio.click();
                                            const idsToRun =
                                                selectedUnsoldIds.length > 0
                                                    ? selectedUnsoldIds
                                                    : unsoldStars
                                                        .slice(0, 15)
                                                        .map((p) => String(p.id));
                                            await startAcceleratedRound(idsToRun);
                                            setSelectedUnsoldIds([]);
                                        } finally {
                                            setLaunchingAccel(false);
                                        }
                                    }}
                                    className="paddle-btn flex w-full items-center justify-center gap-2 py-3 text-xs"
                                >
                                    <RotateCcw className="h-4 w-4" />
                                    {launchingAccel
                                        ? 'LAUNCHING ACCELERATED ROUND...'
                                        : selectedUnsoldIds.length > 0
                                            ? `LAUNCH ACCELERATED ROUND (${selectedUnsoldIds.length} NOMINATED)`
                                            : `LAUNCH ACCELERATED ROUND (TOP ${Math.min(15, unsoldStars.length)} UNSOLD)`}
                                </button>
                            </>
                        ) : (
                            <p className="font-mono text-[11px] text-slate-300">
                                Waiting on the room host to launch an Accelerated Unsold Round or
                                finalize squads.
                            </p>
                        )}
                    </div>
                )}

                {franchiseModal.open && (
                    <FranchiseOverviewModal
                        franchises={franchiseOverviewList}
                        myTeam={myTeam}
                        initialTeam={franchiseModal.team}
                        initialMode={franchiseModal.mode}
                        onClose={() => setFranchiseModal((s) => ({ ...s, open: false }))}
                    />
                )}

                {poolDrawer.open && (
                    <AuctionPoolDrawer
                        open={poolDrawer.open}
                        initialTab={poolDrawer.tab}
                        entries={poolTrackerEntries}
                        onClose={() => setPoolDrawer((s) => ({ ...s, open: false }))}
                    />
                )}

                {finaleHub.open && (
                    <PostAuctionHub
                        open={finaleHub.open}
                        initialTab={finaleHub.tab}
                        franchises={franchiseOverviewList}
                        myTeam={myTeam}
                        onClose={() => setFinaleHub((s) => ({ ...s, open: false }))}
                    />
                )}
            </div>
        );
    }

    const player = room.cur ? playersMap[String(room.cur)] : null;
    const baseVal = player ? resolveBasePriceCr(player) : 0.5;
    const curVal = Number(room.bidder ? room.bid : baseVal);
    const scoutSignal = getMarketScoutSignal(player, curVal);
    const nextBid = room.bidder
        ? Number((Number(room.bid) + nextBidIncrement(Number(room.bid))).toFixed(2))
        : baseVal;
    const jumpOneBid = Number(Math.max(nextBid, curVal + 1).toFixed(2));
    const jumpTwoBid = Number(Math.max(nextBid, curVal + 2).toFixed(2));
    const jumpFiveBid = Number(Math.max(nextBid, curVal + 5).toFixed(2));
    const leadingCol = room.bidder ? TEAM_COLORS[room.bidder] : '#f5c542';
    const isLeading = Boolean(myTeam && room.bidder === myTeam);
    const curPidStr = player ? String(player.id) : '';
    const watched = Boolean(curPidStr && watchlist[curPidStr]);
    const wLimit = curPidStr ? Number(watchMax[curPidStr] || 0) : 0;
    const proxyArmed = Boolean(curPidStr && autoBidEnabled[curPidStr]);
    const overLimit = watched && wLimit > 0 && curVal > wLimit;
    const isWar = Boolean(room.bidder) && (Number(room.bid) >= 10 || lotBids.length >= 6);

    const setOrder = player ? resolveSetNumber(player) : 1;
    const seenLeftInSetNames = new Set<string>();
    const remainingInActiveSetPlayers: Player[] = [];
    for (const x of roomPlayers) {
        if (x.status !== 'pending' || x.is_retained || Boolean(x.team)) continue;
        const pidKey = String((x.pid ?? x.player_id) ?? '');
        if (!pidKey || pidKey === curPidStr) continue;
        const pl = playersMap[pidKey];
        if (!pl) continue;
        if (resolveSetNumber(pl) !== setOrder) continue;
        const nKey = normalizePlayerName(pl.name) || pidKey;
        if (seenLeftInSetNames.has(nKey)) continue;
        seenLeftInSetNames.add(nKey);
        remainingInActiveSetPlayers.push(pl);
    }
    remainingInActiveSetPlayers.sort(
        (a, b) =>
            Number(Boolean(watchlist[String(b.id)])) - Number(Boolean(watchlist[String(a.id)])) ||
            Number(b.rating ?? 80) - Number(a.rating ?? 80)
    );
    const leftInSet = remainingInActiveSetPlayers.length;

    const myPurse = myTeam ? getTeamPurse(myTeam) : 0;
    const myCounts = myTeam
        ? getTeamCounts(roomPlayers, playersMap, myTeam, retention)
        : null;
    const myRosterPlayers = myTeam
        ? getSquad(roomPlayers, myTeam, playersMap, retention)
            .map((x) => x.player)
            .filter((p): p is Player => Boolean(p))
        : [];
    const isPlayerOs = Boolean(
        player &&
        (Boolean(player.is_overseas) ||
            Boolean(player.country && player.country.toLowerCase() !== 'india'))
    );
    const squadFull = Boolean(myCounts && myCounts.total >= 25);
    const osFull = Boolean(isPlayerOs && myCounts && myCounts.os >= 8);
    const hasPassed = Boolean(myTeam && passedTeams.includes(myTeam));
    const squadAdvice =
        myTeam && myCounts
            ? buildSquadAdvice(myCounts, myPurse, myRosterPlayers, myTeam)
            : null;

    const passDisabled =
        !player ||
        !myTeam ||
        room.status !== 'live' ||
        isLeading ||
        Boolean(room.rtm_on) ||
        hasPassed;

    const btnDisabled =
        !player ||
        isBidding ||
        !myTeam ||
        room.status !== 'live' ||
        isLeading ||
        hasPassed ||
        Boolean(room.rtm_on) ||
        squadFull ||
        osFull ||
        myPurse < nextBid;

    const jumpOneDisabled = btnDisabled || myPurse < jumpOneBid;
    const jumpTwoDisabled = btnDisabled || myPurse < jumpTwoBid;
    const jumpFiveDisabled = btnDisabled || myPurse < jumpFiveBid;

    const btnLabel =
        isPaused
            ? 'PAUSED'
            : !myTeam
                ? 'PICK A FRANCHISE'
                : !player
                    ? 'NEXT LOT...'
                    : isLeading
                        ? 'LEADING BID'
                        : hasPassed
                            ? 'PASSED — WAITING'
                            : squadFull
                                ? 'SQUAD FULL (25)'
                                : osFull
                                    ? 'OVERSEAS FULL (8)'
                                    : isBidding
                                        ? 'BIDDING...'
                                        : myPurse < nextBid
                                            ? 'LOW PURSE'
                                            : `BID ${formatCr(nextBid)}`;

    const myRtmTurn =
        Boolean(room.rtm_on) &&
        Boolean(myTeam) &&
        ((Number(room.rtm_stage || 1) === 1 && myTeam === room.rtm_team) ||
            (Number(room.rtm_stage || 1) === 2 && myTeam === room.bidder));

    const nameParts = splitPlayerName(player?.name || '');
    const ratings = player ? getRatings(player) : { ovr: 80, bat: 80, bowl: 40 };
    const origTeam = player
        ? ((player.team26 || player.cur_team || player.prev_team || null) as TeamCode | null)
        : null;
    const origActive = Boolean(
        origTeam && (isAiRoom || members.some((m) => m.team === origTeam && !m.removed))
    );
    const origRtm = origTeam ? getTeamRtm(roomTeams, origTeam, retention, activePlan) : 0;

    return (
        <div className="mx-auto max-w-6xl space-y-2 pb-44 sm:space-y-2.5 sm:pb-40">
            {/* LIVE FLOATING REACTIONS LAYER */}
            <LiveReactionsOverlay reactions={reactions} />

            {/* COMPACT TOP BROADCAST MASTHEAD */}
            <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="font-broadcast text-2xl leading-none font-bold italic text-white sm:text-3xl">
                        IPL
                    </span>
                    <span className="ipl-skew-both bg-[#00b8ff] px-2 py-0.5 font-mono text-[9px] font-black tracking-wider text-[#041024] sm:px-2.5 sm:text-[10px]">
                        AUCTION
                    </span>
                    <span
                        className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[9px] font-black sm:px-2 sm:text-[10px] ${isPaused
                            ? 'border-[#f5c542]/60 bg-[#f5c542]/20 text-[#f5c542]'
                            : 'border-rose-500/40 bg-rose-600/20 text-rose-300'
                            }`}
                    >
                        <span
                            className={`h-1.5 w-1.5 rounded-full ${isPaused ? 'bg-[#f5c542]' : 'live-dot bg-rose-500'
                                }`}
                        />
                        {isPaused ? 'PAUSED' : 'LIVE'}
                    </span>
                    <button
                        type="button"
                        onClick={handleToggleSound}
                        title={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
                        className="hud-btn-secondary inline-flex items-center justify-center p-1.5 text-slate-200"
                    >
                        {soundOn ? (
                            <Volume2 className="h-3.5 w-3.5 text-[#00b8ff]" />
                        ) : (
                            <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                        )}
                    </button>
                    {isVoiceSupported() && (
                        <button
                            type="button"
                            onClick={() => {
                                haptics.tap();
                                const next = !voiceOn;
                                setVoiceOn(next);
                                setVoiceEnabled(next);
                                pushToast(
                                    next ? 'Voice Auctioneer ON' : 'Voice Auctioneer muted',
                                    'info'
                                );
                            }}
                            title={
                                voiceOn ? 'Mute Voice Auctioneer' : 'Enable Live Voice Auctioneer'
                            }
                            className={`hud-btn-secondary inline-flex items-center gap-1 px-2 py-1.5 font-mono text-[9px] font-black uppercase ${voiceOn
                                ? 'border-[#f5c542]/60 bg-[#f5c542]/15 text-[#ffe07d]'
                                : 'text-slate-300'
                                }`}
                        >
                            {voiceOn ? (
                                <Mic className="h-3.5 w-3.5 text-[#f5c542]" />
                            ) : (
                                <MicOff className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            <span className="hidden sm:inline">VOICE</span>
                        </button>
                    )}
                    <MastheadUtilityControls />
                </div>

                {myTeam && (
                    <button
                        type="button"
                        onClick={() =>
                            setFranchiseModal({ open: true, team: myTeam, mode: 'overview' })
                        }
                        className="ipl-skew-left flex items-center gap-2 border border-[#00b8ff]/55 bg-[#081d45]/95 pr-2.5 pl-3.5 py-1 text-left transition hover:border-[#f5c542]"
                    >
                        <TeamShield team={myTeam} size="xs" />
                        <div>
                            <div className="font-mono text-[8px] font-bold text-[#f5c542] uppercase sm:text-[9px]">
                                {myTeam} · {formatCr(myPurse)}
                            </div>
                            <div className="hidden text-xs leading-tight font-extrabold text-white sm:block">
                                {TEAM_NAMES[myTeam]}
                            </div>
                        </div>
                        <span className="ml-0.5 h-5 w-1 bg-[#f5c542]" />
                    </button>
                )}
            </div>

            {/* SUB-HEADER TELEMETRY STRIP */}
            <div className="ipl-panel flex items-center justify-between gap-2 overflow-hidden pr-2.5 text-[10px] sm:pr-3 sm:text-[11px]">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <span className="ipl-skew-right shrink-0 bg-[#00b8ff] px-2.5 py-1 font-mono text-[10px] font-black tracking-wider text-[#041024] uppercase sm:px-3.5 sm:py-1.5 sm:text-[11px]">
                        {(player?.set_name || `SET ${setOrder}`).toUpperCase()}
                    </span>
                    <span className="truncate font-mono font-bold text-slate-200">
                        S{setOrder}/{totalSetsCount} · Lot{' '}
                        {Math.min(completedLotsCount + (player ? 1 : 0), totalPoolCount)}/
                        {totalPoolCount || 250}
                    </span>
                    <span className="hidden font-mono tabular-nums text-slate-300 md:inline">
                        ({remainingLotsCount} left · {leftInSet} in set)
                    </span>
                </div>
                <span className="shrink-0 font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase sm:text-[11px]">
                    {isPaused ? 'PAUSED' : player ? 'ON BLOCK' : room.res_kind === 'sold' ? 'SOLD' : 'NEXT'}
                </span>
            </div>

            {/* HORIZONTAL NO-WRAP TACTICAL CONTROL BAR */}
            <div className="ipl-panel flex items-center justify-between gap-2 overflow-x-auto no-scrollbar px-2.5 py-1.5 font-mono text-[10px]">
                <div className="flex shrink-0 items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setShortlistModal({ open: true, query: '' });
                        }}
                        title="Open War-Room Shortlist & Pre-Set Auto-Bid Planner (Hotkey: S)"
                        className="hud-btn-secondary inline-flex items-center gap-1 border-[#f5c542]/55 px-2 py-1.5 text-[10px] text-[#f5c542]"
                    >
                        <Star className="h-3 w-3 fill-current" />
                        SHORTLIST ({shortlistCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setPoolDrawer({ open: true, tab: 'upcoming' });
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2 py-1.5 text-[10px] text-[#00b8ff]"
                    >
                        <List className="h-3 w-3" />
                        UP ({upcomingCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setPoolDrawer({ open: true, tab: 'sold' });
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 border-emerald-400/40 px-2 py-1.5 text-[10px] text-emerald-300"
                    >
                        SOLD ({soldCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setPoolDrawer({ open: true, tab: 'unsold' });
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 border-rose-400/40 px-2 py-1.5 text-[10px] text-rose-300"
                    >
                        UNSOLD ({unsoldCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setFinaleHub({ open: true, tab: 'pitch' });
                        }}
                        title="Open Pitch Playing XI, Match Thriller, Auction Awards, Playoffs & 2028 Carryover"
                        className="hud-btn-secondary inline-flex items-center gap-1 border-[#f5c542]/45 px-2 py-1.5 text-[10px] text-[#f5c542]"
                    >
                        <Trophy className="h-3 w-3" />
                        XI &amp; PLAYOFFS
                    </button>
                </div>

                {isHost() && room.status !== 'lobby' && (
                    <div className="flex shrink-0 items-center gap-1.5">
                        <button
                            type="button"
                            disabled={togglingPause}
                            onClick={async () => {
                                setTogglingPause(true);
                                try {
                                    audio.click();
                                    if (isPaused) {
                                        await resumeAuction();
                                    } else {
                                        await pauseAuction();
                                    }
                                } finally {
                                    setTogglingPause(false);
                                }
                            }}
                            className={`hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] disabled:opacity-50 ${isPaused
                                ? 'border-emerald-400/60 bg-emerald-950/50 text-emerald-300'
                                : 'border-[#f5c542]/50 text-[#f5c542]'
                                }`}
                        >
                            {isPaused ? (
                                <Play className="h-3 w-3 text-emerald-400" />
                            ) : (
                                <Pause className="h-3 w-3 text-[#f5c542]" />
                            )}
                            {togglingPause ? '...' : isPaused ? 'RESUME' : 'PAUSE'}
                        </button>

                        {Boolean(player) && (
                            <button
                                type="button"
                                disabled={skippingLot || skippingSet || isPaused || Boolean(room.rtm_on)}
                                onClick={async () => {
                                    setSkippingLot(true);
                                    try {
                                        audio.click();
                                        await skipPlayer();
                                    } finally {
                                        setSkippingLot(false);
                                    }
                                }}
                                title={
                                    isAiRoom
                                        ? 'Skip player — AI teams & shortlisted auto-bidders resolve at fair market value'
                                        : 'Close current lot immediately (honors shortlisted auto-bidders)'
                                }
                                className="hud-btn-secondary inline-flex items-center gap-1 border-[#00b8ff]/50 px-2 py-1.5 text-[10px] text-[#00b8ff] disabled:opacity-40"
                            >
                                <SkipForward className="h-3 w-3" />
                                {skippingLot ? '...' : isAiRoom ? 'AI SKIP' : 'SKIP'}
                            </button>
                        )}

                        <button
                            type="button"
                            disabled={skippingSet || skippingLot || isPaused}
                            onClick={async () => {
                                setSkippingSet(true);
                                try {
                                    audio.click();
                                    await skipSet();
                                } finally {
                                    setSkippingSet(false);
                                }
                            }}
                            title={
                                isAiRoom
                                    ? 'Skip set — AI teams & shortlisted auto-bidders draft remaining players in this set'
                                    : 'Skip all remaining players in this set (honors shortlisted auto-bidders)'
                            }
                            className="hud-btn-secondary inline-flex items-center gap-1 border-[#f5c542]/55 px-2 py-1.5 text-[10px] text-[#f5c542] disabled:opacity-40"
                        >
                            <FastForward className="h-3 w-3" />
                            {skippingSet ? '...' : isAiRoom ? 'AI SET' : 'SKIP SET'}
                        </button>
                    </div>
                )}
            </div>

            {/* PAUSED NOTICE BANNER */}
            {isPaused && (
                <div className="ipl-panel flex items-center justify-between gap-2 border-[#f5c542]/60 bg-[#2a2108]/85 px-3 py-2 font-mono text-[11px] font-black text-[#ffe07d]">
                    <span className="inline-flex items-center gap-1.5 uppercase">
                        <Pause className="h-3.5 w-3.5 text-[#f5c542]" />
                        Auction Paused — Timer &amp; AI Bidding Frozen
                    </span>
                    {isHost() && (
                        <button
                            type="button"
                            disabled={togglingPause}
                            onClick={async () => {
                                setTogglingPause(true);
                                try {
                                    audio.click();
                                    await resumeAuction();
                                } finally {
                                    setTogglingPause(false);
                                }
                            }}
                            className="inline-flex items-center gap-1 rounded-sm bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-slate-950 uppercase"
                        >
                            <Play className="h-3 w-3 fill-current" />
                            RESUME NOW
                        </button>
                    )}
                </div>
            )}

            {/* PHASE 5: SMART NEXT-UP IN SET PREVIEW TICKER */}
            {player && remainingInActiveSetPlayers.length > 0 && (
                <div className="ipl-panel flex items-center gap-2 overflow-x-auto no-scrollbar px-2.5 py-1.5 font-mono text-[10px]">
                    <span className="shrink-0 font-black tracking-wider text-[#00b8ff] uppercase">
                        NEXT IN SET {setOrder} ({leftInSet}):
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                        {remainingInActiveSetPlayers.slice(0, 6).map((up) => {
                            const isTarget = Boolean(watchlist[String(up.id)]);
                            return (
                                <button
                                    key={String(up.id)}
                                    type="button"
                                    onClick={() => {
                                        haptics.tap();
                                        setShortlistModal({ open: true, query: up.name });
                                    }}
                                    title={`Tap to shortlist or pre-set Auto-Bid cap for ${up.name}`}
                                    className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 transition ${isTarget
                                        ? 'border-[#f5c542] bg-[#f5c542]/15 font-black text-[#ffe07d]'
                                        : 'border-white/15 bg-[#061533] text-slate-200 hover:border-[#00b8ff]'
                                        }`}
                                >
                                    {isTarget && <Star className="h-2.5 w-2.5 fill-current text-[#f5c542]" />}
                                    <span>{up.name}</span>
                                    <span className="text-[9px] text-[#00b8ff]">
                                        ({up.rating ?? 80})
                                    </span>
                                </button>
                            );
                        })}
                        {remainingInActiveSetPlayers.length > 6 && (
                            <button
                                type="button"
                                onClick={() => setPoolDrawer({ open: true, tab: 'upcoming' })}
                                className="px-1.5 text-[9px] font-black text-slate-400 hover:text-white"
                            >
                                +{remainingInActiveSetPlayers.length - 6} MORE
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* RIVALRY BIDDING-WAR FLASH BANNER */}
            {player && rivalryWar && (
                <div className="ipl-panel-accent war-pulse flex items-center justify-between gap-2 border-rose-500/70 bg-gradient-to-r from-rose-950/90 via-[#1f1208]/90 to-amber-950/90 px-3 py-1.5 font-mono text-[10px] font-black">
                    <span className="inline-flex items-center gap-1.5 text-rose-300 uppercase">
                        <Flame className="h-3.5 w-3.5 text-[#f5c542]" />
                        RIVALRY BIDDING WAR: {rivalryWar.teamA} vs {rivalryWar.teamB}
                    </span>
                    <span className="rounded-sm bg-[#f5c542] px-2 py-0.5 text-[9px] text-[#041024]">
                        {rivalryWar.streak} CONSECUTIVE BIDS
                    </span>
                </div>
            )}

            <MidJoinPicker />
            <LateRetentionCard />

            {/* MAIN TWO-COLUMN BROADCAST GRID */}
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 lg:gap-3">
                {/* LEFT STAGE COLUMN (8 COLS) */}
                <div className="space-y-2.5 lg:col-span-8 lg:space-y-3">
                    {!player ? (
                        <motion.div
                            key={`${room.res_kind}_${room.res_pid}`}
                            initial={{ scale: 0.96, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="ipl-panel-accent stamp-slam flex min-h-[220px] flex-col items-center justify-center gap-2.5 p-5 text-center sm:min-h-[260px]"
                            style={{
                                borderColor:
                                    room.res_kind === 'sold' && room.res_team
                                        ? TEAM_COLORS[room.res_team as TeamCode]
                                        : room.res_kind === 'unsold'
                                            ? '#ef4444'
                                            : '#00b8ff',
                            }}
                        >
                            {room.res_pid && playersMap[String(room.res_pid)] && (
                                <PlayerPhoto
                                    player={playersMap[String(room.res_pid)]}
                                    teamAccent={
                                        room.res_team
                                            ? TEAM_COLORS[room.res_team as TeamCode]
                                            : '#ef4444'
                                    }
                                    className="h-24 w-24 sm:h-28 sm:w-28"
                                />
                            )}

                            {room.res_kind === 'sold' ? (
                                <>
                                    <div className="ipl-skew-both bg-emerald-500 px-5 py-1 font-mono text-xs font-black tracking-[0.2em] text-[#041024]">
                                        HAMMER DOWN — SOLD
                                    </div>
                                    <div className="font-broadcast text-4xl leading-none font-bold text-white sm:text-5xl">
                                        {room.res_pid
                                            ? playersMap[String(room.res_pid)]?.name ?? 'Player'
                                            : 'Player'}
                                    </div>
                                    {room.res_team && (
                                        <div className="flex items-center gap-2 font-mono text-sm font-black text-[#f5c542] sm:text-base">
                                            <TeamShield
                                                team={room.res_team as TeamCode}
                                                size="sm"
                                            />
                                            <span>
                                                {TEAM_NAMES[room.res_team as TeamCode].toUpperCase()}{' '}
                                                · {formatCr(room.res_price ?? 0)}
                                            </span>
                                        </div>
                                    )}
                                </>
                            ) : room.res_kind === 'unsold' ? (
                                <>
                                    <div className="ipl-skew-both bg-rose-600 px-5 py-1 font-mono text-xs font-black tracking-[0.2em] text-white">
                                        PASSED — UNSOLD
                                    </div>
                                    <div className="font-broadcast text-4xl leading-none font-bold text-white sm:text-5xl">
                                        {room.res_pid
                                            ? playersMap[String(room.res_pid)]?.name ?? 'Player'
                                            : 'Player'}
                                    </div>
                                </>
                            ) : (
                                <div className="inline-flex items-center gap-2 font-mono text-xs font-black text-[#00b8ff]">
                                    <Radio className="h-4 w-4 animate-pulse" />
                                    DRAWING NEXT RANDOM PLAYER...
                                </div>
                            )}

                            {room.res_setdone && (
                                <div className="rounded-sm bg-[#00b8ff]/15 px-3 py-1 font-mono text-[11px] font-black text-[#00b8ff]">
                                    SET COMPLETE · MOVING TO NEXT SET
                                </div>
                            )}

                            <div className="mt-1 h-1.5 w-full max-w-sm overflow-hidden rounded-sm bg-[#030b1c]">
                                <div
                                    ref={resBarRef}
                                    className="h-full w-full bg-gradient-to-r from-[#00b8ff] to-[#f5c542]"
                                />
                            </div>

                            {isPaused && (
                                <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#f5c542]">
                                    <Pause className="h-3.5 w-3.5" />
                                    PAUSED BY HOST
                                </div>
                            )}
                        </motion.div>
                    ) : (
                        <>
                            {/* 1. ZERO-SCROLL COMPACT PLAYER SPOTLIGHT CARD */}
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={curPidStr}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -5 }}
                                    transition={{ duration: 0.15 }}
                                    className={`ipl-panel-accent p-3 sm:p-4 ${isWar ? 'war-pulse' : ''
                                        }`}
                                >
                                    {watched && (
                                        <div
                                            className={`mb-2 flex items-center gap-2 rounded-sm border px-2.5 py-1 font-mono text-[10px] font-black uppercase ${overLimit
                                                ? 'border-rose-400 bg-rose-950/80 text-rose-200'
                                                : 'border-[#f5c542] bg-[#2a2208]/80 text-[#ffe07d]'
                                                }`}
                                        >
                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                            {overLimit
                                                ? `WATCHLIST ALERT — OVER ${formatCr(wLimit)} LIMIT`
                                                : `SHORTLIST TARGET${wLimit > 0 ? ` · MAX ${formatCr(wLimit)}` : ''}`}
                                        </div>
                                    )}

                                    <div className="flex items-stretch gap-3 sm:gap-4">
                                        <PlayerPhoto
                                            player={player}
                                            teamAccent={room.bidder ? leadingCol : undefined}
                                            className="h-28 w-24 sm:h-48 sm:w-44"
                                        />

                                        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                                            <div>
                                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {isWar && (
                                                            <span className="inline-flex items-center gap-1 rounded-sm bg-rose-600 px-1.5 py-0.5 font-mono text-[9px] font-black text-white">
                                                                <Flame className="h-2.5 w-2.5" />
                                                                WAR
                                                            </span>
                                                        )}
                                                        {room.mode === 'm2' &&
                                                            origTeam &&
                                                            origActive &&
                                                            origRtm > 0 && (
                                                                <span className="rounded-sm bg-[#f5c542]/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-[#f5c542]">
                                                                    {origTeam} RTM ({origRtm})
                                                                </span>
                                                            )}
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            audio.click();
                                                            haptics.tap();
                                                            toggleWatch(curPidStr);
                                                            if (!watched && wLimit <= 0) {
                                                                setWatchMaxPrice(
                                                                    curPidStr,
                                                                    scoutSignal.fairValue
                                                                );
                                                            }
                                                            const next = useAuctionStore.getState();
                                                            persistShortlistSnapshot({
                                                                watchlist: next.watchlist,
                                                                watchMax: next.watchMax,
                                                                autoBidEnabled: next.autoBidEnabled,
                                                            });
                                                        }}
                                                        title={
                                                            watched
                                                                ? 'Remove from shortlist'
                                                                : 'Star as shortlist target'
                                                        }
                                                        className={`rounded-sm border p-1 transition ${watched
                                                            ? 'border-[#f5c542] bg-[#f5c542]/20 text-[#f5c542]'
                                                            : 'border-white/15 bg-[#061533] text-slate-400 hover:border-[#f5c542] hover:text-[#f5c542]'
                                                            }`}
                                                    >
                                                        <Star
                                                            className={`h-3.5 w-3.5 ${watched ? 'fill-current' : ''
                                                                }`}
                                                        />
                                                    </button>
                                                </div>

                                                {nameParts.first && (
                                                    <div className="truncate text-sm leading-tight font-semibold italic text-slate-200 sm:text-lg">
                                                        {nameParts.first}
                                                    </div>
                                                )}
                                                <h2 className="font-broadcast truncate text-4xl leading-[0.9] font-bold italic text-white sm:text-6xl">
                                                    {nameParts.last}
                                                </h2>
                                                <div className="mt-1 h-0.5 w-16 bg-[#00b8ff] sm:mt-1.5 sm:w-24" />

                                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:mt-2.5 sm:gap-2">
                                                    <span className="ipl-skew-right bg-[#f5c542] px-2.5 py-0.5 font-mono text-[10px] font-black tracking-wide text-[#041024] uppercase sm:px-3 sm:text-[11px]">
                                                        {player.role}
                                                    </span>
                                                    {getPlayerTacticalTags(player).map((tag) => (
                                                        <span
                                                            key={tag}
                                                            className="rounded-sm border border-[#00b8ff]/50 bg-[#00b8ff]/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-[#7dd3fc] uppercase"
                                                        >
                                                            {tag}
                                                        </span>
                                                    ))}
                                                    {isPlayerOs && (
                                                        <Plane
                                                            className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4"
                                                            aria-label="Overseas Player"
                                                        />
                                                    )}
                                                    <span className="rounded-sm border border-[#f5c542]/50 bg-[#051029] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#f5c542] sm:hidden">
                                                        OVR {ratings.ovr}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="mt-2 space-y-1 text-xs text-slate-200 sm:mt-3">
                                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)] sm:gap-2 sm:text-[11px]">
                                                    <span>
                                                        BASE:{' '}
                                                        <b className="tabular-nums text-white">
                                                            {formatCr(baseVal)}
                                                        </b>
                                                    </span>
                                                    <span>|</span>
                                                    <span>
                                                        <b className="text-[#00b8ff]">
                                                            {origTeam || 'OPEN'}
                                                        </b>
                                                    </span>
                                                    <span>|</span>
                                                    <span className="font-black text-white">
                                                        {getCountryCode(player.country)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Desktop OVR / BAT / BOWL Telemetry Box */}
                                        <div className="hidden shrink-0 flex-col items-center justify-center rounded-sm border border-[#3898ff]/45 bg-[#051029]/90 px-4 py-3 text-center sm:flex sm:w-36">
                                            <div>
                                                <div className="font-mono text-[10px] font-black tracking-wider text-[#f5c542]">
                                                    RATING (OVR)
                                                </div>
                                                <div className="font-broadcast tabular-nums text-6xl leading-none font-bold text-white">
                                                    {ratings.ovr}
                                                </div>
                                            </div>

                                            <div className="mt-3 grid w-full grid-cols-2 gap-3 border-t border-white/10 pt-2.5">
                                                <div>
                                                    <div className="font-mono text-[8px] font-bold text-slate-400">
                                                        BAT
                                                    </div>
                                                    <div className="font-broadcast tabular-nums text-3xl leading-none font-bold text-[#f5c542]">
                                                        {ratings.bat}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="font-mono text-[8px] font-bold text-slate-400">
                                                        BOWL
                                                    </div>
                                                    <div className="font-broadcast tabular-nums text-3xl leading-none font-bold text-[#f5c542]">
                                                        {ratings.bowl}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            </AnimatePresence>

                            {/* 2. CURRENT BID + SCOUT METER + 60 FPS TIMER + COLLAPSIBLE PROXY + REACTIONS */}
                            <div className="ipl-panel-accent overflow-hidden">
                                <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4 sm:py-3.5">
                                    <div className="flex items-center gap-3 sm:gap-4">
                                        {room.bidder ? (
                                            <TeamShield
                                                team={room.bidder}
                                                size="md"
                                                className="sm:h-12 sm:w-12"
                                            />
                                        ) : (
                                            <span className="flex h-10 w-10 items-center justify-center rounded-sm border border-[#3898ff]/40 bg-[#061533] text-[#f5c542] sm:h-12 sm:w-12">
                                                <Gavel className="h-5 w-5 sm:h-6 sm:w-6" />
                                            </span>
                                        )}

                                        <div>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-mono text-[9px] font-black tracking-widest text-[var(--text-muted)] uppercase sm:text-[10px]">
                                                    {room.bidder ? 'CURRENT BID' : 'BASE PRICE'}
                                                </span>
                                                {/* PHASE 5: LIVE SCOUT VALUE METER */}
                                                <span
                                                    title={scoutSignal.detail}
                                                    className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[9px] font-black uppercase ${scoutSignal.badgeClass}`}
                                                >
                                                    <TrendingUp className="h-2.5 w-2.5" />
                                                    {scoutSignal.label}
                                                    <span className="hidden opacity-85 sm:inline">
                                                        · EST {formatCr(scoutSignal.fairValue)}
                                                    </span>
                                                </span>
                                            </div>
                                            <motion.div
                                                key={`${room.bidder}_${curVal}`}
                                                initial={{ scale: 1.07 }}
                                                animate={{ scale: 1 }}
                                                className="font-broadcast tabular-nums text-4xl leading-none font-bold text-[#f5c542] sm:text-6xl"
                                            >
                                                {curVal.toFixed(2)} Cr
                                            </motion.div>
                                            <div className="font-mono text-[11px] font-bold text-slate-200 sm:text-xs">
                                                {room.bidder
                                                    ? `Lead: ${room.bidder}${isLeading ? ' (YOU)' : ''
                                                    }`
                                                    : 'Awaiting Bid'}
                                            </div>
                                        </div>
                                    </div>

                                    <div ref={timerBoxRef} className="text-right">
                                        <div className="inline-flex items-center gap-1 font-mono text-[9px] font-black tracking-widest text-[var(--text-muted)] uppercase sm:text-[10px]">
                                            <Clock className="h-3 w-3 text-[#00b8ff] sm:h-3.5 sm:w-3.5" />
                                            {isPaused ? 'PAUSED' : room.rtm_on ? 'RTM' : 'TIME'}
                                        </div>
                                        <div
                                            className={`font-broadcast tabular-nums text-4xl leading-none font-bold sm:text-6xl ${isPaused ? 'text-[#f5c542]' : 'text-[#00b8ff]'
                                                }`}
                                        >
                                            <span ref={timerTextRef}>
                                                {(room.bid_sec || 8).toFixed(1)} s
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="h-1.5 w-full bg-[#030b1c]">
                                    <div
                                        ref={progressBarRef}
                                        className="h-full w-full bg-gradient-to-r from-[#00b8ff] via-[#38bdf8] to-[#f5c542] will-change-[width]"
                                    />
                                </div>

                                {/* Compact Action Strip: Collapsible Proxy Pill + Live Reactions */}
                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3898ff]/20 bg-[#051230]/85 px-3 py-1.5">
                                    {myTeam && !room.rtm_on && !hasPassed ? (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                haptics.tap();
                                                setProxyExpanded((v) => !v);
                                            }}
                                            className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[10px] font-black uppercase transition ${proxyArmed
                                                ? 'border-[#00b8ff] bg-[#00b8ff]/20 text-[#00b8ff]'
                                                : 'border-[#3898ff]/35 bg-[#061533] text-slate-200 hover:border-[#00b8ff]'
                                                }`}
                                        >
                                            <Bot className="h-3.5 w-3.5" />
                                            {proxyArmed && wLimit > 0
                                                ? `AUTO ≤ ${formatCr(wLimit)}`
                                                : 'AUTO-BID'}
                                            {proxyExpanded ? (
                                                <ChevronUp className="h-3 w-3" />
                                            ) : (
                                                <ChevronDown className="h-3 w-3" />
                                            )}
                                        </button>
                                    ) : (
                                        <span className="font-mono text-[10px] font-bold text-slate-400">
                                            LIVE ROOM REACTIONS
                                        </span>
                                    )}

                                    <ReactionBar onReact={sendReaction} />
                                </div>

                                {/* Collapsible Proxy Auto-Bid Drawer */}
                                {proxyExpanded && myTeam && !room.rtm_on && !hasPassed && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#00b8ff]/35 bg-[#07224d]/95 px-3 py-2 font-mono text-[11px]">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {[2, 5].map((delta) => (
                                                <button
                                                    key={delta}
                                                    type="button"
                                                    onClick={() => {
                                                        const val = Math.min(
                                                            myPurse,
                                                            Number(
                                                                (
                                                                    Math.max(curVal, nextBid) +
                                                                    delta
                                                                ).toFixed(2)
                                                            )
                                                        );
                                                        setProxyInput(val.toFixed(2));
                                                        if (proxyArmed)
                                                            setProxyBid(curPidStr, val, true);
                                                    }}
                                                    className="hud-btn-secondary px-2 py-1 text-[10px]"
                                                >
                                                    +{delta} CR
                                                </button>
                                            ))}
                                            <input
                                                type="number"
                                                step={0.5}
                                                min={baseVal}
                                                max={myPurse}
                                                value={proxyInput}
                                                onChange={(e) => setProxyInput(e.target.value)}
                                                placeholder="Max Cr"
                                                className="w-20 rounded-sm border border-[#3898ff]/45 bg-[#040d21] px-2 py-1 tabular-nums text-xs font-black text-[#f5c542] outline-none focus:border-[#00b8ff]"
                                            />
                                        </div>

                                        <button
                                            type="button"
                                            disabled={squadFull || osFull}
                                            onClick={() => {
                                                audio.click();
                                                haptics.tap();
                                                const parsed = Number(proxyInput);
                                                if (proxyArmed) {
                                                    setProxyBid(curPidStr, parsed || wLimit, false);
                                                } else {
                                                    const capVal = Math.min(
                                                        myPurse,
                                                        Math.max(
                                                            nextBid,
                                                            Number.isFinite(parsed)
                                                                ? parsed
                                                                : nextBid
                                                        )
                                                    );
                                                    setProxyInput(capVal.toFixed(2));
                                                    setProxyBid(curPidStr, capVal, true);
                                                    setProxyExpanded(false);
                                                }
                                            }}
                                            className={`rounded-sm px-3 py-1 text-[10px] font-black uppercase transition ${proxyArmed
                                                ? 'bg-[#00b8ff] text-[#041024]'
                                                : 'border border-[#00b8ff]/55 bg-[#0a2352] text-[#00b8ff] hover:bg-[#00b8ff]/20'
                                                }`}
                                        >
                                            {proxyArmed ? 'DISABLE AUTO' : 'ARM AUTO-BID'}
                                        </button>
                                    </div>
                                )}
                            </div>

                            <RtmSheet room={room} />

                            {/* 3. DESKTOP BID HISTORY PANEL */}
                            <div className="ipl-panel hidden overflow-hidden lg:block">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 bg-[#07193c] pr-3">
                                    <span className="ipl-skew-right bg-[#f5c542] px-4 py-1 font-mono text-[11px] font-black tracking-wider text-[#041024] uppercase">
                                        BID HISTORY
                                    </span>
                                    <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                                        Lot {Math.min(completedLotsCount + 1, totalPoolCount)} of{' '}
                                        {totalPoolCount || 250} • {remainingLotsCount} remaining •
                                        Set {setOrder}
                                    </span>
                                </div>

                                <div className="p-3">
                                    {lotBids.length === 0 ? (
                                        <div className="font-mono text-xs text-[var(--text-muted)]">
                                            No bids placed on this lot yet. Base price is{' '}
                                            {formatCr(baseVal)}.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                                            {lotBids
                                                .slice(0, 6)
                                                .reverse()
                                                .map((b, idx, arr) => {
                                                    const isLatest = idx === arr.length - 1;
                                                    return (
                                                        <div
                                                            key={`${b.team}-${b.amount}-${b.ts}-${idx}`}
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

                {/* DESKTOP RIGHT SIDEBAR: LIVE TEAM STANDINGS & INTEL INSPECTOR */}
                <div className="hidden lg:col-span-4 lg:block">
                    <LiveTeamInspector
                        franchises={franchiseOverviewList}
                        myTeam={myTeam}
                        leadingBidder={room.bidder ?? null}
                        passedTeams={passedTeams}
                        onOpenFullModal={(team) =>
                            setFranchiseModal({ open: true, team, mode: 'overview' })
                        }
                    />
                </div>
            </div>

            {/* MOBILE SLIDE-UP BOTTOM SHEET (TEAMS / BID HISTORY) */}
            <AnimatePresence>
                {mobileSheet !== 'none' && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40 flex items-end bg-black/70 backdrop-blur-xs lg:hidden"
                        onClick={() => setMobileSheet('none')}
                    >
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                            className="max-h-[78vh] w-full overflow-y-auto rounded-t-lg border-t-2 border-[#f5c542] bg-[#040d21] p-3 pb-6 shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="mb-2.5 flex items-center justify-between border-b border-[#3898ff]/30 pb-2">
                                <span className="font-mono text-xs font-black text-[#f5c542] uppercase">
                                    {mobileSheet === 'teams'
                                        ? 'LIVE FRANCHISE STANDINGS & INTEL'
                                        : `LOT BID HISTORY (${lotBids.length})`}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setMobileSheet('none')}
                                    className="hud-btn-secondary p-1 text-slate-300"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            {mobileSheet === 'teams' ? (
                                <LiveTeamInspector
                                    franchises={franchiseOverviewList}
                                    myTeam={myTeam}
                                    leadingBidder={room.bidder ?? null}
                                    passedTeams={passedTeams}
                                    onOpenFullModal={(team) => {
                                        setMobileSheet('none');
                                        setFranchiseModal({ open: true, team, mode: 'overview' });
                                    }}
                                />
                            ) : (
                                <div className="space-y-1.5">
                                    {lotBids.length === 0 ? (
                                        <div className="py-8 text-center font-mono text-xs text-[var(--text-muted)]">
                                            No bids placed on this lot yet. Base price is{' '}
                                            {formatCr(baseVal)}.
                                        </div>
                                    ) : (
                                        lotBids.map((b, idx) => (
                                            <div
                                                key={`${b.team}-${b.amount}-${b.ts}-${idx}`}
                                                className={`flex items-center justify-between rounded-sm px-3 py-2 font-mono tabular-nums text-xs ${idx === 0
                                                    ? 'bg-[#3f3414]/90 font-black text-[#f5c542] ring-1 ring-[#f5c542]/45'
                                                    : 'bg-[#061533] text-slate-200'
                                                    }`}
                                            >
                                                <span className="flex items-center gap-2">
                                                    <TeamShield team={b.team} size="xs" />
                                                    {b.team}
                                                </span>
                                                <span>{formatCr(b.amount)}</span>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* URGENT FLOATING RTM SPOTLIGHT BAR */}
            {myRtmTurn && (
                <div className="fixed right-2.5 bottom-36 left-2.5 z-40 mx-auto flex max-w-2xl items-center justify-between gap-2 rounded-sm border border-[#fde68a] bg-gradient-to-r from-[#f5c542] to-orange-500 px-4 py-2.5 text-[#041024] shadow-2xl">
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

            {/* CLEAN FIXED BOTTOM BIDDING CONSOLE + PASSED-PLAYER SCOUT MINI-GAME + MOBILE DRAWER TOGGLES */}
            <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#3898ff]/40 bg-[#040d21]/96 px-2.5 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
                {player && room.status === 'live' && !room.rtm_on && (hasPassed || !myTeam) && (
                    <div className="mx-auto mb-1.5 flex max-w-6xl flex-wrap items-center justify-between gap-1.5 rounded-sm border border-[#f5c542]/45 bg-[#241c08]/95 px-2.5 py-1 font-mono text-[10px]">
                        <span className="font-black text-[#ffe07d]">
                            SCOUT PREDICT ({scoutScore.points} PTS
                            {scoutScore.streak >= 2 ? ` · 🔥${scoutScore.streak}x` : ''}):
                        </span>
                        <div className="flex flex-wrap gap-1">
                            {PREDICTION_BANDS.map((b) => {
                                const picked =
                                    lotPrediction?.pid === curPidStr && lotPrediction.band === b.key;
                                return (
                                    <button
                                        key={b.key}
                                        type="button"
                                        onClick={() => {
                                            audio.click();
                                            haptics.tap();
                                            setLotPrediction({ pid: curPidStr, band: b.key });
                                        }}
                                        className={`rounded-sm border px-2 py-0.5 text-[9px] font-black transition ${picked
                                            ? 'border-[#f5c542] bg-[#f5c542] text-[#041024]'
                                            : 'border-white/15 bg-[#040d21] text-slate-200 hover:border-[#f5c542]'
                                            }`}
                                    >
                                        {b.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                <div className="mx-auto mb-1.5 flex max-w-6xl items-center justify-between gap-2 rounded-sm border border-[#3898ff]/25 bg-[#07183b]/90 px-2.5 py-1 font-mono text-[10px]">
                    {squadAdvice && myTeam ? (
                        <span className="truncate font-bold text-slate-200">
                            <span className="text-[#00b8ff]">NEED:</span>{' '}
                            {squadAdvice.needs.length > 0
                                ? squadAdvice.needs.slice(0, 2).join(' · ')
                                : 'BALANCED XI'}
                            {squadAdvice.tacticalNeeds.length > 0 && (
                                <span className="text-[#f5c542]">
                                    {' '}
                                    · TACTIC: {squadAdvice.tacticalNeeds[0]}
                                </span>
                            )}
                            <span className="hidden text-slate-300 sm:inline">
                                {squadAdvice.homeFit ? (
                                    <>
                                        {' '}
                                        · HOME{' '}
                                        <b className="text-emerald-300">
                                            {squadAdvice.homeFit.fitPct}%
                                        </b>
                                    </>
                                ) : null}{' '}
                                · OS LEFT: <b className="text-white">{squadAdvice.osLeft}</b> ·
                                SAFE:{' '}
                                <b className="text-[#f5c542]">{formatCr(squadAdvice.safeMax)}</b>
                            </span>
                        </span>
                    ) : (
                        <span className="truncate font-bold text-slate-300">
                            SPECTATOR VIEW · SCOUT {scoutScore.points} PTS
                        </span>
                    )}

                    <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                        <button
                            type="button"
                            onClick={() => {
                                haptics.tap();
                                setMobileSheet('teams');
                            }}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#f5c542]/45 bg-[#040d21] px-2 py-0.5 font-mono text-[9px] font-black text-[#f5c542]"
                        >
                            <Users className="h-3 w-3" />
                            TEAMS
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                haptics.tap();
                                setMobileSheet('history');
                            }}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#00b8ff]/45 bg-[#040d21] px-2 py-0.5 font-mono text-[9px] font-black text-[#00b8ff]"
                        >
                            <History className="h-3 w-3" />
                            BIDS ({lotBids.length})
                        </button>
                    </div>
                </div>

                <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                        type="button"
                        disabled={btnDisabled}
                        onClick={() => handleBidAction()}
                        className="paddle-btn flex min-w-[130px] flex-1 items-center justify-center gap-1.5 py-3 text-sm sm:gap-2 sm:text-base"
                    >
                        <Gavel className="h-4 w-4" />
                        {btnLabel}
                    </button>

                    {myTeam && !room.rtm_on && (
                        <>
                            <button
                                type="button"
                                disabled={jumpOneDisabled}
                                onClick={() => handleBidAction(jumpOneBid)}
                                title={`Jump bid directly to ${formatCr(jumpOneBid)}`}
                                className="hud-btn-secondary px-2 py-3 font-mono text-[11px] sm:px-3 sm:text-xs"
                            >
                                +1 CR
                            </button>

                            <button
                                type="button"
                                disabled={jumpTwoDisabled}
                                onClick={() => handleBidAction(jumpTwoBid)}
                                title={`Jump bid directly to ${formatCr(jumpTwoBid)}`}
                                className="hud-btn-secondary border-[#00b8ff]/45 px-2 py-3 font-mono text-[11px] text-[#00b8ff] sm:px-3 sm:text-xs"
                            >
                                +2 CR
                            </button>

                            <button
                                type="button"
                                disabled={jumpFiveDisabled}
                                onClick={() => handleBidAction(jumpFiveBid)}
                                title={`Jump bid directly to ${formatCr(jumpFiveBid)}`}
                                className="hud-btn-secondary border-[#f5c542]/55 px-2 py-3 font-mono text-[11px] text-[#f5c542] sm:px-3 sm:text-xs"
                            >
                                +5 CR
                            </button>

                            <button
                                type="button"
                                disabled={passDisabled}
                                onClick={() => {
                                    haptics.tap();
                                    void passLot();
                                }}
                                title="Opt out of this player (Hotkey: P) to speed up the auction"
                                className={`hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-3 font-mono text-xs sm:px-4 ${hasPassed
                                    ? 'border-rose-500/60 bg-rose-950/60 text-rose-300'
                                    : 'border-rose-400/45 text-rose-200 hover:border-rose-400'
                                    }`}
                            >
                                <XCircle className="h-4 w-4" />
                                <span>{hasPassed ? 'OUT' : 'PASS'}</span>
                            </button>
                        </>
                    )}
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

            {poolDrawer.open && (
                <AuctionPoolDrawer
                    open={poolDrawer.open}
                    initialTab={poolDrawer.tab}
                    entries={poolTrackerEntries}
                    onClose={() => setPoolDrawer((s) => ({ ...s, open: false }))}
                />
            )}

            {finaleHub.open && (
                <PostAuctionHub
                    open={finaleHub.open}
                    initialTab={finaleHub.tab}
                    franchises={franchiseOverviewList}
                    myTeam={myTeam}
                    onClose={() => setFinaleHub((s) => ({ ...s, open: false }))}
                />
            )}

            {shortlistModal.open && (
                <ShortlistPlannerModal
                    open={shortlistModal.open}
                    players={upcomingPoolPlayers}
                    initialQuery={shortlistModal.query}
                    onClose={() => setShortlistModal({ open: false, query: '' })}
                />
            )}
        </div>
    );
}