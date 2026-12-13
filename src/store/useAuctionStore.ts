import { create } from 'zustand';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { audio } from '../lib/audio';
import * as transportLib from '../lib/transport';
import {
    nextBidIncrement,
    TEAMS,
    type ChatMsg,
    type DialogConfig,
    type Member,
    type NavTab,
    type Player,
    type Room,
    type RoomMode,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
    type Trade,
} from '../types/auction';

const FALLBACK_SUPABASE_URL = 'https://bunbqappmhcuzyyjvrpv.supabase.co';
const FALLBACK_SUPABASE_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1bmJxYXBwbWhjdXp5eWp2cnB2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI4NjI2ODIsImV4cCI6MjA3ODQzODY4Mn0.3j-x_zB4T6p8L6Y4fW3k_8Q8n4X7x2s9J2h1Y8v7K4M';
const RENDER_API_BASE = 'https://ipl-auction-27.onrender.com';

const envObj = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const SUPABASE_URL = envObj.VITE_SUPABASE_URL || FALLBACK_SUPABASE_URL;
const SUPABASE_ANON_KEY = envObj.VITE_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_KEY;
const BACKEND_URL = (envObj.VITE_BACKEND_URL || RENDER_API_BASE).replace(/\/+$/, '');

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function getOrCreateUid(): string {
    try {
        const saved = localStorage.getItem('ipl_uid');
        if (saved) return saved;
        const fresh =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `u_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('ipl_uid', fresh);
        return fresh;
    } catch {
        return `u_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
}

function getSavedName(): string {
    try {
        return localStorage.getItem('ipl_player_name') || '';
    } catch {
        return '';
    }
}

function generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 5; i++) {
        out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
}

async function callBackend(path: string, body?: Record<string, unknown>): Promise<any> {
    const mod = transportLib as Record<string, any>;
    if (typeof mod.apiPost === 'function') {
        return mod.apiPost(path, body ?? {});
    }
    if (typeof mod.postRoom === 'function') {
        return mod.postRoom(path, body ?? {});
    }
    const url = path.startsWith('http')
        ? path
        : `${BACKEND_URL}${path.startsWith('/') ? path : `/${path}`}`;
    const res = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(txt || `Backend request failed (${res.status})`);
    }
    return res.json().catch(() => ({}));
}

export function getSquad(roomPlayers: RoomPlayer[], team: TeamCode): RoomPlayer[] {
    return roomPlayers.filter(
        (rp) => rp.team === team && (rp.status === 'sold' || rp.status === 'retained')
    );
}

export function getOverseasCount(
    roomPlayers: RoomPlayer[],
    players: Player[],
    team: TeamCode
): number {
    const squad = getSquad(roomPlayers, team);
    const byId = new Map(players.map((p) => [p.id, p]));
    let count = 0;
    for (const item of squad) {
        const pl = byId.get(item.player_id);
        if (pl?.is_overseas || (pl?.country && pl.country.toLowerCase() !== 'india')) {
            count++;
        }
    }
    return count;
}

export interface CreateRoomInput {
    roomName?: string;
    mode?: RoomMode;
    bidSec?: number;
}

export interface ProposeTradeInput {
    toTeam: TeamCode;
    offerPlayers: string[];
    askPlayers: string[];
    cashDiff: number;
}

export interface AuctionStore {
    uid: string;
    myName: string;
    playerName: string;
    name: string;
    roomName: string;
    mode: RoomMode;
    ai_enabled: boolean;
    late_join: boolean;
    bidSec: number;
    bid_sec: number;
    joinCode: string;
    code: string;

    room: Room | null;
    members: Member[];
    roomTeams: RoomTeam[];
    roomPlayers: RoomPlayer[];
    players: Player[];
    allPlayers: Player[];
    chat: ChatMsg[];
    messages: ChatMsg[];
    trades: Trade[];
    events: any[];

    tab: NavTab;
    activeTab: NavTab;
    selectedTeam: TeamCode | null;
    selectedPlayer: Player | null;
    modalPlayer: Player | null;
    dialog: DialogConfig | null;
    booting: boolean;
    bootStep: string;
    loading: boolean;
    error: string | null;
    serverOffsetMs: number;
    offlineAi: boolean;
    practiceMode: boolean;
    soundOn: boolean;
    theme: string;

    getMyMember: () => Member | undefined;
    getMyTeam: () => TeamCode | null;
    isAdmin: () => boolean;
    isHost: () => boolean;
    getPlayerById: (id: string | null | undefined) => Player | undefined;
    getTeamPurse: (team: TeamCode) => number;
    getTeamRtm: (team: TeamCode) => number;
    getAiTeams: () => TeamCode[];
    isTeamAi: (team: TeamCode) => boolean;

    setMyName: (name: string) => void;
    setTab: (tab: NavTab) => void;
    setActiveTab: (tab: NavTab) => void;
    setSelectedTeam: (team: TeamCode | null) => void;
    openPlayerModal: (player: Player | string | null) => void;
    closePlayerModal: () => void;
    openDialog: (config: DialogConfig) => void;
    closeDialog: () => void;
    clearError: () => void;
    toggleSound: () => void;
    setTheme: (theme: string) => void;

    boot: () => Promise<void>;
    init: () => Promise<void>;
    syncServerTime: () => Promise<void>;
    refreshRoom: (codeArg?: string) => Promise<void>;
    subscribeRoom: (code: string) => void;
    unsubscribeRoom: () => void;

    createRoom: (opts?: CreateRoomInput) => Promise<void>;
    joinRoom: (codeArg?: string) => Promise<void>;
    leaveRoom: () => Promise<void>;
    pickTeam: (team: TeamCode | null) => Promise<void>;
    releaseTeam: () => Promise<void>;
    kickMember: (memberUid: string) => Promise<void>;

    toggleRetention: (playerId: string) => Promise<void>;
    lockRetention: () => Promise<void>;
    startAuctionPhase: () => Promise<void>;
    startAuction: () => Promise<void>;

    placeBid: (customAmount?: number) => Promise<void>;
    tickAuction: () => Promise<void>;
    pauseAuction: () => Promise<void>;
    resumeAuction: () => Promise<void>;
    skipPlayer: () => Promise<void>;
    nextPlayer: () => Promise<void>;
    sellNow: () => Promise<void>;
    markUnsold: () => Promise<void>;
    undoLastSale: () => Promise<void>;
    endAuction: () => Promise<void>;
    updateRoomSettings: (patch: Partial<Room>) => Promise<void>;
    respondRtm: (useRtm: boolean) => Promise<void>;

    sendChat: (text: string) => Promise<void>;
    proposeTrade: (payload: ProposeTradeInput) => Promise<void>;
    respondTrade: (
        tradeId: string,
        action: 'accept' | 'reject' | 'cancel' | 'host_approve' | 'host_reject'
    ) => Promise<void>;

    startOfflineAi: () => void;
    startPractice: () => void;
    setScreen: (screen: string) => void;
}

let activeChannel: RealtimeChannel | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

export const useAuctionStore = create<AuctionStore>((set, get) => ({
    uid: getOrCreateUid(),
    myName: getSavedName(),
    playerName: getSavedName(),
    name: getSavedName(),
    roomName: 'IPL Mega Auction 2027',
    mode: 'ai',
    ai_enabled: true,
    late_join: true,
    bidSec: 8,
    bid_sec: 8,
    joinCode: '',
    code: '',

    room: null,
    members: [],
    roomTeams: [],
    roomPlayers: [],
    players: [],
    allPlayers: [],
    chat: [],
    messages: [],
    trades: [],
    events: [],

    tab: 'live',
    activeTab: 'live',
    selectedTeam: null,
    selectedPlayer: null,
    modalPlayer: null,
    dialog: null,
    booting: false,
    bootStep: '',
    loading: false,
    error: null,
    serverOffsetMs: 0,
    offlineAi: false,
    practiceMode: false,
    soundOn: true,
    theme: 'dark',

    // ==================== SELECTORS ====================
    getMyMember: () => {
        const { members, uid } = get();
        return members.find((m) => m.uid === uid && !m.removed);
    },

    getMyTeam: () => {
        const me = get().getMyMember();
        return me?.team ?? null;
    },

    isAdmin: () => {
        const { room, uid } = get();
        return Boolean(room && room.admin === uid);
    },

    isHost: () => {
        const { room, uid } = get();
        return Boolean(room && room.admin === uid);
    },

    getPlayerById: (id) => {
        if (!id) return undefined;
        return get().players.find((p) => p.id === id);
    },

    getTeamPurse: (team) => {
        const rt = get().roomTeams.find((x) => x.team === team);
        return Number(rt?.purse ?? 120);
    },

    getTeamRtm: (team) => {
        const rt = get().roomTeams.find((x) => x.team === team);
        return Number(rt?.rtm_left ?? 0);
    },

    getAiTeams: () => {
        const { room, members } = get();
        if (!room) return [];
        const isAi = room.mode === 'ai' || Boolean(room.ai_enabled);
        if (!isAi) return [];
        const activeHumans = members.filter((m) => !m.removed && m.team);
        return TEAMS.filter((t) => !activeHumans.some((m) => m.team === t));
    },

    isTeamAi: (team) => {
        return get().getAiTeams().includes(team);
    },

    // ==================== UI & NAVIGATION ====================
    setMyName: (rawName) => {
        const clean = rawName.trim();
        try {
            localStorage.setItem('ipl_player_name', clean);
        } catch {
            // ignore storage errors
        }
        set({ myName: clean, playerName: clean, name: clean });
    },

    setTab: (tab) => set({ tab, activeTab: tab }),
    setActiveTab: (tab) => set({ tab, activeTab: tab }),
    setSelectedTeam: (selectedTeam) => set({ selectedTeam }),

    openPlayerModal: (playerOrId) => {
        if (!playerOrId) {
            set({ selectedPlayer: null, modalPlayer: null });
            return;
        }
        const player =
            typeof playerOrId === 'string'
                ? get().players.find((p) => p.id === playerOrId) ?? null
                : playerOrId;
        set({ selectedPlayer: player, modalPlayer: player });
    },

    closePlayerModal: () => set({ selectedPlayer: null, modalPlayer: null }),
    openDialog: (dialog) => set({ dialog }),
    closeDialog: () => set({ dialog: null }),
    clearError: () => set({ error: null }),
    toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
    setTheme: (theme) => set({ theme }),

    // ==================== BOOT, INIT & REALTIME ====================
    boot: async () => {
        await get().init();
    },

    init: async () => {
        set({ booting: true, bootStep: 'Loading player pool...' });
        try {
            try {
                const { data } = await supabase
                    .from('players')
                    .select('*')
                    .order('set_no', { ascending: true })
                    .order('base_price', { ascending: false });
                if (Array.isArray(data) && data.length > 0) {
                    set({ players: data as Player[], allPlayers: data as Player[] });
                }
            } catch {
                // ignore initial catalog load errors
            }

            set({ bootStep: 'Syncing server clock...' });
            await get().syncServerTime();

            try {
                const savedCode = localStorage.getItem('ipl_room_code');
                if (savedCode) {
                    set({ bootStep: 'Reconnecting to room...' });
                    await get().refreshRoom(savedCode);
                    if (get().room) {
                        get().subscribeRoom(savedCode);
                    }
                }
            } catch {
                // ignore restore errors
            }
        } finally {
            set({ booting: false, bootStep: '' });
        }
    },

    syncServerTime: async () => {
        try {
            const t0 = Date.now();
            const res = await callBackend('/time');
            const t1 = Date.now();
            const serverTs = Number(res?.now ?? res?.server_time ?? res?.ts ?? 0);
            if (serverTs > 0) {
                const midpoint = (t0 + t1) / 2;
                set({ serverOffsetMs: serverTs - midpoint });
            }
        } catch {
            // keep 0 offset if server is waking up
        }
    },

    refreshRoom: async (codeArg) => {
        const targetCode = (codeArg || get().room?.code || '').trim().toUpperCase();
        if (!targetCode) return;

        const [roomRes, memRes, teamRes, rpRes, chatRes, tradeRes] = await Promise.all([
            supabase.from('rooms').select('*').eq('code', targetCode).maybeSingle(),
            supabase.from('room_members').select('*').eq('room_code', targetCode),
            supabase.from('room_teams').select('*').eq('room_code', targetCode),
            supabase.from('room_players').select('*').eq('room_code', targetCode),
            supabase
                .from('room_chat')
                .select('*')
                .eq('room_code', targetCode)
                .order('created_at', { ascending: true })
                .limit(120),
            supabase
                .from('room_trades')
                .select('*')
                .eq('room_code', targetCode)
                .order('created_at', { ascending: false }),
        ]);

        if (!roomRes.data) {
            set({ room: null });
            return;
        }

        const chatList = (chatRes.data ?? []) as ChatMsg[];
        set({
            room: roomRes.data as Room,
            members: (memRes.data ?? []) as Member[],
            roomTeams: (teamRes.data ?? []) as RoomTeam[],
            roomPlayers: (rpRes.data ?? []) as RoomPlayer[],
            chat: chatList,
            messages: chatList,
            trades: (tradeRes.data ?? []) as Trade[],
        });
    },

    subscribeRoom: (roomCode) => {
        get().unsubscribeRoom();
        const cleanCode = roomCode.trim().toUpperCase();
        if (!cleanCode) return;

        activeChannel = supabase
            .channel(`room_${cleanCode}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${cleanCode}` },
                () => {
                    void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'room_members',
                    filter: `room_code=eq.${cleanCode}`,
                },
                () => {
                    void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'room_teams',
                    filter: `room_code=eq.${cleanCode}`,
                },
                () => {
                    void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'room_players',
                    filter: `room_code=eq.${cleanCode}`,
                },
                () => {
                    void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'room_chat',
                    filter: `room_code=eq.${cleanCode}`,
                },
                () => {
                    void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'room_trades',
                    filter: `room_code=eq.${cleanCode}`,
                },
                () => {
                    void get().refreshRoom(cleanCode);
                }
            )
            .subscribe();

        pollTimer = setInterval(() => {
            const r = get().room;
            if (!r) return;
            void get().refreshRoom(cleanCode);
            if (r.status === 'live') {
                void get().tickAuction();
            }
        }, 2000);
    },

    unsubscribeRoom: () => {
        if (activeChannel) {
            void supabase.removeChannel(activeChannel);
            activeChannel = null;
        }
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    },

    // ==================== ROOM CREATION & MID-AUCTION JOIN ====================
    createRoom: async (opts) => {
        const state = get();
        const cleanName = (state.myName || state.playerName || state.name || '').trim();
        if (!cleanName) {
            throw new Error('Please enter your manager name first');
        }

        const chosenMode: RoomMode = opts?.mode || state.mode || 'ai';
        const isAi = chosenMode === 'ai';
        const chosenBidSec = Number(opts?.bidSec || state.bidSec || 8);
        const chosenRoomName = (
            opts?.roomName ||
            state.roomName ||
            'IPL Mega Auction 2027'
        ).trim();

        set({ loading: true, error: null });
        try {
            const newCode = generateRoomCode();
            const { data: roomRow, error: roomErr } = await supabase
                .from('rooms')
                .insert({
                    code: newCode,
                    name: chosenRoomName,
                    admin: state.uid,
                    mode: chosenMode,
                    ai_enabled: isAi,
                    late_join: true,
                    bid_sec: chosenBidSec,
                    status: 'lobby',
                    phase: chosenMode === 'm2' ? 'retention' : 'auction',
                    cur_player: null,
                    cur_bid: 0,
                    cur_team: null,
                    bid_end: null,
                })
                .select()
                .single();

            if (roomErr || !roomRow) {
                throw new Error(roomErr?.message || 'Failed to create room');
            }

            const teamRows = TEAMS.map((team) => ({
                room_code: newCode,
                team,
                purse: 120,
                rtm_left: chosenMode === 'm2' ? 6 : 0,
                ret_done: chosenMode !== 'm2',
            }));
            await supabase.from('room_teams').insert(teamRows);

            let catalog = get().players;
            if (!catalog.length) {
                const { data: pData } = await supabase
                    .from('players')
                    .select('*')
                    .order('set_no', { ascending: true })
                    .order('base_price', { ascending: false });
                catalog = (pData ?? []) as Player[];
                set({ players: catalog, allPlayers: catalog });
            }

            if (catalog.length > 0) {
                const rpRows = catalog.map((p, idx) => ({
                    room_code: newCode,
                    player_id: p.id,
                    team: null,
                    sold_price: 0,
                    status: 'upcoming' as const,
                    is_retained: false,
                    is_rtm: false,
                    set_no: p.set_no ?? 1,
                    order_no: p.order_no ?? idx + 1,
                }));
                await supabase.from('room_players').insert(rpRows);
            }

            await supabase.from('room_members').insert({
                room_code: newCode,
                uid: state.uid,
                name: cleanName,
                team: null,
                is_admin: true,
                removed: false,
            });

            try {
                localStorage.setItem('ipl_room_code', newCode);
            } catch {
                // ignore storage errors
            }

            await get().refreshRoom(newCode);
            get().subscribeRoom(newCode);
        } catch (err: any) {
            set({ error: err?.message || 'Failed to create room' });
            throw err;
        } finally {
            set({ loading: false });
        }
    },

    joinRoom: async (codeArg) => {
        const state = get();
        const cleanName = (state.myName || state.playerName || state.name || '').trim();
        const cleanCode = (codeArg || state.joinCode || state.code || '')
            .trim()
            .toUpperCase();

        if (!cleanName) throw new Error('Please enter your manager name first');
        if (cleanCode.length < 4) throw new Error('Enter a valid room code');

        set({ loading: true, error: null });
        try {
            const { data: roomRow, error: roomErr } = await supabase
                .from('rooms')
                .select('*')
                .eq('code', cleanCode)
                .maybeSingle();

            if (roomErr || !roomRow) {
                throw new Error('Room not found. Check the room code.');
            }

            const r = roomRow as Room;
            if (r.status === 'ended') {
                throw new Error('This auction has already ended.');
            }

            const isAiRoom = r.mode === 'ai' || Boolean(r.ai_enabled);
            if (r.status !== 'lobby' && !r.late_join && !isAiRoom) {
                throw new Error('Auction already started and late join is disabled.');
            }

            const { data: existingMember } = await supabase
                .from('room_members')
                .select('*')
                .eq('room_code', cleanCode)
                .eq('uid', state.uid)
                .maybeSingle();

            if (existingMember) {
                if (existingMember.removed) {
                    throw new Error('You were removed from this room by the host.');
                }
                await supabase
                    .from('room_members')
                    .update({ name: cleanName })
                    .eq('id', existingMember.id);
            } else {
                const { error: joinErr } = await supabase.from('room_members').insert({
                    room_code: cleanCode,
                    uid: state.uid,
                    name: cleanName,
                    team: null,
                    is_admin: r.admin === state.uid,
                    removed: false,
                });
                if (joinErr) throw new Error(joinErr.message);

                if (r.status !== 'lobby' && isAiRoom) {
                    await supabase.from('room_chat').insert({
                        room_code: cleanCode,
                        uid: 'system',
                        name: 'System',
                        text: `👋 ${cleanName} joined mid-auction! Tap TAKE OVER on any AI team to play.`,
                        is_system: true,
                    });
                }
            }

            try {
                localStorage.setItem('ipl_room_code', cleanCode);
            } catch {
                // ignore storage errors
            }

            await get().refreshRoom(cleanCode);
            get().subscribeRoom(cleanCode);
        } catch (err: any) {
            set({ error: err?.message || 'Failed to join room' });
            throw err;
        } finally {
            set({ loading: false });
        }
    },

    leaveRoom: async () => {
        const { room, uid } = get();
        get().unsubscribeRoom();
        try {
            localStorage.removeItem('ipl_room_code');
        } catch {
            // ignore storage errors
        }
        if (room) {
            await supabase
                .from('room_members')
                .delete()
                .eq('room_code', room.code)
                .eq('uid', uid);
        }
        set({
            room: null,
            members: [],
            roomTeams: [],
            roomPlayers: [],
            chat: [],
            messages: [],
            trades: [],
            events: [],
            tab: 'live',
            activeTab: 'live',
            error: null,
        });
    },

    // ==================== TEAM PICK & MID-AUCTION AI TAKEOVER ====================
    pickTeam: async (team) => {
        const { room, uid, members, myName } = get();
        if (!room) return;

        if (team) {
            const takenByHuman = members.find(
                (m) => !m.removed && m.team === team && m.uid !== uid
            );
            if (takenByHuman) {
                throw new Error(`${team} is already controlled by ${takenByHuman.name}`);
            }
        }

        const prevTeam = get().getMyTeam();
        const { error: updErr } = await supabase
            .from('room_members')
            .update({ team })
            .eq('room_code', room.code)
            .eq('uid', uid);

        if (updErr) {
            throw new Error(updErr.message);
        }

        const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
        if (team && isAiRoom && (room.status === 'live' || room.status === 'paused')) {
            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'System',
                text: `🤖 AI HANDOVER: ${myName || 'A player'} took over ${team} from AI!`,
                is_system: true,
            });
        }

        try {
            await callBackend(`/rooms/${room.code}/pick-team`, {
                uid,
                team,
                prev_team: prevTeam,
            });
        } catch {
            // backend sync is best-effort; Supabase state is already updated
        }

        await get().refreshRoom(room.code);
    },

    releaseTeam: async () => {
        await get().pickTeam(null);
    },

    kickMember: async (memberUid) => {
        const { room, uid } = get();
        if (!room || room.admin !== uid || memberUid === uid) return;
        await supabase
            .from('room_members')
            .update({ removed: true, team: null })
            .eq('room_code', room.code)
            .eq('uid', memberUid);
        await get().refreshRoom(room.code);
    },

    // ==================== RETENTION & START AUCTION ====================
    toggleRetention: async (playerId) => {
        const { room, roomPlayers, players, roomTeams } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam) return;

        const existing = roomPlayers.find(
            (rp) => rp.player_id === playerId && rp.team === myTeam && rp.is_retained
        );
        const rt = roomTeams.find((t) => t.team === myTeam);
        const currentRetained = roomPlayers.filter(
            (rp) => rp.team === myTeam && rp.is_retained
        );

        if (existing) {
            await supabase
                .from('room_players')
                .update({ team: null, status: 'upcoming', is_retained: false, sold_price: 0 })
                .eq('room_code', room.code)
                .eq('player_id', playerId);

            if (rt) {
                await supabase
                    .from('room_teams')
                    .update({
                        purse: Number(rt.purse) + Number(existing.sold_price || 0),
                        rtm_left: Math.min(6, Number(rt.rtm_left ?? 0) + 1),
                    })
                    .eq('room_code', room.code)
                    .eq('team', myTeam);
            }
        } else {
            if (currentRetained.length >= 6) {
                throw new Error('Maximum 6 retentions allowed per franchise');
            }
            const pl = players.find((p) => p.id === playerId);
            const cost = Math.max(4, Number(pl?.base_price ?? 2));
            if (rt && Number(rt.purse) < cost) {
                throw new Error('Insufficient purse for retention');
            }

            await supabase
                .from('room_players')
                .update({
                    team: myTeam,
                    status: 'retained',
                    is_retained: true,
                    sold_price: cost,
                })
                .eq('room_code', room.code)
                .eq('player_id', playerId);

            if (rt) {
                await supabase
                    .from('room_teams')
                    .update({
                        purse: Number(rt.purse) - cost,
                        rtm_left: Math.max(0, Number(rt.rtm_left ?? 6) - 1),
                    })
                    .eq('room_code', room.code)
                    .eq('team', myTeam);
            }
        }

        await get().refreshRoom(room.code);
    },

    lockRetention: async () => {
        const { room } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam) return;
        await supabase
            .from('room_teams')
            .update({ ret_done: true })
            .eq('room_code', room.code)
            .eq('team', myTeam);
        await get().refreshRoom(room.code);
    },

    startAuctionPhase: async () => {
        await get().startAuction();
    },

    startAuction: async () => {
        const { room, uid, roomPlayers, players } = get();
        if (!room || room.admin !== uid) return;

        set({ loading: true, error: null });
        try {
            const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
            const upcoming = [...roomPlayers]
                .filter((rp) => rp.status === 'upcoming')
                .sort((a, b) => (a.order_no ?? 0) - (b.order_no ?? 0));

            const firstRp = upcoming[0] ?? null;
            const firstPl = firstRp
                ? players.find((p) => p.id === firstRp.player_id)
                : undefined;
            const startBid = Number(firstPl?.base_price ?? 0.5);
            const bidEnd = firstRp
                ? new Date(Date.now() + Number(room.bid_sec || 8) * 1000).toISOString()
                : null;

            await supabase
                .from('rooms')
                .update({
                    status: 'live',
                    phase: 'auction',
                    ai_enabled: isAiRoom,
                    late_join: true,
                    cur_player: firstRp?.player_id ?? null,
                    cur_bid: startBid,
                    cur_team: null,
                    bid_end: bidEnd,
                })
                .eq('code', room.code);

            if (firstRp) {
                await supabase
                    .from('room_players')
                    .update({ status: 'live' })
                    .eq('room_code', room.code)
                    .eq('player_id', firstRp.player_id);
            }

            try {
                await callBackend(`/rooms/${room.code}/start`, { uid });
            } catch {
                // ignore if Render is still waking up
            }

            await get().refreshRoom(room.code);
        } finally {
            set({ loading: false });
        }
    },

    // ==================== LIVE BIDDING & HOST CONTROLS ====================
    placeBid: async (customAmount) => {
        const { room, uid, serverOffsetMs } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam || room.status !== 'live' || !room.cur_player) return;

        const currentBid = Number(room.cur_bid || 0);
        const nextBid =
            typeof customAmount === 'number'
                ? customAmount
                : room.cur_team
                    ? Number((currentBid + nextBidIncrement(currentBid)).toFixed(2))
                    : currentBid;

        const purse = get().getTeamPurse(myTeam);
        if (nextBid > purse) {
            throw new Error(`Not enough purse (${purse} Cr left)`);
        }

        audio.click();
        const bidEnd = new Date(
            Date.now() + serverOffsetMs + Number(room.bid_sec || 8) * 1000
        ).toISOString();

        await supabase
            .from('rooms')
            .update({
                cur_bid: nextBid,
                cur_team: myTeam,
                bid_end: bidEnd,
            })
            .eq('code', room.code);

        try {
            await callBackend(`/rooms/${room.code}/bid`, {
                uid,
                team: myTeam,
                amount: nextBid,
            });
        } catch {
            // Supabase update already applied
        }

        await get().refreshRoom(room.code);
    },

    tickAuction: async () => {
        const { room } = get();
        if (!room || room.status !== 'live') return;
        try {
            await callBackend(`/rooms/${room.code}/tick`, {});
        } catch {
            // silent background tick
        }
    },

    pauseAuction: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        await supabase.from('rooms').update({ status: 'paused' }).eq('code', room.code);
        try {
            await callBackend(`/rooms/${room.code}/pause`, { uid });
        } catch {
            // ignore
        }
        await get().refreshRoom(room.code);
    },

    resumeAuction: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        const bidEnd = new Date(
            Date.now() + Number(room.bid_sec || 8) * 1000
        ).toISOString();
        await supabase
            .from('rooms')
            .update({ status: 'live', bid_end: bidEnd })
            .eq('code', room.code);
        try {
            await callBackend(`/rooms/${room.code}/resume`, { uid });
        } catch {
            // ignore
        }
        await get().refreshRoom(room.code);
    },

    skipPlayer: async () => {
        await get().markUnsold();
    },

    nextPlayer: async () => {
        const { room, uid, roomPlayers, players } = get();
        if (!room || room.admin !== uid) return;

        const upcoming = [...roomPlayers]
            .filter((rp) => rp.status === 'upcoming')
            .sort((a, b) => (a.order_no ?? 0) - (b.order_no ?? 0));

        const nextRp = upcoming[0] ?? null;
        if (!nextRp) {
            await supabase
                .from('rooms')
                .update({ status: 'ended', cur_player: null, bid_end: null })
                .eq('code', room.code);
            await get().refreshRoom(room.code);
            return;
        }

        const pl = players.find((p) => p.id === nextRp.player_id);
        const startBid = Number(pl?.base_price ?? 0.5);
        const bidEnd = new Date(
            Date.now() + Number(room.bid_sec || 8) * 1000
        ).toISOString();

        await supabase
            .from('room_players')
            .update({ status: 'live' })
            .eq('room_code', room.code)
            .eq('player_id', nextRp.player_id);

        await supabase
            .from('rooms')
            .update({
                status: 'live',
                phase: 'auction',
                cur_player: nextRp.player_id,
                cur_bid: startBid,
                cur_team: null,
                bid_end: bidEnd,
            })
            .eq('code', room.code);

        await get().refreshRoom(room.code);
    },

    sellNow: async () => {
        const { room, uid, roomTeams } = get();
        if (!room || room.admin !== uid || !room.cur_player) return;

        if (!room.cur_team) {
            await get().markUnsold();
            return;
        }

        const buyer = room.cur_team;
        const price = Number(room.cur_bid || 0);
        const rt = roomTeams.find((t) => t.team === buyer);

        await supabase
            .from('room_players')
            .update({
                team: buyer,
                sold_price: price,
                status: 'sold',
            })
            .eq('room_code', room.code)
            .eq('player_id', room.cur_player);

        if (rt) {
            await supabase
                .from('room_teams')
                .update({ purse: Math.max(0, Number(rt.purse) - price) })
                .eq('room_code', room.code)
                .eq('team', buyer);
        }

        await get().nextPlayer();
    },

    markUnsold: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid || !room.cur_player) return;

        await supabase
            .from('room_players')
            .update({ status: 'unsold', team: null, sold_price: 0 })
            .eq('room_code', room.code)
            .eq('player_id', room.cur_player);

        await get().nextPlayer();
    },

    undoLastSale: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        try {
            await callBackend(`/rooms/${room.code}/undo`, { uid });
        } catch {
            // ignore
        }
        await get().refreshRoom(room.code);
    },

    endAuction: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        await supabase
            .from('rooms')
            .update({ status: 'ended', cur_player: null, bid_end: null })
            .eq('code', room.code);
        await get().refreshRoom(room.code);
    },

    updateRoomSettings: async (patch) => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        await supabase.from('rooms').update(patch).eq('code', room.code);
        await get().refreshRoom(room.code);
    },

    respondRtm: async (useRtm) => {
        const { room, uid } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam) return;
        try {
            await callBackend(`/rooms/${room.code}/rtm`, {
                uid,
                team: myTeam,
                use_rtm: useRtm,
            });
        } catch {
            // ignore
        }
        await get().refreshRoom(room.code);
    },

    // ==================== CHAT & TRADES ====================
    sendChat: async (text) => {
        const { room, uid, myName } = get();
        const clean = text.trim();
        if (!room || !clean) return;
        const myTeam = get().getMyTeam();
        await supabase.from('room_chat').insert({
            room_code: room.code,
            uid,
            name: myName || 'Manager',
            team: myTeam,
            text: clean,
            is_system: false,
        });
        await get().refreshRoom(room.code);
    },

    proposeTrade: async ({ toTeam, offerPlayers, askPlayers, cashDiff }) => {
        const { room } = get();
        const fromTeam = get().getMyTeam();
        if (!room || !fromTeam) return;
        await supabase.from('room_trades').insert({
            room_code: room.code,
            from_team: fromTeam,
            to_team: toTeam,
            offer_players: offerPlayers,
            ask_players: askPlayers,
            cash_diff: cashDiff,
            status: 'pending',
        });
        await get().refreshRoom(room.code);
    },

    respondTrade: async (tradeId, action) => {
        const { room } = get();
        if (!room) return;
        const statusMap: Record<typeof action, Trade['status']> = {
            accept: 'accepted',
            reject: 'rejected',
            cancel: 'cancelled',
            host_approve: 'accepted',
            host_reject: 'rejected',
        };
        await supabase
            .from('room_trades')
            .update({ status: statusMap[action] })
            .eq('id', tradeId);
        await get().refreshRoom(room.code);
    },

    // ==================== OFFLINE / PRACTICE MODES ====================
    startOfflineAi: () => {
        set({ offlineAi: true, practiceMode: false });
    },

    startPractice: () => {
        set({ practiceMode: true, offlineAi: false });
    },

    setScreen: (screen) => {
        if (screen === 'offline_ai') set({ offlineAi: true, practiceMode: false });
        if (screen === 'practice') set({ practiceMode: true, offlineAi: false });
    },
}));