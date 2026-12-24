import { useState } from 'react';
import {
    Bot,
    Check,
    Clock,
    Copy,
    Crown,
    FastForward,
    Gavel,
    Link2,
    LogOut,
    Palette,
    Pause,
    Play,
    RotateCcw,
    Settings,
    Share2,
    ShieldAlert,
    SkipForward,
    UserMinus,
    Users,
    Volume2,
    VolumeX,
    XCircle,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { buildInviteLink, buildWhatsAppShareUrl } from '../lib/squadAdvisor';
import { getTeamCounts, useAuctionStore } from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_COLORS,
    TEAMS,
    type TeamCode,
} from '../types/auction';
import { TeamShield } from './PlayerPhoto';

const LIVE_TIMER_PRESETS = [5, 8, 10, 12, 15, 20, 30] as const;
const MAX_BID_PRESETS = [0, 15, 20, 25, 30] as const;
const THEME_OPTIONS = [
    { key: 'dark', label: 'Broadcast Dark' },
    { key: 'cyber', label: 'Cyber Neon' },
    { key: 'jersey', label: 'Jersey Navy' },
    { key: 'light', label: 'Daylight' },
] as const;

// ==================== 1. PEOPLE & ROOM MANAGERS PANEL ====================
export function PeoplePanel() {
    const room = useAuctionStore((s) => s.room);
    const uid = useAuctionStore((s) => s.uid);
    const members = useAuctionStore((s) => s.members);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const retention = useAuctionStore((s) => s.retention);

    const isHost = useAuctionStore((s) => s.isHost);
    const isTeamAi = useAuctionStore((s) => s.isTeamAi);
    const getTeamPurse = useAuctionStore((s) => s.getTeamPurse);
    const kickMember = useAuctionStore((s) => s.kickMember);
    const transferTeam = useAuctionStore((s) => s.transferTeam);

    const [copiedCode, setCopiedCode] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [confirmKickUid, setConfirmKickUid] = useState<string | null>(null);
    const [busyUid, setBusyUid] = useState<string | null>(null);

    if (!room) return null;

    const hostFlag = isHost();
    const activeMembers = members.filter((m) => !m.removed);
    const takenTeams = new Set(activeMembers.map((m) => m.team).filter(Boolean));
    const openTeams = TEAMS.filter((t) => !takenTeams.has(t));

    return (
        <div className="ipl-panel-accent space-y-3 p-3.5">
            {/* INVITE FRIENDS BAR */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#3898ff]/35 bg-[#07193c] p-3">
                <div>
                    <div className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                        ROOM CODE · {activeMembers.length} CONNECTED
                    </div>
                    <div className="font-mono text-lg font-black tracking-[0.2em] text-white">
                        {room.code}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(room.code);
                                audio.click();
                                setCopiedCode(true);
                                setTimeout(() => setCopiedCode(false), 1800);
                            } catch {
                                // ignore
                            }
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10px] text-[#f5c542]"
                    >
                        {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedCode ? 'COPIED' : 'CODE'}
                    </button>
                    <button
                        type="button"
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(buildInviteLink(room.code));
                                audio.click();
                                setCopiedLink(true);
                                setTimeout(() => setCopiedLink(false), 1800);
                            } catch {
                                // ignore
                            }
                        }}
                        className="hud-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10px] text-[#00b8ff]"
                    >
                        {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
                        {copiedLink ? 'LINK COPIED' : 'INVITE LINK'}
                    </button>
                    <a
                        href={buildWhatsAppShareUrl(room.code, room.name)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => audio.click()}
                        className="inline-flex items-center gap-1 rounded-sm border border-emerald-400/55 bg-emerald-600/20 px-2.5 py-1.5 font-mono text-[10px] font-black text-emerald-300 uppercase"
                    >
                        <Share2 className="h-3.5 w-3.5" />
                        WHATSAPP
                    </a>
                </div>
            </div>

            {/* CONNECTED MANAGERS LIST */}
            <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] font-black tracking-wider text-slate-300 uppercase">
                    <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#00b8ff]" />
                        CONNECTED FRIENDS ({activeMembers.length})
                    </span>
                    {hostFlag && (
                        <span className="text-[#f5c542]">HOST MANAGEMENT ACTIVE</span>
                    )}
                </div>

                {activeMembers.map((m) => {
                    const isMe = m.uid === uid;
                    const isRoomHost = m.uid === room.admin;
                    const team = m.team as TeamCode | null;
                    const purse = team ? getTeamPurse(team) : 0;
                    const counts = team
                        ? getTeamCounts(roomPlayers, playersMap, team, retention)
                        : null;
                    const isConfirming = confirmKickUid === m.uid;
                    const busy = busyUid === m.uid;

                    return (
                        <div
                            key={m.uid}
                            className="flex flex-wrap items-center justify-between gap-2.5 rounded-sm border border-[#3898ff]/30 bg-[#061533] p-2.5"
                        >
                            <div className="flex min-w-0 items-center gap-2.5">
                                {team ? (
                                    <TeamShield team={team} size="sm" />
                                ) : (
                                    <span className="flex h-8 w-8 items-center justify-center rounded-sm border border-white/15 bg-[#040d21] font-mono text-[10px] font-black text-slate-400">
                                        SPEC
                                    </span>
                                )}

                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="truncate text-xs font-extrabold text-white">
                                            {m.name}
                                            {isMe ? ' (You)' : ''}
                                        </span>
                                        {isRoomHost && (
                                            <span className="inline-flex items-center gap-0.5 rounded-sm bg-[#f5c542]/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-[#f5c542]">
                                                <Crown className="h-2.5 w-2.5" />
                                                HOST
                                            </span>
                                        )}
                                    </div>
                                    <div className="font-mono text-[10px] text-slate-400">
                                        {team
                                            ? `${team} · ${formatCr(purse)} · SQ ${counts?.total ?? 0}/25`
                                            : 'Spectating — No franchise claimed'}
                                    </div>
                                </div>
                            </div>

                            {hostFlag && !isRoomHost && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <select
                                        disabled={busy}
                                        value={team ?? ''}
                                        onChange={async (e) => {
                                            const nextTeam = (e.target.value || null) as TeamCode | null;
                                            setBusyUid(m.uid);
                                            try {
                                                audio.click();
                                                await transferTeam(m.uid, nextTeam);
                                            } finally {
                                                setBusyUid(null);
                                            }
                                        }}
                                        className="rounded-sm border border-[#3898ff]/40 bg-[#040d21] px-2 py-1 font-mono text-[10px] font-bold text-white outline-none"
                                    >
                                        <option value="">Spectator</option>
                                        {team && <option value={team}>{team} (Current)</option>}
                                        {openTeams.map((t) => (
                                            <option key={t} value={t}>
                                                Move → {t}
                                            </option>
                                        ))}
                                    </select>

                                    {isConfirming ? (
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={async () => {
                                                    setBusyUid(m.uid);
                                                    try {
                                                        audio.click();
                                                        await kickMember(m.uid);
                                                    } finally {
                                                        setBusyUid(null);
                                                        setConfirmKickUid(null);
                                                    }
                                                }}
                                                className="rounded-sm bg-rose-600 px-2.5 py-1 font-mono text-[10px] font-black text-white uppercase"
                                            >
                                                {busy ? '...' : 'CONFIRM KICK'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmKickUid(null)}
                                                className="hud-btn-secondary px-2 py-1 text-[10px]"
                                            >
                                                NO
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => {
                                                audio.click();
                                                setConfirmKickUid(m.uid);
                                            }}
                                            className="inline-flex items-center gap-1 rounded-sm border border-rose-500/50 bg-rose-950/50 px-2.5 py-1 font-mono text-[10px] font-black text-rose-300 uppercase hover:bg-rose-900/60"
                                        >
                                            <UserMinus className="h-3 w-3" />
                                            KICK
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* AI / OPEN FRANCHISES SUMMARY */}
            {openTeams.length > 0 && (
                <div className="rounded-sm border border-white/10 bg-[#040d21]/80 p-2.5">
                    <div className="mb-1.5 font-mono text-[10px] font-black text-slate-400 uppercase">
                        {openTeams.some((t) => isTeamAi(t))
                            ? `AI-CONTROLLED SEATS (${openTeams.length})`
                            : `UNCLAIMED SEATS (${openTeams.length})`}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {openTeams.map((t) => (
                            <span
                                key={t}
                                className="inline-flex items-center gap-1 rounded-sm border border-white/10 bg-[#061533] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-200"
                            >
                                <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: TEAM_COLORS[t] }}
                                />
                                {t}
                                {isTeamAi(t) && <Bot className="h-2.5 w-2.5 text-cyan-400" />}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// ==================== 2. ALL-IN-ONE HOST CONTROL & SETTINGS PANEL ====================
export function SettingsPanel() {
    const room = useAuctionStore((s) => s.room);
    const uid = useAuctionStore((s) => s.uid);
    const members = useAuctionStore((s) => s.members);
    const soundOn = useAuctionStore((s) => s.soundOn);
    const theme = useAuctionStore((s) => s.theme);

    const isHost = useAuctionStore((s) => s.isHost);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const toggleSound = useAuctionStore((s) => s.toggleSound);
    const setTheme = useAuctionStore((s) => s.setTheme);
    const updateRoomSettings = useAuctionStore((s) => s.updateRoomSettings);
    const pauseAuction = useAuctionStore((s) => s.pauseAuction);
    const resumeAuction = useAuctionStore((s) => s.resumeAuction);
    const skipPlayer = useAuctionStore((s) => s.skipPlayer);
    const skipSet = useAuctionStore((s) => s.skipSet);
    const undoLastSale = useAuctionStore((s) => s.undoLastSale);
    const endAuction = useAuctionStore((s) => s.endAuction);
    const kickMember = useAuctionStore((s) => s.kickMember);
    const releaseTeam = useAuctionStore((s) => s.releaseTeam);
    const leaveRoom = useAuctionStore((s) => s.leaveRoom);

    const [customTimer, setCustomTimer] = useState(String(room?.bid_sec || 8));
    const [savingTimer, setSavingTimer] = useState(false);
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [confirmEnd, setConfirmEnd] = useState(false);
    const [confirmKickUid, setConfirmKickUid] = useState<string | null>(null);

    if (!room) return null;

    const hostFlag = isHost();
    const myTeam = getMyTeam();
    const curBidSec = Number(room.bid_sec || 8);
    const curMaxBid = Number((room as any).max_bid || 0);
    const isAiOn = room.mode === 'ai' || Boolean(room.ai_enabled);
    const otherMembers = members.filter((m) => !m.removed && m.uid !== uid && m.uid !== room.admin);

    const applyTimer = async (sec: number) => {
        const clean = Math.max(3, Math.min(30, Math.round(sec)));
        setSavingTimer(true);
        try {
            audio.click();
            setCustomTimer(String(clean));
            await updateRoomSettings({ bid_sec: clean });
        } finally {
            setSavingTimer(false);
        }
    };

    const runAction = async (key: string, fn: () => Promise<void>) => {
        setBusyAction(key);
        try {
            audio.click();
            await fn();
        } finally {
            setBusyAction(null);
        }
    };

    return (
        <div className="space-y-3">
            {/* HOST LIVE CONTROL CENTER */}
            {hostFlag && (
                <div className="ipl-panel-accent space-y-4 p-3.5">
                    <div className="flex items-center justify-between border-b border-[#3898ff]/30 pb-2">
                        <div className="flex items-center gap-2 font-mono text-xs font-black tracking-wider text-[#f5c542] uppercase">
                            <Crown className="h-4 w-4" />
                            HOST LIVE CONTROL CENTER
                        </div>
                        <span className="rounded-sm bg-[#f5c542]/15 px-2 py-0.5 font-mono text-[9px] font-black text-[#f5c542] uppercase">
                            APPLIES INSTANTLY
                        </span>
                    </div>

                    {/* 1. LIVE BID TIMER CONTROL */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between font-mono text-[10px] font-black uppercase">
                            <span className="inline-flex items-center gap-1.5 text-[#00b8ff]">
                                <Clock className="h-3.5 w-3.5" />
                                BID COUNTDOWN TIMER
                            </span>
                            <span className="text-white">ACTIVE: {curBidSec}s</span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                            {LIVE_TIMER_PRESETS.map((sec) => (
                                <button
                                    key={sec}
                                    type="button"
                                    disabled={savingTimer}
                                    onClick={() => void applyTimer(sec)}
                                    className={`rounded-sm border py-1.5 font-mono text-xs font-black transition ${curBidSec === sec
                                            ? 'border-[#00b8ff] bg-[#00b8ff] text-[#041024]'
                                            : 'border-[#3898ff]/30 bg-[#061533] text-slate-200 hover:border-[#00b8ff]'
                                        }`}
                                >
                                    {sec}s
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                min={3}
                                max={30}
                                value={customTimer}
                                onChange={(e) => setCustomTimer(e.target.value)}
                                className="w-24 rounded-sm border border-[#3898ff]/40 bg-[#040d21] px-2.5 py-1.5 font-mono text-xs font-black text-[#f5c542] outline-none"
                            />
                            <button
                                type="button"
                                disabled={savingTimer}
                                onClick={() => void applyTimer(Number(customTimer) || 8)}
                                className="hud-btn-secondary px-3 py-1.5 font-mono text-[10px] text-[#00b8ff]"
                            >
                                {savingTimer ? 'SAVING...' : 'SET CUSTOM (3–30s)'}
                            </button>
                        </div>
                    </div>

                    {/* 2. MAX BID CAP PER PLAYER */}
                    <div className="space-y-1.5 border-t border-white/10 pt-3">
                        <div className="flex items-center justify-between font-mono text-[10px] font-black uppercase">
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <Gavel className="h-3.5 w-3.5 text-[#f5c542]" />
                                MAX BID CAP PER PLAYER
                            </span>
                            <span className="text-[#f5c542]">
                                {curMaxBid > 0 ? formatCr(curMaxBid) : 'NO LIMIT'}
                            </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                            {MAX_BID_PRESETS.map((cap) => (
                                <button
                                    key={cap}
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        void updateRoomSettings({ max_bid: cap } as any);
                                    }}
                                    className={`rounded-sm border py-1.5 font-mono text-[10px] font-black transition ${curMaxBid === cap
                                            ? 'border-[#f5c542] bg-[#f5c542] text-[#041024]'
                                            : 'border-white/10 bg-[#061533] text-slate-300 hover:border-[#f5c542]'
                                        }`}
                                >
                                    {cap === 0 ? 'OFF' : `₹${cap}Cr`}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 3. LIVE ROOM RULES TOGGLES */}
                    <div className="grid grid-cols-1 gap-2 border-t border-white/10 pt-3 sm:grid-cols-2">
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                void updateRoomSettings({ ai_enabled: !isAiOn });
                            }}
                            className={`flex items-center justify-between rounded-sm border px-3 py-2 text-left transition ${isAiOn
                                    ? 'border-cyan-400/60 bg-cyan-950/35 text-cyan-200'
                                    : 'border-white/10 bg-[#061533] text-slate-400'
                                }`}
                        >
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black uppercase">
                                <Bot className="h-3.5 w-3.5" />
                                AI Franchises
                            </span>
                            <span className="rounded-sm bg-black/50 px-2 py-0.5 font-mono text-[10px] font-black">
                                {isAiOn ? 'ON' : 'OFF'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                void updateRoomSettings({ late_join: !room.late_join });
                            }}
                            className={`flex items-center justify-between rounded-sm border px-3 py-2 text-left transition ${room.late_join
                                    ? 'border-emerald-400/60 bg-emerald-950/35 text-emerald-200'
                                    : 'border-white/10 bg-[#061533] text-slate-400'
                                }`}
                        >
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black uppercase">
                                <Users className="h-3.5 w-3.5" />
                                Allow Late Join
                            </span>
                            <span className="rounded-sm bg-black/50 px-2 py-0.5 font-mono text-[10px] font-black">
                                {room.late_join ? 'ON' : 'OFF'}
                            </span>
                        </button>
                    </div>

                    {/* 4. AUCTION FLOOR QUICK CONTROLS */}
                    {room.status !== 'lobby' && room.status !== 'ended' && (
                        <div className="space-y-2 border-t border-white/10 pt-3">
                            <div className="font-mono text-[10px] font-black text-slate-300 uppercase">
                                AUCTION FLOOR CONTROLS
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() =>
                                        void runAction('pause', () =>
                                            room.status === 'paused' ? resumeAuction() : pauseAuction()
                                        )
                                    }
                                    className="hud-btn-secondary inline-flex items-center justify-center gap-1.5 py-2 text-[10px]"
                                >
                                    {room.status === 'paused' ? (
                                        <Play className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                        <Pause className="h-3.5 w-3.5 text-[#f5c542]" />
                                    )}
                                    {room.status === 'paused' ? 'RESUME' : 'PAUSE'}
                                </button>

                                <button
                                    type="button"
                                    disabled={busyAction !== null || room.status === 'paused'}
                                    onClick={() => void runAction('undo', undoLastSale)}
                                    className="hud-btn-secondary inline-flex items-center justify-center gap-1.5 py-2 text-[10px] text-amber-300"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    UNDO SALE
                                </button>

                                <button
                                    type="button"
                                    disabled={busyAction !== null || !room.cur || room.status === 'paused'}
                                    onClick={() => void runAction('skip', skipPlayer)}
                                    className="hud-btn-secondary inline-flex items-center justify-center gap-1.5 py-2 text-[10px] text-[#00b8ff]"
                                >
                                    <SkipForward className="h-3.5 w-3.5" />
                                    SKIP LOT
                                </button>

                                <button
                                    type="button"
                                    disabled={busyAction !== null || room.status === 'paused'}
                                    onClick={() => void runAction('skip_set', skipSet)}
                                    className="hud-btn-secondary inline-flex items-center justify-center gap-1.5 py-2 text-[10px] text-[#f5c542]"
                                >
                                    <FastForward className="h-3.5 w-3.5" />
                                    SKIP SET
                                </button>
                            </div>
                        </div>
                    )}

                    {/* 5. QUICK KICK FRIENDS RIGHT FROM SETTINGS */}
                    <div className="space-y-2 border-t border-white/10 pt-3">
                        <div className="flex items-center justify-between font-mono text-[10px] font-black uppercase">
                            <span className="inline-flex items-center gap-1.5 text-rose-300">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                KICK FRIENDS FROM ROOM
                            </span>
                            <span className="text-slate-400">
                                {otherMembers.length} FRIEND{otherMembers.length === 1 ? '' : 'S'}
                            </span>
                        </div>

                        {otherMembers.length === 0 ? (
                            <div className="rounded-sm bg-[#040d21]/70 px-3 py-2 font-mono text-[10px] text-slate-400">
                                No other friends in the room right now.
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                {otherMembers.map((m) => (
                                    <div
                                        key={m.uid}
                                        className="flex items-center justify-between gap-2 rounded-sm border border-white/10 bg-[#040d21]/80 px-2.5 py-1.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-2">
                                            {m.team ? (
                                                <TeamShield team={m.team as TeamCode} size="xs" />
                                            ) : null}
                                            <span className="truncate text-xs font-bold text-white">
                                                {m.name}
                                            </span>
                                            <span className="font-mono text-[10px] text-slate-400">
                                                {m.team || 'Spectator'}
                                            </span>
                                        </div>

                                        {confirmKickUid === m.uid ? (
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        audio.click();
                                                        await kickMember(m.uid);
                                                        setConfirmKickUid(null);
                                                    }}
                                                    className="rounded-sm bg-rose-600 px-2 py-1 font-mono text-[10px] font-black text-white uppercase"
                                                >
                                                    CONFIRM
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmKickUid(null)}
                                                    className="hud-btn-secondary px-2 py-1 text-[10px]"
                                                >
                                                    CANCEL
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    audio.click();
                                                    setConfirmKickUid(m.uid);
                                                }}
                                                className="inline-flex items-center gap-1 rounded-sm border border-rose-500/50 bg-rose-950/50 px-2.5 py-1 font-mono text-[10px] font-black text-rose-300 uppercase"
                                            >
                                                <UserMinus className="h-3 w-3" />
                                                KICK OUT
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 6. END AUCTION (2-TAP CONFIRM) */}
                    {room.status !== 'ended' && (
                        <div className="border-t border-white/10 pt-3">
                            {confirmEnd ? (
                                <div className="flex items-center justify-between gap-2 rounded-sm border border-rose-500/60 bg-rose-950/60 p-2.5">
                                    <span className="font-mono text-[10px] font-black text-rose-200 uppercase">
                                        End auction for everyone now?
                                    </span>
                                    <div className="flex gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setConfirmEnd(false);
                                                void runAction('end', endAuction);
                                            }}
                                            className="rounded-sm bg-rose-600 px-3 py-1 font-mono text-[10px] font-black text-white uppercase"
                                        >
                                            YES, END
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmEnd(false)}
                                            className="hud-btn-secondary px-2.5 py-1 text-[10px]"
                                        >
                                            CANCEL
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setConfirmEnd(true);
                                    }}
                                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-sm border border-rose-500/45 bg-rose-950/40 py-2 font-mono text-[11px] font-black text-rose-300 uppercase hover:bg-rose-950/75"
                                >
                                    <XCircle className="h-3.5 w-3.5" />
                                    END AUCTION EARLY
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* PERSONAL USER PREFERENCES (ALL PLAYERS) */}
            <div className="ipl-panel space-y-3 p-3.5">
                <div className="flex items-center gap-2 border-b border-white/10 pb-2 font-mono text-xs font-black tracking-wider text-white uppercase">
                    <Settings className="h-4 w-4 text-[#00b8ff]" />
                    DISPLAY &amp; SESSION PREFERENCES
                </div>

                <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-200">
                        {soundOn ? (
                            <Volume2 className="h-4 w-4 text-[#00b8ff]" />
                        ) : (
                            <VolumeX className="h-4 w-4 text-rose-400" />
                        )}
                        Auction Sound Effects
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            const nextMuted = soundOn;
                            (audio as any).muted = nextMuted;
                            (audio as any).enabled = !nextMuted;
                            toggleSound();
                        }}
                        className={`rounded-sm border px-3 py-1 font-mono text-[10px] font-black uppercase ${soundOn
                                ? 'border-[#00b8ff] bg-[#00b8ff]/20 text-[#00b8ff]'
                                : 'border-white/15 bg-[#040d21] text-slate-400'
                            }`}
                    >
                        {soundOn ? 'ON' : 'MUTED'}
                    </button>
                </div>

                <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black text-slate-400 uppercase">
                        <Palette className="h-3.5 w-3.5 text-[#f5c542]" />
                        BROADCAST THEME
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {THEME_OPTIONS.map((t) => (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    setTheme(t.key);
                                }}
                                className={`rounded-sm border py-1.5 font-mono text-[10px] font-black uppercase transition ${theme === t.key
                                        ? 'border-[#f5c542] bg-[#f5c542]/20 text-[#ffe07d]'
                                        : 'border-white/10 bg-[#061533] text-slate-300 hover:border-white/25'
                                    }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    {myTeam && (
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                void releaseTeam();
                            }}
                            className="hud-btn-secondary flex-1 py-2 text-[11px] text-amber-300"
                        >
                            Step Down From {myTeam}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            void leaveRoom();
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm border border-rose-500/45 bg-rose-950/45 py-2 font-mono text-[11px] font-black text-rose-300 uppercase hover:bg-rose-950/75"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        Leave Room
                    </button>
                </div>
            </div>
        </div>
    );
}