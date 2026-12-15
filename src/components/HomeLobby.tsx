import { useState } from 'react';
import {
    Bot,
    Check,
    Copy,
    Lock,
    LogOut,
    Play,
    Shield,
    Sparkles,
    UserPlus,
    Users,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { getActivePlan, getCapHit, useAuctionStore } from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_COLORS,
    TEAM_NAMES,
    TEAMS,
    type Player,
    type RoomMode,
    type TeamCode,
} from '../types/auction';

export interface HomeScreenProps {
    onOpenOfflineAi?: () => void;
}

// ==================== 1. HOME SCREEN ====================
export function HomeScreen({ onOpenOfflineAi }: HomeScreenProps) {
    const store = useAuctionStore() as any;

    const [localName, setLocalName] = useState<string>(
        () =>
            store.myName ||
            store.playerName ||
            store.name ||
            localStorage.getItem('ipl_player_name') ||
            ''
    );
    const [roomName, setRoomName] = useState('IPL Mega Auction 2027');
    const [mode, setMode] = useState<RoomMode>('ai');
    const [bidSec, setBidSec] = useState(8);
    const [joinCode, setJoinCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    const isLoading = Boolean(busy || store.loading);
    const activeError: string | null = localError || store.error || null;

    const syncFormToStore = (cleanName: string, cleanCode = '') => {
        try {
            localStorage.setItem('ipl_player_name', cleanName);
        } catch {
            // ignore storage errors
        }
        (useAuctionStore as any).setState({
            myName: cleanName,
            playerName: cleanName,
            name: cleanName,
            roomName: roomName.trim() || 'IPL Mega Auction 2027',
            mode,
            ai_enabled: mode === 'ai',
            late_join: true,
            bidSec,
            bid_sec: bidSec,
            joinCode: cleanCode,
            code: cleanCode,
        });
    };

    const handleCreate = async () => {
        const cleanName = localName.trim();
        if (!cleanName) return;
        setLocalError(null);
        setBusy(true);
        try {
            audio.click();
            syncFormToStore(cleanName);
            await store.createRoom();
        } catch (err: any) {
            setLocalError(err?.message || 'Failed to create room');
        } finally {
            setBusy(false);
        }
    };

    const handleJoin = async () => {
        const cleanName = localName.trim();
        const cleanCode = joinCode.trim().toUpperCase();
        if (!cleanName || cleanCode.length < 4) return;
        setLocalError(null);
        setBusy(true);
        try {
            audio.click();
            syncFormToStore(cleanName, cleanCode);
            if (typeof store.joinRoom === 'function' && store.joinRoom.length > 0) {
                await store.joinRoom(cleanCode);
            } else {
                await store.joinRoom();
            }
        } catch (err: any) {
            setLocalError(err?.message || 'Failed to join room');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mx-auto max-w-xl space-y-4 p-3 pb-10">
            <div className="app-card space-y-4 rounded-2xl border border-amber-500/30 p-4">
                <div className="space-y-1">
                    <h1 className="text-xl font-black tracking-tight text-amber-300">
                        IPL Mega Auction 2027
                    </h1>
                    <p className="text-xs text-[var(--text-muted)]">
                        Play with friends online while AI actively controls all remaining
                        franchises—friends can also join mid-auction and take over AI teams.
                    </p>
                </div>

                {activeError && (
                    <div className="rounded-xl border border-red-500/50 bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-200">
                        {activeError}
                    </div>
                )}

                <div>
                    <label className="mb-1 block text-xs font-bold text-amber-200">
                        Your Manager Name
                    </label>
                    <input
                        type="text"
                        value={localName}
                        onChange={(e) => setLocalName(e.target.value)}
                        placeholder="Enter your name (e.g. Afsal)"
                        className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-amber-400"
                    />
                </div>

                <div className="space-y-2">
                    <label className="block text-xs font-bold text-amber-200">
                        Select Auction Mode
                    </label>

                    <button
                        type="button"
                        onClick={() => setMode('ai')}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${mode === 'ai'
                                ? 'border-emerald-400 bg-emerald-950/45 ring-1 ring-emerald-400/50'
                                : 'border-white/10 bg-black/30 hover:border-white/25'
                            }`}
                    >
                        <Bot className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                        <div>
                            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                                Online vs AI Mode (Friends + AI)
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                    RECOMMENDED
                                </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                Play solo or with friends (e.g., 4 friends + 6 active AI
                                teams). Unclaimed teams are controlled by AI and friends can
                                join mid-auction to take them over.
                            </p>
                        </div>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setMode('m1')}
                            className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition ${mode === 'm1'
                                    ? 'border-amber-400 bg-amber-500/15'
                                    : 'border-white/10 bg-black/30 hover:border-white/25'
                                }`}
                        >
                            <Users className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                            <div>
                                <div className="text-xs font-extrabold text-white">
                                    Classic Online
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)]">
                                    Human players only
                                </div>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => setMode('m2')}
                            className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition ${mode === 'm2'
                                    ? 'border-amber-400 bg-amber-500/15'
                                    : 'border-white/10 bg-black/30 hover:border-white/25'
                                }`}
                        >
                            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                            <div>
                                <div className="text-xs font-extrabold text-white">
                                    Retention + RTM
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)]">
                                    Retain &amp; RTM rules
                                </div>
                            </div>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">
                            Room Title
                        </label>
                        <input
                            type="text"
                            value={roomName}
                            onChange={(e) => setRoomName(e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-amber-400"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">
                            Bid Timer
                        </label>
                        <select
                            value={bidSec}
                            onChange={(e) => setBidSec(Number(e.target.value))}
                            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-amber-400"
                        >
                            <option value={5}>5 Seconds (Fast)</option>
                            <option value={8}>8 Seconds (Balanced)</option>
                            <option value={10}>10 Seconds (Standard)</option>
                            <option value={15}>15 Seconds (Relaxed)</option>
                        </select>
                    </div>
                </div>

                <button
                    type="button"
                    disabled={!localName.trim() || isLoading}
                    onClick={handleCreate}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-sm font-black text-slate-950 shadow-lg transition active:scale-95 disabled:opacity-40"
                >
                    <Sparkles className="h-4 w-4" />
                    {isLoading ? 'Creating Room...' : 'Create Auction Room'}
                </button>
            </div>

            {/* Join Existing Room (Lobby or Mid-Auction) */}
            <div className="app-card space-y-2.5 rounded-2xl border border-white/15 p-4">
                <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <UserPlus className="h-4 w-4 text-emerald-400" />
                    Join Friend&apos;s Room (Lobby or Live Mid-Auction)
                </div>
                <div className="flex gap-2">
                    <input
                        type="text"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="ROOM CODE"
                        className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 font-mono text-sm font-black uppercase tracking-widest text-amber-300 outline-none focus:border-emerald-400"
                    />
                    <button
                        type="button"
                        disabled={!localName.trim() || joinCode.trim().length < 4 || isLoading}
                        onClick={handleJoin}
                        className="shrink-0 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 transition active:scale-95 disabled:opacity-40"
                    >
                        Join
                    </button>
                </div>
            </div>

            {/* Offline / Practice Quick Launchers */}
            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        if (onOpenOfflineAi) {
                            onOpenOfflineAi();
                        } else {
                            store.startOfflineAi?.() ?? store.setScreen?.('offline_ai');
                        }
                    }}
                    className="app-soft rounded-xl border border-white/10 p-3 text-left text-xs font-bold text-slate-200 hover:border-amber-400/40"
                >
                    📴 Offline vs AI Mode
                    <div className="mt-0.5 text-[10px] font-normal text-[var(--text-muted)]">
                        100% local without internet
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        store.startPractice?.() ?? store.setScreen?.('practice');
                    }}
                    className="app-soft rounded-xl border border-white/10 p-3 text-left text-xs font-bold text-slate-200 hover:border-amber-400/40"
                >
                    🎯 Solo Practice Room
                    <div className="mt-0.5 text-[10px] font-normal text-[var(--text-muted)]">
                        Test bidding &amp; squad rules
                    </div>
                </button>
            </div>
        </div>
    );
}

// ==================== 2. LOBBY SCREEN ====================
export function LobbyScreen() {
    const store = useAuctionStore() as any;
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const uid = useAuctionStore((s) => s.uid);
    const pickTeam = useAuctionStore((s) => s.pickTeam);
    const startAuction = useAuctionStore((s) => s.startAuction);
    const leaveRoom = useAuctionStore((s) => s.leaveRoom);

    const [copied, setCopied] = useState(false);
    const [busy, setBusy] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);
    const [showRetention, setShowRetention] = useState(false);

    if (!room) return null;

    if (showRetention && room.mode === 'm2') {
        return <RetentionScreen onBackToLobby={() => setShowRetention(false)} />;
    }

    const isLoading = Boolean(busy || store.loading);
    const activeError: string | null = localError || store.error || null;
    const activeMembers = members.filter((m) => !m.removed);
    const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
    const isHost = room.admin === uid;
    const myMember = activeMembers.find((m) => m.uid === uid);
    const claimedTeams = activeMembers
        .map((m) => m.team)
        .filter(Boolean) as TeamCode[];
    const humanCount = claimedTeams.length;
    const aiCount = isAiRoom ? TEAMS.length - humanCount : 0;
    const canStart = humanCount >= 1;

    const handleCopyCode = async () => {
        try {
            await navigator.clipboard.writeText(room.code);
            setCopied(true);
            audio.click();
            setTimeout(() => setCopied(false), 1800);
        } catch {
            // ignore clipboard errors
        }
    };

    return (
        <div className="mx-auto max-w-2xl space-y-4 p-3 pb-10">
            <div className="app-card space-y-3 rounded-2xl border border-amber-500/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-lg font-extrabold text-amber-300">
                                {room.name || 'IPL Auction Room'}
                            </h2>
                            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                                {isAiRoom
                                    ? '🤖 Online + AI Mode'
                                    : room.mode === 'm2'
                                        ? '🛡️ Retention + RTM'
                                        : '👥 Multiplayer'}
                            </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                            Share the room code so friends can join now or mid-auction
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCopyCode}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 font-mono text-sm font-black tracking-widest text-amber-300 active:scale-95"
                        >
                            {room.code}
                            {copied ? (
                                <Check className="h-4 w-4 text-emerald-400" />
                            ) : (
                                <Copy className="h-4 w-4" />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                leaveRoom();
                            }}
                            className="rounded-xl border border-red-500/40 bg-red-950/40 p-2 text-red-300 hover:bg-red-900/50"
                            title="Leave Room"
                        >
                            <LogOut className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {isAiRoom && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/40 px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-300">
                            <Bot className="h-4 w-4" />
                            👤 {humanCount} Online + 🤖 {aiCount} AI Active (All 10 Teams
                            Active)
                        </span>
                        <span className="text-[11px] text-emerald-200/80">
                            Unclaimed teams bid via AI &amp; can be taken over mid-auction
                        </span>
                    </div>
                )}

                {activeError && (
                    <div className="rounded-xl border border-red-500/50 bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-200">
                        {activeError}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {TEAMS.map((team) => {
                        const owner = activeMembers.find((m) => m.team === team);
                        const isMine = owner?.uid === uid;
                        const isAiControlled = isAiRoom && !owner;

                        return (
                            <button
                                key={team}
                                type="button"
                                disabled={Boolean(owner) || isLoading}
                                onClick={async () => {
                                    if (owner) return;
                                    setLocalError(null);
                                    setBusy(true);
                                    try {
                                        audio.click();
                                        await pickTeam(team);
                                    } catch (err: any) {
                                        setLocalError(err?.message || 'Could not pick team');
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                                className={`flex flex-col items-start justify-between rounded-xl border p-2.5 text-left transition ${isMine
                                        ? 'border-amber-400 bg-amber-500/20 ring-2 ring-amber-400/50'
                                        : owner
                                            ? 'cursor-not-allowed border-white/10 bg-black/40 opacity-80'
                                            : isAiControlled
                                                ? 'border-emerald-400/45 bg-emerald-950/25 hover:border-emerald-400'
                                                : 'border-white/15 bg-black/25 hover:border-amber-400/50'
                                    }`}
                            >
                                <div className="flex w-full items-center justify-between gap-1">
                                    <span
                                        className="rounded px-1.5 py-0.5 text-xs font-black text-white"
                                        style={{ backgroundColor: TEAM_COLORS[team] }}
                                    >
                                        {team}
                                    </span>
                                    {isMine ? (
                                        <span className="text-[10px] font-extrabold text-amber-300">
                                            YOU
                                        </span>
                                    ) : isAiControlled ? (
                                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                                            <Bot className="h-2.5 w-2.5" />
                                            AI ACTIVE
                                        </span>
                                    ) : null}
                                </div>

                                <div className="mt-1.5 w-full truncate text-[11px] font-semibold text-[var(--text-muted)]">
                                    {TEAM_NAMES[team]}
                                </div>

                                <div className="mt-1 w-full truncate text-xs font-bold">
                                    {owner ? (
                                        <span className="text-sky-300">👤 {owner.name}</span>
                                    ) : isAiControlled ? (
                                        <span className="text-emerald-400">🤖 AI Controlled</span>
                                    ) : (
                                        <span className="text-slate-400">Tap to pick</span>
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="text-xs text-[var(--text-muted)]">
                        Online in room ({activeMembers.length}):{' '}
                        <span className="font-bold text-white">
                            {activeMembers.map((m) => m.name).join(', ')}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {room.mode === 'm2' && myMember?.team && (
                            <button
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    setShowRetention(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2.5 text-xs font-extrabold text-sky-200 transition active:scale-95"
                            >
                                <Shield className="h-3.5 w-3.5" />
                                Retain Players
                            </button>
                        )}

                        {isHost ? (
                            <button
                                type="button"
                                disabled={!canStart || isLoading}
                                onClick={async () => {
                                    setLocalError(null);
                                    setBusy(true);
                                    try {
                                        audio.click();
                                        await startAuction();
                                    } catch (err: any) {
                                        setLocalError(err?.message || 'Failed to start auction');
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg transition active:scale-95 disabled:opacity-40"
                            >
                                <Play className="h-4 w-4 fill-current" />
                                {myMember?.team
                                    ? `Start Auction (${humanCount} Online${isAiRoom ? ` + ${aiCount} AI` : ''
                                    })`
                                    : 'Pick Your Team First'}
                            </button>
                        ) : (
                            <div className="rounded-xl bg-black/35 px-3 py-2 text-xs font-bold text-amber-300">
                                Waiting for host to start the auction...
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ==================== 3. RETENTION SCREEN ====================
export function RetentionScreen({
    onBackToLobby,
}: {
    onBackToLobby?: () => void;
} = {}) {
    const store = useAuctionStore() as any;
    const room = useAuctionStore((s) => s.room);
    const uid = useAuctionStore((s) => s.uid);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const retention = useAuctionStore((s) => s.retention);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const leaveRoom = useAuctionStore((s) => s.leaveRoom);

    const [query, setQuery] = useState('');
    const [busyPid, setBusyPid] = useState<string | null>(null);

    if (!room) return null;

    const playersList: Player[] = Array.isArray(store.players)
        ? store.players
        : Array.isArray(store.allPlayers)
            ? store.allPlayers
            : [];

    const myTeam = getMyTeam();
    const isHost = room.admin === uid;
    const myRoomTeam = roomTeams.find((rt) => rt.team === myTeam);
    const plan = getActivePlan(room, selectedRetPlan);

    // Combine retained entries from both room_players and room_retention so nothing is ever missed
    const retainedIdSet = new Set<string>();
    const retainedEntries: { pid: string; name: string; cost: number }[] = [];

    for (const rp of roomPlayers) {
        if (rp.team === myTeam && (rp.is_retained || rp.status === 'retained')) {
            const key = String(rp.pid ?? rp.player_id);
            if (key && !retainedIdSet.has(key)) {
                retainedIdSet.add(key);
                retainedEntries.push({
                    pid: key,
                    name: playersMap[key]?.name || `Player #${key}`,
                    cost: Number(rp.price ?? rp.sold_price ?? 0),
                });
            }
        }
    }
    for (const ret of retention) {
        if (ret.team === myTeam) {
            const key = String(ret.pid);
            if (key && !retainedIdSet.has(key)) {
                retainedIdSet.add(key);
                retainedEntries.push({
                    pid: key,
                    name: playersMap[key]?.name || `Player #${key}`,
                    cost: Number((ret as any).cost ?? (ret as any).price ?? 0),
                });
            }
        }
    }

    // 0 retained = 6 RTM cards; 3 retained = 3 RTM cards; 6 retained = 0 RTM cards
    const rtmRemaining = Math.max(0, 6 - retainedEntries.length);
    const nextSlabCost = getCapHit(
        plan,
        retainedEntries.length,
        null
    );

    const teamPool = playersList.filter((p: Player) => {
        const prev = p.prev_team || p.team26 || p.cur_team;
        const matchesTeam = !prev || prev === myTeam;
        const matchesSearch =
            !query.trim() ||
            p.name.toLowerCase().includes(query.trim().toLowerCase());
        return matchesTeam && matchesSearch;
    });

    return (
        <div className="mx-auto max-w-2xl space-y-4 p-3 pb-10">
            <div className="app-card space-y-3 rounded-2xl border border-sky-500/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-lg font-extrabold text-sky-300">
                            Retention &amp; RTM Phase — {myTeam ?? 'Spectator'}
                        </h2>
                        <p className="text-xs text-[var(--text-muted)]">
                            Retained: <b className="text-white">{retainedEntries.length}/6</b> •
                            Purse:{' '}
                            <b className="text-emerald-400">
                                {formatCr(Number(myRoomTeam?.purse ?? 120))}
                            </b>{' '}
                            • RTM Cards Available:{' '}
                            <b className="text-amber-400">{rtmRemaining}</b>
                        </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {onBackToLobby && (
                            <button
                                type="button"
                                onClick={onBackToLobby}
                                className="rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-amber-400/50"
                            >
                                ← Teams
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => leaveRoom()}
                            className="rounded-xl border border-red-500/40 bg-red-950/40 p-2 text-red-300"
                            title="Leave Room"
                        >
                            <LogOut className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Retained Players & RTM Summary Strip */}
                <div className="rounded-xl border border-sky-400/25 bg-sky-950/25 p-2.5 text-xs">
                    <div className="mb-1.5 flex items-center justify-between font-bold text-sky-200">
                        <span>Your Retained Squad ({retainedEntries.length}/6)</span>
                        <span className="text-amber-300">
                            {rtmRemaining} RTM {rtmRemaining === 1 ? 'Card' : 'Cards'} Ready
                        </span>
                    </div>
                    {retainedEntries.length === 0 ? (
                        <div className="text-[11px] text-[var(--text-muted)]">
                            No players retained yet — all <b>6 RTM cards</b> and{' '}
                            <b>₹120 Cr</b> purse are available for the live auction.
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-1.5">
                            {retainedEntries.map((item) => (
                                <span
                                    key={item.pid}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200"
                                >
                                    ✓ {item.name} ({formatCr(item.cost)})
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search player to retain..."
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                />

                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                    {teamPool.slice(0, 60).map((p: Player) => {
                        const pidStr = String(p.id);
                        const isRetained = retainedIdSet.has(pidStr);
                        const slabCost = isRetained
                            ? retainedEntries.find((e) => e.pid === pidStr)?.cost ?? 0
                            : getCapHit(plan, retainedEntries.length, p);

                        return (
                            <div
                                key={pidStr}
                                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${isRetained
                                        ? 'border-emerald-400/50 bg-emerald-950/35'
                                        : 'border-white/10 bg-black/30'
                                    }`}
                            >
                                <div>
                                    <div className="flex items-center gap-1.5 font-bold text-white">
                                        {p.name}
                                        {p.uncapped && (
                                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                                                UNCAPPED
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-[11px] text-[var(--text-muted)]">
                                        {p.role} • {p.country} •{' '}
                                        {isRetained
                                            ? `Retained at ${formatCr(slabCost)}`
                                            : `Retention Slab: ${formatCr(slabCost || nextSlabCost)}`}
                                    </div>
                                </div>
                                {myTeam && !myRoomTeam?.ret_done && (
                                    <button
                                        type="button"
                                        disabled={busyPid === pidStr}
                                        onClick={async () => {
                                            setBusyPid(pidStr);
                                            try {
                                                audio.click();
                                                await store.toggleRetention?.(p.id);
                                            } finally {
                                                setBusyPid(null);
                                            }
                                        }}
                                        className={`rounded-lg px-3 py-1.5 font-extrabold transition disabled:opacity-50 ${isRetained
                                                ? 'bg-emerald-500 text-slate-950'
                                                : 'border border-sky-400/50 text-sky-300 hover:bg-sky-500/20'
                                            }`}
                                    >
                                        {busyPid === pidStr
                                            ? '...'
                                            : isRetained
                                                ? 'Retained ✓'
                                                : 'Retain'}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    {myTeam && !myRoomTeam?.ret_done && (
                        <button
                            type="button"
                            onClick={() => store.lockRetention?.()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2 text-xs font-extrabold text-sky-200"
                        >
                            <Lock className="h-3.5 w-3.5" />
                            Lock My Retentions ({retainedEntries.length} Retained · {rtmRemaining}{' '}
                            RTM)
                        </button>
                    )}

                    {isHost && (
                        <button
                            type="button"
                            onClick={() =>
                                store.startAuctionPhase?.() ?? store.startAuction?.()
                            }
                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-xs font-black text-slate-950"
                        >
                            <Play className="h-4 w-4 fill-current" />
                            Start Live Auction
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export function HomeLobby({ onOpenOfflineAi }: HomeScreenProps = {}) {
    const room = useAuctionStore((s) => s.room);
    if (!room) return <HomeScreen onOpenOfflineAi={onOpenOfflineAi} />;
    if (room.phase === 'retention') return <RetentionScreen />;
    return <LobbyScreen />;
}

export default HomeLobby;