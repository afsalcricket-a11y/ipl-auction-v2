import { create } from 'zustand';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { audio } from '../lib/audio';
import { pickBestAiDecision } from '../lib/aiBrain';
import * as transportLib from '../lib/transport';
import {
    nextBidIncrement,
    RET_PLANS,
    TEAMS,
    type AuctionMode,
    type ChatMessage,
    type ConnectionStatus,
    type DialogConfig,
    type FeedFilter,
    type Member,
    type ModalTab,
    type NavTab,
    type Player,
    type ReactKey,
    type RetentionPlan,
    type RetentionPlanKey,
    type RetentionRow,
    type RetLockRow,
    type Room,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
    type TeamCounts,
    type TeamRating,
    type ToastItem,
    type ToastKind,
    type Trade,
} from '../types/auction';

const FALLBACK_SUPABASE_URL = 'https://bunbqappmhcuzyyjvrpv.supabase.co';
const FALLBACK_SUPABASE_KEY = 'sb_publishable_Vk_N_FRdKWzNxrIQnWraOg_t5OJkzs8';
const RENDER_API_BASE = 'https://ipl-auction-27.onrender.com';

const envObj = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const SUPABASE_URL = envObj.VITE_SUPABASE_URL || FALLBACK_SUPABASE_URL;
const SUPABASE_ANON_KEY = envObj.VITE_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_KEY;
const BACKEND_URL = (envObj.VITE_BACKEND_URL || RENDER_API_BASE).replace(/\/+$/, '');

export const supabase: SupabaseClient =
    (transportLib as any).sb ?? createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const DEFAULT_FALLBACK_PLAYERS: Player[] = [
    { id: 1, name: 'Virat Kohli', role: 'Batter', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 1, set_name: 'Marquee Set 1', team26: 'RCB', rating: 96 },
    { id: 2, name: 'Jasprit Bumrah', role: 'Bowler (pace)', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 2, set_name: 'Marquee Set 1', team26: 'MI', rating: 97 },
    { id: 3, name: 'Rohit Sharma', role: 'Batter', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 3, set_name: 'Marquee Set 1', team26: 'MI', rating: 93 },
    { id: 4, name: 'Hardik Pandya', role: 'All-rounder', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 4, set_name: 'Marquee Set 1', team26: 'MI', rating: 92 },
    { id: 5, name: 'Suryakumar Yadav', role: 'Batter', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 5, set_name: 'Marquee Set 1', team26: 'MI', rating: 94 },
    { id: 6, name: 'MS Dhoni', role: 'WK-Batter', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 6, set_name: 'Marquee Set 1', team26: 'CSK', rating: 90 },
    { id: 7, name: 'Ruturaj Gaikwad', role: 'Batter', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 7, set_name: 'Marquee Set 1', team26: 'CSK', rating: 89 },
    { id: 8, name: 'Ravindra Jadeja', role: 'All-rounder', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 8, set_name: 'Marquee Set 1', team26: 'CSK', rating: 91 },
    { id: 9, name: 'Heinrich Klaasen', role: 'WK-Batter', country: 'South Africa', is_overseas: true, base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 9, set_name: 'Marquee Set 1', team26: 'SRH', rating: 93 },
    { id: 10, name: 'Pat Cummins', role: 'Bowler (pace)', country: 'Australia', is_overseas: true, base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 10, set_name: 'Marquee Set 1', team26: 'SRH', rating: 92 },
    { id: 11, name: 'Rashid Khan', role: 'Bowler (spin)', country: 'Afghanistan', is_overseas: true, base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 11, set_name: 'Marquee Set 1', team26: 'GT', rating: 95 },
    { id: 12, name: 'Shubman Gill', role: 'Batter', country: 'India', base: 2, base_price: 2, set_no: 1, set_order: 1, order_no: 12, set_name: 'Marquee Set 1', team26: 'GT', rating: 91 },
];

const PLAN_SLABS: Partial<Record<RetentionPlanKey, number[]>> = {
    '18_14_11': [18, 14, 11, 18, 14, 8],
    '18_14_8': [18, 14, 8, 18, 14, 8],
};

export function getActivePlan(room?: Room | null, selectedPlan?: RetentionPlanKey): RetentionPlan {
    const key: RetentionPlanKey =
        (selectedPlan && RET_PLANS[selectedPlan] ? selectedPlan : undefined) ||
        (room?.ret_plan && RET_PLANS[room.ret_plan] ? room.ret_plan : '18_14_11');
    return RET_PLANS[key];
}

export function getCapHit(
    plan: RetentionPlan,
    cappedIndex: number,
    player?: Player | null
): number {
    if (player?.uncapped) return plan.uncappedCost ?? 4;
    const slabs = PLAN_SLABS[plan.key] ?? plan.slabs ?? [18, 14, 11, 18, 14, 8];
    return slabs[cappedIndex] ?? 8;
}

export function getTeamRtm(
    roomTeams: RoomTeam[],
    team: TeamCode,
    retention?: RetentionRow[],
    plan?: RetentionPlan
): number {
    const rt = roomTeams.find((x) => x.team === team);
    if (rt && typeof rt.rtm === 'number') return rt.rtm;
    if (rt && typeof rt.rtm_left === 'number') return rt.rtm_left;
    const maxRtm = plan?.maxRtm ?? plan?.maxRet ?? 6;
    const used = (retention ?? []).filter((r) => r.team === team).length;
    return Math.max(0, maxRtm - used);
}

export function getSquad(
    roomPlayers: RoomPlayer[] | undefined | null,
    teamOrMap: TeamCode | Record<string, Player> | null | undefined,
    maybeTeamOrMap?: TeamCode | Record<string, Player> | Player[] | RetentionRow[],
    maybeRetention?: RetentionRow[]
): (RoomPlayer & { player?: Player; pid: any; price: number })[] {
    if (!roomPlayers) return [];

    let team: TeamCode | null = null;
    let pMap: Record<string, Player> = {};
    let retention: RetentionRow[] = maybeRetention ?? [];

    if (typeof teamOrMap === 'string') {
        team = teamOrMap as TeamCode;
        if (Array.isArray(maybeTeamOrMap)) {
            if (maybeTeamOrMap.length > 0 && 'name' in maybeTeamOrMap[0]) {
                pMap = Object.fromEntries((maybeTeamOrMap as Player[]).map((p) => [String(p.id), p]));
            } else {
                retention = maybeTeamOrMap as RetentionRow[];
            }
        } else if (maybeTeamOrMap && typeof maybeTeamOrMap === 'object') {
            pMap = maybeTeamOrMap as Record<string, Player>;
        }
    } else if (teamOrMap && typeof teamOrMap === 'object') {
        pMap = teamOrMap as Record<string, Player>;
        if (typeof maybeTeamOrMap === 'string') {
            team = maybeTeamOrMap as TeamCode;
        }
    }

    if (!team) return [];

    const seen = new Set<string>();
    const out: (RoomPlayer & { player?: Player; pid: any; price: number })[] = [];

    for (const rp of roomPlayers) {
        if (rp.team === team && (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained)) {
            const pid = rp.pid ?? rp.player_id;
            const key = String(pid ?? '');
            if (!key || seen.has(key)) continue;
            seen.add(key);
            const price = Number(rp.price ?? rp.sold_price ?? 0);
            out.push({
                ...rp,
                pid,
                player_id: key,
                price,
                sold_price: price,
                player: pMap[key],
            });
        }
    }

    for (const ret of retention) {
        if (ret.team === team) {
            const key = String(ret.pid);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            const price = Number((ret as any).cost ?? (ret as any).price ?? 0);
            out.push({
                room_code: (ret as any).room_code ?? '',
                player_id: key,
                pid: ret.pid,
                team,
                sold_price: price,
                price,
                status: 'retained',
                is_retained: true,
                player: pMap[key],
            });
        }
    }

    return out;
}

export function getTeamCounts(
    roomPlayers: RoomPlayer[],
    playersMapOrTeam: Record<string, Player> | TeamCode,
    teamOrRetention?: TeamCode | RetentionRow[],
    retentionArg?: RetentionRow[]
): TeamCounts {
    const playersMap: Record<string, Player> =
        typeof playersMapOrTeam === 'object' && playersMapOrTeam !== null
            ? playersMapOrTeam
            : {};
    const team: TeamCode = (
        typeof playersMapOrTeam === 'string' ? playersMapOrTeam : teamOrRetention
    ) as TeamCode;
    const retention: RetentionRow[] = Array.isArray(teamOrRetention)
        ? teamOrRetention
        : retentionArg ?? [];

    const counts: TeamCounts = {
        total: 0,
        n: 0,
        overseas: 0,
        os: 0,
        indian: 0,
        bat: 0,
        bowl: 0,
        ar: 0,
        wk: 0,
        pace: 0,
        spin: 0,
    };
    const seen = new Set<string>();

    const addPlayer = (pid: number | string) => {
        const key = String(pid);
        if (!key || seen.has(key)) return;
        seen.add(key);
        counts.total++;
        counts.n++;
        const p = playersMap[key];
        if (!p) {
            counts.indian++;
            return;
        }
        const isOs =
            Boolean(p.is_overseas) || Boolean(p.country && p.country.toLowerCase() !== 'india');
        if (isOs) {
            counts.overseas++;
            counts.os++;
        } else {
            counts.indian++;
        }

        const r = (p.role || '').toUpperCase();
        if (r === 'BAT' || r === 'BATTER') counts.bat++;
        else if (r === 'BOWL' || r.startsWith('BOWLER')) counts.bowl++;
        else if (r === 'AR' || r === 'ALL-ROUNDER') counts.ar++;
        else if (r === 'WK' || r === 'WK-BATTER') counts.wk++;

        const bowlType = String((p as any).bowl_type ?? (p as any).style ?? p.role ?? '').toLowerCase();
        if (r === 'BOWL' || r.startsWith('BOWLER') || r === 'AR' || r === 'ALL-ROUNDER') {
            if (bowlType.includes('spin') || bowlType.includes('orthodox') || bowlType.includes('leg')) {
                counts.spin++;
            } else {
                counts.pace++;
            }
        }
    };

    for (const rp of roomPlayers ?? []) {
        if (rp.team === team && (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained)) {
            addPlayer(rp.pid ?? rp.player_id ?? '');
        }
    }
    for (const ret of retention) {
        if (ret.team === team) {
            addPlayer(ret.pid);
        }
    }
    return counts;
}

export function getSafeBid(
    roomTeams: RoomTeam[],
    roomPlayers: RoomPlayer[],
    playersMap: Record<string, Player>,
    team: TeamCode,
    retention?: RetentionRow[]
): number {
    const rt = (roomTeams ?? []).find((x) => x.team === team);
    const purse = Number(rt?.purse ?? 120);
    const counts = getTeamCounts(roomPlayers, playersMap, team, retention);
    const minSquad = 18;
    const remainingNeeded = Math.max(0, minSquad - counts.total - 1);
    const reserve = remainingNeeded * 0.3;
    return Math.max(0, Number((purse - reserve).toFixed(2)));
}

export function rateTeam(
    roomPlayers: RoomPlayer[],
    playersMapOrTeams: Record<string, Player> | RoomTeam[],
    team: TeamCode,
    retention?: RetentionRow[]
): TeamRating {
    const playersMap: Record<string, Player> = Array.isArray(playersMapOrTeams)
        ? {}
        : playersMapOrTeams ?? {};
    const counts = getTeamCounts(roomPlayers, playersMap, team, retention);
    const ids = new Set<string>();
    for (const rp of roomPlayers ?? []) {
        if (rp.team === team && (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained)) {
            ids.add(String(rp.pid ?? rp.player_id ?? ''));
        }
    }
    for (const ret of retention ?? []) {
        if (ret.team === team) ids.add(String(ret.pid));
    }

    let batSum = 0;
    let bowlSum = 0;
    let totalRating = 0;
    ids.forEach((id) => {
        const p = playersMap[id];
        const r = Number(p?.rating ?? 78);
        totalRating += r;
        const role = (p?.role || '').toUpperCase();
        if (role === 'BAT' || role === 'BATTER' || role === 'WK' || role === 'WK-BATTER' || role === 'AR' || role === 'ALL-ROUNDER') {
            batSum += r;
        }
        if (role === 'BOWL' || role.startsWith('BOWLER') || role === 'AR' || role === 'ALL-ROUNDER') {
            bowlSum += r;
        }
    });

    const avg = ids.size > 0 ? totalRating / ids.size : 0;
    const batting = Math.min(99, Math.round(batSum / Math.max(1, counts.bat + counts.wk + counts.ar)));
    const bowling = Math.min(99, Math.round(bowlSum / Math.max(1, counts.bowl + counts.ar)));
    const balance = Math.min(
        99,
        Math.round(
            Math.min(counts.bat, 5) * 6 +
            Math.min(counts.bowl, 5) * 6 +
            Math.min(counts.ar, 3) * 8 +
            Math.min(counts.wk, 2) * 8
        )
    );
    const depth = Math.min(99, Math.round((counts.total / 25) * 100));
    const overall = ids.size === 0 ? 0 : Math.min(99, Math.round(avg * 0.5 + balance * 0.3 + depth * 0.2));

    let grade: TeamRating['grade'] = 'C';
    if (overall >= 88) grade = 'S';
    else if (overall >= 82) grade = 'A+';
    else if (overall >= 76) grade = 'A';
    else if (overall >= 70) grade = 'B+';
    else if (overall >= 62) grade = 'B';

    return {
        overall,
        score: overall,
        bat: batting,
        batting,
        bowl: bowling,
        bowling,
        ar: Math.min(99, counts.ar * 20),
        wk: Math.min(99, counts.wk * 35),
        balance,
        depth,
        grade,
    };
}

// ==================== INTERNAL UTILITIES ====================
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

function getSavedRoomCode(): string {
    try {
        return (localStorage.getItem('ipl_room_code') || '').trim().toUpperCase();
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

function normalizePlayer(raw: any, idx = 0): Player {
    const baseVal = Number((raw.base ?? raw.base_price) ?? 0.5);
    return {
        ...raw,
        id: raw.id,
        name: raw.name ?? 'Unknown Player',
        role: raw.role ?? 'BAT',
        country: raw.country ?? 'India',
        is_overseas:
            typeof raw.is_overseas === 'boolean'
                ? raw.is_overseas
                : Boolean(raw.country && String(raw.country).toLowerCase() !== 'india'),
        base: baseVal,
        base_price: baseVal,
        set_no: Number(((raw.set_no ?? raw.set_order) ?? 1)),
        set_order: Number((((raw.set_order ?? raw.set_no) ?? raw.order_no) ?? idx + 1)),
        order_no: Number(((raw.order_no ?? raw.set_order) ?? idx + 1)),
        set_name: raw.set_name ?? `Set ${((raw.set_order ?? raw.set_no) ?? 1)}`,
    };
}

function normalizeRoomPlayer(raw: any): RoomPlayer {
    const pid = raw.pid ?? raw.player_id;
    const p1 = Number(raw.price ?? 0);
    const p2 = Number(raw.sold_price ?? 0);
    const price = p1 > 0 ? p1 : p2;
    return {
        ...raw,
        pid,
        player_id: String(pid ?? ''),
        price,
        sold_price: price,
    };
}

function normalizeRoom(raw: any): Room {
    const cur = (raw.cur ?? raw.cur_player) ?? null;
    const bid = Number((raw.bid ?? raw.cur_bid) ?? 0);
    const bidder = ((raw.bidder ?? raw.cur_team) ?? null) as TeamCode | null;
    const endsAt = (raw.ends_at ?? raw.bid_end) ?? null;
    const resPrice = Number((((raw.res_price ?? raw.last_price) ?? bid) ?? 0));
    return {
        ...raw,
        name: (raw.name ?? raw.title) ?? 'IPL Auction Room',
        cur,
        cur_player: cur !== null && cur !== undefined ? String(cur) : null,
        bid,
        cur_bid: bid,
        bidder,
        cur_team: bidder,
        ends_at: endsAt,
        bid_end: typeof endsAt === 'string' ? endsAt : null,
        res_price: resPrice,
        rtm_on: Boolean(raw.rtm_on || raw.phase === 'rtm'),
        rtm_stage: raw.rtm_stage ?? (raw.phase === 'rtm' ? 'ask' : null),
    };
}

function getUniquePendingPlayers(
    roomPlayers: RoomPlayer[],
    retention: RetentionRow[] = []
): RoomPlayer[] {
    const blockedPids = new Set<string>();

    for (const ret of retention) {
        const key = String(ret.pid ?? '');
        if (key) blockedPids.add(key);
    }

    for (const rp of roomPlayers) {
        const key = String((rp.pid ?? rp.player_id) ?? '');
        if (!key) continue;
        if (
            rp.is_retained ||
            Boolean(rp.team) ||
            rp.status === 'retained' ||
            rp.status === 'sold' ||
            rp.status === 'unsold' ||
            rp.status === 'live'
        ) {
            blockedPids.add(key);
        }
    }

    const seenPending = new Set<string>();
    return [...roomPlayers]
        .filter((rp) => {
            const key = String((rp.pid ?? rp.player_id) ?? '');
            if (!key || blockedPids.has(key) || seenPending.has(key)) return false;
            if (rp.status !== 'upcoming' && rp.status !== 'pending') return false;
            seenPending.add(key);
            return true;
        })
        .sort((a, b) => (a.order_no ?? 0) - (b.order_no ?? 0));
}

async function callBackend(path: string, body?: Record<string, unknown>): Promise<any> {
    const mod = transportLib as Record<string, any>;
    if (typeof mod.apiPost === 'function') {
        return mod.apiPost(path, body ?? {});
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

export interface CreateRoomInput {
    roomName?: string;
    mode?: AuctionMode;
    bidSec?: number;
}

export interface TradeDraftState {
    to: TeamCode | '';
    toTeam: TeamCode | '';
    gp: (number | string)[];
    rp: (number | string)[];
    gc: number | string;
    rc: number | string;
    givePids: (number | string)[];
    getPids: (number | string)[];
    giveCash: number;
    getCash: number;
}

export interface AuctionStore {
    uid: string;
    myName: string;
    playerName: string;
    name: string;
    roomName: string;
    mode: AuctionMode;
    ai_enabled: boolean;
    late_join: boolean;
    bidSec: number;
    bid_sec: number;
    joinCode: string;
    code: string;
    savedRoomCode: string;

    room: Room | null;
    members: Member[];
    roomTeams: RoomTeam[];
    roomPlayers: RoomPlayer[];
    retention: RetentionRow[];
    retLock: RetLockRow[];
    retainedOrder: Record<string, string[]>;
    players: Player[];
    allPlayers: Player[];
    playersMap: Record<string, Player>;
    chat: ChatMessage[];
    messages: ChatMessage[];
    trades: Trade[];
    events: any[];
    onlineUids: string[];

    tab: NavTab;
    activeTab: NavTab;
    feedFilter: FeedFilter;
    selectedTeam: TeamCode | null;
    selectedPlayer: Player | null;
    modalPlayer: Player | null;
    modalOpen: boolean;
    modalTab: ModalTab;
    dialog: DialogConfig | null;
    toasts: ToastItem[];
    confettiTick: number;

    booting: boolean;
    bootStep: string;
    loading: boolean;
    isBidding: boolean;
    error: string | null;
    connectionStatus: ConnectionStatus;
    serverOffsetMs: number;
    serverNow: () => number;

    watchlist: Record<string, boolean>;
    watchMax: Record<string, number>;
    lotBids: { team: TeamCode; amount: number; ts: number }[];
    selectedRetPlan: RetentionPlanKey;
    lateRetOpen: boolean;
    latePicks: (number | string)[];
    tradeBanner: string | null;
    tradeDraft: TradeDraftState;
    xi: Record<string, (number | string)[]>;
    imp: Record<string, (number | string)[]>;
    cap: Record<string, number | string | null>;
    vc: Record<string, number | string | null>;
    simResult: any;

    offlineAi: boolean;
    practiceMode: boolean;
    soundOn: boolean;
    soundEnabled: boolean;
    theme: string;

    getMyMember: () => Member | undefined;
    getMyTeam: () => TeamCode | null;
    isAdmin: () => boolean;
    isHost: () => boolean;
    getPlayerById: (id: number | string | null | undefined) => Player | undefined;
    getTeamPurse: (team: TeamCode) => number;
    getTeamRtm: (team: TeamCode) => number;
    getAiTeams: () => TeamCode[];
    isTeamAi: (team: TeamCode) => boolean;

    setMyName: (name: string) => void;
    setTab: (tab: NavTab) => void;
    setActiveTab: (tab: NavTab) => void;
    setFeedFilter: (filter: FeedFilter) => void;
    setSelectedTeam: (team: TeamCode | null) => void;
    openPlayerModal: (player: Player | number | string | null, tab?: ModalTab) => void;
    closePlayerModal: () => void;
    setModalOpen: (open: boolean, tab?: ModalTab) => void;
    openDialog: (config: DialogConfig) => void;
    closeDialog: () => void;
    pushToast: (text: string, kind?: ToastKind) => void;
    dismissToast: (id: string) => void;
    clearError: () => void;
    toggleSound: () => void;
    setTheme: (theme: string) => void;
    cycleTheme: () => void;

    boot: () => Promise<void>;
    init: () => Promise<void>;
    syncServerTime: () => Promise<void>;
    refreshRoom: (codeArg?: string) => Promise<void>;
    pullRoomFast: () => Promise<void>;
    subscribeRoom: (code: string) => void;
    unsubscribeRoom: () => void;

    createRoom: (opts?: CreateRoomInput) => Promise<void>;
    joinRoom: (codeArg?: string) => Promise<void>;
    leaveRoom: () => Promise<void>;
    dismissSavedRoom: () => void;
    pickTeam: (team: TeamCode | null) => Promise<void>;
    releaseTeam: () => Promise<void>;
    kickMember: (memberUid: string) => Promise<void>;
    removeMember: (memberUid: string) => Promise<void>;
    transferTeam: (memberUid: string, newTeam: TeamCode | null) => Promise<void>;

    setSelectedRetPlan: (plan: RetentionPlanKey) => void;
    setLateRetOpen: (open: boolean) => void;
    toggleLatePick: (pid: number | string) => void;
    commitLateRetention: () => Promise<void>;
    toggleRetention: (playerId: number | string) => Promise<void>;
    lockRetention: () => Promise<void>;
    startAuctionPhase: () => Promise<void>;
    startAuction: () => Promise<void>;

    placeBid: (customAmount?: number) => Promise<void>;
    rtmRaise: (amount?: number) => Promise<void>;
    rtmRespond: (useRtm: boolean) => Promise<void>;
    respondRtm: (useRtm: boolean) => Promise<void>;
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
    updateSetting: (key: string, value: any) => Promise<void>;
    hostControl: (action: string, payload?: any) => Promise<void>;

    toggleWatch: (pid: number | string) => void;
    setWatchMaxPrice: (pid: number | string, maxPrice: number) => void;
    toggleXI: (team: TeamCode, pid: number | string) => void;
    toggleImp: (team: TeamCode, pid: number | string) => void;
    setCaptain: (team: TeamCode, pid: number | string | null) => void;
    setViceCaptain: (team: TeamCode, pid: number | string | null) => void;
    autoPickXI: (team: TeamCode) => void;
    runSeasonSim: () => void;

    sendChat: (text: string) => Promise<void>;
    sendReact: (key: ReactKey) => Promise<void>;
    sendGifUrl: (url: string) => Promise<void>;
    setTradeDraft: (patch: Partial<TradeDraftState>) => void;
    toggleTradePlayer: (side: 'give' | 'get' | 'gp' | 'rp', pid: number | string) => void;
    proposeTrade: (payload?: any) => Promise<void>;
    respondTrade: (tradeId: string, action: string) => Promise<void>;
    respondTradeTeam: (tradeId: string, accept: boolean) => Promise<void>;
    finalizeTradeHost: (tradeId: string, approve: boolean) => Promise<void>;

    startOfflineAi: () => void;
    startPractice: () => void;
    setScreen: (screen: string) => void;
}

let activeChannel: RealtimeChannel | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastFastPullMs = 0;
let advancingLot = false;
let retentionBusy = false;
let activeRoomGuard = '';
const THEMES = ['dark', 'broadcast', 'midnight', 'emerald'];

async function loadNormalizedCatalog(): Promise<Player[]> {
    const tableCandidates = ['players', 'ipl_players', 'player_pool'];
    for (const tbl of tableCandidates) {
        try {
            const { data, error } = await supabase.from(tbl).select('*').range(0, 999);
            if (!error && Array.isArray(data) && data.length > 0) {
                return data
                    .map((row, i) => normalizePlayer(row, i))
                    .sort(
                        (a, b) =>
                            ((a.set_order ?? a.set_no) ?? 1) - ((b.set_order ?? b.set_no) ?? 1) ||
                            Number(b.base ?? 0) - Number(a.base ?? 0)
                    );
            }
        } catch {
            // try next table name
        }
    }
    return DEFAULT_FALLBACK_PLAYERS;
}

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
    savedRoomCode: getSavedRoomCode(),

    room: null,
    members: [],
    roomTeams: [],
    roomPlayers: [],
    retention: [],
    retLock: [],
    retainedOrder: {},
    players: [],
    allPlayers: [],
    playersMap: {},
    chat: [],
    messages: [],
    trades: [],
    events: [],
    onlineUids: [],

    tab: 'live',
    activeTab: 'live',
    feedFilter: 'all',
    selectedTeam: null,
    selectedPlayer: null,
    modalPlayer: null,
    modalOpen: false,
    modalTab: 'overview',
    dialog: null,
    toasts: [],
    confettiTick: 0,

    booting: false,
    bootStep: '',
    loading: false,
    isBidding: false,
    error: null,
    connectionStatus: 'connected',
    serverOffsetMs: 0,
    serverNow: () => Date.now() + get().serverOffsetMs,

    watchlist: {},
    watchMax: {},
    lotBids: [],
    selectedRetPlan: '18_14_11',
    lateRetOpen: false,
    latePicks: [],
    tradeBanner: null,
    tradeDraft: {
        to: '',
        toTeam: '',
        gp: [],
        rp: [],
        gc: 0,
        rc: 0,
        givePids: [],
        getPids: [],
        giveCash: 0,
        getCash: 0,
    },
    xi: {},
    imp: {},
    cap: {},
    vc: {},
    simResult: null,

    offlineAi: false,
    practiceMode: false,
    soundOn: true,
    soundEnabled: true,
    theme: 'dark',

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
        if (id === null || id === undefined) return undefined;
        return get().playersMap[String(id)] ?? get().players.find((p) => String(p.id) === String(id));
    },

    getTeamPurse: (team) => {
        const rt = get().roomTeams.find((x) => x.team === team);
        return Number(rt?.purse ?? 120);
    },

    getTeamRtm: (team) => {
        return getTeamRtm(get().roomTeams, team, get().retention, getActivePlan(get().room, get().selectedRetPlan));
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

    setMyName: (rawName) => {
        const clean = rawName.trim();
        try {
            localStorage.setItem('ipl_player_name', clean);
        } catch {
            // ignore
        }
        set({ myName: clean, playerName: clean, name: clean });
    },

    setTab: (tab) => set({ tab, activeTab: tab }),
    setActiveTab: (tab) => set({ tab, activeTab: tab }),
    setFeedFilter: (feedFilter) => set({ feedFilter }),
    setSelectedTeam: (selectedTeam) => set({ selectedTeam }),

    openPlayerModal: (playerOrId, tab = 'overview') => {
        if (!playerOrId) {
            set({ selectedPlayer: null, modalPlayer: null, modalOpen: false });
            return;
        }
        const player =
            typeof playerOrId === 'object'
                ? playerOrId
                : (get().getPlayerById(playerOrId) ?? null);
        set({
            selectedPlayer: player,
            modalPlayer: player,
            modalOpen: Boolean(player),
            modalTab: tab,
        });
    },

    closePlayerModal: () => set({ selectedPlayer: null, modalPlayer: null, modalOpen: false }),

    setModalOpen: (open, tab) =>
        set((s) => ({
            modalOpen: open,
            modalTab: tab ?? s.modalTab,
            selectedPlayer: open ? s.selectedPlayer : null,
            modalPlayer: open ? s.modalPlayer : null,
        })),

    openDialog: (dialog) => set({ dialog }),
    closeDialog: () => set({ dialog: null }),

    pushToast: (text, kind = 'info') => {
        const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text, message: text }] }));
        setTimeout(() => {
            get().dismissToast(id);
        }, 3500);
    },

    dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    clearError: () => set({ error: null }),

    toggleSound: () =>
        set((s) => {
            const next = !s.soundOn;
            return { soundOn: next, soundEnabled: next };
        }),

    setTheme: (theme) => set({ theme }),

    cycleTheme: () =>
        set((s) => {
            const idx = THEMES.indexOf(s.theme);
            return { theme: THEMES[(idx + 1) % THEMES.length] };
        }),

    boot: async () => {
        await get().init();
    },

    init: async () => {
        set({ booting: true, bootStep: 'Loading player pool...' });
        try {
            const normalized = await loadNormalizedCatalog();
            const map: Record<string, Player> = {};
            for (const p of normalized) {
                map[String(p.id)] = p;
            }
            set({ players: normalized, allPlayers: normalized, playersMap: map });

            set({ bootStep: 'Syncing server clock...' });
            await get().syncServerTime();

            const prevCode = getSavedRoomCode();
            if (prevCode) {
                try {
                    const { data } = await supabase
                        .from('rooms')
                        .select('code, status')
                        .eq('code', prevCode)
                        .maybeSingle();
                    if (data && data.status !== 'ended') {
                        set({ savedRoomCode: prevCode, joinCode: prevCode });
                    } else {
                        localStorage.removeItem('ipl_room_code');
                        set({ savedRoomCode: '' });
                    }
                } catch {
                    set({ savedRoomCode: prevCode });
                }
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
            const serverTs = Number(((res?.now ?? res?.server_time) ?? res?.ts) ?? 0);
            if (serverTs > 0) {
                set({ serverOffsetMs: serverTs - (t0 + t1) / 2 });
            }
        } catch {
            // keep 0 offset
        }
    },

    refreshRoom: async (codeArg) => {
        const targetCode = (((codeArg || get().room?.code) || get().code) || '').trim().toUpperCase();
        if (!targetCode || activeRoomGuard !== targetCode) return;

        const [roomRes, memRes, teamRes, rpRes, chatRes, tradeRes, retRes, lockRes] =
            await Promise.all([
                supabase.from('rooms').select('*').eq('code', targetCode).maybeSingle(),
                supabase.from('room_members').select('*').eq('room_code', targetCode),
                supabase.from('room_teams').select('*').eq('room_code', targetCode),
                supabase.from('room_players').select('*').eq('room_code', targetCode).range(0, 999),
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
                supabase.from('room_retention').select('*').eq('room_code', targetCode),
                supabase.from('room_ret_lock').select('*').eq('room_code', targetCode),
            ]);

        if (activeRoomGuard !== targetCode) return;

        if (roomRes.error) {
            return;
        }
        if (!roomRes.data) {
            activeRoomGuard = '';
            set({ room: null, code: '' });
            return;
        }

        const prevRoom = get().room;
        const normRoom = normalizeRoom(roomRes.data);
        const normRp = (rpRes.data ?? []).map(normalizeRoomPlayer);
        const membersList = (memRes.data ?? []) as Member[];
        const chatList = ((chatRes.data ?? []) as any[]).map((c) => ({
            ...c,
            msg: (c.msg ?? c.text) ?? '',
            text: (c.text ?? c.msg) ?? '',
            ts: c.ts ?? c.created_at,
        })) as ChatMessage[];

        if (
            normRoom.res_kind &&
            normRoom.res_pid &&
            (prevRoom?.res_pid !== normRoom.res_pid || prevRoom?.res_kind !== normRoom.res_kind)
        ) {
            const pName = get().playersMap[String(normRoom.res_pid)]?.name || 'Player';
            if (normRoom.res_kind === 'sold' && normRoom.res_team) {
                audio.sold();
                get().pushToast(
                    `🔨 SOLD! ${pName} → ${normRoom.res_team} (₹${Number(normRoom.res_price || 0).toFixed(2)} Cr)`,
                    'success'
                );
            } else if (normRoom.res_kind === 'unsold') {
                audio.unsold();
                get().pushToast(`❌ UNSOLD: ${pName}`, 'warn');
            }
        }

        set({
            code: normRoom.code,
            room: normRoom,
            members: membersList,
            onlineUids: membersList.filter((m) => !m.removed).map((m) => m.uid),
            roomTeams: (teamRes.data ?? []).map((t: any) => ({
                ...t,
                rtm: (t.rtm ?? t.rtm_left) ?? 0,
                rtm_left: (t.rtm_left ?? t.rtm) ?? 0,
            })),
            roomPlayers: normRp,
            retention: (retRes.data ?? []) as RetentionRow[],
            retLock: (lockRes.data ?? []) as RetLockRow[],
            chat: chatList,
            messages: chatList,
            trades: (tradeRes.data ?? []) as Trade[],
            connectionStatus: 'live',
        });
    },

    pullRoomFast: async () => {
        if (!activeRoomGuard) return;
        const now = Date.now();
        if (now - lastFastPullMs < 400) return;
        lastFastPullMs = now;
        await get().refreshRoom(activeRoomGuard);
        const r = get().room;
        if (r && r.status === 'live') {
            await get().tickAuction();
        }
    },

    subscribeRoom: (roomCode) => {
        get().unsubscribeRoom();
        const cleanCode = roomCode.trim().toUpperCase();
        if (!cleanCode) return;
        activeRoomGuard = cleanCode;

        activeChannel = supabase
            .channel(`room_${cleanCode}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${cleanCode}` },
                () => {
                    if (activeRoomGuard === cleanCode) void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'room_members', filter: `room_code=eq.${cleanCode}` },
                () => {
                    if (activeRoomGuard === cleanCode) void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'room_teams', filter: `room_code=eq.${cleanCode}` },
                () => {
                    if (activeRoomGuard === cleanCode) void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'room_players', filter: `room_code=eq.${cleanCode}` },
                () => {
                    if (activeRoomGuard === cleanCode) void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'room_chat', filter: `room_code=eq.${cleanCode}` },
                () => {
                    if (activeRoomGuard === cleanCode) void get().refreshRoom(cleanCode);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'room_trades', filter: `room_code=eq.${cleanCode}` },
                () => {
                    if (activeRoomGuard === cleanCode) void get().refreshRoom(cleanCode);
                }
            )
            .subscribe();

        pollTimer = setInterval(() => {
            if (activeRoomGuard !== cleanCode) return;
            const r = get().room;
            if (!r) return;
            void get().refreshRoom(cleanCode);
            if (r.status === 'live') {
                void get().tickAuction();
            }
        }, 550);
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

    createRoom: async (opts) => {
        const state = get();
        const cleanName = ((((state.myName || state.playerName) || state.name) || '')).trim();
        if (!cleanName) throw new Error('Please enter your manager name first');

        const chosenMode: AuctionMode = ((opts?.mode || state.mode) || 'ai');
        const isAi = chosenMode === 'ai';
        const chosenBidSec = Number(((opts?.bidSec || state.bidSec) || 8));
        const chosenRoomName = ((((opts?.roomName || state.roomName) || 'IPL Mega Auction 2027'))).trim();

        set({ loading: true, error: null });
        try {
            const newCode = generateRoomCode();
            const { data: roomRow, error: roomErr } = await supabase
                .from('rooms')
                .insert({
                    code: newCode,
                    name: chosenRoomName,
                    title: chosenRoomName,
                    admin: state.uid,
                    mode: chosenMode,
                    ret_plan: state.selectedRetPlan,
                    ai_enabled: isAi,
                    late_join: true,
                    bid_sec: chosenBidSec,
                    status: 'lobby',
                    phase: chosenMode === 'm2' ? 'retention' : 'auction',
                    cur: null,
                    cur_player: null,
                    bid: 0,
                    cur_bid: 0,
                    bidder: null,
                    cur_team: null,
                    ends_at: null,
                    bid_end: null,
                })
                .select()
                .single();

            if (roomErr || !roomRow) {
                throw new Error(roomErr?.message || 'Failed to create room');
            }

            const teamRows = TEAMS.map((team) => ({
                room: newCode,
                room_code: newCode,
                team,
                purse: 120,
                rtm: chosenMode === 'm2' ? 6 : 0,
                rtm_left: chosenMode === 'm2' ? 6 : 0,
                ret_done: chosenMode !== 'm2',
            }));
            const { error: teamErr } = await supabase.from('room_teams').insert(teamRows);
            if (teamErr) throw new Error(`room_teams: ${teamErr.message}`);

            let catalog = get().players;
            if (!catalog.length) {
                catalog = await loadNormalizedCatalog();
                const map: Record<string, Player> = {};
                for (const p of catalog) map[String(p.id)] = p;
                set({ players: catalog, allPlayers: catalog, playersMap: map });
            }

            if (catalog.length > 0) {
                const seenIds = new Set<string>();
                const rpRows = catalog
                    .filter((p) => {
                        const k = String(p.id);
                        if (!k || seenIds.has(k)) return false;
                        seenIds.add(k);
                        return true;
                    })
                    .map((p, idx) => ({
                        room: newCode,
                        room_code: newCode,
                        pid: p.id,
                        player_id: String(p.id),
                        team: null,
                        price: 0,
                        sold_price: 0,
                        status: 'pending',
                        is_retained: false,
                        is_rtm: false,
                        set_no: p.set_no ?? 1,
                        order_no: (p.order_no ?? idx) + 1,
                    }));
                const { error: rpErr } = await supabase.from('room_players').insert(rpRows);
                if (rpErr) throw new Error(`room_players: ${rpErr.message}`);
            }

            const { error: memErr } = await supabase.from('room_members').insert({
                room_code: newCode,
                uid: state.uid,
                name: cleanName,
                team: null,
                is_admin: true,
                removed: false,
            });
            if (memErr) throw new Error(`room_members: ${memErr.message}`);

            try {
                localStorage.setItem('ipl_room_code', newCode);
            } catch {
                // ignore
            }

            activeRoomGuard = newCode;
            set({ code: newCode, savedRoomCode: newCode });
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
        const cleanName = ((((state.myName || state.playerName) || state.name) || '')).trim();
        const cleanCode = (((((codeArg || state.joinCode) || state.savedRoomCode) || state.code) || ''))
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

            const r = normalizeRoom(roomRow);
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
                // ignore
            }

            activeRoomGuard = cleanCode;
            set({ code: cleanCode, savedRoomCode: cleanCode });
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
        const prevCode = room?.code || '';

        activeRoomGuard = '';
        get().unsubscribeRoom();

        set({
            code: '',
            room: null,
            savedRoomCode: prevCode,
            joinCode: prevCode,
            members: [],
            roomTeams: [],
            roomPlayers: [],
            retention: [],
            retLock: [],
            chat: [],
            messages: [],
            trades: [],
            events: [],
            tab: 'live',
            activeTab: 'live',
            error: null,
        });

        if (prevCode) {
            try {
                await supabase
                    .from('room_members')
                    .delete()
                    .eq('room_code', prevCode)
                    .eq('uid', uid);
            } catch {
                // ignore network cleanup failure
            }
        }
    },

    dismissSavedRoom: () => {
        try {
            localStorage.removeItem('ipl_room_code');
        } catch {
            // ignore
        }
        set({ savedRoomCode: '', joinCode: '' });
    },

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

        if (updErr) throw new Error(updErr.message);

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
            // ignore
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

    removeMember: async (memberUid) => {
        await get().kickMember(memberUid);
    },

    transferTeam: async (memberUid, newTeam) => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        await supabase
            .from('room_members')
            .update({ team: newTeam })
            .eq('room_code', room.code)
            .eq('uid', memberUid);
        await get().refreshRoom(room.code);
    },

    setSelectedRetPlan: (selectedRetPlan) => set({ selectedRetPlan }),
    setLateRetOpen: (lateRetOpen) => set({ lateRetOpen }),

    toggleLatePick: (pid) =>
        set((s) => {
            const exists = s.latePicks.some((x) => String(x) === String(pid));
            return {
                latePicks: exists
                    ? s.latePicks.filter((x) => String(x) !== String(pid))
                    : [...s.latePicks, pid],
            };
        }),

    commitLateRetention: async () => {
        const { room, latePicks } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam || latePicks.length === 0) return;

        for (const pid of latePicks) {
            await get().toggleRetention(pid);
        }
        set({ latePicks: [], lateRetOpen: false });
        get().pushToast('Late retentions saved!', 'success');
    },

    toggleRetention: async (playerId) => {
        if (retentionBusy) return;
        const { room, roomPlayers, playersMap, retainedOrder, retention } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam) return;

        retentionBusy = true;
        try {
            const pidStr = String(playerId);
            const plan = getActivePlan(room, get().selectedRetPlan);
            const orderKey = `${room.code}:${myTeam}`;

            const dbRetainedSet = new Set<string>();
            for (const rp of roomPlayers) {
                const key = String((rp.pid ?? rp.player_id) ?? '');
                if (key && rp.team === myTeam && (rp.is_retained || rp.status === 'retained')) {
                    dbRetainedSet.add(key);
                }
            }

            const prevOrdered = (retainedOrder[orderKey] ?? []).filter((id) =>
                dbRetainedSet.has(id)
            );
            for (const id of dbRetainedSet) {
                if (!prevOrdered.includes(id)) prevOrdered.push(id);
            }

            const isAlreadyRetained = prevOrdered.includes(pidStr);
            let nextRetainedPids: string[];

            if (isAlreadyRetained) {
                nextRetainedPids = prevOrdered.filter((id) => id !== pidStr);
                const targetRow = roomPlayers.find(
                    (rp) => String(rp.pid) === pidStr || String(rp.player_id) === pidStr
                );
                const q = supabase
                    .from('room_players')
                    .update({
                        team: null,
                        status: 'pending',
                        is_retained: false,
                        price: 0,
                        sold_price: 0,
                    })
                    .eq('room_code', room.code);

                const { error: relErr } = targetRow?.id
                    ? await q.eq('id', targetRow.id)
                    : await q.eq('player_id', pidStr);

                if (relErr) throw new Error(relErr.message);
            } else {
                // Block retaining a player currently on the auction block
                if (room.cur && String(room.cur) === pidStr) {
                    get().pushToast('Cannot retain a player currently on the auction block', 'warn');
                    return;
                }

                // Block retaining a player already sold, live, or retained by another franchise
                const existingRp = roomPlayers.find(
                    (rp) => String(rp.pid) === pidStr || String(rp.player_id) === pidStr
                );
                if (existingRp) {
                    if (existingRp.status === 'sold') {
                        get().pushToast(
                            `${playersMap[pidStr]?.name || 'Player'} is already SOLD to ${existingRp.team} and cannot be retained`,
                            'error'
                        );
                        return;
                    }
                    if (existingRp.status === 'live') {
                        get().pushToast('Cannot retain a player currently live in auction', 'warn');
                        return;
                    }
                    if (existingRp.team && existingRp.team !== myTeam) {
                        get().pushToast(
                            `${playersMap[pidStr]?.name || 'Player'} is already retained by ${existingRp.team}`,
                            'error'
                        );
                        return;
                    }
                }

                const otherRet = retention.find(
                    (ret) => String(ret.pid) === pidStr && ret.team !== myTeam
                );
                if (otherRet) {
                    get().pushToast(
                        `${playersMap[pidStr]?.name || 'Player'} is already retained by ${otherRet.team}`,
                        'error'
                    );
                    return;
                }

                if (prevOrdered.length >= 6) {
                    get().pushToast('Maximum 6 retentions allowed per franchise', 'warn');
                    return;
                }

                const candidatePlayer = playersMap[pidStr];
                const isCandidateUncapped = Boolean(candidatePlayer?.uncapped);
                const currentCapped = prevOrdered.filter((id) => !playersMap[id]?.uncapped).length;
                const currentUncapped = prevOrdered.filter((id) => Boolean(playersMap[id]?.uncapped)).length;

                if (isCandidateUncapped && currentUncapped >= 2) {
                    get().pushToast('Maximum 2 Uncapped retentions (₹4 Cr each) allowed', 'warn');
                    return;
                }
                if (!isCandidateUncapped && currentCapped >= 5) {
                    get().pushToast('Maximum 5 Capped retentions allowed (6th slot must be Uncapped)', 'warn');
                    return;
                }

                nextRetainedPids = [...prevOrdered, pidStr];
            }

            let totalSpent = 0;
            let cappedSlotIdx = 0;
            const slotCostMap: Record<string, number> = {};

            for (const rPid of nextRetainedPids) {
                const pl = playersMap[rPid];
                const slabCost = pl?.uncapped
                    ? (plan.uncappedCost ?? 4)
                    : getCapHit(plan, cappedSlotIdx++, pl);
                totalSpent += slabCost;
                slotCostMap[rPid] = slabCost;

                const existingRow = roomPlayers.find(
                    (rp) => String(rp.pid) === rPid || String(rp.player_id) === rPid
                );

                // Keep status as 'pending' so rp_status_valid check constraint passes; mark retained via is_retained: true
                const payload = {
                    team: myTeam,
                    status: 'pending',
                    is_retained: true,
                    price: slabCost,
                    sold_price: slabCost,
                };

                if (existingRow) {
                    const q = supabase
                        .from('room_players')
                        .update(payload)
                        .eq('room_code', room.code);

                    const { error: updErr } = existingRow.id
                        ? await q.eq('id', existingRow.id)
                        : await q.eq('player_id', rPid);

                    if (updErr) throw new Error(updErr.message);
                } else {
                    const { error: insErr } = await supabase.from('room_players').insert({
                        room: room.code,
                        room_code: room.code,
                        pid: (pl?.id ?? Number(rPid)) || rPid,
                        player_id: rPid,
                        ...payload,
                    });
                    if (insErr) throw new Error(insErr.message);
                }
            }

            const newPurse = Math.max(0, Number((120 - totalSpent).toFixed(2)));
            const newRtm = Math.max(0, 6 - nextRetainedPids.length);

            const { error: teamErr } = await supabase
                .from('room_teams')
                .update({
                    purse: newPurse,
                    rtm: newRtm,
                    rtm_left: newRtm,
                })
                .eq('room_code', room.code)
                .eq('team', myTeam);

            if (teamErr) throw new Error(teamErr.message);

            set((s) => ({
                retainedOrder: { ...s.retainedOrder, [orderKey]: nextRetainedPids },
                roomPlayers: s.roomPlayers.map((rp) => {
                    const k = String((rp.pid ?? rp.player_id));
                    if (k === pidStr && isAlreadyRetained) {
                        return {
                            ...rp,
                            team: null,
                            status: 'pending',
                            is_retained: false,
                            price: 0,
                            sold_price: 0,
                        };
                    }
                    if (slotCostMap[k] !== undefined) {
                        return {
                            ...rp,
                            team: myTeam,
                            status: 'pending',
                            is_retained: true,
                            price: slotCostMap[k],
                            sold_price: slotCostMap[k],
                        };
                    }
                    return rp;
                }),
                roomTeams: s.roomTeams.map((rt) =>
                    rt.team === myTeam
                        ? { ...rt, purse: newPurse, rtm: newRtm, rtm_left: newRtm }
                        : rt
                ),
            }));

            await get().refreshRoom(room.code);
        } catch (err: any) {
            get().pushToast(err?.message || 'Could not update retention', 'error');
        } finally {
            retentionBusy = false;
        }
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
        get().pushToast('Retentions locked! Ready to start auction.', 'success');
        await get().refreshRoom(room.code);
    },

    startAuctionPhase: async () => {
        await get().startAuction();
    },

    startAuction: async () => {
        const { room, uid, roomPlayers, playersMap, retention } = get();
        if (!room) return;
        if (room.admin && room.admin !== uid) {
            get().pushToast('Only the room host can start the auction', 'warn');
            return;
        }

        set({ loading: true, error: null });
        try {
            const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
            const upcoming = getUniquePendingPlayers(roomPlayers, retention);

            const firstRp = upcoming[0] ?? null;
            const firstPl = firstRp ? playersMap[String(firstRp.pid)] : undefined;
            const startBid = Number((firstPl?.base ?? firstPl?.base_price) ?? 0.5);
            const bidEnd = firstRp
                ? new Date(Date.now() + Number(room.bid_sec || 8) * 1000).toISOString()
                : null;

            const { error: startErr } = await supabase
                .from('rooms')
                .update({
                    status: 'live',
                    phase: 'auction',
                    ai_enabled: isAiRoom,
                    late_join: true,
                    cur: firstRp ? String(firstRp.pid) : null,
                    cur_player: firstRp ? String(firstRp.pid) : null,
                    bid: startBid,
                    cur_bid: startBid,
                    bidder: null,
                    cur_team: null,
                    ends_at: bidEnd,
                    bid_end: bidEnd,
                    res_kind: null,
                    res_pid: null,
                    res_team: null,
                    res_price: null,
                    next_at: null,
                })
                .eq('code', room.code);

            if (startErr) throw new Error(startErr.message);

            if (firstRp) {
                await supabase
                    .from('room_players')
                    .update({ status: 'live' })
                    .eq('room_code', room.code)
                    .eq('player_id', String(firstRp.pid));
            }

            try {
                await callBackend(`/rooms/${room.code}/start`, { uid });
            } catch {
                // ignore
            }

            await get().refreshRoom(room.code);
        } catch (err: any) {
            const msg = err?.message || 'Failed to start auction';
            set({ error: msg });
            get().pushToast(msg, 'error');
            throw err;
        } finally {
            set({ loading: false });
        }
    },

    placeBid: async (customAmount) => {
        const { room, uid, serverOffsetMs, playersMap } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam || room.status !== 'live' || !room.cur) return;
        if (room.bidder === myTeam) return;

        const pl = playersMap[String(room.cur)];
        const baseAmt = Number((pl?.base ?? pl?.base_price) ?? 0.5);
        const currentBid = Number(room.bid || baseAmt);
        const nextBid =
            typeof customAmount === 'number'
                ? customAmount
                : room.bidder
                    ? Number((currentBid + nextBidIncrement(currentBid)).toFixed(2))
                    : baseAmt;

        const purse = get().getTeamPurse(myTeam);
        if (nextBid > purse) {
            get().pushToast(`Not enough purse (${purse.toFixed(2)} Cr left)`, 'error');
            return;
        }

        set({ isBidding: true });
        try {
            audio.bid();
            const bidEnd = new Date(
                Date.now() + serverOffsetMs + Number(room.bid_sec || 8) * 1000
            ).toISOString();

            const { error: bidErr } = await supabase
                .from('rooms')
                .update({
                    bid: nextBid,
                    cur_bid: nextBid,
                    bidder: myTeam,
                    cur_team: myTeam,
                    ends_at: bidEnd,
                    bid_end: bidEnd,
                })
                .eq('code', room.code);

            if (bidErr) throw new Error(bidErr.message);

            try {
                await callBackend(`/rooms/${room.code}/bid`, {
                    uid,
                    team: myTeam,
                    amount: nextBid,
                });
            } catch {
                // Supabase direct update already succeeded
            }

            await get().refreshRoom(room.code);
        } catch (err: any) {
            get().pushToast(err?.message || 'Bid failed', 'error');
        } finally {
            set({ isBidding: false });
        }
    },

    rtmRaise: async (amount) => {
        const { room, uid } = get();
        const myTeam = get().getMyTeam();
        if (!room || !myTeam) return;
        const raised =
            typeof amount === 'number'
                ? amount
                : Number((Number(room.bid || 0) + nextBidIncrement(Number(room.bid || 0))).toFixed(2));
        try {
            await callBackend(`/rooms/${room.code}/rtm-raise`, {
                uid,
                team: myTeam,
                amount: raised,
            });
        } catch {
            await supabase
                .from('rooms')
                .update({ bid: raised, cur_bid: raised, phase: 'rtm' })
                .eq('code', room.code);
        }
        await get().refreshRoom(room.code);
    },

    rtmRespond: async (useRtm) => {
        await get().respondRtm(useRtm);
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

    tickAuction: async () => {
        const { room, uid, serverOffsetMs, playersMap, roomPlayers, roomTeams, retention } = get();
        if (!room || room.status !== 'live' || !activeRoomGuard) return;

        if (!room.cur && room.next_at) {
            const left = Date.parse(String(room.next_at)) - (Date.now() + serverOffsetMs);
            if (left <= 0 && room.admin === uid && !advancingLot) {
                await get().nextPlayer();
            }
            return;
        }

        const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
        if (room.admin === uid && isAiRoom && room.cur && !room.rtm_on && !advancingLot) {
            const curPlayer = playersMap[String(room.cur)];
            const endsMs = room.ends_at ? Date.parse(String(room.ends_at)) : 0;
            const leftMs = endsMs - (Date.now() + serverOffsetMs);
            const totalMs = Number(room.bid_sec || 8) * 1000;
            const minElapsed = room.bidder === null ? 200 : 350;

            if (curPlayer && leftMs > 400 && totalMs - leftMs >= minElapsed) {
                const pick = pickBestAiDecision({
                    aiTeams: get().getAiTeams(),
                    player: curPlayer,
                    roomPlayers,
                    roomTeams,
                    playersMap,
                    retention,
                    currentBid: Number(room.bid || 0),
                    currentBidder: room.bidder ?? null,
                });

                if (pick) {
                    const newEnd = new Date(
                        Date.now() + serverOffsetMs + Number(room.bid_sec || 8) * 1000
                    ).toISOString();

                    audio.bid();
                    await supabase
                        .from('rooms')
                        .update({
                            bid: pick.nextBid,
                            cur_bid: pick.nextBid,
                            bidder: pick.team,
                            cur_team: pick.team,
                            ends_at: newEnd,
                            bid_end: newEnd,
                        })
                        .eq('code', room.code);

                    await get().refreshRoom(room.code);
                    return;
                }
            }
        }

        try {
            await callBackend(`/rooms/${room.code}/tick`, {});
        } catch {
            // silent fallback
        }

        if (room.admin === uid && room.cur && room.ends_at && !room.rtm_on && !advancingLot) {
            const left = Date.parse(String(room.ends_at)) - (Date.now() + serverOffsetMs);
            if (left <= -250) {
                if (room.bidder) {
                    await get().sellNow();
                } else {
                    await get().markUnsold();
                }
            }
        }
    },

    pauseAuction: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        await supabase.from('rooms').update({ status: 'paused' }).eq('code', room.code);
        await get().refreshRoom(room.code);
    },

    resumeAuction: async () => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        const bidEnd = new Date(Date.now() + Number(room.bid_sec || 8) * 1000).toISOString();
        await supabase
            .from('rooms')
            .update({ status: 'live', ends_at: bidEnd, bid_end: bidEnd })
            .eq('code', room.code);
        await get().refreshRoom(room.code);
    },

    skipPlayer: async () => {
        await get().markUnsold();
    },

    nextPlayer: async () => {
        const { room, uid, roomPlayers, playersMap, retention } = get();
        if (!room || room.admin !== uid || advancingLot || !activeRoomGuard) return;

        advancingLot = true;
        try {
            const upcoming = getUniquePendingPlayers(roomPlayers, retention);

            const nextRp = upcoming[0] ?? null;
            if (!nextRp) {
                await supabase
                    .from('rooms')
                    .update({
                        status: 'ended',
                        cur: null,
                        cur_player: null,
                        bidder: null,
                        cur_team: null,
                        ends_at: null,
                        bid_end: null,
                        res_kind: null,
                        next_at: null,
                    })
                    .eq('code', room.code);
                await get().refreshRoom(room.code);
                return;
            }

            const pl = playersMap[String(nextRp.pid)];
            const startBid = Number((pl?.base ?? pl?.base_price) ?? 0.5);
            const bidEnd = new Date(Date.now() + Number(room.bid_sec || 8) * 1000).toISOString();

            await supabase
                .from('room_players')
                .update({ status: 'live' })
                .eq('room_code', room.code)
                .eq('player_id', String(nextRp.pid));

            await supabase
                .from('rooms')
                .update({
                    status: 'live',
                    phase: 'auction',
                    cur: String(nextRp.pid),
                    cur_player: String(nextRp.pid),
                    bid: startBid,
                    cur_bid: startBid,
                    bidder: null,
                    cur_team: null,
                    ends_at: bidEnd,
                    bid_end: bidEnd,
                    res_kind: null,
                    res_pid: null,
                    res_team: null,
                    res_price: null,
                    next_at: null,
                })
                .eq('code', room.code);

            await get().refreshRoom(room.code);
        } finally {
            advancingLot = false;
        }
    },

    sellNow: async () => {
        const { room, uid, roomTeams, playersMap } = get();
        if (!room || room.admin !== uid || !room.cur || advancingLot || !activeRoomGuard) return;

        if (!room.bidder) {
            await get().markUnsold();
            return;
        }

        advancingLot = true;
        try {
            const soldPid = String(room.cur);
            const buyer = room.bidder;
            const price = Number(room.bid || 0);
            const rt = roomTeams.find((t) => t.team === buyer);
            const pName = playersMap[soldPid]?.name || 'Player';

            await supabase
                .from('room_players')
                .update({ team: buyer, price, sold_price: price, status: 'sold' })
                .eq('room_code', room.code)
                .eq('player_id', soldPid);

            if (rt) {
                await supabase
                    .from('room_teams')
                    .update({ purse: Math.max(0, Number((Number(rt.purse) - price).toFixed(2))) })
                    .eq('room_code', room.code)
                    .eq('team', buyer);
            }

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'Auctioneer',
                text: `🔨 SOLD! ${buyer} bought ${pName} for ₹${price.toFixed(2)} Cr`,
                is_system: true,
            });

            const nextAt = new Date(Date.now() + 1300).toISOString();
            await supabase
                .from('rooms')
                .update({
                    cur: null,
                    cur_player: null,
                    bidder: null,
                    cur_team: null,
                    ends_at: null,
                    bid_end: null,
                    res_kind: 'sold',
                    res_pid: soldPid,
                    res_team: buyer,
                    res_price: price,
                    next_at: nextAt,
                })
                .eq('code', room.code);

            set((s) => ({ confettiTick: s.confettiTick + 1 }));
            await get().refreshRoom(room.code);

            setTimeout(() => {
                if (activeRoomGuard === room.code) void get().nextPlayer();
            }, 1350);
        } finally {
            advancingLot = false;
        }
    },

    markUnsold: async () => {
        const { room, uid, playersMap } = get();
        if (!room || room.admin !== uid || !room.cur || advancingLot || !activeRoomGuard) return;

        advancingLot = true;
        try {
            const unsoldPid = String(room.cur);
            const pName = playersMap[unsoldPid]?.name || 'Player';

            await supabase
                .from('room_players')
                .update({ status: 'unsold', team: null, price: 0, sold_price: 0 })
                .eq('room_code', room.code)
                .eq('player_id', unsoldPid);

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'Auctioneer',
                text: `❌ UNSOLD: ${pName}`,
                is_system: true,
            });

            const nextAt = new Date(Date.now() + 1100).toISOString();
            await supabase
                .from('rooms')
                .update({
                    cur: null,
                    cur_player: null,
                    bidder: null,
                    cur_team: null,
                    ends_at: null,
                    bid_end: null,
                    res_kind: 'unsold',
                    res_pid: unsoldPid,
                    res_team: null,
                    res_price: 0,
                    next_at: nextAt,
                })
                .eq('code', room.code);

            await get().refreshRoom(room.code);

            setTimeout(() => {
                if (activeRoomGuard === room.code) void get().nextPlayer();
            }, 1150);
        } finally {
            advancingLot = false;
        }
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
            .update({ status: 'ended', cur: null, cur_player: null, ends_at: null, bid_end: null })
            .eq('code', room.code);
        await get().refreshRoom(room.code);
    },

    updateRoomSettings: async (patch) => {
        const { room, uid } = get();
        if (!room || room.admin !== uid) return;
        await supabase.from('rooms').update(patch).eq('code', room.code);
        await get().refreshRoom(room.code);
    },

    updateSetting: async (key, value) => {
        await get().updateRoomSettings({ [key]: value } as Partial<Room>);
    },

    hostControl: async (action) => {
        if (action === 'pause') return get().pauseAuction();
        if (action === 'resume') return get().resumeAuction();
        if (action === 'sell') return get().sellNow();
        if (action === 'unsold' || action === 'skip') return get().markUnsold();
        if (action === 'undo') return get().undoLastSale();
        if (action === 'end') return get().endAuction();
        if (action === 'start') return get().startAuction();
    },

    toggleWatch: (pid) =>
        set((s) => {
            const k = String(pid);
            const next = { ...s.watchlist };
            if (next[k]) delete next[k];
            else next[k] = true;
            return { watchlist: next };
        }),

    setWatchMaxPrice: (pid, maxPrice) =>
        set((s) => ({
            watchMax: { ...s.watchMax, [String(pid)]: maxPrice },
        })),

    toggleXI: (team, pid) =>
        set((s) => {
            const curList = s.xi[team] ?? [];
            const exists = curList.some((x) => String(x) === String(pid));
            if (exists) {
                return { xi: { ...s.xi, [team]: curList.filter((x) => String(x) !== String(pid)) } };
            }
            if (curList.length >= 11) {
                get().pushToast('Playing XI already has 11 players', 'warn');
                return s;
            }
            return { xi: { ...s.xi, [team]: [...curList, pid] } };
        }),

    toggleImp: (team, pid) =>
        set((s) => {
            const curList = s.imp[team] ?? [];
            const exists = curList.some((x) => String(x) === String(pid));
            if (exists) {
                return { imp: { ...s.imp, [team]: curList.filter((x) => String(x) !== String(pid)) } };
            }
            if (curList.length >= 4) {
                get().pushToast('Max 4 Impact subs allowed', 'warn');
                return s;
            }
            return { imp: { ...s.imp, [team]: [...curList, pid] } };
        }),

    setCaptain: (team, pid) =>
        set((s) => ({ cap: { ...s.cap, [team]: pid } })),

    setViceCaptain: (team, pid) =>
        set((s) => ({ vc: { ...s.vc, [team]: pid } })),

    autoPickXI: (team) => {
        const { roomPlayers, playersMap } = get();
        const squad = roomPlayers
            .filter((rp) => rp.team === team && (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained))
            .map((rp) => playersMap[String(rp.pid)])
            .filter(Boolean)
            .sort((a, b) => Number(b.rating ?? 75) - Number(a.rating ?? 75));

        const picked: Player[] = [];
        let osCount = 0;
        for (const p of squad) {
            if (picked.length >= 11) break;
            const isOs = Boolean(p.is_overseas) || p.country.toLowerCase() !== 'india';
            if (isOs && osCount >= 4) continue;
            picked.push(p);
            if (isOs) osCount++;
        }

        set((s) => ({
            xi: { ...s.xi, [team]: picked.map((p) => p.id) },
            cap: { ...s.cap, [team]: picked[0]?.id ?? null },
            vc: { ...s.vc, [team]: picked[1]?.id ?? null },
        }));
        get().pushToast(`Auto-picked Best XI for ${team}`, 'success');
    },

    runSeasonSim: () => {
        const { roomPlayers, playersMap, retention } = get();
        const standings = TEAMS.map((team) => {
            const r = rateTeam(roomPlayers, playersMap, team, retention);
            const pts = Math.min(28, Math.max(4, Math.round((r.overall / 100) * 22 + Math.random() * 6)));
            return { team, rating: r.overall, grade: r.grade, points: pts };
        }).sort((a, b) => b.points - a.points || b.rating - a.rating);

        set({ simResult: { standings, champion: standings[0]?.team ?? 'CSK' } });
    },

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

    sendReact: async (key) => {
        await get().sendChat(`REACT:${key}`);
    },

    sendGifUrl: async (url) => {
        await get().sendChat(`GIF:${url}`);
    },

    setTradeDraft: (patch) =>
        set((s) => {
            const nextTo = (((patch.to ?? patch.toTeam) ?? s.tradeDraft.to)) as TeamCode | '';
            const nextGp = ((patch.gp ?? patch.givePids) ?? s.tradeDraft.gp);
            const nextRp = ((patch.rp ?? patch.getPids) ?? s.tradeDraft.rp);
            const nextGc = Number(((((patch.gc ?? patch.giveCash) ?? s.tradeDraft.gc) ?? 0)));
            const nextRc = Number(((((patch.rc ?? patch.getCash) ?? s.tradeDraft.rc) ?? 0)));
            return {
                tradeDraft: {
                    ...s.tradeDraft,
                    ...patch,
                    to: nextTo,
                    toTeam: nextTo,
                    gp: nextGp,
                    givePids: nextGp,
                    rp: nextRp,
                    getPids: nextRp,
                    gc: nextGc,
                    giveCash: nextGc,
                    rc: nextRc,
                    getCash: nextRc,
                },
            };
        }),

    toggleTradePlayer: (side, pid) =>
        set((s) => {
            const isGive = side === 'give' || side === 'gp';
            const arr = isGive ? s.tradeDraft.gp : s.tradeDraft.rp;
            const exists = arr.some((x) => String(x) === String(pid));
            const updated = exists ? arr.filter((x) => String(x) !== String(pid)) : [...arr, pid];
            return {
                tradeDraft: {
                    ...s.tradeDraft,
                    ...(isGive
                        ? { gp: updated, givePids: updated }
                        : { rp: updated, getPids: updated }),
                },
            };
        }),

    proposeTrade: async (payload) => {
        const { room, tradeDraft } = get();
        const fromTeam = get().getMyTeam();
        if (!room || !fromTeam) return;

        const toTeam = (
            typeof payload === 'string'
                ? payload
                : (((payload?.toTeam || payload?.to) || tradeDraft.toTeam) || tradeDraft.to)
        ) as TeamCode;
        if (!toTeam) return;

        const givePids = (((payload?.offerPlayers ?? payload?.givePids) ?? payload?.gp) ?? tradeDraft.gp);
        const getPids = (((payload?.askPlayers ?? payload?.getPids) ?? payload?.rp) ?? tradeDraft.rp);
        const giveCash = Number(((((payload?.giveCash ?? payload?.gc) ?? tradeDraft.gc) ?? 0)));
        const getCash = Number(((((payload?.getCash ?? payload?.rc) ?? tradeDraft.rc) ?? 0)));

        await supabase.from('room_trades').insert({
            room_code: room.code,
            from_team: fromTeam,
            to_team: toTeam,
            offer_players: givePids.map(String),
            ask_players: getPids.map(String),
            cash_diff: giveCash - getCash,
            status: 'pending',
        });

        set({
            tradeDraft: {
                to: '',
                toTeam: '',
                gp: [],
                rp: [],
                gc: 0,
                rc: 0,
                givePids: [],
                getPids: [],
                giveCash: 0,
                getCash: 0,
            },
        });
        await get().refreshRoom(room.code);
    },

    respondTrade: async (tradeId, action) => {
        const { room } = get();
        if (!room) return;
        const statusMap: Record<string, Trade['status']> = {
            accept: 'accepted',
            reject: 'rejected',
            cancel: 'cancelled',
            host_approve: 'accepted',
            host_reject: 'rejected',
        };
        await supabase
            .from('room_trades')
            .update({ status: statusMap[action] ?? 'rejected' })
            .eq('id', tradeId);
        await get().refreshRoom(room.code);
    },

    respondTradeTeam: async (tradeId, accept) => {
        await get().respondTrade(tradeId, accept ? 'accept' : 'reject');
    },

    finalizeTradeHost: async (tradeId, approve) => {
        await get().respondTrade(tradeId, approve ? 'host_approve' : 'host_reject');
    },

    startOfflineAi: () => set({ offlineAi: true, practiceMode: false }),
    startPractice: () => set({ practiceMode: true, offlineAi: false }),

    setScreen: (screen) => {
        if (screen === 'offline_ai') set({ offlineAi: true, practiceMode: false });
        if (screen === 'practice') set({ practiceMode: true, offlineAi: false });
    },
}));