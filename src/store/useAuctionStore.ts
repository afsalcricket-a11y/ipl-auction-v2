import { create } from 'zustand';
import {
    audio,
    initAudioUnlock,
    isSoundEnabled,
    setSoundEnabled,
} from '../lib/audio';
import { cloudTransport, type AuctionTransport } from '../lib/transport';
import {
    formatCr,
    nextBidIncrement,
    RET_PLANS,
    TEAM_COLORS,
    TEAMS,
    THEMES,
    type ActivityEvent,
    type AuctionMode,
    type ChatMessage,
    type ConnectionStatus,
    type DialogConfig,
    type FeedFilter,
    type Member,
    type ModalTab,
    type NavTab,
    type OpenRoom,
    type OptimisticBid,
    type Player,
    type ReactKey,
    type RetentionPlanKey,
    type RetentionRow,
    type RetLockRow,
    type Room,
    type RoomPlayer,
    type RoomTableKey,
    type RoomTeam,
    type SeasonSimResult,
    type TeamCode,
    type TeamCounts,
    type TeamRating,
    type ThemeId,
    type ToastItem,
    type ToastKind,
    type Trade,
    type TradeDraft,
} from '../types/auction';

// Non-rendering runtime guards (prevents duplicate audio/banners and timer jumps)
interface RuntimeGuards {
    unsubscribe: (() => void) | null;
    clockInterval: ReturnType<typeof setInterval> | null;
    bannerTimer: ReturnType<typeof setTimeout> | null;
    ready: boolean;
    pulling: boolean;
    lastPullMs: number;
    bidding: boolean;
    bidSince: number;
    optBid: OptimisticBid | null;
    seenRes: Set<string>;
    seenBids: Set<string>;
    seenRtm: Set<string>;
    stampedRes: string;
}

const runtime: RuntimeGuards = {
    unsubscribe: null,
    clockInterval: null,
    bannerTimer: null,
    ready: false,
    pulling: false,
    lastPullMs: 0,
    bidding: false,
    bidSince: 0,
    optBid: null,
    seenRes: new Set(),
    seenBids: new Set(),
    seenRtm: new Set(),
    stampedRes: '',
};

let activeTransport: AuctionTransport = cloudTransport;

export function setAuctionTransport(next: AuctionTransport): void {
    activeTransport = next;
}

// -------------------- PURE DOMAIN SELECTORS --------------------

export function getActivePlan(room: Room | null, fallback: RetentionPlanKey) {
    const key = room?.ret_plan || fallback || '18_14_11_18_14_8';
    return RET_PLANS[key] ?? RET_PLANS['18_14_11_18_14_8'];
}

export function getSquad(
    roomPlayers: RoomPlayer[],
    team: TeamCode
): RoomPlayer[] {
    return roomPlayers.filter((x) => x.team === team && x.status === 'sold');
}

export function getTeamCounts(
    roomPlayers: RoomPlayer[],
    playersMap: Record<number, Player>,
    team: TeamCode
): TeamCounts {
    const players = getSquad(roomPlayers, team)
        .map((s) => playersMap[s.pid])
        .filter((p): p is Player => Boolean(p));

    return {
        n: players.length,
        os: players.filter((p) => p.country !== 'India').length,
        bat: players.filter((p) => p.role === 'Batter').length,
        wk: players.filter((p) => p.role === 'WK-Batter').length,
        ar: players.filter((p) => p.role === 'All-rounder').length,
        bowl: players.filter((p) => /^Bowler/.test(p.role)).length,
        pace: players.filter((p) => p.role === 'Bowler (pace)').length,
        spin: players.filter((p) => p.role === 'Bowler (spin)').length,
    };
}

export function getTeamRtm(
    room: Room | null,
    roomTeams: RoomTeam[],
    retention: RetentionRow[],
    team: TeamCode | null | undefined
): number {
    if (!room || room.mode !== 'm2' || !team) return 0;
    const rt = roomTeams.find((x) => x.team === team);
    const retN = retention.filter(
        (x) => x.team === team && x.choice === 'retain'
    ).length;
    return rt && rt.rtm !== null && rt.rtm !== 1
        ? rt.rtm
        : Math.max(0, 6 - retN);
}

export function rateTeam(
    roomPlayers: RoomPlayer[],
    roomTeams: RoomTeam[],
    playersMap: Record<number, Player>,
    team: TeamCode
): TeamRating {
    const s = getSquad(roomPlayers, team);
    const c = getTeamCounts(roomPlayers, playersMap, team);
    const rt = roomTeams.find((x) => x.team === team);
    const purse = Number(rt?.purse ?? 120);
    if (!s.length) return { score: 0, grade: '—', purse };

    const sizePts = Math.min(30, Math.round((Math.min(25, c.n) / 18) * 30));
    const batPts = Math.min(18, c.bat * 4);
    const wkPts = Math.min(12, c.wk * 6);
    const arPts = Math.min(15, c.ar * 5);
    const bowlPts = Math.min(18, c.bowl * 4);
    const osPts = c.os >= 4 && c.os <= 8 ? 7 : c.os * 1.5;
    const score = Math.min(
        100,
        Math.round(sizePts + batPts + wkPts + arPts + bowlPts + osPts)
    );
    const grade =
        score >= 88
            ? 'S-Tier Contender'
            : score >= 75
                ? 'Playoff Strong'
                : score >= 60
                    ? 'Balanced'
                    : score >= 40
                        ? 'Building'
                        : 'Early Stage';

    return { score, grade, purse };
}

export function getCapHit(
    room: Room | null,
    roomPlayers: RoomPlayer[],
    playersMap: Record<number, Player>,
    myTeam: TeamCode | null | undefined,
    player: Player | null | undefined
): string {
    if (!room || !myTeam || !player) return '';
    const nb = room.bidder
        ? Number((Number(room.bid) + nextBidIncrement(Number(room.bid))).toFixed(2))
        : Number(player.base);
    if (room.max_bid > 0 && nb > room.max_bid) {
        return `Max Cap ₹${room.max_bid} Cr`;
    }
    
    const c = getTeamCounts(roomPlayers, playersMap, myTeam);
    if (c.n >= 25) return 'Squad full 25/25';
    if (player.country !== 'India' && c.os >= 8) return 'Overseas full 8/8';
    return '';
}

export function getSafeBid(
    room: Room | null,
    roomPlayers: RoomPlayer[],
    roomTeams: RoomTeam[],
    playersMap: Record<number, Player>,
    team: TeamCode
): number {
    const c = getTeamCounts(roomPlayers, playersMap, team);
    const rt = roomTeams.find((x) => x.team === team);
    const purse = Number(rt?.purse ?? 120);
    const remTo18 = Math.max(0, 18 - c.n - 1);
    return Math.max(0, Number((purse - remTo18 * 0.3).toFixed(2)));
}

export function validateTradePlan(params: {
    room: Room | null;
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<number, Player>;
    fromTeam: TeamCode;
    toTeam: TeamCode;
    givePids: number[];
    giveCash: number;
    getPids: number[];
    getCash: number;
}): string {
    const {
        room,
        roomPlayers,
        roomTeams,
        playersMap,
        fromTeam,
        toTeam,
        givePids,
        giveCash,
        getPids,
        getCash,
    } = params;

    if (!givePids.length && !getPids.length && giveCash <= 0 && getCash <= 0) {
        return 'Select at least one player or cash amount to trade.';
    }
    if (givePids.some((id) => getPids.includes(id))) {
        return 'Cannot select the same player on both sides of a trade.';
    }
    const fromOwned = new Set(getSquad(roomPlayers, fromTeam).map((x) => x.pid));
    const toOwned = new Set(getSquad(roomPlayers, toTeam).map((x) => x.pid));
    if (givePids.some((id) => !fromOwned.has(id))) {
        return `One or more selected players no longer belong to ${fromTeam}.`;
    }
    if (getPids.some((id) => !toOwned.has(id))) {
        return `One or more selected players no longer belong to ${toTeam}.`;
    }
    const purseFrom = Number(
        roomTeams.find((x) => x.team === fromTeam)?.purse ?? 120
    );
    const purseTo = Number(
        roomTeams.find((x) => x.team === toTeam)?.purse ?? 120
    );
    if (giveCash > purseFrom) {
        return `${fromTeam} only has ${formatCr(purseFrom)} purse left!`;
    }
    if (getCash > purseTo) {
        return `${toTeam} only has ${formatCr(purseTo)} purse left!`;
    }
    if (room?.mode !== 'm2') {
        const giveOS = givePids.filter(
            (id) => playersMap[id]?.country && playersMap[id].country !== 'India'
        ).length;
        const getOS = getPids.filter(
            (id) => playersMap[id]?.country && playersMap[id].country !== 'India'
        ).length;
        const cFrom = getTeamCounts(roomPlayers, playersMap, fromTeam);
        const cTo = getTeamCounts(roomPlayers, playersMap, toTeam);
        const nextFromN = cFrom.n - givePids.length + getPids.length;
        const nextToN = cTo.n - getPids.length + givePids.length;
        const nextFromOS = cFrom.os - giveOS + getOS;
        const nextToOS = cTo.os - getOS + giveOS;
        if (nextFromN > 25) {
            return `${fromTeam} squad would exceed 25 players (${nextFromN}/25)!`;
        }
        if (nextToN > 25) {
            return `${toTeam} squad would exceed 25 players (${nextToN}/25)!`;
        }
        if (nextFromOS > 8) {
            return `${fromTeam} overseas limit is 8/8 (${nextFromOS} OS after trade)!`;
        }
        if (nextToOS > 8) {
            return `${toTeam} overseas limit is 8/8 (${nextToOS} OS after trade)!`;
        }
    }
    return '';
}

// -------------------- LOCAL STORAGE HELPERS --------------------

function readJson<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key: string, value: unknown): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage quota errors
    }
}

function applyDocumentTheme(theme: ThemeId, myTeam?: TeamCode | null): void {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    const col = (myTeam && TEAM_COLORS[myTeam]) || '#f5b935';
    document.documentElement.style.setProperty('--jcol', col);
    document.documentElement.style.setProperty('--jcol-glow', `${col}55`);
}

// -------------------- ZUSTAND STORE --------------------

export interface AuctionStore {
    // Core session & connection
    uid: string;
    booting: boolean;
    bootStep: string;
    connectionStatus: ConnectionStatus;
    clockOffsetMs: number;
    clockSynced: boolean;

    // Home / Lobby form state
    code: string | null;
    playerName: string;
    joinCode: string;
    selectedMode: AuctionMode;
    selectedRetPlan: RetentionPlanKey;
    openRooms: OpenRoom[];

    // Authoritative room entities
    room: Room | null;
    members: Member[];
    roomTeams: RoomTeam[];
    roomPlayers: RoomPlayer[];
    trades: Trade[];
    chat: ChatMessage[];
    retention: RetentionRow[];
    retLock: RetLockRow[];
    playersMap: Record<number, Player>;
    onlineUids: string[];

    // Activity, banners & transient UI
    events: ActivityEvent[];
    lotBids: number;
    isBidding: boolean;
    toasts: ToastItem[];
    dialog: DialogConfig | null;
    tradeBanner: string | null;
    confettiTick: number;
    stampedRes: string;

    // Navigation & visual preferences
    activeTab: NavTab;
    feedFilter: FeedFilter;
    seenChat: number;
    seenFeed: number;
    modalOpen: boolean;
    modalTab: ModalTab;
    lateRetOpen: boolean;
    latePicks: number[];
    soundEnabled: boolean;
    theme: ThemeId;
    tradeDraft: TradeDraft;
    simResult: SeasonSimResult | null;

    // Per-room local user strategy (XI / Watchlist)
    xi: Partial<Record<TeamCode, number[]>>;
    imp: Partial<Record<TeamCode, number[]>>;
    cap: Partial<Record<TeamCode, number>>;
    vc: Partial<Record<TeamCode, number>>;
    watchlist: number[];
    watchMax: Record<number, number>;

    // Helpers
    serverNow: () => number;
    getMyMember: () => Member | undefined;
    getMyTeam: () => TeamCode | null;
    isHost: () => boolean;

    // Lifecycle & sync
    boot: () => Promise<void>;
    refreshOpenRooms: () => Promise<void>;
    enterRoom: (code: string) => Promise<void>;
    leaveRoom: () => void;
    resyncRoom: () => Promise<void>;
    pullRoomFast: () => void;
    syncClock: (attempts?: number) => Promise<void>;
    applyRoomSnapshot: (
        nextRoom: Room,
        serverMs?: number,
        source?: 'rt' | 'api' | 'ld',
        force?: boolean
    ) => boolean;

    // Home & Lobby actions
    setPlayerName: (name: string) => void;
    setJoinCode: (code: string) => void;
    setSelectedMode: (mode: AuctionMode) => void;
    setSelectedRetPlan: (plan: RetentionPlanKey) => void;
    createRoom: () => Promise<void>;
    joinRoom: (explicitCode?: string) => Promise<void>;
    pickTeam: (team: TeamCode) => Promise<void>;
    removeMember: (targetUid: string) => Promise<void>;
    transferTeam: (team: TeamCode, targetUid: string) => Promise<void>;

    // Retention actions
    retainPick: (pid: number, choice: 'retain' | 'release') => Promise<void>;
    lockRetention: () => Promise<void>;
    toggleLatePick: (pid: number) => void;
    setLateRetOpen: (open: boolean) => void;
    commitLateRetention: (skipAll?: boolean) => Promise<void>;

    // Live Auction, RTM & Host Control actions
    startAuction: () => Promise<void>;
    finishRetentionAndStart: () => Promise<void>;
    placeBid: () => Promise<void>;
    rtmRaise: (amount: number) => Promise<void>;
    rtmRespond: (accept: boolean) => Promise<void>;
    hostControl: (act: string, payload?: Record<string, unknown>) => Promise<void>;
    updateSetting: (key: string, value: unknown) => Promise<void>;

    // Chat & Trades
    sendChat: (message: string) => Promise<void>;
    sendReact: (key: ReactKey) => Promise<void>;
    sendGifUrl: (url: string) => Promise<void>;
    setTradeDraft: (patch: Partial<TradeDraft>) => void;
    toggleTradePlayer: (side: 'gp' | 'rp', pid: number) => void;
    proposeTrade: (toTeam: TeamCode) => Promise<void>;
    respondTradeTeam: (tradeId: number, approve: boolean) => Promise<void>;
    finalizeTradeHost: (tradeId: number, approve: boolean) => Promise<void>;

    // Strategy, XI, Watchlist & Simulator
    toggleWatch: (pid: number) => void;
    setWatchMaxPrice: (pid: number, maxCr: number | null) => void;
    toggleXI: (team: TeamCode, pid: number) => void;
    toggleImp: (team: TeamCode, pid: number) => void;
    setCaptain: (team: TeamCode, pid: number) => void;
    setViceCaptain: (team: TeamCode, pid: number) => void;
    autoPickXI: (team: TeamCode) => void;
    runSeasonSim: () => void;

    // UI controls
    setActiveTab: (tab: NavTab) => void;
    setFeedFilter: (filter: FeedFilter) => void;
    setModalOpen: (open: boolean, tab?: ModalTab) => void;
    toggleSound: () => void;
    cycleTheme: () => void;
    pushToast: (message: string, kind?: ToastKind, durationMs?: number) => void;
    dismissToast: (id: string) => void;
    openDialog: (config: DialogConfig) => void;
    closeDialog: () => void;
}

export const useAuctionStore = create<AuctionStore>((set, get) => {
    const persistLocalStrategy = () => {
        const { code, xi, imp, cap, vc, watchlist, watchMax } = get();
        if (!code) return;
        writeJson(`xi_${code}`, xi);
        writeJson(`imp_${code}`, imp);
        writeJson(`cap_${code}`, cap);
        writeJson(`vc_${code}`, vc);
        writeJson(`wl_${code}`, watchlist);
        writeJson(`wmax_${code}`, watchMax);
    };

    const loadLocalStrategy = (code: string) => {
        set({
            xi: readJson(`xi_${code}`, {}),
            imp: readJson(`imp_${code}`, {}),
            cap: readJson(`cap_${code}`, {}),
            vc: readJson(`vc_${code}`, {}),
            watchlist: readJson(`wl_${code}`, []),
            watchMax: readJson(`wmax_${code}`, {}),
        });
    };

    const handleRoomSideEffects = (prev: Room | null, next: Room) => {
        if (!prev || !runtime.ready) return;
        const state = get();
        const now = Date.now();
        const newEvents: ActivityEvent[] = [];

        if (next.cur && next.bidder && !next.rtm_on) {
            const bKey = `${next.cur}|${next.bidder}|${Number(next.bid).toFixed(2)}`;
            if (!runtime.seenBids.has(bKey)) {
                runtime.seenBids.add(bKey);
                const isAi = !state.members.some(
                    (m) => m.team === next.bidder && !m.removed
                );
                const pName = state.playersMap[next.cur]?.name || '';
                const sec = next.bid_sec || 6;
                newEvents.push({
                    id: `b_${bKey}`,
                    t: now,
                    k: 'bid',
                    isAi,
                    team: next.bidder,
                    playerName: pName,
                    price: Number(next.bid),
                    message: `${isAi ? '🤖 ' : ''}${next.bidder} bid ${formatCr(next.bid)} for ${pName}`,
                });
                set((s) => ({ lotBids: s.lotBids + 1 }));
                audio.bid();
                state.pushToast(
                    `🔨 ${isAi ? '🤖 ' : ''}${next.bidder} bids ${formatCr(next.bid)} · ${sec}s`,
                    'bid'
                );
            }
        }

        if (next.rtm_on && next.cur) {
            const rtmKey = `${next.cur}|${next.rtm_stage}|${Number(next.bid).toFixed(2)}`;
            if (!runtime.seenRtm.has(rtmKey)) {
                runtime.seenRtm.add(rtmKey);
                audio.rtm();
                const pName = state.playersMap[next.cur]?.name || '';
                const msg =
                    next.rtm_stage === 1
                        ? `⚡ RTM window: ${next.rtm_team} may use RTM on ${pName}`
                        : `⚡ ${next.rtm_team} raised to ${formatCr(next.bid)} — ${next.bidder} decides`;
                newEvents.push({ t: now, k: 'bid', message: msg });
                state.pushToast(msg, 'rtm', 3200);
            }
        }

        if (next.cur && next.cur !== prev.cur) {
            set({ lotBids: 0 });
            const curPlayer = state.playersMap[next.cur];
            const prevPlayer = state.playersMap[prev.res_pid || prev.cur || -1];
            if (
                curPlayer &&
                prevPlayer &&
                curPlayer.set_order !== prevPlayer.set_order
            ) {
                state.pushToast(
                    `📦 Set ${curPlayer.set_order}/14 • ${curPlayer.set_name || ''}`,
                    'success',
                    2500
                );
            }
            if (curPlayer && state.watchlist.includes(next.cur)) {
                audio.watch();
                state.pushToast(`⭐ Watchlist Target: ${curPlayer.name}`, 'bid', 2800);
            }
        }

        if (!next.cur && next.res_kind && next.res_pid) {
            const pidKey = String(next.res_pid);
            if (!runtime.seenRes.has(pidKey)) {
                runtime.seenRes.add(pidKey);
                const pName = state.playersMap[next.res_pid]?.name || '';
                const resKey = `${next.res_kind}|${next.res_pid}`;
                set({ stampedRes: resKey });
                newEvents.push({
                    id: `s_${next.res_pid}`,
                    t: now,
                    k: next.res_kind,
                    team: next.res_team,
                    playerName: pName,
                    price: Number(next.res_price ?? 0),
                    message:
                        next.res_kind === 'sold'
                            ? `🏆 SOLD: ${pName} to ${next.res_team} for ${formatCr(next.res_price ?? 0)}`
                            : `❌ UNSOLD: ${pName}`,
                });
                if (next.res_kind === 'sold') {
                    audio.sold();
                    set((s) => ({ confettiTick: s.confettiTick + 1 }));
                } else {
                    audio.unsold();
                }
            }
        }

        if (newEvents.length) {
            set((s) => ({ events: [...s.events, ...newEvents].slice(-250) }));
        }
    };

    const loadSingleTable = async (table: RoomTableKey): Promise<void> => {
        const code = get().code;
        if (!code) return;
        const data = await activeTransport.loadTable(code, table);
        if (table === 'rooms') {
            if (data) get().applyRoomSnapshot(data as Room, undefined, 'ld');
            return;
        }

        const prevState = get();
        if (table === 'members') {
            const nextMembers = (data as Member[]) ?? [];
            if (runtime.ready) {
                const oldUids = new Set(prevState.members.map((m) => m.uid));
                const joined = nextMembers.filter((m) => !oldUids.has(m.uid));
                if (joined.length) {
                    set((s) => ({
                        events: [
                            ...s.events,
                            ...joined.map((m) => ({
                                t: Date.now(),
                                k: 'info' as const,
                                message: `🟢 ${m.name} joined the room`,
                            })),
                        ].slice(-250),
                    }));
                }
            }
            set({ members: nextMembers });
            applyDocumentTheme(get().theme, get().getMyTeam());
        } else if (table === 'room_teams') {
            set({ roomTeams: (data as RoomTeam[]) ?? [] });
        } else if (table === 'room_players') {
            set({ roomPlayers: (data as RoomPlayer[]) ?? [] });
        } else if (table === 'trades') {
            set({ trades: (data as Trade[]) ?? [] });
        } else if (table === 'chat') {
            const nextChat = (data as ChatMessage[]) ?? [];
            if (runtime.ready) {
                const oldIds = new Set(prevState.chat.map((c) => c.id));
                const tradeAlert = nextChat.find(
                    (c) => !oldIds.has(c.id) && c.name === '🔄 TRADE ALERT'
                );
                if (tradeAlert) {
                    audio.trade();
                    if (runtime.bannerTimer) clearTimeout(runtime.bannerTimer);
                    set((s) => ({
                        tradeBanner: tradeAlert.msg,
                        confettiTick: s.confettiTick + 1,
                    }));
                    runtime.bannerTimer = setTimeout(() => {
                        set({ tradeBanner: null });
                    }, 4500);
                }
            }
            set({ chat: nextChat });
        } else if (table === 'retention') {
            set({ retention: (data as RetentionRow[]) ?? [] });
        } else if (table === 'ret_lock') {
            set({ retLock: (data as RetLockRow[]) ?? [] });
        }
    };

    return {
        uid: '',
        booting: true,
        bootStep: 'Connecting to server…',
        connectionStatus: 'connecting',
        clockOffsetMs: 0,
        clockSynced: false,

        code: null,
        playerName:
            typeof window !== 'undefined' ? localStorage.getItem('ipl_name') || '' : '',
        joinCode: '',
        selectedMode: 'm1',
        selectedRetPlan: '18_14_11_18_14_8',
        openRooms: [],

        room: null,
        members: [],
        roomTeams: [],
        roomPlayers: [],
        trades: [],
        chat: [],
        retention: [],
        retLock: [],
        playersMap: {},
        onlineUids: [],

        events: [],
        lotBids: 0,
        isBidding: false,
        toasts: [],
        dialog: null,
        tradeBanner: null,
        confettiTick: 0,
        stampedRes: '',

        activeTab: 'chat',
        feedFilter: 'all',
        seenChat: 0,
        seenFeed: 0,
        modalOpen: false,
        modalTab: 'up',
        lateRetOpen: false,
        latePicks: [],
        soundEnabled: isSoundEnabled(),
        theme:
            typeof window !== 'undefined'
                ? ((localStorage.getItem('ipl_theme') as ThemeId) || 'ipl')
                : 'ipl',
        tradeDraft: { gp: [], rp: [], gc: '', rc: '' },
        simResult: null,

        xi: {},
        imp: {},
        cap: {},
        vc: {},
        watchlist: [],
        watchMax: {},

        serverNow: () => Date.now() + get().clockOffsetMs,

        getMyMember: () => {
            const { members, uid } = get();
            return members.find((m) => m.uid === uid && !m.removed);
        },

        getMyTeam: () => get().getMyMember()?.team ?? null,

        isHost: () => {
            const { room, uid } = get();
            return Boolean(room && uid && room.admin === uid);
        },

        async boot() {
            initAudioUnlock();
            applyDocumentTheme(get().theme, null);

            const urlCode = new URLSearchParams(window.location.search).get('room');
            if (urlCode) {
                set({ joinCode: urlCode.toUpperCase() });
            }

            set({ booting: true, bootStep: 'Checking session…' });
            const uid = await activeTransport.initSession();
            set({ uid });

            // Load 250-player catalog in parallel with room check
            const playersPromise = activeTransport.loadPlayers().then((list) => {
                if (list.length) {
                    const map: Record<number, Player> = {};
                    list.forEach((p) => {
                        map[p.id] = p;
                    });
                    set({ playersMap: map });
                }
            });

            const savedRoom = localStorage.getItem('room');
            if (savedRoom) {
                set({ bootStep: `Rejoining room ${savedRoom}…` });
                await get().enterRoom(savedRoom);
            } else {
                await get().refreshOpenRooms();
            }

            await playersPromise;
            set({ booting: false, bootStep: '' });

            void get().syncClock(3);
            if (runtime.clockInterval) clearInterval(runtime.clockInterval);
            runtime.clockInterval = setInterval(() => {
                void get().syncClock(3);
            }, 30_000);

            window.addEventListener('online', () => {
                void get().syncClock(3);
                void get().resyncRoom();
            });
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) {
                    void get().syncClock(3);
                    void get().resyncRoom();
                }
            });
        },

        async refreshOpenRooms() {
            const openRooms = await activeTransport.listOpenRooms();
            set({ openRooms });
        },

        async syncClock(attempts = 3) {
            const result = await activeTransport.syncClock(attempts);
            if (result) {
                set({ clockOffsetMs: result.offsetMs, clockSynced: true });
            }
        },

        async enterRoom(rawCode: string) {
            const code = rawCode.trim().toUpperCase();
            if (runtime.unsubscribe) {
                runtime.unsubscribe();
                runtime.unsubscribe = null;
            }

            runtime.ready = false;
            runtime.seenRes = new Set();
            runtime.seenBids = new Set();
            runtime.seenRtm = new Set();
            runtime.optBid = null;
            runtime.bidding = false;
            runtime.stampedRes = '';

            localStorage.setItem('room', code);
            loadLocalStrategy(code);

            try {
                const bundle = await activeTransport.loadRoomBundle(code);
                if (!bundle.rooms) {
                    localStorage.removeItem('room');
                    set({ code: null, room: null, connectionStatus: 'offline' });
                    get().pushToast('Room not found or expired', 'error');
                    return;
                }

                const r = bundle.rooms;
                if (!r.cur && r.res_kind && r.res_pid) {
                    runtime.seenRes.add(String(r.res_pid));
                    runtime.stampedRes = `${r.res_kind}|${r.res_pid}`;
                }
                if (r.cur && r.bidder) {
                    runtime.seenBids.add(
                        `${r.cur}|${r.bidder}|${Number(r.bid).toFixed(2)}`
                    );
                }

                set({
                    code,
                    room: r,
                    members: bundle.members,
                    roomTeams: bundle.room_teams,
                    roomPlayers: bundle.room_players,
                    trades: bundle.trades,
                    chat: bundle.chat,
                    retention: bundle.retention,
                    retLock: bundle.ret_lock,
                    events: [],
                    lotBids: 0,
                    stampedRes: runtime.stampedRes,
                    simResult: null,
                });

                applyDocumentTheme(get().theme, get().getMyTeam());

                runtime.unsubscribe = activeTransport.subscribeRoom(code, get().uid, {
                    onRoomChange: (nextRoom) => {
                        const prev = get().room;
                        if (get().applyRoomSnapshot(nextRoom, undefined, 'rt')) {
                            if (
                                (!nextRoom.cur && nextRoom.res_kind) ||
                                (prev && prev.status !== nextRoom.status)
                            ) {
                                void Promise.all([
                                    loadSingleTable('room_teams'),
                                    loadSingleTable('room_players'),
                                ]);
                            }
                        }
                    },
                    onTableChange: (table) => {
                        void loadSingleTable(table);
                    },
                    onPresenceSync: (onlineUids) => set({ onlineUids }),
                    onStatusChange: (connectionStatus) => set({ connectionStatus }),
                    onSubscribed: () => {
                        void get().resyncRoom();
                    },
                });

                runtime.ready = true;
            } catch {
                localStorage.removeItem('room');
                set({ code: null, room: null, connectionStatus: 'offline' });
                get().pushToast('Could not connect to room — check internet/DNS', 'error');
            }
        },

        leaveRoom() {
            if (runtime.unsubscribe) {
                runtime.unsubscribe();
                runtime.unsubscribe = null;
            }
            localStorage.removeItem('room');
            runtime.ready = false;
            set({
                code: null,
                room: null,
                members: [],
                roomTeams: [],
                roomPlayers: [],
                trades: [],
                chat: [],
                retention: [],
                retLock: [],
                events: [],
                onlineUids: [],
                modalOpen: false,
            });
            applyDocumentTheme(get().theme, null);
            void get().refreshOpenRooms();
        },

        async resyncRoom() {
            const code = get().code;
            if (!code) return;
            const tables: RoomTableKey[] = [
                'rooms',
                'room_teams',
                'room_players',
                'members',
                'retention',
                'ret_lock',
                'trades',
            ];
            await Promise.all(tables.map((t) => loadSingleTable(t)));
        },

        pullRoomFast() {
            const now = Date.now();
            if (runtime.pulling || now - runtime.lastPullMs < 260) return;
            runtime.pulling = true;
            runtime.lastPullMs = now;
            void loadSingleTable('rooms').finally(() => {
                runtime.pulling = false;
            });
        },

        applyRoomSnapshot(nextRoom, serverMs, source = 'rt', force = false) {
            if (!nextRoom) return false;
            const old = get().room;

            const opt = runtime.optBid;
            const rivalOverride = Boolean(
                opt &&
                nextRoom.cur === opt.cur &&
                nextRoom.bidder &&
                nextRoom.bidder !== opt.team &&
                Number(nextRoom.bid) >= Number(opt.bid)
            );

            if (rivalOverride && opt) {
                const obKey = `${opt.cur}|${opt.team}|${opt.bid.toFixed(2)}`;
                runtime.seenBids.delete(obKey);
                set((s) => ({
                    events: s.events.filter((x) => x.id !== `b_${obKey}`),
                }));
                runtime.optBid = null;
            }

            if (
                old &&
                !force &&
                !rivalOverride &&
                old.code === nextRoom.code &&
                old.status === 'live' &&
                nextRoom.status === 'live' &&
                old.phase === nextRoom.phase
            ) {
                if (old.cur && nextRoom.cur && old.cur === nextRoom.cur) {
                    if (old.rtm_on && !nextRoom.rtm_on) return false;
                    if (!old.rtm_on && !nextRoom.rtm_on) {
                        if (Number(nextRoom.bid) < Number(old.bid)) return false;
                        if (
                            Number(nextRoom.bid) === Number(old.bid) &&
                            old.bidder &&
                            !nextRoom.bidder
                        ) {
                            return false;
                        }
                        if (
                            Number(nextRoom.bid) === Number(old.bid) &&
                            old.bidder === nextRoom.bidder &&
                            source !== 'api' &&
                            old.ends_at &&
                            nextRoom.ends_at &&
                            Date.parse(nextRoom.ends_at) < Date.parse(old.ends_at)
                        ) {
                            return false;
                        }
                    }
                    if (
                        old.rtm_on &&
                        nextRoom.rtm_on &&
                        (nextRoom.rtm_stage || 1) < (old.rtm_stage || 1)
                    ) {
                        return false;
                    }
                }

                if (!old.cur && old.res_pid && nextRoom.cur === old.res_pid) {
                    return false;
                }
                if (
                    old.cur &&
                    !nextRoom.cur &&
                    nextRoom.res_pid &&
                    runtime.seenRes.has(String(nextRoom.res_pid)) &&
                    old.cur !== nextRoom.res_pid
                ) {
                    return false;
                }
            }

            const sameState = Boolean(
                old &&
                !force &&
                !rivalOverride &&
                old.status === nextRoom.status &&
                old.phase === nextRoom.phase &&
                old.cur === nextRoom.cur &&
                old.bidder === nextRoom.bidder &&
                Number(old.bid) === Number(nextRoom.bid) &&
                old.ends_at === nextRoom.ends_at &&
                old.res_kind === nextRoom.res_kind &&
                old.res_pid === nextRoom.res_pid &&
                Boolean(old.rtm_on) === Boolean(nextRoom.rtm_on) &&
                old.rtm_stage === nextRoom.rtm_stage &&
                Number(old.bid_sec || 6) === Number(nextRoom.bid_sec || 6) &&
                Number(old.max_bid || 0) === Number(nextRoom.max_bid || 0) &&
                old.ret_plan === nextRoom.ret_plan
            );
            if (sameState) return false;

            const isNewBid = Boolean(
                old &&
                nextRoom.cur &&
                old.cur === nextRoom.cur &&
                nextRoom.bidder &&
                !nextRoom.rtm_on &&
                (nextRoom.bidder !== old.bidder ||
                    Number(nextRoom.bid) !== Number(old.bid))
            );
            const isNewLot = Boolean(nextRoom.cur && (!old || old.cur !== nextRoom.cur));
            const isNewRtm = Boolean(
                nextRoom.rtm_on &&
                (!old || !old.rtm_on || old.rtm_stage !== nextRoom.rtm_stage)
            );

            if (
                isNewBid ||
                isNewLot ||
                isNewRtm ||
                !old ||
                old.cur !== nextRoom.cur ||
                source === 'api'
            ) {
                if (source !== 'api' || !runtime.optBid) {
                    runtime.bidding = false;
                    set({ isBidding: false });
                }
                const maxMs = ((nextRoom.rtm_on ? 7 : nextRoom.bid_sec) || 6) * 1000;
                if (serverMs !== undefined) {
                    set({ clockOffsetMs: serverMs - Date.now(), clockSynced: true });
                } else if ((isNewBid || isNewLot) && nextRoom.ends_at && source === 'rt') {
                    const targetMs = Date.parse(nextRoom.ends_at);
                    if (!Number.isNaN(targetMs)) {
                        const estLeft = targetMs - get().serverNow();
                        if (estLeft < maxMs - 1200 || estLeft > maxMs + 600) {
                            set({ clockOffsetMs: targetMs - maxMs - Date.now() });
                        }
                    }
                }
            }

            set({ room: nextRoom });
            handleRoomSideEffects(old, nextRoom);
            return true;
        },

        setPlayerName(name) {
            localStorage.setItem('ipl_name', name);
            set({ playerName: name });
        },

        setJoinCode(joinCode) {
            set({ joinCode: joinCode.toUpperCase() });
        },

        setSelectedMode(selectedMode) {
            audio.click();
            set({ selectedMode });
        },

        setSelectedRetPlan(selectedRetPlan) {
            audio.click();
            set({ selectedRetPlan });
        },

        async createRoom() {
            audio.click();
            const { playerName, selectedMode, selectedRetPlan } = get();
            const nm = playerName.trim();
            if (!nm) {
                get().pushToast('Enter your name first', 'error');
                return;
            }
            const res = await activeTransport.createRoom(
                nm,
                selectedMode,
                selectedRetPlan
            );
            if (res.error || !res.code) {
                get().pushToast(res.error || 'Could not create room', 'error', 3000);
                return;
            }
            await get().enterRoom(res.code);
        },

        async joinRoom(explicitCode?: string) {
            audio.click();
            const nm = get().playerName.trim();
            const code = (explicitCode ?? get().joinCode).trim().toUpperCase();
            if (!nm || !code) {
                get().pushToast('Enter your name and room code', 'error');
                return;
            }
            const res = await activeTransport.joinRoom(code, nm);
            if (!res.ok) {
                get().pushToast(res.error || 'Could not join room', 'error', 3000);
                return;
            }
            await get().enterRoom(code);
        },

        async pickTeam(team) {
            audio.click();
            const code = get().code;
            if (!code) return;
            set({ lateRetOpen: true });
            const res = await activeTransport.pickTeam(code, team);
            if (!res.ok) {
                get().pushToast(res.error || 'Team unavailable', 'error');
                return;
            }
            await get().resyncRoom();
            applyDocumentTheme(get().theme, get().getMyTeam());
        },

        async removeMember(targetUid) {
            const code = get().code;
            if (!code) return;
            const res = await activeTransport.removeMember(code, targetUid);
            if (!res.ok) {
                get().pushToast(res.error || 'Could not remove member', 'error');
                return;
            }
            await get().resyncRoom();
        },

        async transferTeam(team, targetUid) {
            const code = get().code;
            if (!code || !targetUid) return;
            const res = await activeTransport.transferTeam(code, team, targetUid);
            if (!res.ok) {
                get().pushToast(res.error || 'Could not transfer franchise', 'error');
                return;
            }
            await get().resyncRoom();
        },

        async retainPick(pid, choice) {
            audio.click();
            const { code, room, retention, selectedRetPlan } = get();
            const team = get().getMyTeam();
            if (!code || !team) return;
            const plan = getActivePlan(room, selectedRetPlan);
            const myRet = retention.filter(
                (x) => x.team === team && x.choice === 'retain'
            );
            if (
                choice === 'retain' &&
                !myRet.some((x) => x.pid === pid) &&
                myRet.length >= plan.slabs.length
            ) {
                get().pushToast(
                    `Maximum ${plan.slabs.length} retentions allowed under ${plan.label}`,
                    'error',
                    2600
                );
                return;
            }
            const res = await activeTransport.retainPick(code, pid, choice);
            if (!res.ok) {
                get().pushToast(res.error || 'Could not save retention', 'error');
                return;
            }
            await get().resyncRoom();
        },

        async lockRetention() {
            audio.click();
            const code = get().code;
            if (!code) return;
            const res = await activeTransport.lockRetention(code);
            if (!res.ok) {
                get().pushToast(res.error || 'Could not lock retention', 'error');
                return;
            }
            await get().resyncRoom();
            get().pushToast('🔒 Retention choices locked!', 'success');
        },

        toggleLatePick(pid) {
            audio.click();
            const { room, selectedRetPlan, latePicks } = get();
            const maxRet = getActivePlan(room, selectedRetPlan).slabs.length;
            const next = latePicks.includes(pid)
                ? latePicks.filter((id) => id !== pid)
                : [...latePicks, pid].slice(0, maxRet);
            set({ latePicks: next });
        },

        setLateRetOpen(lateRetOpen) {
            set({ lateRetOpen });
        },

        async commitLateRetention(skipAll = false) {
            audio.click();
            const { code, room, selectedRetPlan, latePicks } = get();
            const team = get().getMyTeam();
            if (!code || !team) return;
            const planKey = room?.ret_plan || selectedRetPlan || '18_14_11_18_14_8';
            const slabs = getActivePlan(room, selectedRetPlan).slabs;
            const picks = skipAll ? [] : latePicks.slice(0, slabs.length);
            const res = await activeTransport.commitLateRetention(
                code,
                team,
                picks,
                planKey
            );
            if (!res.ok) {
                get().pushToast(res.error || 'Could not save late retention', 'error');
                return;
            }
            set({ latePicks: [], lateRetOpen: false });
            await get().resyncRoom();
            get().pushToast('🔒 Retention & RTM cards activated!', 'success');
        },

        async startAuction() {
            audio.click();
            const { code, room } = get();
            if (!code || !room) return;
            if ((room.mode || 'm1') === 'm2') {
                const res = await activeTransport.startRetention(code);
                if (!res.ok) {
                    get().pushToast(res.error || 'Could not start retention', 'error');
                }
                await get().resyncRoom();
                return;
            }
            get().pushToast('⚡ Starting auction…', 'success', 2000);
            const res = await activeTransport.hostControl(code, 'start');
            if (!res.ok) {
                await activeTransport.startDirectFallback(code);
                await loadSingleTable('rooms');
            } else if (res.room) {
                get().applyRoomSnapshot(res.room, res.serverMs, 'api');
            }
        },

        async finishRetentionAndStart() {
            audio.click();
            const { code, room, selectedRetPlan } = get();
            if (!code) return;
            get().pushToast('⚡ Starting Mega Auction…', 'success', 2000);
            const planKey = room?.ret_plan || selectedRetPlan || '18_14_11_18_14_8';
            await activeTransport.finishRetentionRpc(code, planKey);
            const res = await activeTransport.hostControl(code, 'finish_retention');
            if (res.room) {
                get().applyRoomSnapshot(res.room, res.serverMs, 'api');
            }
            await get().resyncRoom();
        },

        async placeBid() {
            const state = get();
            const r = state.room;
            const p = r?.cur ? state.playersMap[r.cur] : null;
            const myTeam = state.getMyTeam();

            if (
                !state.code ||
                !r ||
                !p ||
                !myTeam ||
                r.status !== 'live' ||
                r.rtm_on ||
                r.bidder === myTeam
            ) {
                return;
            }
            if (runtime.bidding && Date.now() - runtime.bidSince < 900) return;

            const cap = getCapHit(
                r,
                state.roomPlayers,
                state.playersMap,
                myTeam,
                p
            );
            if (cap) {
                state.pushToast(cap, 'error');
                return;
            }

            const nb = r.bidder
                ? Number((Number(r.bid) + nextBidIncrement(Number(r.bid))).toFixed(2))
                : Number(p.base);
            const prevRoom: Room = { ...r };
            const sec = Number(r.bid_sec || 6);
            const optEnds = new Date(state.serverNow() + sec * 1000).toISOString();
            const bKey = `${r.cur}|${myTeam}|${nb.toFixed(2)}`;

            runtime.bidding = true;
            runtime.bidSince = Date.now();
            runtime.optBid = { cur: r.cur!, team: myTeam, bid: nb, prevRoom };
            runtime.seenBids.add(bKey);

            set((s) => ({
                isBidding: true,
                lotBids: s.lotBids + 1,
                room: { ...r, bid: nb, bidder: myTeam, ends_at: optEnds },
                events: [
                    ...s.events,
                    {
                        id: `b_${bKey}`,
                        t: Date.now(),
                        k: 'bid' as const,
                        team: myTeam,
                        playerName: p.name,
                        price: nb,
                        message: `${myTeam} bid ${formatCr(nb)} for ${p.name}`,
                    },
                ].slice(-250),
            }));
            audio.bid();

            try {
                const res = await activeTransport.placeBid(state.code, r.cur!, nb);
                if (res.serverMs !== undefined) {
                    set({
                        clockOffsetMs: res.serverMs - Date.now(),
                        clockSynced: true,
                    });
                }
                if (!res.ok) {
                    if (
                        runtime.optBid &&
                        runtime.optBid.cur === r.cur &&
                        runtime.optBid.team === myTeam &&
                        runtime.optBid.bid === nb
                    ) {
                        runtime.seenBids.delete(bKey);
                        set((s) => ({
                            events: s.events.filter((x) => x.id !== `b_${bKey}`),
                        }));
                        runtime.optBid = null;
                    }
                    if (res.room) {
                        set({ room: prevRoom });
                        get().applyRoomSnapshot(res.room, res.serverMs, 'api', true);
                    } else {
                        const curRoom = get().room;
                        if (
                            curRoom &&
                            curRoom.cur === r.cur &&
                            curRoom.bidder === myTeam &&
                            Number(curRoom.bid) === nb
                        ) {
                            set({ room: prevRoom });
                            void loadSingleTable('rooms');
                        }
                    }
                    get().pushToast(
                        `⚡ ${res.message || 'Bid rejected'}`,
                        res.status === 409 ? 'bid' : 'error',
                        2400
                    );
                } else if (res.room) {
                    runtime.optBid = null;
                    get().applyRoomSnapshot(res.room, res.serverMs, 'api');
                }
            } finally {
                runtime.optBid = null;
                runtime.bidding = false;
                set({ isBidding: false });
            }
        },

        async rtmRaise(amount) {
            audio.click();
            const code = get().code;
            if (!code) return;
            const res = await activeTransport.rtmAction(code, {
                action: 'raise',
                amt: amount,
            });
            if (!res.ok) {
                get().pushToast(`⚡ ${res.message || 'RTM raise failed'}`, 'error');
            } else if (res.room) {
                get().applyRoomSnapshot(res.room, res.serverMs, 'api');
            }
            await Promise.all([
                loadSingleTable('room_teams'),
                loadSingleTable('room_players'),
            ]);
        },

        async rtmRespond(accept) {
            audio.click();
            const code = get().code;
            if (!code) return;
            const res = await activeTransport.rtmAction(code, {
                action: 'respond',
                m: accept,
            });
            if (!res.ok) {
                get().pushToast(`⚡ ${res.message || 'RTM action failed'}`, 'error');
            } else if (res.room) {
                get().applyRoomSnapshot(res.room, res.serverMs, 'api');
            }
            await Promise.all([
                loadSingleTable('room_teams'),
                loadSingleTable('room_players'),
            ]);
        },

        async hostControl(act, payload) {
            audio.click();
            const code = get().code;
            if (!code) return;
            const res = await activeTransport.hostControl(code, act, payload);
            if (!res.ok) {
                get().pushToast(`⚡ ${res.message || 'Host action failed'}`, 'error');
                return;
            }
            if (res.room) {
                get().applyRoomSnapshot(res.room, res.serverMs, 'api');
            }
            await Promise.all([
                loadSingleTable('room_teams'),
                loadSingleTable('room_players'),
                loadSingleTable('members'),
            ]);
        },

        async updateSetting(key, value) {
            audio.click();
            const { code, room } = get();
            if (!code || !room) return;
            set({ room: { ...room, [key]: value } });
            const res = await activeTransport.hostControl(code, 'settings', {
                [key]: value,
            });
            if (!res.ok && key === 'bid_sec') {
                await activeTransport.setBidSecFallback(code, Number(value));
                await loadSingleTable('rooms');
            } else if (res.room) {
                get().applyRoomSnapshot(res.room, res.serverMs, 'api');
            }
            get().pushToast(
                `✅ Settings saved (${key === 'bid_sec' ? `${value}s` : 'updated'})`,
                'success',
                1600
            );
        },

        async sendChat(message) {
            const trimmed = message.trim();
            const code = get().code;
            if (!code || !trimmed) return;
            audio.click();
            const res = await activeTransport.sendChat(code, trimmed);
            if (!res.ok) {
                get().pushToast(res.error || 'Message failed to send', 'error');
                return;
            }
            await loadSingleTable('chat');
        },

        async sendReact(key) {
            await get().sendChat(`[REACT:${key}]`);
        },

        async sendGifUrl(url) {
            const clean = url.trim();
            if (!/^https?:\/\//i.test(clean)) {
                get().pushToast('Paste a valid https:// GIF link', 'error');
                return;
            }
            await get().sendChat(`[GIF:${clean}]`);
        },

        setTradeDraft(patch) {
            set((s) => ({ tradeDraft: { ...s.tradeDraft, ...patch } }));
        },

        toggleTradePlayer(side, pid) {
            audio.click();
            set((s) => {
                const cur = s.tradeDraft[side];
                const next = cur.includes(pid)
                    ? cur.filter((id) => id !== pid)
                    : [...cur, pid];
                return { tradeDraft: { ...s.tradeDraft, [side]: next } };
            });
        },

        async proposeTrade(toTeam) {
            audio.click();
            const state = get();
            const fromTeam = state.getMyTeam();
            if (!state.code || !fromTeam) {
                state.pushToast('Pick a franchise first!', 'error');
                return;
            }
            const gp = Array.from(new Set(state.tradeDraft.gp));
            const rp = Array.from(new Set(state.tradeDraft.rp));
            const gc = Math.max(0, Number(state.tradeDraft.gc) || 0);
            const rc = Math.max(0, Number(state.tradeDraft.rc) || 0);

            const err = validateTradePlan({
                room: state.room,
                roomPlayers: state.roomPlayers,
                roomTeams: state.roomTeams,
                playersMap: state.playersMap,
                fromTeam,
                toTeam,
                givePids: gp,
                giveCash: gc,
                getPids: rp,
                getCash: rc,
            });
            if (err) {
                state.pushToast(err, 'error', 2800);
                return;
            }

            const res = await activeTransport.proposeTrade({
                code: state.code,
                fromTeam,
                toTeam,
                givePids: gp,
                giveCash: gc,
                getPids: rp,
                getCash: rc,
            });
            if (!res.ok) {
                state.pushToast(res.error || 'Trade proposal failed', 'error', 2800);
                return;
            }
            set({ tradeDraft: { to: toTeam, gp: [], rp: [], gc: '', rc: '' } });
            await Promise.all([
                loadSingleTable('trades'),
                loadSingleTable('room_teams'),
                loadSingleTable('room_players'),
                loadSingleTable('chat'),
            ]);
            state.pushToast(`📤 Trade proposal sent to ${toTeam}!`, 'success', 2000);
        },

        async respondTradeTeam(tradeId, approve) {
            audio.click();
            const state = get();
            const tr = state.trades.find((x) => x.id === tradeId);
            if (!tr) return;

            if (approve) {
                const giveIds = Array.from(
                    new Set(tr.give_pids ?? (tr.give_pid ? [tr.give_pid] : []))
                );
                const getIds = Array.from(
                    new Set(tr.get_pids ?? (tr.get_pid ? [tr.get_pid] : []))
                );
                const err = validateTradePlan({
                    room: state.room,
                    roomPlayers: state.roomPlayers,
                    roomTeams: state.roomTeams,
                    playersMap: state.playersMap,
                    fromTeam: tr.from_team,
                    toTeam: tr.to_team,
                    givePids: giveIds,
                    giveCash: Math.max(0, Number(tr.give_cash || 0)),
                    getPids: getIds,
                    getCash: Math.max(0, Number(tr.get_cash || 0)),
                });
                if (err) {
                    state.pushToast(`Cannot confirm trade: ${err}`, 'error', 3000);
                    return;
                }
            }

            const res = await activeTransport.respondTradeTeam(tradeId, approve);
            if (!res.ok) {
                state.pushToast(res.error || 'Trade response failed', 'error');
                return;
            }
            await get().resyncRoom();
            state.pushToast(
                approve
                    ? '✅ Confirmed! Sent to Host for final approval'
                    : '❌ Trade rejected',
                approve ? 'success' : 'error',
                2400
            );
        },

        async finalizeTradeHost(tradeId, approve) {
            audio.click();
            const state = get();
            if (!state.isHost()) {
                state.pushToast('Only the room host can finalize trades.', 'error');
                return;
            }
            const tr = state.trades.find((x) => x.id === tradeId);
            if (!tr) return;

            if (approve) {
                const giveIds = Array.from(
                    new Set(tr.give_pids ?? (tr.give_pid ? [tr.give_pid] : []))
                );
                const getIds = Array.from(
                    new Set(tr.get_pids ?? (tr.get_pid ? [tr.get_pid] : []))
                );
                const err = validateTradePlan({
                    room: state.room,
                    roomPlayers: state.roomPlayers,
                    roomTeams: state.roomTeams,
                    playersMap: state.playersMap,
                    fromTeam: tr.from_team,
                    toTeam: tr.to_team,
                    givePids: giveIds,
                    giveCash: Math.max(0, Number(tr.give_cash || 0)),
                    getPids: getIds,
                    getCash: Math.max(0, Number(tr.get_cash || 0)),
                });
                if (err) {
                    state.pushToast(`Cannot finalize trade: ${err}`, 'error', 3000);
                    return;
                }
            }

            const res = await activeTransport.finalizeTradeHost(tradeId, approve);
            if (!res.ok) {
                state.pushToast(res.error || 'Could not finalize trade', 'error', 2800);
                return;
            }
            await Promise.all([
                loadSingleTable('trades'),
                loadSingleTable('rooms'),
                loadSingleTable('room_teams'),
                loadSingleTable('room_players'),
                loadSingleTable('chat'),
            ]);
            state.pushToast(
                approve ? '🛡️ Trade finalized by Host!' : '❌ Trade rejected by Host',
                approve ? 'success' : 'error',
                2400
            );
        },

        toggleWatch(pid) {
            audio.click();
            set((s) => ({
                watchlist: s.watchlist.includes(pid)
                    ? s.watchlist.filter((x) => x !== pid)
                    : [...s.watchlist, pid],
            }));
            persistLocalStrategy();
        },

        setWatchMaxPrice(pid, maxCr) {
            audio.click();
            set((s) => {
                const nextMax = { ...s.watchMax };
                let nextWl = s.watchlist;
                if (maxCr === null || Number.isNaN(maxCr) || maxCr <= 0) {
                    delete nextMax[pid];
                } else {
                    nextMax[pid] = Number(maxCr.toFixed(2));
                    if (!nextWl.includes(pid)) nextWl = [...nextWl, pid];
                }
                return { watchMax: nextMax, watchlist: nextWl };
            });
            persistLocalStrategy();
        },

        toggleXI(team, pid) {
            audio.click();
            const { roomPlayers, playersMap, xi, imp, cap, vc } = get();
            const owned = new Set(getSquad(roomPlayers, team).map((x) => x.pid));
            let nextXi = (xi[team] || []).filter((id) => owned.has(id));
            let nextImp = (imp[team] || []).filter((id) => owned.has(id));
            const nextCap = { ...cap };
            const nextVc = { ...vc };

            if (nextXi.includes(pid)) {
                nextXi = nextXi.filter((id) => id !== pid);
                if (nextCap[team] === pid) delete nextCap[team];
                if (nextVc[team] === pid) delete nextVc[team];
            } else {
                if (nextXi.length >= 11) {
                    get().pushToast(
                        'Playing XI already has 11 players! Remove one or add to Impact Subs.',
                        'error'
                    );
                    return;
                }
                const p = playersMap[pid];
                const osCount = nextXi.filter(
                    (id) => playersMap[id]?.country && playersMap[id].country !== 'India'
                ).length;
                if (p && p.country !== 'India' && osCount >= 4) {
                    get().pushToast('IPL Playing XI allows maximum 4 Overseas players!', 'error');
                    return;
                }
                nextImp = nextImp.filter((id) => id !== pid);
                nextXi = [...nextXi, pid];
            }

            set({
                xi: { ...xi, [team]: nextXi },
                imp: { ...imp, [team]: nextImp },
                cap: nextCap,
                vc: nextVc,
            });
            persistLocalStrategy();
        },

        toggleImp(team, pid) {
            audio.click();
            const { roomPlayers, xi, imp, cap, vc } = get();
            const owned = new Set(getSquad(roomPlayers, team).map((x) => x.pid));
            let nextXi = (xi[team] || []).filter((id) => owned.has(id));
            let nextImp = (imp[team] || []).filter((id) => owned.has(id));
            const nextCap = { ...cap };
            const nextVc = { ...vc };

            if (nextImp.includes(pid)) {
                nextImp = nextImp.filter((id) => id !== pid);
            } else {
                if (nextImp.length >= 4) {
                    get().pushToast('Maximum 4 Impact Player substitutes allowed!', 'error');
                    return;
                }
                nextXi = nextXi.filter((id) => id !== pid);
                if (nextCap[team] === pid) delete nextCap[team];
                if (nextVc[team] === pid) delete nextVc[team];
                nextImp = [...nextImp, pid];
            }

            set({
                xi: { ...xi, [team]: nextXi },
                imp: { ...imp, [team]: nextImp },
                cap: nextCap,
                vc: nextVc,
            });
            persistLocalStrategy();
        },

        setCaptain(team, pid) {
            audio.click();
            set((s) => {
                const nextCap = { ...s.cap };
                const nextVc = { ...s.vc };
                if (nextCap[team] === pid) {
                    delete nextCap[team];
                } else {
                    nextCap[team] = pid;
                    if (nextVc[team] === pid) delete nextVc[team];
                }
                return { cap: nextCap, vc: nextVc };
            });
            persistLocalStrategy();
        },

        setViceCaptain(team, pid) {
            audio.click();
            set((s) => {
                const nextCap = { ...s.cap };
                const nextVc = { ...s.vc };
                if (nextVc[team] === pid) {
                    delete nextVc[team];
                } else {
                    nextVc[team] = pid;
                    if (nextCap[team] === pid) delete nextCap[team];
                }
                return { cap: nextCap, vc: nextVc };
            });
            persistLocalStrategy();
        },

        autoPickXI(team) {
            audio.click();
            const { roomPlayers, playersMap, xi, imp, cap, vc } = get();
            const roster = getSquad(roomPlayers, team)
                .slice()
                .sort((a, b) => Number(b.price) - Number(a.price));
            if (!roster.length) return;

            const picked: number[] = [];
            const used = new Set<number>();
            let os = 0;

            const canAdd = (p: Player) =>
                !used.has(p.id) && picked.length < 11 && (p.country === 'India' || os < 4);
            const addP = (p: Player) => {
                picked.push(p.id);
                used.add(p.id);
                if (p.country !== 'India') os++;
            };

            const quotas: Array<[string, number]> = [
                ['WK-Batter', 1],
                ['Batter', 4],
                ['All-rounder', 2],
                ['Bowler', 4],
            ];
            quotas.forEach(([role, lim]) => {
                let count = 0;
                for (const row of roster) {
                    const p = playersMap[row.pid];
                    if (!p) continue;
                    const match =
                        role === 'Bowler' ? /^Bowler/.test(p.role) : p.role === role;
                    if (match && count < lim && canAdd(p)) {
                        addP(p);
                        count++;
                    }
                }
            });

            for (const row of roster) {
                const p = playersMap[row.pid];
                if (p && canAdd(p)) addP(p);
            }

            const subs = roster
                .filter((row) => !used.has(row.pid))
                .slice(0, 4)
                .map((row) => row.pid);

            const nextCap = { ...cap };
            const nextVc = { ...vc };
            if (picked[0]) nextCap[team] = picked[0];
            if (picked[1]) nextVc[team] = picked[1];

            set({
                xi: { ...xi, [team]: picked },
                imp: { ...imp, [team]: subs },
                cap: nextCap,
                vc: nextVc,
            });
            persistLocalStrategy();
            get().pushToast('⚡ Best Playing XI & Impact Subs auto-picked!', 'success');
        },

        runSeasonSim() {
            audio.click();
            const { roomPlayers, roomTeams, playersMap, xi } = get();
            const active = TEAMS.map((t) => {
                const s = getSquad(roomPlayers, t);
                const r = rateTeam(roomPlayers, roomTeams, playersMap, t);
                const teamXi = (xi[t] || []).filter((id) => s.some((x) => x.pid === id));
                const xiBoost = teamXi.length >= 11 ? 6 : 0;
                const starVal = s
                    .slice()
                    .sort((a, b) => Number(b.price) - Number(a.price))
                    .slice(0, 5)
                    .reduce((acc, x) => acc + Number(x.price), 0);
                const power = r.score + xiBoost + Math.min(25, starVal * 0.35);
                return { t, n: s.length, power, p: 0, w: 0, l: 0, pts: 0, nrr: 0 };
            }).filter((x) => x.n > 0);

            if (active.length < 2) {
                get().pushToast(
                    'At least 2 teams need players before simulating a season!',
                    'error'
                );
                return;
            }

            const playMatch = (a: (typeof active)[number], b: (typeof active)[number]) => {
                const sa = a.power + (Math.random() * 36 - 18);
                const sb = b.power + (Math.random() * 36 - 18);
                const win = sa >= sb ? a : b;
                const lose = sa >= sb ? b : a;
                const margin = Math.min(1.8, 0.12 + Math.abs(sa - sb) * 0.035);
                return { win, lose, margin };
            };

            for (let i = 0; i < active.length; i++) {
                for (let j = i + 1; j < active.length; j++) {
                    for (let leg = 0; leg < 2; leg++) {
                        const m = playMatch(active[i], active[j]);
                        m.win.p++;
                        m.win.w++;
                        m.win.pts += 2;
                        m.win.nrr += m.margin;
                        m.lose.p++;
                        m.lose.l++;
                        m.lose.nrr -= m.margin;
                    }
                }
            }

            active.forEach((x) => {
                x.nrr = Number((x.nrr / Math.max(1, x.p)).toFixed(2));
            });
            active.sort(
                (a, b) => b.pts - a.pts || b.nrr - a.nrr || b.power - a.power
            );

            const playoffs: SeasonSimResult['playoffs'] = [];
            let champ = active[0].t;

            if (active.length >= 4) {
                const q1 = playMatch(active[0], active[1]);
                const el = playMatch(active[2], active[3]);
                const q2 = playMatch(q1.lose, el.win);
                const fn = playMatch(q1.win, q2.win);
                playoffs.push(
                    { stage: 'Qualifier 1', teamA: active[0].t, teamB: active[1].t, winner: q1.win.t },
                    { stage: 'Eliminator', teamA: active[2].t, teamB: active[3].t, winner: el.win.t },
                    { stage: 'Qualifier 2', teamA: q1.lose.t, teamB: el.win.t, winner: q2.win.t },
                    { stage: '🏆 IPL FINAL', teamA: q1.win.t, teamB: q2.win.t, winner: fn.win.t, isFinal: true }
                );
                champ = fn.win.t;
            } else {
                const fn = playMatch(active[0], active[1]);
                playoffs.push({
                    stage: '🏆 IPL FINAL',
                    teamA: active[0].t,
                    teamB: active[1].t,
                    winner: fn.win.t,
                    isFinal: true,
                });
                champ = fn.win.t;
            }

            audio.sold();
            set((s) => ({
                simResult: { table: active, playoffs, champ },
                confettiTick: s.confettiTick + 1,
            }));
        },

        setActiveTab(activeTab) {
            audio.click();
            set({ activeTab });
        },

        setFeedFilter(feedFilter) {
            audio.click();
            set({ feedFilter });
        },

        setModalOpen(modalOpen, tab) {
            audio.click();
            set((s) => ({ modalOpen, modalTab: tab ?? s.modalTab }));
        },

        toggleSound() {
            const next = !get().soundEnabled;
            setSoundEnabled(next);
            set({ soundEnabled: next });
            if (next) audio.bid();
        },

        cycleTheme() {
            audio.click();
            const idx = THEMES.findIndex((t) => t.id === get().theme);
            const next = THEMES[(idx + 1) % THEMES.length];
            localStorage.setItem('ipl_theme', next.id);
            set({ theme: next.id });
            applyDocumentTheme(next.id, get().getMyTeam());
            get().pushToast(`🎨 Theme: ${next.label}`, 'success', 1500);
        },

        pushToast(message, kind = 'info', durationMs = 2200) {
            const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            set((s) => ({
                toasts: [...s.toasts.slice(-2), { id, message, kind }],
            }));
            setTimeout(() => {
                get().dismissToast(id);
            }, durationMs);
        },

        dismissToast(id) {
            set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        },

        openDialog(dialog) {
            set({ dialog });
        },

        closeDialog() {
            set({ dialog: null });
        },
    };
});

