import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Activity,
    ArrowRight,
    Bot,
    Check,
    Clock,
    Copy,
    Cpu,
    Crown,
    Flame,
    Gavel,
    Globe,
    Link2,
    Lock,
    LogOut,
    Play,
    Radio,
    RefreshCw,
    Search,
    Share2,
    Shield,
    Sliders,
    Trophy,
    UserPlus,
    Users,
    WifiOff,
    X,
    Zap,
} from 'lucide-react';
import { audio } from '../lib/audio';
import {
    clearCarryoverSnapshot,
    decodeCarryoverCode,
    loadCarryoverSnapshot,
} from '../lib/postAuctionEngine';
import {
    buildInviteLink,
    buildWhatsAppShareUrl,
    clearJoinCodeFromUrl,
    POOL_PRESETS,
    readJoinCodeFromUrl,
    type PoolPreset,
} from '../lib/squadAdvisor';
import {
    getActivePlan,
    getCapHit,
    getRoomPurseCap,
    isCarryoverMiniAuction,
    useAuctionStore,
} from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_COLORS,
    TEAM_NAMES,
    TEAMS,
    type Player,
    type RetentionPlanKey,
    type RoomMode,
    type TeamCode,
} from '../types/auction';

export interface HomeScreenProps {
    onOpenOfflineAi?: () => void;
}

const TIMER_OPTIONS = [
    { sec: 5, label: '5S', tag: 'BLITZ' },
    { sec: 8, label: '8S', tag: 'BROADCAST' },
    { sec: 10, label: '10S', tag: 'STANDARD' },
    { sec: 15, label: '15S', tag: 'TACTICAL' },
] as const;

type RoleFilter = 'ALL' | 'BAT' | 'WK' | 'AR' | 'BOWL';
type PublicFilter = 'ALL' | 'LOBBY' | 'LIVE' | 'RTM' | 'AI';

function matchesRoleFilter(roleRaw: string | undefined, filter: RoleFilter): boolean {
    if (filter === 'ALL') return true;
    const r = (roleRaw || '').toUpperCase();
    if (filter === 'WK') return r.includes('WK');
    if (filter === 'AR') return r === 'AR' || r.includes('ALL');
    if (filter === 'BOWL') return r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN');
    return r === 'BAT' || (r.includes('BAT') && !r.includes('WK'));
}

function formatTimeAgo(iso?: string): string {
    if (!iso) return 'JUST NOW';
    const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
    if (diffSec < 60) return 'JUST NOW';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}M AGO`;
    return `${Math.floor(mins / 60)}H AGO`;
}

// ==================== 1. BROADCAST COMMAND HOME ====================
export function HomeScreen({ onOpenOfflineAi }: HomeScreenProps) {
    const store = useAuctionStore() as any;
    const savedRoomCode = useAuctionStore((s) => s.savedRoomCode);
    const dismissSavedRoom = useAuctionStore((s) => s.dismissSavedRoom);
    const allPlayersCount = useAuctionStore((s) => s.players.length);
    const publicRooms = useAuctionStore((s) => s.publicRooms);
    const publicRoomsLoading = useAuctionStore((s) => s.publicRoomsLoading);
    const fetchPublicRooms = useAuctionStore((s) => s.fetchPublicRooms);

    const [localName, setLocalName] = useState<string>(
        () =>
            store.myName ||
            store.playerName ||
            store.name ||
            localStorage.getItem('ipl_player_name') ||
            ''
    );
    const [roomName, setRoomName] = useState('TATA IPL MEGA AUCTION 2027');
    const [mode, setMode] = useState<RoomMode>('ai');
    const [poolPreset, setPoolPreset] = useState<PoolPreset>('mega');
    const [retPlan, setRetPlan] = useState<RetentionPlanKey>('18_14_11');
    const [m2AiEnabled, setM2AiEnabled] = useState(true);
    const [bidSec, setBidSec] = useState(8);
    const [isPublicRoom, setIsPublicRoom] = useState(true);
    const [publicFilter, setPublicFilter] = useState<PublicFilter>('ALL');
    const [publicSearch, setPublicSearch] = useState('');
    const [inviteCode, setInviteCode] = useState<string>(() => readJoinCodeFromUrl());
    const [joinCode, setJoinCode] = useState<string>(() => readJoinCodeFromUrl());
    const [savedCarryover, setSavedCarryover] = useState(() => loadCarryoverSnapshot());
    const [carryInput, setCarryInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    const nameInputRef = useRef<HTMLInputElement | null>(null);
    const hostSectionRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        void fetchPublicRooms();
        const iv = setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                void fetchPublicRooms();
            }
        }, 15000);
        return () => clearInterval(iv);
    }, [fetchPublicRooms]);

    const isLoading = Boolean(busy || store.loading);
    const activeError: string | null = localError || store.error || null;
    const effectiveAiEnabled = mode === 'ai' || (mode === 'm2' && m2AiEnabled);

    const totalOnlineManagers = useMemo(
        () => publicRooms.reduce((sum, r) => sum + Number(r.humanCount || 0), 0),
        [publicRooms]
    );

    const filteredPublicRooms = useMemo(() => {
        const q = publicSearch.trim().toLowerCase();
        return [...publicRooms]
            .filter((pr) => {
                if (publicFilter === 'LOBBY' && pr.status !== 'lobby') return false;
                if (publicFilter === 'LIVE' && pr.status === 'lobby') return false;
                if (publicFilter === 'RTM' && pr.mode !== 'm2') return false;
                if (publicFilter === 'AI' && !pr.ai_enabled) return false;
                if (!q) return true;
                const hostStr = String((pr as any).hostName || '').toLowerCase();
                return (
                    pr.name.toLowerCase().includes(q) ||
                    pr.code.toLowerCase().includes(q) ||
                    hostStr.includes(q)
                );
            })
            .sort((a, b) => {
                // Prioritize lobby rooms waiting to start, then highest active player count
                const aLobby = a.status === 'lobby' ? 1 : 0;
                const bLobby = b.status === 'lobby' ? 1 : 0;
                if (aLobby !== bLobby) return bLobby - aLobby;
                return b.humanCount - a.humanCount;
            });
    }, [publicRooms, publicFilter, publicSearch]);

    const bestQuickJoinRoom = filteredPublicRooms[0] ?? publicRooms[0] ?? null;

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
            roomName: roomName.trim() || 'TATA IPL MEGA AUCTION 2027',
            mode,
            poolPreset,
            selectedRetPlan: retPlan,
            ai_enabled: effectiveAiEnabled,
            late_join: true,
            bidSec,
            bid_sec: bidSec,
            joinCode: cleanCode,
            code: cleanCode,
        });
    };

    const requireNameOrFocus = (message: string): string | null => {
        const cleanName = localName.trim();
        if (!cleanName) {
            setLocalError(message);
            nameInputRef.current?.focus();
            return null;
        }
        return cleanName;
    };

    const handleCreate = async () => {
        const cleanName = requireNameOrFocus(
            'Enter your Franchise Manager name to open an auction room.'
        );
        if (!cleanName) return;
        setLocalError(null);
        setBusy(true);
        try {
            audio.click();
            syncFormToStore(cleanName);
            await store.createRoom({
                roomName: roomName.trim() || 'TATA IPL MEGA AUCTION 2027',
                mode,
                bidSec,
                poolPreset,
                aiEnabled: effectiveAiEnabled,
                isPublic: isPublicRoom,
            });
        } catch (err: any) {
            setLocalError(err?.message || 'Failed to initialize auction room');
        } finally {
            setBusy(false);
        }
    };

    const handleJoin = async (explicitCode?: string) => {
        const cleanName = requireNameOrFocus(
            'Enter your Franchise Manager name before joining a room.'
        );
        if (!cleanName) return;
        const cleanCode = (explicitCode || joinCode).trim().toUpperCase();
        if (cleanCode.length < 4) {
            setLocalError('Enter a valid 4–6 character room code.');
            return;
        }
        setLocalError(null);
        setBusy(true);
        try {
            audio.click();
            syncFormToStore(cleanName, cleanCode);
            await store.joinRoom(cleanCode);
            clearJoinCodeFromUrl();
            setInviteCode('');
        } catch (err: any) {
            setLocalError(err?.message || 'Failed to join auction room');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 pb-14">
            {/* TOP BROADCAST MASTHEAD */}
            <header className="hud-panel-gold hud-chamfer hud-scanline overflow-hidden p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-sm bg-rose-600/20 px-2 py-0.5 text-[10px] font-black tracking-widest text-rose-400 uppercase ring-1 ring-rose-500/40">
                                <span className="live-dot h-1.5 w-1.5 rounded-full bg-rose-500" />
                                BROADCAST ENGINE v3.0
                            </span>
                            <span className="rounded-sm bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-cyan-300 ring-1 ring-cyan-400/30">
                                REAL-TIME MULTIPLAYER + AI
                            </span>
                        </div>
                        <h1 className="font-broadcast text-4xl leading-none font-bold tracking-wide text-white sm:text-5xl">
                            IPL MEGA AUCTION <span className="text-amber-400">2027</span>
                        </h1>
                        <p className="max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">
                            Join an open public auction table in 1 tap or host your own 10-franchise
                            war-room with Retention + RTM, Proxy Auto-Bid, Live Trades, and 2028
                            Mini-Auction Carryover.
                        </p>
                    </div>

                    {/* TELEMETRY SUMMARY BLOCKS */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="hud-tile px-3 py-2">
                            <div className="text-[9px] font-bold tracking-widest text-[var(--text-muted)] uppercase">
                                OPEN TABLES
                            </div>
                            <div className="font-broadcast tabular-nums text-2xl leading-tight font-bold text-emerald-400">
                                {publicRooms.length}
                            </div>
                        </div>
                        <div className="hud-tile px-3 py-2">
                            <div className="text-[9px] font-bold tracking-widest text-[var(--text-muted)] uppercase">
                                PLAYER POOL
                            </div>
                            <div className="font-broadcast tabular-nums text-2xl leading-tight font-bold text-amber-300">
                                {allPlayersCount || 250}+
                            </div>
                        </div>
                        <div className="hud-tile px-3 py-2">
                            <div className="text-[9px] font-bold tracking-widest text-[var(--text-muted)] uppercase">
                                SALARY CAP
                            </div>
                            <div className="font-broadcast tabular-nums text-2xl leading-tight font-bold text-cyan-300">
                                ₹120 CR
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            {activeError && (
                <div className="flex items-center justify-between gap-2 rounded-sm border border-rose-500/60 bg-rose-950/75 px-4 py-2.5 text-xs font-bold text-rose-200">
                    <span>{activeError}</span>
                    <button
                        type="button"
                        onClick={() => setLocalError(null)}
                        className="text-rose-300 hover:text-white"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            )}

            {inviteCode && (
                <div className="hud-panel-gold hud-chamfer flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                            <Link2 className="h-3.5 w-3.5" />
                            ROOM INVITE LINK DETECTED
                        </div>
                        <div className="mt-0.5 text-xs text-slate-200">
                            Ready to enter room{' '}
                            <span className="font-mono font-black tracking-widest text-white">
                                {inviteCode}
                            </span>
                            {!localName.trim()
                                ? ' — enter your manager name below and click Join.'
                                : '.'}
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleJoin(inviteCode)}
                            className="paddle-btn px-4 py-2 text-xs"
                        >
                            JOIN {inviteCode} NOW
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                clearJoinCodeFromUrl();
                                setInviteCode('');
                            }}
                            className="hud-btn-secondary p-2 text-slate-300"
                            title="Dismiss invite"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            )}

            {/* PREVIOUS SESSION REJOIN (TOP PRIORITY IF PRESENT) */}
            {savedRoomCode && (
                <div className="hud-panel-gold hud-chamfer flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <div>
                        <div className="flex items-center gap-1.5 text-[10px] font-black tracking-widest text-amber-300 uppercase">
                            <Radio className="h-3.5 w-3.5" />
                            ACTIVE SESSION DETECTED
                        </div>
                        <div className="mt-0.5 text-xs text-slate-300">
                            Resume Room{' '}
                            <span className="font-mono font-black tracking-widest text-white">
                                {savedRoomCode}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleJoin(savedRoomCode)}
                            className="rounded-sm bg-amber-400 px-3.5 py-2 text-[11px] font-black tracking-wider text-slate-950 uppercase transition active:scale-95 disabled:opacity-40"
                        >
                            REJOIN NOW
                        </button>
                        <button
                            type="button"
                            onClick={dismissSavedRoom}
                            className="rounded-sm border border-white/15 bg-black/50 p-2 text-slate-400 hover:text-white"
                            title="Dismiss saved room"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            )}

            {/* ==================== PUBLIC ARENA FINDER (FULL-WIDTH TOP HUB) ==================== */}
            <section className="hud-panel hud-chamfer space-y-3.5 p-4 sm:p-5">
                {/* TOP BAR: TITLE + ONLINE TELEMETRY + QUICK JOIN */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <Globe className="h-4 w-4 text-cyan-400" />
                            <h2 className="text-xs font-black tracking-widest text-white uppercase">
                                Live Public Arena Finder
                            </h2>
                            <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-black text-emerald-300 ring-1 ring-emerald-400/35">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                {publicRooms.length} ROOM{publicRooms.length === 1 ? '' : 'S'} ·{' '}
                                {totalOnlineManagers} ONLINE
                            </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                            Pick any open room below or tap Quick Join to claim a franchise seat
                            instantly.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {bestQuickJoinRoom ? (
                            <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => void handleJoin(bestQuickJoinRoom.code)}
                                className="paddle-btn inline-flex items-center gap-1.5 px-4 py-2 text-[11px]"
                            >
                                <Zap className="h-3.5 w-3.5" />
                                QUICK JOIN ({bestQuickJoinRoom.code})
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    setIsPublicRoom(true);
                                    hostSectionRef.current?.scrollIntoView({
                                        behavior: 'smooth',
                                        block: 'start',
                                    });
                                }}
                                className="paddle-btn inline-flex items-center gap-1.5 px-4 py-2 text-[11px]"
                            >
                                <Gavel className="h-3.5 w-3.5" />
                                HOST FIRST PUBLIC ROOM
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={publicRoomsLoading}
                            onClick={() => {
                                audio.click();
                                void fetchPublicRooms();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-[10px] font-black text-cyan-300 uppercase transition hover:border-cyan-400 disabled:opacity-40"
                            title="Refresh public rooms"
                        >
                            <RefreshCw
                                className={`h-3.5 w-3.5 ${publicRoomsLoading ? 'animate-spin' : ''}`}
                            />
                            REFRESH
                        </button>
                    </div>
                </div>

                {/* QUICK MANAGER NAME + SEARCH + FILTER PILLS */}
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                    <div className="md:col-span-4">
                        <input
                            ref={nameInputRef}
                            type="text"
                            value={localName}
                            onChange={(e) => {
                                setLocalName(e.target.value);
                                if (localError) setLocalError(null);
                            }}
                            placeholder="Your Manager Name (e.g. Afsal)"
                            className={`w-full rounded-sm border bg-black/60 px-3 py-2 text-xs font-bold text-white outline-none transition ${!localName.trim()
                                    ? 'border-amber-400/70 focus:border-amber-300'
                                    : 'border-white/15 focus:border-amber-400'
                                }`}
                        />
                    </div>

                    <div className="relative md:col-span-4">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={publicSearch}
                            onChange={(e) => setPublicSearch(e.target.value)}
                            placeholder="Search room name, host, or code..."
                            className="w-full rounded-sm border border-white/15 bg-black/60 py-2 pr-3 pl-9 text-xs font-semibold text-white outline-none transition focus:border-cyan-400"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-1 font-mono text-[10px] font-black md:col-span-4 md:justify-end">
                        {(
                            [
                                { key: 'ALL', label: 'ALL' },
                                { key: 'LOBBY', label: 'LOBBY' },
                                { key: 'LIVE', label: 'LIVE' },
                                { key: 'RTM', label: 'RTM' },
                                { key: 'AI', label: 'AI' },
                            ] as const
                        ).map((f) => (
                            <button
                                key={f.key}
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    setPublicFilter(f.key);
                                }}
                                className={`rounded-sm border px-2.5 py-1.5 transition ${publicFilter === f.key
                                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                        : 'border-white/10 bg-black/45 text-slate-400 hover:border-white/25 hover:text-white'
                                    }`}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* PUBLIC ROOMS GRID */}
                {filteredPublicRooms.length === 0 ? (
                    <div className="rounded-sm border border-dashed border-white/15 bg-black/35 px-4 py-5 text-center">
                        <p className="text-xs font-bold text-slate-300">
                            {publicRoomsLoading
                                ? 'Scanning global servers for open auction rooms...'
                                : publicRooms.length === 0
                                    ? 'No public rooms active right now — open a Public Lobby below so players can join you!'
                                    : 'No rooms match that filter. Tap ALL or clear your search.'}
                        </p>
                    </div>
                ) : (
                    <div className="grid max-h-72 grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
                        {filteredPublicRooms.map((pr) => {
                            const openSeats = Math.max(0, 10 - pr.claimedTeams);
                            const fillPct = Math.min(100, Math.round((pr.claimedTeams / 10) * 100));
                            const openTeamsList = Array.isArray((pr as any).openTeams)
                                ? ((pr as any).openTeams as TeamCode[])
                                : [];
                            const hostName = String((pr as any).hostName || '').trim();
                            const modeTag =
                                pr.mode === 'm2'
                                    ? 'RETENTION + RTM'
                                    : pr.ai_enabled
                                        ? 'HYBRID + AI'
                                        : 'OPEN POOL';

                            return (
                                <div
                                    key={pr.code}
                                    className="hud-tile flex flex-col justify-between gap-2.5 p-3 transition hover:border-cyan-400/50"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-[8px] font-black uppercase ${pr.status === 'lobby'
                                                            ? 'bg-emerald-500/20 text-emerald-300'
                                                            : 'bg-rose-500/20 text-rose-300'
                                                        }`}
                                                >
                                                    <span
                                                        className={`h-1.5 w-1.5 rounded-full ${pr.status === 'lobby'
                                                                ? 'bg-emerald-400'
                                                                : 'live-dot bg-rose-500'
                                                            }`}
                                                    />
                                                    {pr.status === 'lobby' ? 'LOBBY' : 'LIVE'}
                                                </span>
                                                <span className="rounded-sm bg-white/10 px-1.5 py-0.5 font-mono text-[8px] font-bold text-amber-300">
                                                    {modeTag}
                                                </span>
                                                <span className="font-mono text-[9px] text-slate-400">
                                                    {pr.bid_sec}S
                                                </span>
                                            </div>
                                            <div className="mt-1 truncate text-sm font-extrabold text-white">
                                                {pr.name}
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[9px] text-[var(--text-muted)]">
                                                <span className="font-black tracking-wider text-amber-300">
                                                    #{pr.code}
                                                </span>
                                                {hostName && <span>HOST: {hostName}</span>}
                                                <span>{formatTimeAgo(pr.created_at)}</span>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            disabled={isLoading}
                                            onClick={() => void handleJoin(pr.code)}
                                            className="shrink-0 rounded-sm bg-cyan-400 px-3 py-2 font-mono text-[10px] font-black tracking-wider text-slate-950 uppercase transition hover:brightness-110 active:scale-95 disabled:opacity-40"
                                        >
                                            {pr.status !== 'lobby' && pr.ai_enabled
                                                ? 'CLAIM AI'
                                                : 'JOIN'}
                                        </button>
                                    </div>

                                    {/* SEAT CAPACITY BAR + OPEN FRANCHISE CHIPS */}
                                    <div className="space-y-1.5 border-t border-white/10 pt-2">
                                        <div className="flex items-center justify-between font-mono text-[9px]">
                                            <span className="text-slate-300">
                                                {pr.humanCount} MANAGER
                                                {pr.humanCount === 1 ? '' : 'S'} ·{' '}
                                                <span className="font-black text-emerald-400">
                                                    {openSeats} SEAT{openSeats === 1 ? '' : 'S'} OPEN
                                                </span>
                                            </span>
                                            <span className="text-slate-400">
                                                {pr.claimedTeams}/10 TEAMS
                                            </span>
                                        </div>
                                        <div className="h-1.5 w-full overflow-hidden rounded-sm bg-black/60">
                                            <div
                                                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                                                style={{ width: `${Math.max(10, fillPct)}%` }}
                                            />
                                        </div>

                                        {openTeamsList.length > 0 && (
                                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                                <span className="font-mono text-[8px] font-bold text-slate-400 uppercase">
                                                    OPEN:
                                                </span>
                                                {openTeamsList.slice(0, 5).map((teamCode) => (
                                                    <span
                                                        key={teamCode}
                                                        className="rounded-sm px-1.5 py-0.5 font-mono text-[8px] font-black text-white"
                                                        style={{
                                                            backgroundColor:
                                                                TEAM_COLORS[teamCode] || '#334155',
                                                        }}
                                                    >
                                                        {teamCode}
                                                    </span>
                                                ))}
                                                {openTeamsList.length > 5 && (
                                                    <span className="font-mono text-[8px] font-bold text-cyan-300">
                                                        +{openTeamsList.length - 5} MORE
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* TWO-COLUMN WAR-ROOM WORKSPACE */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* LEFT COLUMN: CREATE AUCTION HALL (7 COLS) */}
                <section
                    ref={hostSectionRef}
                    className="hud-panel hud-chamfer space-y-4 p-4 sm:p-5 lg:col-span-7"
                >
                    <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <div className="flex items-center gap-2">
                            <Gavel className="h-4 w-4 text-amber-400" />
                            <h2 className="text-xs font-black tracking-widest text-white uppercase">
                                Host New Auction Floor
                            </h2>
                        </div>
                        <span className="font-mono text-[10px] font-bold text-cyan-300">
                            10 FRANCHISE TABLES
                        </span>
                    </div>

                    {/* MANAGER CREDENTIAL INPUT */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
                                Franchise Owner / Manager Name
                            </label>
                            <input
                                type="text"
                                value={localName}
                                onChange={(e) => setLocalName(e.target.value)}
                                placeholder="e.g. Afsal"
                                className="w-full rounded-sm border border-white/15 bg-black/55 px-3 py-2.5 text-sm font-bold text-white outline-none transition focus:border-amber-400"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[10px] font-extrabold tracking-widest text-[var(--text-muted)] uppercase">
                                Broadcast Room Title
                            </label>
                            <input
                                type="text"
                                value={roomName}
                                onChange={(e) => setRoomName(e.target.value)}
                                className="w-full rounded-sm border border-white/15 bg-black/55 px-3 py-2.5 text-sm font-bold text-white outline-none transition focus:border-cyan-400"
                            />
                        </div>
                    </div>

                    {/* AUCTION FORMAT MATRIX */}
                    <div className="space-y-2">
                        <label className="block text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
                            Auction Format Protocol
                        </label>

                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setMode('ai');
                            }}
                            className={`flex w-full items-start gap-3 rounded-sm border p-3 text-left transition ${mode === 'ai'
                                ? 'border-cyan-400 bg-cyan-950/35 ring-1 ring-cyan-400/40'
                                : 'border-white/10 bg-black/35 hover:border-white/25'
                                }`}
                        >
                            <div
                                className={`mt-0.5 rounded-sm p-2 ${mode === 'ai'
                                    ? 'bg-cyan-500/20 text-cyan-300'
                                    : 'bg-white/5 text-slate-400'
                                    }`}
                            >
                                <Cpu className="h-4 w-4" />
                            </div>
                            <div className="flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="text-xs font-black tracking-wide text-white uppercase">
                                        Hybrid Online + Autonomous AI
                                    </span>
                                    <span className="rounded-sm bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-emerald-300">
                                        RECOMMENDED
                                    </span>
                                </div>
                                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                                    Play solo or with friends online while self-analyzing AI
                                    franchises manage every unclaimed seat. Late-joining friends can
                                    take over any AI table mid-auction.
                                </p>
                            </div>
                        </button>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    setMode('m2');
                                }}
                                className={`flex items-start gap-2.5 rounded-sm border p-3 text-left transition ${mode === 'm2'
                                    ? 'border-amber-400 bg-amber-950/30 ring-1 ring-amber-400/40'
                                    : 'border-white/10 bg-black/35 hover:border-white/25'
                                    }`}
                            >
                                <Shield
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${mode === 'm2' ? 'text-amber-400' : 'text-slate-400'
                                        }`}
                                />
                                <div>
                                    <div className="text-xs font-black tracking-wide text-white uppercase">
                                        Mega Retention + RTM
                                    </div>
                                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                                        Retain 0–6 players on official slabs &amp; unlock up to 6
                                        RTM cards.
                                    </div>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    setMode('m1');
                                }}
                                className={`flex items-start gap-2.5 rounded-sm border p-3 text-left transition ${mode === 'm1'
                                    ? 'border-amber-400 bg-amber-950/30 ring-1 ring-amber-400/40'
                                    : 'border-white/10 bg-black/35 hover:border-white/25'
                                    }`}
                            >
                                <Users
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${mode === 'm1' ? 'text-amber-400' : 'text-slate-400'
                                        }`}
                                />
                                <div>
                                    <div className="text-xs font-black tracking-wide text-white uppercase">
                                        Classic Open Pool
                                    </div>
                                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                                        All human managers, full ₹120 Cr purse, zero retentions.
                                    </div>
                                </div>
                            </button>
                        </div>

                        {mode === 'm2' && (
                            <div className="rounded-sm border border-amber-400/35 bg-amber-950/20 p-3">
                                <div className="mb-2 flex items-center justify-between text-[10px] font-black tracking-widest text-amber-300 uppercase">
                                    <span>Retention Cap Slab Table</span>
                                    <span className="font-mono text-slate-300">MAX 6 SLOTS</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {(
                                        [
                                            {
                                                key: '18_14_11' as RetentionPlanKey,
                                                title: '18 · 14 · 11 CR',
                                                sub: 'Slots 4–6: 18 · 14 · 8 Cr',
                                            },
                                            {
                                                key: '18_14_8' as RetentionPlanKey,
                                                title: '18 · 14 · 8 CR',
                                                sub: 'Slots 4–6: 18 · 14 · 8 Cr',
                                            },
                                        ] as const
                                    ).map((opt) => (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => {
                                                audio.click();
                                                setRetPlan(opt.key);
                                            }}
                                            className={`rounded-sm border px-3 py-2 text-left transition ${retPlan === opt.key
                                                ? 'border-amber-400 bg-amber-500/20 text-white'
                                                : 'border-white/10 bg-black/40 text-slate-300 hover:border-white/25'
                                                }`}
                                        >
                                            <div className="font-mono text-xs font-black">
                                                {opt.title}
                                            </div>
                                            <div className="text-[10px] text-[var(--text-muted)]">
                                                {opt.sub}
                                            </div>
                                        </button>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setM2AiEnabled((v) => !v);
                                    }}
                                    className={`mt-2.5 flex w-full items-center justify-between rounded-sm border px-3 py-2 text-left transition ${m2AiEnabled
                                        ? 'border-cyan-400 bg-cyan-950/35 text-cyan-200'
                                        : 'border-white/10 bg-black/40 text-slate-400'
                                        }`}
                                >
                                    <span className="flex items-center gap-2 font-mono text-[11px] font-black uppercase">
                                        <Bot className="h-3.5 w-3.5" />
                                        AI Franchises (Auto-Retention + Smart RTM)
                                    </span>
                                    <span className="rounded-sm bg-black/50 px-2 py-0.5 font-mono text-[10px] font-black">
                                        {m2AiEnabled ? 'ON' : 'OFF'}
                                    </span>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* QUICK-FORMAT POOL PRESETS (MEGA / MINI / BLITZ) */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
                                <Flame className="h-3.5 w-3.5 text-amber-400" />
                                Pool Size &amp; Match Length
                            </label>
                            <span className="font-mono text-[10px] text-slate-400">
                                ROLE-BALANCED STAR SELECTION
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            {POOL_PRESETS.map((preset) => (
                                <button
                                    key={preset.key}
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setPoolPreset(preset.key);
                                    }}
                                    className={`rounded-sm border p-2.5 text-left transition ${poolPreset === preset.key
                                        ? 'border-[#f5c542] bg-[#f5c542]/15 text-white ring-1 ring-[#f5c542]/45'
                                        : 'border-white/10 bg-black/40 text-slate-300 hover:border-white/25'
                                        }`}
                                >
                                    <div className="flex items-center justify-between font-mono text-xs font-black">
                                        <span>{preset.label}</span>
                                        <span className="text-[9px] text-[#00b8ff]">
                                            {preset.duration}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10px] font-bold text-[#f5c542]">
                                        {preset.countLabel}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* SEGMENTED HAMMER COUNTDOWN SELECTOR */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-[var(--text-muted)] uppercase">
                                <Clock className="h-3.5 w-3.5 text-cyan-400" />
                                Bid Reset Countdown
                            </label>
                            <span className="font-mono text-[10px] text-slate-400">
                                RESETS ON EVERY PADDLE RAISE
                            </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                            {TIMER_OPTIONS.map((t) => (
                                <button
                                    key={t.sec}
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setBidSec(t.sec);
                                    }}
                                    className={`rounded-sm border py-2 text-center transition ${bidSec === t.sec
                                        ? 'border-cyan-400 bg-cyan-500/20 text-white'
                                        : 'border-white/10 bg-black/40 text-slate-400 hover:border-white/25'
                                        }`}
                                >
                                    <div className="font-mono text-xs font-black">{t.label}</div>
                                    <div className="text-[9px] font-bold tracking-wider opacity-80">
                                        {t.tag}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* PUBLIC LOBBY VS PRIVATE CODE TOGGLE */}
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setIsPublicRoom(true);
                            }}
                            className={`flex items-center justify-center gap-1.5 rounded-sm border py-2 font-mono text-[10px] font-black uppercase transition ${isPublicRoom
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                : 'border-white/10 bg-black/40 text-slate-400 hover:border-white/25'
                                }`}
                        >
                            <Globe className="h-3.5 w-3.5" />
                            Public Lobby
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setIsPublicRoom(false);
                            }}
                            className={`flex items-center justify-center gap-1.5 rounded-sm border py-2 font-mono text-[10px] font-black uppercase transition ${!isPublicRoom
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-white/10 bg-black/40 text-slate-400 hover:border-white/25'
                                }`}
                        >
                            <Lock className="h-3.5 w-3.5" />
                            Private (Code Only)
                        </button>
                    </div>

                    <button
                        type="button"
                        disabled={isLoading}
                        onClick={handleCreate}
                        className="paddle-btn flex w-full items-center justify-center gap-2 py-3.5 text-sm"
                    >
                        <Gavel className="h-4 w-4" />
                        {isLoading
                            ? 'INITIALIZING AUCTION HALL...'
                            : `OPEN ${isPublicRoom ? 'PUBLIC' : 'PRIVATE'} ${poolPreset.toUpperCase()} ROOM`}
                    </button>
                </section>

                {/* RIGHT COLUMN: JOIN BY CODE, SOLO ARENAS, 2028 CARRYOVER & RULEBOOK (5 COLS) */}
                <aside className="space-y-4 lg:col-span-5">
                    {/* JOIN PRIVATE / CODE ROOM TERMINAL */}
                    <div className="hud-panel hud-chamfer space-y-3 p-4">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <div className="flex items-center gap-2">
                                <UserPlus className="h-4 w-4 text-emerald-400" />
                                <h2 className="text-xs font-black tracking-widest text-white uppercase">
                                    Join by Room Code
                                </h2>
                            </div>
                            <span className="font-mono text-[10px] text-emerald-400">
                                PRIVATE / INVITE
                            </span>
                        </div>

                        <p className="text-[11px] text-[var(--text-muted)]">
                            Have a friend&apos;s room code? Enter it below to claim an open seat or
                            take over an AI franchise mid-auction.
                        </p>

                        <div className="flex gap-2">
                            <input
                                type="text"
                                maxLength={6}
                                value={joinCode}
                                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                                placeholder="ROOM CODE"
                                className="w-full rounded-sm border border-white/15 bg-black/60 px-3 py-2.5 font-mono text-base font-black tracking-[0.22em] text-amber-300 uppercase outline-none focus:border-emerald-400"
                            />
                            <button
                                type="button"
                                disabled={joinCode.trim().length < 4 || isLoading}
                                onClick={() => handleJoin()}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-emerald-500 px-5 py-2.5 text-xs font-black tracking-wider text-slate-950 uppercase transition hover:brightness-110 active:scale-95 disabled:opacity-40"
                            >
                                ENTER
                                <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>

                    {/* DIRECT SOLO LAUNCHERS */}
                    <div className="hud-panel hud-chamfer space-y-2.5 p-4">
                        <div className="flex items-center gap-2 border-b border-white/10 pb-2 text-xs font-black tracking-widest text-white uppercase">
                            <Zap className="h-4 w-4 text-cyan-400" />
                            Instant Local Arenas
                        </div>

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
                            className="hud-tile flex w-full items-center justify-between gap-3 p-3 text-left"
                        >
                            <div className="flex items-center gap-2.5">
                                <div className="rounded-sm bg-cyan-500/15 p-2 text-cyan-300">
                                    <WifiOff className="h-4 w-4" />
                                </div>
                                <div>
                                    <div className="text-xs font-black tracking-wide text-white uppercase">
                                        Offline vs AI Arena
                                    </div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                        Mega / Mini / Blitz presets with auto-save &amp; proxy auto-bid
                                    </div>
                                </div>
                            </div>
                            <ArrowRight className="h-4 w-4 text-cyan-400" />
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                store.startPractice?.() ?? store.setScreen?.('practice');
                            }}
                            className="hud-tile flex w-full items-center justify-between gap-3 p-3 text-left"
                        >
                            <div className="flex items-center gap-2.5">
                                <div className="rounded-sm bg-amber-500/15 p-2 text-amber-300">
                                    <Sliders className="h-4 w-4" />
                                </div>
                                <div>
                                    <div className="text-xs font-black tracking-wide text-white uppercase">
                                        Solo Sandbox Table
                                    </div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                        Test bid increments, squad quotas &amp; Playing XI balance
                                    </div>
                                </div>
                            </div>
                            <ArrowRight className="h-4 w-4 text-amber-400" />
                        </button>
                    </div>

                    {/* 2027 -> 2028 MINI-AUCTION CARRYOVER */}
                    <div className="hud-panel hud-chamfer space-y-2.5 p-4">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <span className="flex items-center gap-1.5 text-xs font-black tracking-widest text-cyan-300 uppercase">
                                <Flame className="h-4 w-4 text-amber-400" />
                                2028 Mini-Auction Carryover
                            </span>
                            {savedCarryover && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearCarryoverSnapshot();
                                        setSavedCarryover(null);
                                    }}
                                    className="font-mono text-[9px] text-slate-400 hover:text-rose-300"
                                >
                                    CLEAR
                                </button>
                            )}
                        </div>

                        {savedCarryover ? (
                            <button
                                type="button"
                                disabled={isLoading}
                                onClick={async () => {
                                    const cleanName = requireNameOrFocus(
                                        'Enter your Franchise Manager name first.'
                                    );
                                    if (!cleanName) return;
                                    setLocalError(null);
                                    setBusy(true);
                                    try {
                                        audio.click();
                                        syncFormToStore(cleanName);
                                        await store.createCarryoverRoom(savedCarryover, {
                                            roomName: 'TATA IPL 2028 MINI-AUCTION',
                                            bidSec,
                                            aiEnabled: true,
                                        });
                                    } catch (err: any) {
                                        setLocalError(err?.message || 'Failed to launch 2028 Mini-Auction');
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                                className="paddle-btn flex w-full items-center justify-center gap-2 py-2.5 text-xs disabled:opacity-40"
                            >
                                CONTINUE 2027 → 2028 (₹125 CR · NO RTM)
                            </button>
                        ) : (
                            <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
                                Finish any auction and export its <b>2028 Carryover Code</b> (or paste
                                a friend&apos;s code below) to load all 10 squads into a 2028 Mini-Auction
                                with a <b>+₹5 Cr purse boost (₹125 Cr cap)</b> and <b>RTM off</b>.
                            </p>
                        )}

                        <div className="flex gap-1.5">
                            <input
                                type="text"
                                value={carryInput}
                                onChange={(e) => setCarryInput(e.target.value)}
                                placeholder="Paste IPL28-... code"
                                className="min-w-0 flex-1 rounded-sm border border-white/15 bg-black/55 px-2.5 py-1.5 font-mono text-[10px] text-amber-200 outline-none focus:border-cyan-400"
                            />
                            <button
                                type="button"
                                disabled={!carryInput.trim() || isLoading}
                                onClick={async () => {
                                    const cleanName = requireNameOrFocus(
                                        'Enter your Franchise Manager name first.'
                                    );
                                    if (!cleanName) return;
                                    const parsed = decodeCarryoverCode(carryInput);
                                    if (!parsed) {
                                        setLocalError('Invalid IPL28 carryover code.');
                                        return;
                                    }
                                    setLocalError(null);
                                    setBusy(true);
                                    try {
                                        audio.click();
                                        syncFormToStore(cleanName);
                                        await store.createCarryoverRoom(parsed, {
                                            roomName: 'TATA IPL 2028 MINI-AUCTION',
                                            bidSec,
                                            aiEnabled: true,
                                        });
                                    } catch (err: any) {
                                        setLocalError(err?.message || 'Failed to launch 2028 Mini-Auction');
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                                className="hud-btn-secondary shrink-0 px-3 py-1.5 font-mono text-[10px] text-cyan-300 disabled:opacity-40"
                            >
                                LOAD
                            </button>
                        </div>
                    </div>

                    {/* OFFICIAL RULEBOOK PLATE */}
                    <div className="hud-panel space-y-2 p-3.5 text-[11px] text-[var(--text-muted)]">
                        <div className="flex items-center gap-1.5 text-[10px] font-black tracking-widest text-slate-300 uppercase">
                            <Trophy className="h-3.5 w-3.5 text-amber-400" />
                            Official Auction Parameters
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px]">
                            <span>PURSE CAP: ₹120.00 CR</span>
                            <span>MAX OVERSEAS: 8</span>
                            <span>SQUAD RANGE: 18 – 25</span>
                            <span>RETENTION + RTM: 6</span>
                        </div>
                    </div>
                </aside>
            </div>

            <footer className="pt-2 text-center font-mono text-[10px] text-slate-500">
                Unofficial fan-made cricket auction simulator built for entertainment. Not
                affiliated with BCCI, TATA, or official IPL franchises.
            </footer>
        </div>
    );
}

// ==================== 2. OWNERS' TABLE LOBBY ====================
export function LobbyScreen() {
    const store = useAuctionStore() as any;
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const uid = useAuctionStore((s) => s.uid);
    const pickTeam = useAuctionStore((s) => s.pickTeam);
    const startAuction = useAuctionStore((s) => s.startAuction);
    const leaveRoom = useAuctionStore((s) => s.leaveRoom);

    const [copied, setCopied] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);
    const [busy, setBusy] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);
    const [showRetention, setShowRetention] = useState(false);

    if (!room) return null;

    if (showRetention && room.mode === 'm2' && room.status === 'lobby') {
        return <RetentionScreen onBackToLobby={() => setShowRetention(false)} />;
    }

    const isLoading = Boolean(busy || store.loading);
    const activeError: string | null = localError || store.error || null;
    const activeMembers = members.filter((m) => !m.removed);
    const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
    const isCarryover = isCarryoverMiniAuction(room);
    const purseCap = getRoomPurseCap(room);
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

    const handleCopyInviteLink = async () => {
        try {
            await navigator.clipboard.writeText(buildInviteLink(room.code));
            setLinkCopied(true);
            audio.click();
            setTimeout(() => setLinkCopied(false), 1800);
        } catch {
            // ignore clipboard errors
        }
    };

    const modeBadgeLabel = isCarryover
        ? isAiRoom
            ? '2028 MINI-AUCTION + AI'
            : '2028 MINI-AUCTION'
        : room.mode === 'm2' && isAiRoom
            ? 'RETENTION + RTM + AI'
            : isAiRoom
                ? 'HYBRID ONLINE + AI'
                : room.mode === 'm2'
                    ? 'RETENTION + RTM'
                    : 'CLASSIC MULTIPLAYER';

    return (
        <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 pb-14">
            {/* ROOM BROADCAST HEADER */}
            <div className="hud-panel-gold hud-chamfer hud-scanline p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-sm bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300 ring-1 ring-emerald-400/40">
                                <Activity className="h-3 w-3" />
                                LOBBY READY
                            </span>
                            <span className="rounded-sm bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 uppercase">
                                {modeBadgeLabel}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                                CAP: ₹{purseCap} CR · POOL: {roomPlayers.length} PLAYERS · TIMER:{' '}
                                {room.bid_sec || 8}S
                            </span>
                        </div>
                        <h2 className="font-broadcast mt-1 text-3xl leading-none font-bold text-white sm:text-4xl">
                            {room.name || 'IPL AUCTION HALL'}
                        </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCopyCode}
                            className="inline-flex items-center gap-2 rounded-sm border border-amber-400/60 bg-black/60 px-4 py-2 font-mono text-base font-black tracking-[0.2em] text-amber-300 transition hover:bg-amber-500/15 active:scale-95"
                            title="Copy room code"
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
                            onClick={handleCopyInviteLink}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] text-[#00b8ff]"
                            title="Copy direct join link"
                        >
                            {linkCopied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                                <Link2 className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">
                                {linkCopied ? 'LINK COPIED' : 'COPY LINK'}
                            </span>
                        </button>
                        <a
                            href={buildWhatsAppShareUrl(room.code, room.name)}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => audio.click()}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-400/60 bg-emerald-600/20 px-3 py-2 font-mono text-[11px] font-black text-emerald-300 uppercase transition hover:bg-emerald-600/35"
                            title="Share invite on WhatsApp"
                        >
                            <Share2 className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">WHATSAPP</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                void leaveRoom();
                            }}
                            className="rounded-sm border border-rose-500/40 bg-rose-950/50 p-2.5 text-rose-300 transition hover:bg-rose-900/60"
                            title="Exit Room"
                        >
                            <LogOut className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {isAiRoom && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-cyan-400/35 bg-cyan-950/30 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 font-bold text-cyan-200">
                            <Bot className="h-4 w-4 text-cyan-400" />
                            <span className="tabular-nums">
                                {humanCount} HUMAN TABLES + {aiCount} AUTONOMOUS AI TABLES ACTIVE
                            </span>
                        </div>
                        <span className="font-mono text-[10px] text-cyan-300/80 uppercase">
                            {isCarryover
                                ? '₹125 CR CAP (+₹5 CR BOOST) · RTM OFF'
                                : room.mode === 'm2'
                                    ? 'AI AUTO-RETENTION + SMART RTM READY'
                                    : 'MID-AUCTION TAKEOVER ENABLED'}
                        </span>
                    </div>
                )}
            </div>

            {activeError && (
                <div className="rounded-sm border border-rose-500/60 bg-rose-950/75 px-4 py-2.5 text-xs font-bold text-rose-200">
                    {activeError}
                </div>
            )}

            {/* 10 FRANCHISE OWNERS' TABLE GRID */}
            <div className="hud-panel p-4">
                <div className="mb-3 flex items-center justify-between">
                    <span className="text-[11px] font-black tracking-widest text-slate-300 uppercase">
                        Select Your Franchise Seat
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {humanCount}/10 CLAIMED BY MANAGERS
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {TEAMS.map((team) => {
                        const owner = activeMembers.find((m) => m.team === team);
                        const isMine = owner?.uid === uid;
                        const isAiControlled = isAiRoom && !owner;
                        const rt = roomTeams.find((x) => x.team === team);
                        const purse = Number(rt?.purse ?? purseCap);
                        const retainedCount = roomPlayers.filter(
                            (rp) => rp.team === team && (rp.is_retained || rp.status === 'retained')
                        ).length;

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
                                        setLocalError(err?.message || 'Could not claim franchise');
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                                style={{ borderTop: `3px solid ${TEAM_COLORS[team]}` }}
                                className={`flex flex-col justify-between rounded-sm border p-3 text-left transition ${isMine
                                    ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/60'
                                    : owner
                                        ? 'cursor-not-allowed border-white/10 bg-black/50 opacity-75'
                                        : isAiControlled
                                            ? 'border-cyan-400/30 bg-slate-950/70 hover:border-cyan-400'
                                            : 'border-white/12 bg-black/35 hover:border-amber-400/60'
                                    }`}
                            >
                                <div className="flex w-full items-center justify-between gap-1">
                                    <span
                                        className="rounded-sm px-2 py-0.5 font-mono text-xs font-black text-white"
                                        style={{ backgroundColor: TEAM_COLORS[team] }}
                                    >
                                        {team}
                                    </span>
                                    {isMine ? (
                                        <span className="inline-flex items-center gap-0.5 font-mono text-[9px] font-black text-amber-300">
                                            <Crown className="h-3 w-3" />
                                            YOU
                                        </span>
                                    ) : isAiControlled ? (
                                        <span className="rounded-sm bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-cyan-300">
                                            AI
                                        </span>
                                    ) : owner ? (
                                        <span className="font-mono text-[9px] font-bold text-slate-400">
                                            TAKEN
                                        </span>
                                    ) : (
                                        <span className="font-mono text-[9px] font-bold text-emerald-400">
                                            OPEN
                                        </span>
                                    )}
                                </div>

                                <div className="mt-2 truncate text-[11px] font-bold text-slate-200">
                                    {TEAM_NAMES[team]}
                                </div>

                                <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[10px]">
                                    <span className="tabular-nums font-bold text-emerald-400">
                                        {formatCr(purse)}
                                    </span>
                                    {retainedCount > 0 ? (
                                        <span className="text-sky-300">
                                            {retainedCount} {isCarryover ? 'KEPT' : 'RET'}
                                        </span>
                                    ) : (
                                        <span className="truncate text-slate-400">
                                            {owner
                                                ? owner.name
                                                : isAiControlled
                                                    ? 'AI Seat'
                                                    : 'Select'}
                                        </span>
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* FLOOR COMMAND FOOTER */}
            <div className="hud-panel flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="text-xs text-[var(--text-muted)]">
                    <span className="font-mono text-[10px] font-black tracking-widest text-slate-400 uppercase">
                        MANAGERS CONNECTED ({activeMembers.length}):{' '}
                    </span>
                    <span className="font-bold text-white">
                        {activeMembers.map((m) => m.name).join(' · ')}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {room.mode === 'm2' && room.status === 'lobby' && myMember?.team && (
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setShowRetention(true);
                            }}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
                        >
                            <Shield className="h-3.5 w-3.5 text-cyan-400" />
                            {isCarryover ? '2028 Release Desk' : 'Retention & RTM Desk'}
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
                                    setLocalError(err?.message || 'Failed to launch live auction');
                                } finally {
                                    setBusy(false);
                                }
                            }}
                            className="paddle-btn inline-flex items-center gap-2 px-6 py-2.5 text-xs"
                        >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            {myMember?.team
                                ? `${isCarryover ? 'START 2028 MINI-AUCTION' : 'START LIVE AUCTION'} (${humanCount} HUMAN${isAiRoom ? ` + ${aiCount} AI` : ''})`
                                : 'CLAIM A FRANCHISE FIRST'}
                        </button>
                    ) : (
                        <div className="rounded-sm border border-amber-400/30 bg-black/50 px-3.5 py-2 font-mono text-[11px] font-bold text-amber-300">
                            STANDBY — WAITING FOR HOST GAVEL
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// ==================== 3. RETENTION & 2028 RELEASE WAR-ROOM ====================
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
    const retainedOrder = useAuctionStore((s) => s.retainedOrder ?? {});
    const playersMap = useAuctionStore((s) => s.playersMap);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);
    const setSelectedRetPlan = useAuctionStore((s) => s.setSelectedRetPlan);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const leaveRoom = useAuctionStore((s) => s.leaveRoom);

    const [query, setQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
    const [busyPid, setBusyPid] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    if (!room) return null;

    const playersList: Player[] = Array.isArray(store.players)
        ? store.players
        : Array.isArray(store.allPlayers)
            ? store.allPlayers
            : [];

    const myTeam = getMyTeam();
    const isHost = !room.admin || room.admin === uid;
    const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
    const isCarryoverRoom = isCarryoverMiniAuction(room);
    const purseCap = getRoomPurseCap(room);
    const retentionLocked = room.status !== 'lobby' && room.phase !== 'retention';
    const myRoomTeam = roomTeams.find((rt) => rt.team === myTeam);
    const plan = getActivePlan(room, selectedRetPlan);
    const activeSlabs =
        plan.key === '18_14_8' ? [18, 14, 8, 18, 14, 8] : [18, 14, 11, 18, 14, 8];
    const orderedPids = myTeam ? retainedOrder[`${room.code}:${myTeam}`] ?? [] : [];

    const retainedByPid = new Map<string, { pid: string; name: string; cost: number; role: string }>();
    for (const rp of roomPlayers) {
        if (rp.team === myTeam && (rp.is_retained || rp.status === 'retained')) {
            const key = String(rp.pid ?? rp.player_id);
            if (key && !retainedByPid.has(key)) {
                const pl = playersMap[key];
                retainedByPid.set(key, {
                    pid: key,
                    name: pl?.name || `Player #${key}`,
                    cost: Number(rp.price ?? rp.sold_price ?? 0),
                    role: pl?.role || 'BAT',
                });
            }
        }
    }

    const retainedIdSet = new Set<string>(retainedByPid.keys());
    const retainedEntries: { pid: string; name: string; cost: number; role: string }[] = [];
    for (const pid of orderedPids) {
        const item = retainedByPid.get(pid);
        if (item) retainedEntries.push(item);
    }
    for (const [pid, item] of retainedByPid.entries()) {
        if (!orderedPids.includes(pid)) retainedEntries.push(item);
    }

    const currentPurse = Number(myRoomTeam?.purse ?? purseCap);
    const spentOnRet = Math.max(0, Number((purseCap - currentPurse).toFixed(2)));
    const pursePct = Math.max(0, Math.min(100, (currentPurse / purseCap) * 100));
    const rtmRemaining = isCarryoverRoom
        ? 0
        : Math.max(0, 6 - Math.min(6, retainedEntries.length));

    const teamPool = useMemo(() => {
        const seenIds = new Set<string>();
        const seenNames = new Set<string>();
        const q = query.trim().toLowerCase();

        const filtered = playersList.filter((p: Player) => {
            const key = String(p.id);
            const normName = (p.name || '').trim().toLowerCase();
            if (!key || !normName || seenIds.has(key) || seenNames.has(normName)) {
                return false;
            }
            seenIds.add(key);
            seenNames.add(normName);

            const prev = p.prev_team || p.team26 || p.cur_team;
            const matchesTeam = isCarryoverRoom
                ? retainedIdSet.has(key) || !prev || prev === myTeam
                : !prev || prev === myTeam;
            const matchesSearch = !q || normName.includes(q);
            const matchesRole = matchesRoleFilter(p.role, roleFilter);
            return matchesTeam && matchesSearch && matchesRole;
        });

        if (isCarryoverRoom) {
            filtered.sort(
                (a, b) =>
                    Number(retainedIdSet.has(String(b.id))) -
                    Number(retainedIdSet.has(String(a.id))) ||
                    Number(b.rating ?? 78) - Number(a.rating ?? 78)
            );
        }

        return filtered;
    }, [playersList, myTeam, query, roleFilter, isCarryoverRoom, retainedIdSet]);

    return (
        <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 pb-14">
            <div className="hud-panel-gold hud-chamfer hud-scanline p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2">
                            {myTeam && (
                                <span
                                    className="rounded-sm px-2.5 py-0.5 font-mono text-xs font-black text-white"
                                    style={{ backgroundColor: TEAM_COLORS[myTeam] }}
                                >
                                    {myTeam}
                                </span>
                            )}
                            <span className="font-mono text-[10px] font-black tracking-widest text-cyan-300 uppercase">
                                {isCarryoverRoom
                                    ? '2028 MINI-AUCTION RELEASE & RETENTION DESK'
                                    : 'FRANCHISE RETENTION & RTM DESK'}
                            </span>
                        </div>
                        <h2 className="font-broadcast mt-1 text-3xl leading-none font-bold text-white">
                            {myTeam ? TEAM_NAMES[myTeam] : 'SPECTATOR VIEW'}
                        </h2>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {isCarryoverRoom
                                ? '₹125 Cr purse cap (+₹5 Cr boost) active & RTM disabled. Release any overpaid 2027 players below to refund their full fee before starting the 2028 Mini-Auction.'
                                : `Retain any 0 to 6 players from your roster in order—remaining slots convert directly into live RTM cards.${isAiRoom
                                    ? ' Unclaimed AI franchises will automatically retain balanced cores when the auction starts.'
                                    : ' Start the auction anytime.'
                                }`}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {!isCarryoverRoom && (
                            <div className="flex rounded-sm border border-white/15 bg-black/55 p-0.5 font-mono text-[10px] font-black">
                                <button
                                    type="button"
                                    disabled={retentionLocked}
                                    onClick={() => {
                                        audio.click();
                                        setSelectedRetPlan('18_14_11');
                                    }}
                                    className={`rounded-sm px-2.5 py-1.5 transition disabled:opacity-40 ${plan.key === '18_14_11'
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'text-slate-300 hover:text-white'
                                        }`}
                                >
                                    18·14·11
                                </button>
                                <button
                                    type="button"
                                    disabled={retentionLocked}
                                    onClick={() => {
                                        audio.click();
                                        setSelectedRetPlan('18_14_8');
                                    }}
                                    className={`rounded-sm px-2.5 py-1.5 transition disabled:opacity-40 ${plan.key === '18_14_8'
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'text-slate-300 hover:text-white'
                                        }`}
                                >
                                    18·14·8
                                </button>
                            </div>
                        )}

                        {onBackToLobby && (
                            <button
                                type="button"
                                onClick={onBackToLobby}
                                className="hud-btn-secondary px-3 py-2 text-[11px]"
                            >
                                TABLES
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => void leaveRoom()}
                            className="rounded-sm border border-rose-500/40 bg-rose-950/50 p-2 text-rose-300"
                            title="Leave Room"
                        >
                            <LogOut className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-3 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-6">
                        <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[var(--text-muted)]">
                                {isCarryoverRoom
                                    ? 'PURSE REMAINING (₹125 CR CAP)'
                                    : 'AUCTION PURSE REMAINING'}
                            </span>
                            <span className="tabular-nums font-black text-emerald-400">
                                {formatCr(currentPurse)}{' '}
                                <span className="text-[10px] font-normal text-slate-400">
                                    (SPENT {formatCr(spentOnRet)})
                                </span>
                            </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-sm bg-black/60">
                            <div
                                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                                style={{ width: `${pursePct}%` }}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:col-span-6">
                        <div className="hud-tile flex items-center justify-between px-3 py-2">
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {isCarryoverRoom ? 'KEPT SQUAD' : 'RETAINED'}
                            </span>
                            <span className="font-mono tabular-nums text-sm font-black text-white">
                                {retainedEntries.length} / {isCarryoverRoom ? 25 : 6}
                            </span>
                        </div>
                        <div className="hud-tile flex items-center justify-between px-3 py-2">
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                RTM CARDS
                            </span>
                            <span
                                className={`font-mono tabular-nums text-sm font-black ${isCarryoverRoom ? 'text-slate-400' : 'text-amber-400'
                                    }`}
                            >
                                {isCarryoverRoom ? 'OFF (MINI)' : `${rtmRemaining} READY`}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {localError && (
                <div className="rounded-sm border border-rose-500/60 bg-rose-950/75 px-4 py-2.5 text-xs font-bold text-rose-200">
                    {localError}
                </div>
            )}

            <div className="hud-panel p-4">
                <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[11px] font-black tracking-widest text-cyan-300 uppercase">
                        {isCarryoverRoom
                            ? `2027 Carryover Roster (${retainedEntries.length} Kept)`
                            : `Sequential Retention Board (${activeSlabs.join(' · ')} Cr)`}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                        CLICK × TO RELEASE &amp; REFUND PURSE
                    </span>
                </div>

                {isCarryoverRoom ? (
                    retainedEntries.length === 0 ? (
                        <div className="rounded-sm border border-white/10 bg-black/40 p-4 text-center font-mono text-xs text-slate-400">
                            All players released — full ₹125 Cr purse (+₹5 Cr boost) ready for the
                            2028 Mini-Auction!
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                            {retainedEntries.map((entry, idx) => (
                                <div
                                    key={entry.pid}
                                    className="relative rounded-sm border border-emerald-400/70 bg-emerald-950/35 p-2.5 transition"
                                >
                                    <div className="flex items-center justify-between font-mono text-[10px] font-black">
                                        <span className="text-emerald-300">
                                            #{idx + 1} · {formatCr(entry.cost)}
                                        </span>
                                        {myTeam && !retentionLocked && (
                                            <button
                                                type="button"
                                                disabled={busyPid !== null}
                                                onClick={async () => {
                                                    setBusyPid(entry.pid);
                                                    try {
                                                        audio.click();
                                                        await store.toggleRetention?.(entry.pid);
                                                    } finally {
                                                        setBusyPid(null);
                                                    }
                                                }}
                                                className="rounded-sm bg-black/50 p-0.5 text-slate-300 hover:text-rose-400"
                                                title="Release to 2028 pool"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        )}
                                    </div>
                                    <div className="mt-1.5 truncate text-xs font-extrabold text-white">
                                        {entry.name}
                                    </div>
                                    <div className="truncate font-mono text-[9px] text-[var(--text-muted)] uppercase">
                                        {entry.role}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                        {activeSlabs.map((slabPrice, idx) => {
                            const filled = retainedEntries[idx];
                            const isNextSlot = idx === retainedEntries.length;

                            return (
                                <div
                                    key={idx}
                                    className={`relative rounded-sm border p-2.5 transition ${filled
                                        ? 'border-emerald-400/70 bg-emerald-950/35'
                                        : isNextSlot
                                            ? 'border-amber-400/80 bg-amber-950/25'
                                            : 'border-white/10 bg-black/40'
                                        }`}
                                >
                                    <div className="flex items-center justify-between font-mono text-[10px] font-black">
                                        <span className={filled ? 'text-emerald-300' : 'text-amber-300'}>
                                            S{idx + 1} · ₹{filled ? filled.cost : slabPrice}CR
                                        </span>
                                        {filled && myTeam && !retentionLocked ? (
                                            <button
                                                type="button"
                                                disabled={busyPid !== null}
                                                onClick={async () => {
                                                    setBusyPid(filled.pid);
                                                    try {
                                                        audio.click();
                                                        await store.toggleRetention?.(filled.pid);
                                                    } finally {
                                                        setBusyPid(null);
                                                    }
                                                }}
                                                className="rounded-sm bg-black/50 p-0.5 text-slate-300 hover:text-rose-400"
                                                title="Release retention"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        ) : (
                                            <span className="text-[9px] text-slate-400">
                                                {isNextSlot ? 'NEXT' : 'RTM'}
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-1.5 truncate text-xs font-extrabold text-white">
                                        {filled ? filled.name : 'Open Slot'}
                                    </div>
                                    <div className="truncate font-mono text-[9px] text-[var(--text-muted)] uppercase">
                                        {filled ? filled.role : 'Converts to RTM'}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="hud-panel space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Filter roster by player name..."
                            className="w-full rounded-sm border border-white/15 bg-black/55 py-2 pr-3 pl-9 text-xs font-semibold text-white outline-none focus:border-cyan-400"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1 font-mono text-[10px] font-black">
                        {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as RoleFilter[]).map((rf) => (
                            <button
                                key={rf}
                                type="button"
                                onClick={() => setRoleFilter(rf)}
                                className={`rounded-sm border px-2.5 py-1.5 transition ${roleFilter === rf
                                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                    : 'border-white/10 bg-black/40 text-slate-400 hover:text-white'
                                    }`}
                            >
                                {rf}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                    {teamPool.slice(0, 75).map((p: Player) => {
                        const pidStr = String(p.id);
                        const isRetained = retainedIdSet.has(pidStr);
                        const slotIdx = retainedEntries.findIndex((e) => e.pid === pidStr);
                        const slabCost = isRetained
                            ? retainedEntries[slotIdx]?.cost ?? 0
                            : getCapHit(plan, retainedEntries.length, p);

                        const rpRow = roomPlayers.find(
                            (rp) => String(rp.pid) === pidStr || String(rp.player_id) === pidStr
                        );
                        const isSold = rpRow?.status === 'sold' && !rpRow?.is_retained;
                        const isLiveNow =
                            rpRow?.status === 'live' || String(room.cur ?? '') === pidStr;
                        const ownedByOther = Boolean(rpRow?.team && rpRow.team !== myTeam);
                        const cannotRetain =
                            retentionLocked ||
                            (!isRetained && (isSold || isLiveNow || ownedByOther));
                        const isOs =
                            Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';

                        return (
                            <div
                                key={pidStr}
                                className={`flex items-center justify-between gap-2 rounded-sm border px-3.5 py-2.5 text-xs transition ${isRetained
                                    ? 'border-emerald-400/60 bg-emerald-950/35'
                                    : 'border-white/10 bg-black/40 hover:border-white/20'
                                    }`}
                            >
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="truncate text-sm font-extrabold text-white">
                                            {p.name}
                                        </span>
                                        <span
                                            className={`rounded-sm px-1.5 py-0.5 font-mono text-[9px] font-black ${isOs
                                                ? 'bg-sky-500/20 text-sky-300'
                                                : 'bg-white/10 text-slate-300'
                                                }`}
                                        >
                                            {isOs ? 'OVERSEAS' : 'IND'}
                                        </span>
                                        {p.rating && (
                                            <span className="font-mono text-[10px] font-bold text-amber-300">
                                                OVR {p.rating}
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                        {p.role} • {p.country} •{' '}
                                        {isRetained
                                            ? isCarryoverRoom
                                                ? `KEPT (${formatCr(slabCost)})`
                                                : `LOCKED IN SLOT ${slotIdx + 1} (${formatCr(slabCost)})`
                                            : `COST: ${formatCr(slabCost)}`}
                                    </div>
                                </div>

                                {myTeam && (
                                    <button
                                        type="button"
                                        disabled={busyPid !== null || cannotRetain}
                                        onClick={async () => {
                                            setBusyPid(pidStr);
                                            try {
                                                audio.click();
                                                await store.toggleRetention?.(p.id);
                                            } finally {
                                                setBusyPid(null);
                                            }
                                        }}
                                        className={`shrink-0 rounded-sm px-3.5 py-1.5 font-mono text-[11px] font-black uppercase transition disabled:opacity-40 ${isRetained
                                            ? isCarryoverRoom
                                                ? 'bg-rose-500/90 text-white hover:bg-rose-500'
                                                : 'bg-emerald-500 text-slate-950'
                                            : cannotRetain
                                                ? 'border border-white/10 bg-black/50 text-slate-400'
                                                : 'border border-cyan-400/60 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/25'
                                            }`}
                                    >
                                        {busyPid === pidStr
                                            ? 'SYNC...'
                                            : isRetained
                                                ? isCarryoverRoom
                                                    ? 'RELEASE'
                                                    : 'RETAINED'
                                                : retentionLocked
                                                    ? 'LOCKED'
                                                    : isSold
                                                        ? `SOLD (${rpRow?.team})`
                                                        : ownedByOther
                                                            ? `HELD (${rpRow?.team})`
                                                            : isLiveNow
                                                                ? 'ON BLOCK'
                                                                : 'RETAIN'}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                    {myTeam && !myRoomTeam?.ret_done && !retentionLocked ? (
                        <button
                            type="button"
                            onClick={() => void store.lockRetention?.()}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
                        >
                            <Lock className="h-3.5 w-3.5 text-cyan-400" />
                            {isCarryoverRoom
                                ? `Lock My Sheet (${retainedEntries.length} Kept · RTM Off)`
                                : `Lock My Sheet (${retainedEntries.length} Kept · ${rtmRemaining} RTM)`}
                        </button>
                    ) : (
                        <span className="font-mono text-[11px] font-bold text-emerald-400">
                            {isCarryoverRoom
                                ? `RETENTION SHEET CONFIRMED (${retainedEntries.length} KEPT · RTM OFF)`
                                : `RETENTION SHEET CONFIRMED (${retainedEntries.length} KEPT · ${rtmRemaining} RTM)`}
                        </span>
                    )}

                    {isHost && (
                        <button
                            type="button"
                            disabled={starting}
                            onClick={async () => {
                                setLocalError(null);
                                setStarting(true);
                                try {
                                    audio.click();
                                    await store.startAuction?.();
                                } catch (err: any) {
                                    setLocalError(err?.message || 'Failed to start live auction');
                                } finally {
                                    setStarting(false);
                                }
                            }}
                            className="paddle-btn inline-flex items-center gap-2 px-6 py-2.5 text-xs"
                        >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            {starting
                                ? 'LAUNCHING AUCTION FLOOR...'
                                : isCarryoverRoom
                                    ? 'START 2028 MINI-AUCTION'
                                    : 'START LIVE AUCTION NOW'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export function HomeLobby({ onOpenOfflineAi }: HomeScreenProps = {}) {
    const room = useAuctionStore((s) => s.room);
    const myTeam = useAuctionStore((s) => s.getMyTeam());

    if (!room) return <HomeScreen onOpenOfflineAi={onOpenOfflineAi} />;
    if (room.phase === 'retention' && room.status === 'lobby' && myTeam) {
        return <RetentionScreen />;
    }
    return <LobbyScreen />;
}

export default HomeLobby;