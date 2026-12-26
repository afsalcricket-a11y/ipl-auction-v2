import { create } from 'zustand';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { audio } from '../lib/audio';
import {
    chooseAiRetentions,
    evaluateAiRtmStage1,
    evaluateAiRtmStage2,
    evaluateAiTradeProposal,
    generateSmartAiTradeOffer,
    pickBestAiDecision,
    resolveBasePriceCr,
    resolveSetNumber,
    simulateAiInstantResolution,
    simulateAiSetResolution,
    type ShortlistBidEntry,
} from '../lib/aiBrain';
import type { CarryoverSeasonPayload } from '../lib/postAuctionEngine';
import { buildPresetPool, type PoolPreset } from '../lib/squadAdvisor';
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

export { resolveBasePriceCr, resolveSetNumber };
export const resolveBasePrice = resolveBasePriceCr;

const FALLBACK_SUPABASE_URL = 'https://bunbqappmhcuzyyjvrpv.supabase.co';
const FALLBACK_SUPABASE_KEY = 'sb_publishable_Vk_N_FRdKWzNxrIQnWraOg_t5OJkzs8';
const RENDER_API_BASE = 'https://ipl-auction-27.onrender.com';

const envObj = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const SUPABASE_URL = envObj.VITE_SUPABASE_URL || FALLBACK_SUPABASE_URL;
const SUPABASE_ANON_KEY = envObj.VITE_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_KEY;
const BACKEND_URL = (envObj.VITE_BACKEND_URL || RENDER_API_BASE).replace(/\/+$/, '');

export const supabase: SupabaseClient =
    (transportLib as any).sb ?? createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export interface RoomShortlistRow {
    id?: string;
    room_code: string;
    team: TeamCode;
    player_id: string;
    max_bid: number;
    auto_bid: boolean;
}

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

const THEMES = ['dark', 'cyber', 'light', 'jersey'];
const MEGA_PURSE_CAP = 120;
const CARRYOVER_PURSE_CAP = 125;

export function isCarryoverMiniAuction(room?: Room | null): boolean {
    return Boolean(room && (room.name || '').toUpperCase().includes('2028'));
}

export function getRoomPurseCap(room?: Room | null): number {
    return isCarryoverMiniAuction(room) ? CARRYOVER_PURSE_CAP : MEGA_PURSE_CAP;
}

export function normalizePlayerName(name?: string | null): string {
    return String(name ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

function applyThemeToDom(theme: string) {
    try {
        if (typeof document !== 'undefined') {
            if (theme === 'dark') {
                document.documentElement.removeAttribute('data-theme');
            } else {
                document.documentElement.setAttribute('data-theme', theme);
            }
        }
        localStorage.setItem('ipl_theme', theme);
    } catch {
        // ignore storage/DOM errors
    }
}

function getSavedTheme(): string {
    try {
        const saved = localStorage.getItem('ipl_theme');
        if (saved && THEMES.includes(saved)) {
            applyThemeToDom(saved);
            return saved;
        }
    } catch {
        // ignore
    }
    return 'dark';
}

function secureRandomIndex(length: number): number {
    if (length <= 1) return 0;
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            const buf = new Uint32Array(1);
            crypto.getRandomValues(buf);
            return buf[0] % length;
        }
    } catch {
        // fallback below
    }
    return Math.floor(Math.random() * length);
}

export function getActivePlan(room?: Room | null, selectedPlan?: RetentionPlanKey): RetentionPlan {
    const key: RetentionPlanKey =
        (room?.ret_plan && RET_PLANS[room.ret_plan] ? room.ret_plan : undefined) ||
        (selectedPlan && RET_PLANS[selectedPlan] ? selectedPlan : '18_14_11');
    return RET_PLANS[key];
}

export function getCapHit(
    plan: RetentionPlan,
    slotIndex: number,
    _player?: Player | null
): number {
    const slabs = (PLAN_SLABS[plan.key] ?? plan.slabs) ?? [18, 14, 11, 18, 14, 8];
    return slabs[slotIndex] ?? 8;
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
    const maxRtm = (plan?.maxRtm ?? plan?.maxRet) ?? 6;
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
    const seenNames = new Set<string>();
    const out: (RoomPlayer & { player?: Player; pid: any; price: number })[] = [];

    for (const rp of roomPlayers) {
        if (rp.team === team && (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained)) {
            const pid = rp.pid ?? rp.player_id;
            const key = String(pid ?? '');
            const pl = pMap[key];
            const nKey = normalizePlayerName(pl?.name);
            if (!key || seen.has(key) || (nKey && seenNames.has(nKey))) continue;
            seen.add(key);
            if (nKey) seenNames.add(nKey);
            const price = Number((rp.price ?? rp.sold_price) ?? 0);
            out.push({
                ...rp,
                pid,
                player_id: key,
                price,
                sold_price: price,
                player: pl,
            });
        }
    }

    for (const ret of retention) {
        if (ret.team === team) {
            const key = String(ret.pid);
            const pl = pMap[key];
            const nKey = normalizePlayerName(pl?.name);
            if (!key || seen.has(key) || (nKey && seenNames.has(nKey))) continue;
            seen.add(key);
            if (nKey) seenNames.add(nKey);
            const price = Number(((ret as any).cost ?? (ret as any).price) ?? 0);
            out.push({
                room_code: (ret as any).room_code ?? '',
                player_id: key,
                pid: ret.pid,
                team,
                sold_price: price,
                price,
                status: 'retained',
                is_retained: true,
                player: pl,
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
        : (retentionArg ?? []);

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
    const seenNames = new Set<string>();

    const addPlayer = (pid: number | string) => {
        const key = String(pid);
        if (!key || seen.has(key)) return;
        const p = playersMap[key];
        const nKey = normalizePlayerName(p?.name);
        if (nKey && seenNames.has(nKey)) return;
        seen.add(key);
        if (nKey) seenNames.add(nKey);
        counts.total++;
        counts.n++;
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

        const bowlType = String((((p as any).bowl_type ?? (p as any).style) ?? p.role) ?? '').toLowerCase();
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
            addPlayer((rp.pid ?? rp.player_id) ?? '');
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
        : (playersMapOrTeams ?? {});
    const counts = getTeamCounts(roomPlayers, playersMap, team, retention);
    const ids = new Set<string>();
    for (const rp of roomPlayers ?? []) {
        if (rp.team === team && (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained)) {
            ids.add(String((rp.pid ?? rp.player_id) ?? ''));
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

export function getRetentionBlockReason(params: {
    pid: number | string;
    myTeam: TeamCode;
    room: Room | null;
    roomPlayers: RoomPlayer[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
}): string | null {
    const { pid, myTeam, room, roomPlayers, playersMap, retention } = params;

    if (room && room.status !== 'lobby' && room.phase !== 'retention') {
        return 'AUCTION LIVE';
    }

    const pidStr = String(pid);
    const targetPlayer = playersMap[pidStr];
    const targetName = normalizePlayerName(targetPlayer?.name);

    const matchesTarget = (candPid: number | string | null | undefined): boolean => {
        const key = String(candPid ?? '');
        if (!key) return false;
        if (key === pidStr) return true;
        if (!targetName) return false;
        const candName = normalizePlayerName(playersMap[key]?.name);
        return Boolean(candName && candName === targetName);
    };

    if (room?.cur && matchesTarget(room.cur)) {
        return 'ON BLOCK';
    }

    for (const rp of roomPlayers) {
        if (!matchesTarget(rp.pid ?? rp.player_id)) continue;
        if (rp.status === 'sold' && !rp.is_retained) {
            return `SOLD · ${rp.team || 'SOLD'}`;
        }
        if (rp.status === 'live') {
            return 'ON BLOCK';
        }
        if (rp.status === 'unsold') {
            return 'ALREADY AUCTIONED';
        }
        if ((rp.is_retained || rp.status === 'retained' || Boolean(rp.team)) && rp.team && rp.team !== myTeam) {
            return `RETAINED · ${rp.team}`;
        }
    }

    for (const ret of retention) {
        if (matchesTarget(ret.pid) && ret.team !== myTeam) {
            return `RETAINED · ${ret.team}`;
        }
    }

    return null;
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
        out += chars[secureRandomIndex(chars.length)];
    }
    return out;
}

function shuffleArray<T>(items: T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = secureRandomIndex(i + 1);
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

function shufflePlayersWithinSets(catalog: Player[]): Player[] {
    const bySet = new Map<number, Player[]>();
    for (const p of catalog) {
        const setNum = resolveSetNumber(p);
        const list = bySet.get(setNum) ?? [];
        list.push(p);
        bySet.set(setNum, list);
    }

    const sortedSets = Array.from(bySet.keys()).sort((a, b) => a - b);
    const result: Player[] = [];
    for (const setNum of sortedSets) {
        result.push(...shuffleArray(bySet.get(setNum) ?? []));
    }
    return result;
}

function normalizePlayer(raw: any, idx = 0): Player {
    const baseVal = resolveBasePriceCr(raw);
    const setNum = resolveSetNumber(raw);
    return {
        ...raw,
        id: raw.id,
        name: String(raw.name ?? 'Unknown Player').trim(),
        role: raw.role ?? 'BAT',
        country: raw.country ?? 'India',
        is_overseas:
            typeof raw.is_overseas === 'boolean'
                ? raw.is_overseas
                : Boolean(raw.country && String(raw.country).toLowerCase() !== 'india'),
        base: baseVal,
        base_price: baseVal,
        set_no: setNum,
        set_order: setNum,
        order_no: Number(raw.order_no ?? (idx + 1)),
        set_name: raw.set_name ?? `Set ${setNum}`,
    };
}

function normalizeRoomPlayer(raw: any): RoomPlayer {
    const pid = raw.pid ?? raw.player_id;
    const p1 = Number(raw.price ?? 0);
    const p2 = Number(raw.sold_price ?? 0);
    const price = p1 > 0 ? p1 : p2;
    const isRetained = Boolean(raw.is_retained || raw.status === 'retained');
    const effectiveStatus = isRetained ? 'retained' : raw.status;

    return {
        ...raw,
        pid,
        player_id: String(pid ?? ''),
        price,
        sold_price: price,
        is_retained: isRetained,
        status: effectiveStatus,
    };
}

function normalizeRoom(raw: any): Room {
    const cur = (raw.cur ?? raw.cur_player) ?? null;
    const bid = Number((raw.bid ?? raw.cur_bid) ?? 0);
    const bidder = ((raw.bidder ?? raw.cur_team) ?? null) as TeamCode | null;
    const endsAt = (raw.ends_at ?? raw.bid_end) ?? null;
    const resPrice = Number((((raw.res_price ?? raw.last_price) ?? bid) ?? 0));
    const rtmOn = Boolean(raw.rtm_on || raw.phase === 'rtm');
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
        rtm_on: rtmOn,
        rtm_stage: raw.rtm_stage ?? (rtmOn ? 1 : null),
    };
}

function extractPassedTeams(
    chat: ChatMessage[],
    curPid: number | string | null | undefined
): TeamCode[] {
    if (curPid === null || curPid === undefined || curPid === '') return [];
    const target = String(curPid);
    const passed = new Set<TeamCode>();

    for (const msg of chat) {
        const txt = String((msg.text ?? msg.msg) ?? '');
        const match = txt.match(/^\[PASS #([^\]]+)\]\s+([A-Z]+)\b/);
        if (match && match[1] === target && TEAMS.includes(match[2] as TeamCode)) {
            passed.add(match[2] as TeamCode);
        }
    }
    return Array.from(passed);
}

function getUniquePendingPlayers(
    roomPlayers: RoomPlayer[],
    playersMap: Record<string, Player> = {},
    retention: RetentionRow[] = []
): RoomPlayer[] {
    const blockedPids = new Set<string>();
    const blockedNames = new Set<string>();

    const markBlocked = (pidRaw: number | string | null | undefined) => {
        const key = String(pidRaw ?? '');
        if (!key) return;
        blockedPids.add(key);
        const nKey = normalizePlayerName(playersMap[key]?.name);
        if (nKey) blockedNames.add(nKey);
    };

    for (const ret of retention) {
        markBlocked(ret.pid);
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
            markBlocked(key);
        }
    }

    const seenPendingPids = new Set<string>();
    const seenPendingNames = new Set<string>();
    return [...roomPlayers].filter((rp) => {
        const key = String((rp.pid ?? rp.player_id) ?? '');
        if (!key || blockedPids.has(key) || seenPendingPids.has(key)) return false;
        if (rp.status !== 'upcoming' && rp.status !== 'pending') return false;

        const nKey = normalizePlayerName(playersMap[key]?.name);
        if (nKey && (blockedNames.has(nKey) || seenPendingNames.has(nKey))) {
            return false;
        }

        seenPendingPids.add(key);
        if (nKey) seenPendingNames.add(nKey);
        return true;
    });
}

function getRoomPlayerSetNum(rp: RoomPlayer, playersMap: Record<string, Player>): number {
    const key = String((rp.pid ?? rp.player_id) ?? '');
    const pl = playersMap[key];
    if (pl) return resolveSetNumber(pl);
    return resolveSetNumber(rp);
}

function pickRandomNextPlayerFromActiveSet(
    roomPlayers: RoomPlayer[],
    playersMap: Record<string, Player>,
    retention: RetentionRow[] = []
): RoomPlayer | null {
    const pending = getUniquePendingPlayers(roomPlayers, playersMap, retention);
    if (!pending.length) return null;

    let activeSet = Number.POSITIVE_INFINITY;
    for (const rp of pending) {
        const setNum = getRoomPlayerSetNum(rp, playersMap);
        if (setNum < activeSet) activeSet = setNum;
    }

    const inActiveSet = pending.filter((rp) => getRoomPlayerSetNum(rp, playersMap) === activeSet);
    const pool = inActiveSet.length > 0 ? inActiveSet : pending;
    return pool[secureRandomIndex(pool.length)] ?? null;
}

function countRemainingInSet(
    roomPlayers: RoomPlayer[],
    playersMap: Record<string, Player>,
    setNum: number,
    excludePid: string,
    retention: RetentionRow[] = []
): number {
    const excludeName = normalizePlayerName(playersMap[excludePid]?.name);
    return getUniquePendingPlayers(roomPlayers, playersMap, retention).filter((rp) => {
        const key = String((rp.pid ?? rp.player_id) ?? '');
        const nKey = normalizePlayerName(playersMap[key]?.name);
        if (key === excludePid || (excludeName && nKey === excludeName)) return false;
        return getRoomPlayerSetNum(rp, playersMap) === setNum;
    }).length;
}

async function updateRoomPlayerRow(
    roomCode: string,
    roomPlayers: RoomPlayer[],
    pidStr: string,
    payload: Record<string, unknown>
) {
    const matchingIds = roomPlayers
        .filter((rp) => (String(rp.pid) === pidStr || String(rp.player_id) === pidStr) && rp.id)
        .map((rp) => rp.id);

    const q = supabase.from('room_players').update(payload).eq('room_code', roomCode);
    if (matchingIds.length > 0) {
        return q.in('id', matchingIds);
    }
    return q.eq('player_id', pidStr);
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

export interface PublicRoomSummary {
    code: string;
    name: string;
    mode: AuctionMode;
    status: Room['status'];
    bid_sec: number;
    ai_enabled: boolean;
    late_join: boolean;
    humanCount: number;
    claimedTeams: number;
    hostName?: string;
    openTeams?: TeamCode[];
    created_at?: string;
}

export interface CreateRoomInput {
    roomName?: string;
    mode?: AuctionMode;
    bidSec?: number;
    poolPreset?: PoolPreset;
    aiEnabled?: boolean;
    isPublic?: boolean;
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
    poolPreset: PoolPreset;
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
    roomShortlists: RoomShortlistRow[];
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
    publicRooms: PublicRoomSummary[];
    publicRoomsLoading: boolean;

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
    pausedLeftMs: number;
    serverNow: () => number;

    watchlist: Record<string, boolean>;
    watchMax: Record<string, number>;
    autoBidEnabled: Record<string, boolean>;
    lotBids: { team: TeamCode; amount: number; ts: number }[];
    passedTeams: TeamCode[];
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
    setPoolPreset: (preset: PoolPreset) => void;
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
    fetchPublicRooms: () => Promise<void>;

    createRoom: (opts?: CreateRoomInput) => Promise<void>;
    createCarryoverRoom: (
        payload: CarryoverSeasonPayload,
        opts?: { roomName?: string; bidSec?: number; aiEnabled?: boolean }
    ) => Promise<void>;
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
    passLot: () => Promise<void>;
    rtmRaise: (amount?: number) => Promise<void>;
    rtmRespond: (useRtm: boolean) => Promise<void>;
    respondRtm: (useRtm: boolean) => Promise<void>;
    tickAuction: () => Promise<void>;
    pauseAuction: () => Promise<void>;
    resumeAuction: () => Promise<void>;
    skipPlayer: () => Promise<void>;
    skipSet: () => Promise<void>;
    startAcceleratedRound: (pids?: (number | string)[]) => Promise<void>;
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
    setProxyBid: (pid: number | string, maxPrice: number, enabled: boolean) => void;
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
    triggerAiAutoTrade: (silent?: boolean) => Promise<void>;

    startOfflineAi: () => void;
    startPractice: () => void;
    setScreen: (screen: string) => void;
}

let activeChannel: RealtimeChannel | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let hostTickTimer: ReturnType<typeof setInterval> | null = null;
let visHandler: (() => void) | null = null;
let tableDebounceTimers: Record<string, ReturnType<typeof setTimeout>> = {};
let realtimeSubscribed = false;
let presenceSynced = false;
let presenceOnlineUids = new Set<string>();
let syncCycleCount = 0;
let pollInFlight = false;
let lastFastPullMs = 0;
let advancingLot = false;
let retentionBusy = false;
let tickingAuction = false;
let refreshSeq = 0;
let activeRoomGuard = '';
let hydratedShortlistKey = '';

async function loadNormalizedCatalog(): Promise<{
    uniquePlayers: Player[];
    fullMap: Record<string, Player>;
}> {
    const tableCandidates = ['players', 'ipl_players', 'player_pool'];
    for (const tbl of tableCandidates) {
        try {
            const { data, error } = await supabase.from(tbl).select('*').range(0, 999);
            if (!error && Array.isArray(data) && data.length > 0) {
                const normalized = data
                    .map((row, i) => normalizePlayer(row, i))
                    .sort(
                        (a, b) =>
                            resolveSetNumber(a) - resolveSetNumber(b) ||
                            resolveBasePriceCr(b) - resolveBasePriceCr(a) ||
                            Number(b.rating ?? 0) - Number(a.rating ?? 0)
                    );

                const fullMap: Record<string, Player> = {};
                const seenIds = new Set<string>();
                const seenNames = new Set<string>();
                const uniquePlayers: Player[] = [];

                for (const p of normalized) {
                    fullMap[String(p.id)] = p;
                    const idKey = String(p.id);
                    const nameKey = normalizePlayerName(p.name);
                    if (seenIds.has(idKey) || (nameKey && seenNames.has(nameKey))) {
                        continue;
                    }
                    seenIds.add(idKey);
                    if (nameKey) seenNames.add(nameKey);
                    uniquePlayers.push(p);
                }

                return { uniquePlayers, fullMap };
            }
        } catch {
            // try next table name
        }
    }

    const fallbackMap: Record<string, Player> = {};
    for (const p of DEFAULT_FALLBACK_PLAYERS) fallbackMap[String(p.id)] = p;
    return { uniquePlayers: DEFAULT_FALLBACK_PLAYERS, fullMap: fallbackMap };
}

export const useAuctionStore = create<AuctionStore>((set, get) => {
    const syncShortlistToSupabase = (
        pidStr: string,
        maxPrice: number,
        autoBid: boolean,
        remove = false
    ) => {
        const room = get().room;
        const myTeam = get().getMyTeam();
        if (!room || !myTeam) return;

        if (remove || maxPrice <= 0) {
            set((s) => ({
                roomShortlists: s.roomShortlists.filter(
                    (row) => !(row.team === myTeam && String(row.player_id) === pidStr)
                ),
            }));
            void supabase
                .from('room_shortlists')
                .delete()
                .eq('room_code', room.code)
                .eq('team', myTeam)
                .eq('player_id', pidStr);
            return;
        }

        const cleanMax = Number(Math.max(0.2, maxPrice).toFixed(2));
        const nextRow: RoomShortlistRow = {
            room_code: room.code,
            team: myTeam,
            player_id: pidStr,
            max_bid: cleanMax,
            auto_bid: autoBid,
        };

        set((s) => ({
            roomShortlists: [
                ...s.roomShortlists.filter(
                    (row) => !(row.team === myTeam && String(row.player_id) === pidStr)
                ),
                nextRow,
            ],
        }));

        void supabase
            .from('room_shortlists')
            .upsert(nextRow, { onConflict: 'room_code,team,player_id' });
    };

    const buildShortlistMap = (): Record<string, ShortlistBidEntry[]> => {
        const { roomShortlists, autoBidEnabled, watchMax } = get();
        const myTeam = get().getMyTeam();
        const byPid: Record<string, ShortlistBidEntry[]> = {};

        const pushEntry = (pidStr: string, team: TeamCode, maxBid: number) => {
            if (!pidStr || !team || maxBid <= 0) return;
            const list = byPid[pidStr] ?? [];
            const existing = list.find((e) => e.team === team);
            if (existing) {
                existing.maxBid = Math.max(existing.maxBid, maxBid);
            } else {
                list.push({ team, maxBid });
            }
            byPid[pidStr] = list;
        };

        for (const row of roomShortlists) {
            if (!row.auto_bid) continue;
            pushEntry(String(row.player_id), row.team, Number(row.max_bid || 0));
        }

        if (myTeam) {
            for (const [pidStr, on] of Object.entries(autoBidEnabled)) {
                if (!on) continue;
                const cap = Number(watchMax[pidStr] || 0);
                if (cap > 0) pushEntry(pidStr, myTeam, cap);
            }
        }

        return byPid;
    };

    // ==================== GRANULAR SINGLE-TABLE REALTIME SYNC ====================
    const applyRoomRow = (rawRoom: any) => {
        if (!rawRoom || !rawRoom.code) return;
        const rowCode = String(rawRoom.code).trim().toUpperCase();
        if (activeRoomGuard !== rowCode) return;

        const prevRoom = get().room;
        const prevLotBids = get().lotBids;
        const normRoom = normalizeRoom(rawRoom);

        if (normRoom.status === 'paused' && !normRoom.left_ms && get().pausedLeftMs > 0) {
            normRoom.left_ms = get().pausedLeftMs;
        }

        if (normRoom.cur && !normRoom.bidder) {
            const curPl = get().playersMap[String(normRoom.cur)];
            if (curPl) {
                const fixedBase = resolveBasePriceCr(curPl);
                normRoom.bid = fixedBase;
                normRoom.cur_bid = fixedBase;
            }
        }

        let nextLotBids = prevLotBids;
        const lotChanged = String(normRoom.cur ?? '') !== String(prevRoom?.cur ?? '');
        if (lotChanged) {
            nextLotBids =
                normRoom.cur && normRoom.bidder
                    ? [{ team: normRoom.bidder, amount: Number(normRoom.bid || 0), ts: Date.now() }]
                    : [];
        } else if (
            normRoom.cur &&
            normRoom.bidder &&
            (Number(normRoom.bid || 0) !== Number(prevRoom?.bid || 0) ||
                normRoom.bidder !== prevRoom?.bidder)
        ) {
            const latest = prevLotBids[0];
            const amt = Number(normRoom.bid || 0);
            if (!latest || latest.team !== normRoom.bidder || latest.amount !== amt) {
                nextLotBids = [
                    { team: normRoom.bidder, amount: amt, ts: Date.now() },
                    ...prevLotBids.slice(0, 14),
                ];
            }
        }

        if (
            normRoom.res_kind &&
            normRoom.res_pid &&
            (prevRoom?.res_pid !== normRoom.res_pid || prevRoom?.res_kind !== normRoom.res_kind)
        ) {
            const pName = get().playersMap[String(normRoom.res_pid)]?.name || 'Player';
            if (normRoom.res_kind === 'sold' && normRoom.res_team) {
                audio.sold();
                get().pushToast(
                    `SOLD: ${pName} → ${normRoom.res_team} (₹${Number(normRoom.res_price || 0).toFixed(2)} Cr)`,
                    'success'
                );
            } else if (normRoom.res_kind === 'unsold') {
                audio.unsold();
                get().pushToast(`UNSOLD: ${pName}`, 'warn');
            }
        }

        const syncedRetPlan: RetentionPlanKey =
            normRoom.ret_plan && RET_PLANS[normRoom.ret_plan]
                ? normRoom.ret_plan
                : get().selectedRetPlan;

        const passedTeams = lotChanged
            ? extractPassedTeams(get().chat, normRoom.cur)
            : get().passedTeams;

        set({
            code: normRoom.code,
            room: normRoom,
            selectedRetPlan: syncedRetPlan,
            lotBids: nextLotBids,
            passedTeams,
            connectionStatus: 'live',
        });
    };

    const syncRoomRow = async (codeArg?: string) => {
        const targetCode = (codeArg || activeRoomGuard || '').trim().toUpperCase();
        if (!targetCode || activeRoomGuard !== targetCode) return;
        const { data, error } = await supabase
            .from('rooms')
            .select('*')
            .eq('code', targetCode)
            .maybeSingle();
        if (error || activeRoomGuard !== targetCode) return;
        if (!data) {
            activeRoomGuard = '';
            set({ room: null, code: '' });
            return;
        }
        applyRoomRow(data);
    };

    const syncMembers = async (roomCode: string) => {
        if (activeRoomGuard !== roomCode) return;
        const { data, error } = await supabase
            .from('room_members')
            .select('*')
            .eq('room_code', roomCode);
        if (error || activeRoomGuard !== roomCode) return;

        const membersList = (data ?? []) as Member[];
        const myMemberRow = membersList.find((m) => m.uid === get().uid);
        if (myMemberRow?.removed) {
            activeRoomGuard = '';
            hydratedShortlistKey = '';
            get().unsubscribeRoom();
            try {
                localStorage.removeItem('ipl_room_code');
            } catch {
                // ignore
            }
            set({
                code: '',
                room: null,
                savedRoomCode: '',
                joinCode: '',
                pausedLeftMs: 0,
                members: [],
                roomTeams: [],
                roomPlayers: [],
                roomShortlists: [],
                chat: [],
                messages: [],
                trades: [],
            });
            get().pushToast('You were removed from this auction room by the host.', 'error');
            return;
        }

        set({
            members: membersList,
            onlineUids: presenceSynced
                ? Array.from(presenceOnlineUids)
                : membersList.filter((m) => !m.removed).map((m) => m.uid),
        });
    };

    const syncTeams = async (roomCode: string) => {
        if (activeRoomGuard !== roomCode) return;
        const { data, error } = await supabase
            .from('room_teams')
            .select('*')
            .eq('room_code', roomCode);
        if (error || activeRoomGuard !== roomCode) return;
        set({
            roomTeams: (data ?? []).map((t: any) => ({
                ...t,
                rtm: (t.rtm ?? t.rtm_left) ?? 0,
                rtm_left: (t.rtm_left ?? t.rtm) ?? 0,
            })),
        });
    };

    const syncRoomPlayers = async (roomCode: string) => {
        if (activeRoomGuard !== roomCode || advancingLot) return;
        const { data, error } = await supabase
            .from('room_players')
            .select('*')
            .eq('room_code', roomCode)
            .range(0, 999);
        if (error || activeRoomGuard !== roomCode) return;
        set({ roomPlayers: (data ?? []).map(normalizeRoomPlayer) });
    };

    const syncChat = async (roomCode: string) => {
        if (activeRoomGuard !== roomCode) return;
        const { data, error } = await supabase
            .from('room_chat')
            .select('*')
            .eq('room_code', roomCode)
            .order('created_at', { ascending: false })
            .limit(120);
        if (error || activeRoomGuard !== roomCode) return;

        const chatList = ((data ?? []) as any[])
            .slice()
            .reverse()
            .map((c) => ({
                ...c,
                msg: (c.msg ?? c.text) ?? '',
                text: (c.text ?? c.msg) ?? '',
                ts: c.ts ?? c.created_at,
            })) as ChatMessage[];

        set({
            chat: chatList,
            messages: chatList,
            passedTeams: extractPassedTeams(chatList, get().room?.cur),
        });
    };

    const syncTrades = async (roomCode: string) => {
        if (activeRoomGuard !== roomCode) return;
        const { data, error } = await supabase
            .from('room_trades')
            .select('*')
            .eq('room_code', roomCode)
            .order('created_at', { ascending: false });
        if (error || activeRoomGuard !== roomCode) return;
        set({ trades: (data ?? []) as Trade[] });
    };

    const scheduleTableSync = (
        table: 'room' | 'members' | 'teams' | 'players' | 'chat' | 'trades',
        roomCode: string,
        delayMs = 140
    ) => {
        const key = `${roomCode}:${table}`;
        if (tableDebounceTimers[key]) clearTimeout(tableDebounceTimers[key]);
        tableDebounceTimers[key] = setTimeout(() => {
            delete tableDebounceTimers[key];
            if (activeRoomGuard !== roomCode) return;
            if (table === 'room') void syncRoomRow(roomCode);
            else if (table === 'members') void syncMembers(roomCode);
            else if (table === 'teams') void syncTeams(roomCode);
            else if (table === 'players') void syncRoomPlayers(roomCode);
            else if (table === 'chat') void syncChat(roomCode);
            else if (table === 'trades') void syncTrades(roomCode);
        }, delayMs);
    };

    // Silent engine runner election: keeps live auction running if Host disconnects,
    // without ever changing rooms.admin or transferring Host permissions.
    const canDriveAuctionEngine = (): boolean => {
        const { room, uid, members } = get();
        if (!room || room.status !== 'live' || activeRoomGuard !== room.code) return false;

        // Original host always drives the auction engine when online
        if (room.admin === uid) return true;

        // Only active, non-removed room members can act as silent backup runners
        const amActive = members.some((m) => !m.removed && m.uid === uid);
        if (!amActive) return false;

        const onlineNonHost = members
            .filter((m) => !m.removed && m.uid !== room.admin)
            .filter((m) => !presenceSynced || presenceOnlineUids.has(m.uid))
            .map((m) => m.uid)
            .sort();

        const myRank = onlineNonHost.indexOf(uid);
        if (myRank === -1) return false;

        // 1. Host left the room or dropped from Realtime Presence -> #1 online member runs engine silently
        const hostInRoom = Boolean(
            room.admin && members.some((m) => !m.removed && m.uid === room.admin)
        );
        const hostOffline =
            !hostInRoom ||
            (presenceSynced && Boolean(room.admin) && !presenceOnlineUids.has(room.admin));

        if (hostOffline && myRank === 0) return true;

        // 2. Safety net if host's mobile browser is background-throttled and timer stalls past 0.0s
        const staleTarget = room.cur ? room.ends_at : room.next_at;
        if (staleTarget) {
            const overdueMs = get().serverNow() - Date.parse(String(staleTarget));
            if (overdueMs >= 2500 + myRank * 1500) return true;
        }

        return false;
    };

    const finalizeLotSale = async (
        buyer: TeamCode,
        price: number,
        useRtm: boolean
    ): Promise<boolean> => {
        const { room, roomTeams, roomPlayers, playersMap, retention, selectedRetPlan } = get();
        if (!room || room.status !== 'live' || !room.cur || advancingLot || !activeRoomGuard) {
            return false;
        }

        let saleCommitted = false;
        advancingLot = true;
        try {
            const soldPid = String(room.cur);
            const rt = roomTeams.find((t) => t.team === buyer);
            const soldPlayer = playersMap[soldPid];
            const pName = soldPlayer?.name || 'Player';
            const soldSetNum = soldPlayer ? resolveSetNumber(soldPlayer) : 1;
            const setCompleted =
                countRemainingInSet(roomPlayers, playersMap, soldSetNum, soldPid, retention) === 0;
            const nextAt = new Date(get().serverNow() + 1400).toISOString();

            const { data: closedRows, error: closeErr } = await supabase
                .from('rooms')
                .update({
                    cur: null,
                    cur_player: null,
                    bid: 0,
                    cur_bid: 0,
                    bidder: null,
                    cur_team: null,
                    ends_at: null,
                    bid_end: null,
                    rtm_on: false,
                    rtm_team: null,
                    rtm_stage: null,
                    phase: 'auction',
                    res_kind: 'sold',
                    res_pid: soldPid,
                    res_team: buyer,
                    res_price: price,
                    res_setdone: setCompleted,
                    next_at: nextAt,
                })
                .eq('code', room.code)
                .eq('cur', soldPid)
                .eq('status', 'live')
                .select('code');

            if (closeErr || !Array.isArray(closedRows) || closedRows.length === 0) {
                await get().refreshRoom(room.code);
                return false;
            }

            await updateRoomPlayerRow(room.code, roomPlayers, soldPid, {
                team: buyer,
                price,
                sold_price: price,
                status: 'sold',
                is_rtm: useRtm,
            });

            if (rt) {
                const nextPurse = Math.max(0, Number((Number(rt.purse) - price).toFixed(2)));
                const teamPatch: Record<string, unknown> = { purse: nextPurse };
                if (useRtm) {
                    const curRtm = getTeamRtm(
                        roomTeams,
                        buyer,
                        retention,
                        getActivePlan(room, selectedRetPlan)
                    );
                    const nextRtm = Math.max(0, curRtm - 1);
                    teamPatch.rtm = nextRtm;
                    teamPatch.rtm_left = nextRtm;
                }
                await supabase
                    .from('room_teams')
                    .update(teamPatch)
                    .eq('room_code', room.code)
                    .eq('team', buyer);
            }

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: useRtm ? 'RTM Desk' : 'Auctioneer',
                text: useRtm
                    ? `RTM EXERCISED: ${buyer} matched & signed ${pName} for ₹${price.toFixed(2)} Cr`
                    : `SOLD: ${buyer} acquired ${pName} for ₹${price.toFixed(2)} Cr`,
                is_system: true,
            });

            saleCommitted = true;
            set((s) => ({ confettiTick: s.confettiTick + 1, passedTeams: [] }));
            await get().refreshRoom(room.code);
        } finally {
            advancingLot = false;
        }

        // Let AI franchises organically pitch smart trades every 6 completed auction sales
        if (saleCommitted && canDriveAuctionEngine() && get().getAiTeams().length > 0) {
            const completedSales = get().roomPlayers.filter(
                (rp) => rp.status === 'sold' && !rp.is_retained
            ).length;
            if (completedSales >= 8 && completedSales % 6 === 0) {
                void get().triggerAiAutoTrade(true);
            }
        }

        return saleCommitted;
    };

    return {
        uid: getOrCreateUid(),
        myName: getSavedName(),
        playerName: getSavedName(),
        name: getSavedName(),
        roomName: 'TATA IPL MEGA AUCTION 2027',
        mode: 'ai',
        poolPreset: 'mega',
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
        roomShortlists: [],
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
        publicRooms: [],
        publicRoomsLoading: false,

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
        pausedLeftMs: 0,
        serverNow: () => Date.now() + get().serverOffsetMs,

        watchlist: {},
        watchMax: {},
        autoBidEnabled: {},
        lotBids: [],
        passedTeams: [],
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
        theme: getSavedTheme(),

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
            return Number(rt?.purse ?? getRoomPurseCap(get().room));
        },

        getTeamRtm: (team) => {
            if (isCarryoverMiniAuction(get().room)) return 0;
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

        setPoolPreset: (poolPreset) => set({ poolPreset }),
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

        setTheme: (theme) => {
            applyThemeToDom(theme);
            set({ theme });
        },

        cycleTheme: () =>
            set((s) => {
                const idx = THEMES.indexOf(s.theme);
                const next = THEMES[(idx + 1) % THEMES.length];
                applyThemeToDom(next);
                return { theme: next };
            }),

        boot: async () => {
            await get().init();
        },

        init: async () => {
            set({ booting: true, bootStep: 'Loading player pool...' });
            try {
                const { uniquePlayers, fullMap } = await loadNormalizedCatalog();
                set({ players: uniquePlayers, allPlayers: uniquePlayers, playersMap: fullMap });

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
                const rawTs = Number(((res?.server_ms ?? res?.now ?? res?.server_time) ?? res?.ts) ?? 0);
                if (!Number.isFinite(rawTs) || rawTs <= 0) return;

                const serverMs = rawTs < 1e12 ? rawTs * 1000 : rawTs;
                const offset = Math.round(serverMs - (t0 + t1) / 2);
                if (Math.abs(offset) <= 300_000) {
                    set({ serverOffsetMs: offset });
                }
            } catch {
                // keep 0 offset
            }
        },

        refreshRoom: async (codeArg) => {
            const targetCode = (((codeArg || get().room?.code) || get().code) || '').trim().toUpperCase();
            if (!targetCode || activeRoomGuard !== targetCode) return;

            const seq = ++refreshSeq;

            const [roomRes, memRes, teamRes, rpRes, chatRes, tradeRes, retRes, lockRes, slRes] =
                await Promise.all([
                    supabase.from('rooms').select('*').eq('code', targetCode).maybeSingle(),
                    supabase.from('room_members').select('*').eq('room_code', targetCode),
                    supabase.from('room_teams').select('*').eq('room_code', targetCode),
                    supabase.from('room_players').select('*').eq('room_code', targetCode).range(0, 999),
                    supabase
                        .from('room_chat')
                        .select('*')
                        .eq('room_code', targetCode)
                        .order('created_at', { ascending: false })
                        .limit(120),
                    supabase
                        .from('room_trades')
                        .select('*')
                        .eq('room_code', targetCode)
                        .order('created_at', { ascending: false }),
                    supabase.from('room_retention').select('*').eq('room_code', targetCode),
                    supabase.from('room_ret_lock').select('*').eq('room_code', targetCode),
                    supabase.from('room_shortlists').select('*').eq('room_code', targetCode),
                ]);

            if (activeRoomGuard !== targetCode || seq < refreshSeq) return;

            if (roomRes.error) return;
            if (!roomRes.data) {
                activeRoomGuard = '';
                set({ room: null, code: '' });
                return;
            }

            const prevRoom = get().room;
            const prevLotBids = get().lotBids;
            const normRoom = normalizeRoom(roomRes.data);

            // Preserve frozen countdown display if DB left_ms column is null while paused
            if (normRoom.status === 'paused' && !normRoom.left_ms && get().pausedLeftMs > 0) {
                normRoom.left_ms = get().pausedLeftMs;
            }

            const normRp = (rpRes.data ?? []).map(normalizeRoomPlayer);
            const membersList = (memRes.data ?? []) as Member[];

            // Immediately boot user back to Home screen if kicked by the host
            const myMemberRow = membersList.find((m) => m.uid === get().uid);
            if (myMemberRow?.removed) {
                activeRoomGuard = '';
                hydratedShortlistKey = '';
                get().unsubscribeRoom();
                try {
                    localStorage.removeItem('ipl_room_code');
                } catch {
                    // ignore
                }
                set({
                    code: '',
                    room: null,
                    savedRoomCode: '',
                    joinCode: '',
                    pausedLeftMs: 0,
                    members: [],
                    roomTeams: [],
                    roomPlayers: [],
                    roomShortlists: [],
                    chat: [],
                    messages: [],
                    trades: [],
                });
                get().pushToast('You were removed from this auction room by the host.', 'error');
                return;
            }

            const shortlistRows = (slRes.error ? get().roomShortlists : (slRes.data ?? [])) as RoomShortlistRow[];
            const chatList = ((chatRes.data ?? []) as any[])
                .slice()
                .reverse()
                .map((c) => ({
                    ...c,
                    msg: (c.msg ?? c.text) ?? '',
                    text: (c.text ?? c.msg) ?? '',
                    ts: c.ts ?? c.created_at,
                })) as ChatMessage[];

            if (normRoom.cur && !normRoom.bidder) {
                const curPl = get().playersMap[String(normRoom.cur)];
                if (curPl) {
                    const fixedBase = resolveBasePriceCr(curPl);
                    normRoom.bid = fixedBase;
                    normRoom.cur_bid = fixedBase;
                }
            }

            let nextLotBids = prevLotBids;
            if (String(normRoom.cur ?? '') !== String(prevRoom?.cur ?? '')) {
                nextLotBids =
                    normRoom.cur && normRoom.bidder
                        ? [{ team: normRoom.bidder, amount: Number(normRoom.bid || 0), ts: Date.now() }]
                        : [];
            } else if (
                normRoom.cur &&
                normRoom.bidder &&
                (Number(normRoom.bid || 0) !== Number(prevRoom?.bid || 0) ||
                    normRoom.bidder !== prevRoom?.bidder)
            ) {
                const latest = prevLotBids[0];
                const amt = Number(normRoom.bid || 0);
                if (!latest || latest.team !== normRoom.bidder || latest.amount !== amt) {
                    nextLotBids = [
                        { team: normRoom.bidder, amount: amt, ts: Date.now() },
                        ...prevLotBids.slice(0, 14),
                    ];
                }
            }

            if (
                normRoom.res_kind &&
                normRoom.res_pid &&
                (prevRoom?.res_pid !== normRoom.res_pid || prevRoom?.res_kind !== normRoom.res_kind)
            ) {
                const pName = get().playersMap[String(normRoom.res_pid)]?.name || 'Player';
                if (normRoom.res_kind === 'sold' && normRoom.res_team) {
                    audio.sold();
                    get().pushToast(
                        `SOLD: ${pName} → ${normRoom.res_team} (₹${Number(normRoom.res_price || 0).toFixed(2)} Cr)`,
                        'success'
                    );
                } else if (normRoom.res_kind === 'unsold') {
                    audio.unsold();
                    get().pushToast(`UNSOLD: ${pName}`, 'warn');
                }
            }

            const syncedRetPlan: RetentionPlanKey =
                normRoom.ret_plan && RET_PLANS[normRoom.ret_plan]
                    ? normRoom.ret_plan
                    : get().selectedRetPlan;

            const passedTeams = extractPassedTeams(chatList, normRoom.cur);

            // Hydrate my team's shortlists from room_shortlists once per room+team
            const myMember = membersList.find((m) => m.uid === get().uid && !m.removed);
            const myTeamNow = myMember?.team ?? null;
            const slHydrateKey = myTeamNow ? `${targetCode}:${myTeamNow}` : '';
            let nextWatch = get().watchlist;
            let nextWatchMax = get().watchMax;
            let nextAutoBid = get().autoBidEnabled;

            if (slHydrateKey && hydratedShortlistKey !== slHydrateKey) {
                hydratedShortlistKey = slHydrateKey;
                const myDbRows = shortlistRows.filter((r) => r.team === myTeamNow);
                if (myDbRows.length > 0) {
                    nextWatch = { ...nextWatch };
                    nextWatchMax = { ...nextWatchMax };
                    nextAutoBid = { ...nextAutoBid };
                    for (const row of myDbRows) {
                        const k = String(row.player_id);
                        nextWatch[k] = true;
                        nextWatchMax[k] = Number(row.max_bid || 0);
                        nextAutoBid[k] = Boolean(row.auto_bid);
                    }
                }
            }

            set({
                code: normRoom.code,
                room: normRoom,
                selectedRetPlan: syncedRetPlan,
                lotBids: nextLotBids,
                passedTeams,
                members: membersList,
                onlineUids: presenceSynced
                    ? Array.from(presenceOnlineUids)
                    : membersList.filter((m) => !m.removed).map((m) => m.uid),
                roomTeams: (teamRes.data ?? []).map((t: any) => ({
                    ...t,
                    rtm: (t.rtm ?? t.rtm_left) ?? 0,
                    rtm_left: (t.rtm_left ?? t.rtm) ?? 0,
                })),
                roomPlayers: normRp,
                roomShortlists: shortlistRows,
                watchlist: nextWatch,
                watchMax: nextWatchMax,
                autoBidEnabled: nextAutoBid,
                retention: (retRes.data ?? []) as RetentionRow[],
                retLock: (lockRes.data ?? []) as RetLockRow[],
                chat: chatList,
                messages: chatList,
                trades: (tradeRes.data ?? []) as Trade[],
                connectionStatus: 'live',
            });
        },

        pullRoomFast: async () => {
            if (!activeRoomGuard || advancingLot || pollInFlight) return;
            const now = Date.now();
            if (now - lastFastPullMs < 1200) return;
            lastFastPullMs = now;
            pollInFlight = true;
            try {
                await syncRoomRow(activeRoomGuard);
                const r = get().room;
                if (r && r.status === 'live' && canDriveAuctionEngine()) {
                    await get().tickAuction();
                }
            } finally {
                pollInFlight = false;
            }
        },

        subscribeRoom: (roomCode) => {
            get().unsubscribeRoom();
            const cleanCode = roomCode.trim().toUpperCase();
            if (!cleanCode) return;
            activeRoomGuard = cleanCode;
            realtimeSubscribed = false;
            presenceSynced = false;
            presenceOnlineUids = new Set([get().uid]);
            syncCycleCount = 0;

            activeChannel = supabase
                .channel(`room_${cleanCode}`, {
                    config: { presence: { key: get().uid } },
                })
                .on('presence', { event: 'sync' }, () => {
                    if (!activeChannel || activeRoomGuard !== cleanCode) return;
                    const pState = activeChannel.presenceState();
                    const liveUids = new Set<string>(Object.keys(pState));
                    liveUids.add(get().uid);
                    presenceOnlineUids = liveUids;
                    presenceSynced = true;
                    set({ onlineUids: Array.from(liveUids) });
                })
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${cleanCode}` },
                    (payload) => {
                        if (activeRoomGuard !== cleanCode || advancingLot) return;
                        const row = payload.new as Record<string, any> | null;
                        if (payload.eventType === 'UPDATE' && row && row.code) {
                            applyRoomRow(row);
                        } else {
                            scheduleTableSync('room', cleanCode, 80);
                        }
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'room_members', filter: `room_code=eq.${cleanCode}` },
                    () => {
                        if (activeRoomGuard === cleanCode) scheduleTableSync('members', cleanCode);
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'room_teams', filter: `room_code=eq.${cleanCode}` },
                    () => {
                        if (activeRoomGuard === cleanCode) scheduleTableSync('teams', cleanCode);
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'room_players', filter: `room_code=eq.${cleanCode}` },
                    () => {
                        if (activeRoomGuard === cleanCode && !advancingLot) {
                            scheduleTableSync('players', cleanCode, 220);
                        }
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'room_chat', filter: `room_code=eq.${cleanCode}` },
                    () => {
                        if (activeRoomGuard === cleanCode) scheduleTableSync('chat', cleanCode);
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'room_trades', filter: `room_code=eq.${cleanCode}` },
                    () => {
                        if (activeRoomGuard === cleanCode) scheduleTableSync('trades', cleanCode);
                    }
                )
                .subscribe((status) => {
                    realtimeSubscribed = status === 'SUBSCRIBED';
                    if (realtimeSubscribed && activeChannel && activeRoomGuard === cleanCode) {
                        void activeChannel.track({
                            uid: get().uid,
                            name: get().myName || 'Manager',
                            online_at: Date.now(),
                        });
                    }
                    if (activeRoomGuard === cleanCode) {
                        set({ connectionStatus: realtimeSubscribed ? 'live' : 'connected' });
                    }
                });

            // 1. Zero-DB local tick loop (Host when online; #1 online member silently if Host goes offline)
            hostTickTimer = setInterval(() => {
                if (activeRoomGuard !== cleanCode || advancingLot || tickingAuction) return;
                if (canDriveAuctionEngine()) {
                    void get().tickAuction();
                }
            }, 550);

            // 2. Lightweight safety-net heartbeat (1-row check every 4s, full reconcile every 20s)
            pollTimer = setInterval(() => {
                if (activeRoomGuard !== cleanCode || advancingLot || pollInFlight) return;
                pollInFlight = true;
                syncCycleCount++;
                void (async () => {
                    try {
                        if (!realtimeSubscribed || syncCycleCount % 5 === 0) {
                            await get().refreshRoom(cleanCode);
                        } else if (get().room?.status === 'live') {
                            await syncRoomRow(cleanCode);
                        }
                    } finally {
                        pollInFlight = false;
                    }
                })();
            }, 4000);

            // 3. Instant catch-up when returning to the tab on mobile (e.g., from WhatsApp)
            if (typeof document !== 'undefined') {
                visHandler = () => {
                    if (document.visibilityState === 'visible' && activeRoomGuard === cleanCode) {
                        void get().refreshRoom(cleanCode);
                    }
                };
                document.addEventListener('visibilitychange', visHandler);
            }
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
            if (hostTickTimer) {
                clearInterval(hostTickTimer);
                hostTickTimer = null;
            }
            if (visHandler && typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', visHandler);
                visHandler = null;
            }
            for (const timer of Object.values(tableDebounceTimers)) {
                clearTimeout(timer);
            }
            tableDebounceTimers = {};
            realtimeSubscribed = false;
            presenceSynced = false;
            presenceOnlineUids = new Set();
            syncCycleCount = 0;
            pollInFlight = false;
        },

        fetchPublicRooms: async () => {
            set({ publicRoomsLoading: true });
            try {
                const { data: roomRows, error } = await supabase
                    .from('rooms')
                    .select('code, name, title, admin, mode, status, bid_sec, ai_enabled, late_join, created_at')
                    .eq('is_public', true)
                    .in('status', ['lobby', 'live', 'paused'])
                    .order('created_at', { ascending: false })
                    .limit(18);

                if (error || !Array.isArray(roomRows) || roomRows.length === 0) {
                    set({ publicRooms: [] });
                    return;
                }

                const cutoffMs = Date.now() - 6 * 60 * 60 * 1000;
                const freshRooms = roomRows.filter((r: any) => {
                    if (r.created_at) {
                        const ts = Date.parse(String(r.created_at));
                        if (Number.isFinite(ts) && ts < cutoffMs) return false;
                    }
                    const canJoinLive =
                        r.status === 'lobby' ||
                        r.mode === 'ai' ||
                        Boolean(r.ai_enabled) ||
                        Boolean(r.late_join);
                    return canJoinLive;
                });

                if (!freshRooms.length) {
                    set({ publicRooms: [] });
                    return;
                }

                const codes = freshRooms.map((r: any) => String(r.code));
                const adminByCode: Record<string, string> = {};
                for (const r of freshRooms as any[]) {
                    if (r.code && r.admin) adminByCode[String(r.code)] = String(r.admin);
                }

                const { data: memRows } = await supabase
                    .from('room_members')
                    .select('room_code, uid, team, name, is_admin, removed')
                    .in('room_code', codes)
                    .eq('removed', false);

                const humanByCode: Record<string, number> = {};
                const teamsByCode: Record<string, Set<string>> = {};
                const hostByCode: Record<string, string> = {};

                for (const m of (memRows ?? []) as any[]) {
                    const rc = String(m.room_code || '');
                    if (!rc) continue;
                    humanByCode[rc] = (humanByCode[rc] || 0) + 1;
                    if (m.team) {
                        if (!teamsByCode[rc]) teamsByCode[rc] = new Set();
                        teamsByCode[rc].add(String(m.team));
                    }
                    const isRoomHost = Boolean(
                        m.is_admin || (adminByCode[rc] && String(m.uid) === adminByCode[rc])
                    );
                    if (isRoomHost && m.name && !hostByCode[rc]) {
                        hostByCode[rc] = String(m.name);
                    }
                }

                const summaries: PublicRoomSummary[] = freshRooms
                    .map((r: any) => {
                        const code = String(r.code);
                        const claimedSet = teamsByCode[code] ?? new Set<string>();
                        const openTeams = TEAMS.filter((t) => !claimedSet.has(t));
                        return {
                            code,
                            name: String((r.name ?? r.title) || 'IPL Auction Room'),
                            mode: (r.mode || 'ai') as AuctionMode,
                            status: r.status as Room['status'],
                            bid_sec: Number(r.bid_sec || 8),
                            ai_enabled: Boolean(r.ai_enabled || r.mode === 'ai'),
                            late_join: Boolean(r.late_join),
                            humanCount: humanByCode[code] || 0,
                            claimedTeams: claimedSet.size,
                            hostName: hostByCode[code] || '',
                            openTeams,
                            created_at: r.created_at,
                        };
                    })
                    .filter((r) => r.humanCount > 0 && r.claimedTeams < 10)
                    .slice(0, 12);

                set({ publicRooms: summaries });
            } catch {
                // ignore transient network errors
            } finally {
                set({ publicRoomsLoading: false });
            }
        },

        createRoom: async (opts) => {
            const state = get();
            const cleanName = ((((state.myName || state.playerName) || state.name) || '')).trim();
            if (!cleanName) throw new Error('Please enter your manager name first');

            const chosenMode: AuctionMode = (opts?.mode || state.mode) || 'ai';
            const chosenPreset: PoolPreset = (opts?.poolPreset || state.poolPreset) || 'mega';
            const isAi =
                chosenMode === 'ai' ||
                Boolean(opts?.aiEnabled ?? (chosenMode === 'm2' && state.ai_enabled));
            const chosenBidSec = Number((opts?.bidSec || state.bidSec) || 8);
            const chosenRoomName = (((opts?.roomName || state.roomName) || 'TATA IPL MEGA AUCTION 2027')).trim();

            set({ loading: true, error: null });
            try {
                const newCode = generateRoomCode();
                const baseRoomPayload: Record<string, unknown> = {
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
                };

                let { data: roomRow, error: roomErr } = await supabase
                    .from('rooms')
                    .insert({ ...baseRoomPayload, is_public: Boolean(opts?.isPublic ?? true) })
                    .select()
                    .single();

                if (roomErr && /is_public/i.test(roomErr.message || '')) {
                    const retry = await supabase
                        .from('rooms')
                        .insert(baseRoomPayload)
                        .select()
                        .single();
                    roomRow = retry.data;
                    roomErr = retry.error;
                }

                if (roomErr || !roomRow) {
                    throw new Error(roomErr?.message || 'Failed to create room');
                }

                const teamRows = TEAMS.map((team) => ({
                    room: newCode,
                    room_code: newCode,
                    team,
                    purse: MEGA_PURSE_CAP,
                    rtm: chosenMode === 'm2' ? 6 : 0,
                    rtm_left: chosenMode === 'm2' ? 6 : 0,
                    ret_done: chosenMode !== 'm2',
                }));
                const { error: teamErr } = await supabase.from('room_teams').insert(teamRows);
                if (teamErr) throw new Error(`room_teams: ${teamErr.message}`);

                let catalog = get().players;
                if (!catalog.length) {
                    const { uniquePlayers, fullMap } = await loadNormalizedCatalog();
                    catalog = uniquePlayers;
                    set({ players: uniquePlayers, allPlayers: uniquePlayers, playersMap: fullMap });
                }

                if (catalog.length > 0) {
                    const seenIds = new Set<string>();
                    const seenNames = new Set<string>();
                    const deduped = catalog.filter((p) => {
                        const k = String(p.id);
                        const nKey = normalizePlayerName(p.name);
                        if (!k || seenIds.has(k) || (nKey && seenNames.has(nKey))) return false;
                        seenIds.add(k);
                        if (nKey) seenNames.add(nKey);
                        return true;
                    });

                    const presetCatalog = buildPresetPool(deduped, chosenPreset);
                    const shuffledCatalog = shufflePlayersWithinSets(presetCatalog);

                    const rpRows = shuffledCatalog.map((p, idx) => ({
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
                        set_no: resolveSetNumber(p),
                        order_no: idx + 1,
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
                hydratedShortlistKey = '';
                set({
                    code: newCode,
                    savedRoomCode: newCode,
                    pausedLeftMs: 0,
                    lotBids: [],
                    passedTeams: [],
                    roomShortlists: [],
                });
                await get().refreshRoom(newCode);
                get().subscribeRoom(newCode);
            } catch (err: any) {
                set({ error: err?.message || 'Failed to create room' });
                throw err;
            } finally {
                set({ loading: false });
            }
        },

        createCarryoverRoom: async (payload, opts) => {
            const state = get();
            const cleanName = ((((state.myName || state.playerName) || state.name) || '')).trim();
            if (!cleanName) throw new Error('Please enter your manager name first');

            const isAi = opts?.aiEnabled ?? true;
            const chosenBidSec = Number((opts?.bidSec || state.bidSec) || 8);
            const chosenRoomName = (opts?.roomName || 'TATA IPL 2028 MINI-AUCTION').trim();

            set({ loading: true, error: null });
            try {
                let catalog = get().players;
                if (!catalog.length) {
                    const { uniquePlayers, fullMap } = await loadNormalizedCatalog();
                    catalog = uniquePlayers;
                    set({ players: uniquePlayers, allPlayers: uniquePlayers, playersMap: fullMap });
                }
                const pMap = get().playersMap;
                const newCode = generateRoomCode();

                const { data: roomRow, error: roomErr } = await supabase
                    .from('rooms')
                    .insert({
                        code: newCode,
                        name: chosenRoomName,
                        title: chosenRoomName,
                        admin: state.uid,
                        mode: 'm2',
                        ret_plan: state.selectedRetPlan,
                        ai_enabled: isAi,
                        late_join: true,
                        bid_sec: chosenBidSec,
                        status: 'lobby',
                        phase: 'retention',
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
                    throw new Error(roomErr?.message || 'Failed to create 2028 Mini-Auction room');
                }

                // Smart AI release pass: trim overpriced low-rating bench depth to free purse for 2028
                const keptByPid = new Map<string, { team: TeamCode; price: number }>();
                const spendByTeam: Record<TeamCode, number> = {} as Record<TeamCode, number>;

                for (const t of TEAMS) {
                    const prevList = payload.squads[t] ?? [];
                    const kept: { pid: string; price: number }[] = [];

                    for (const item of prevList) {
                        const pl = pMap[String(item.pid)];
                        const rating = Number(pl?.rating ?? 78);
                        const isOverpaid = item.price >= 8 && rating < 81;
                        if (isOverpaid && prevList.length > 10) continue;
                        kept.push({ pid: String(item.pid), price: Number(item.price || 0.5) });
                    }

                    let spent = 0;
                    for (const k of kept) {
                        if (!keptByPid.has(k.pid)) {
                            keptByPid.set(k.pid, { team: t, price: k.price });
                            spent += k.price;
                        }
                    }
                    spendByTeam[t] = Number(spent.toFixed(2));
                }

                // Real-life Mini-Auction rules: +₹5 Cr purse boost (₹125 Cr cap) & RTM disabled
                const teamRows = TEAMS.map((team) => ({
                    room: newCode,
                    room_code: newCode,
                    team,
                    purse: Math.max(
                        0,
                        Number((CARRYOVER_PURSE_CAP - (spendByTeam[team] || 0)).toFixed(2))
                    ),
                    rtm: 0,
                    rtm_left: 0,
                    ret_done: false,
                }));
                const { error: teamErr } = await supabase.from('room_teams').insert(teamRows);
                if (teamErr) throw new Error(`room_teams: ${teamErr.message}`);

                const seenIds = new Set<string>();
                const seenNames = new Set<string>();
                const deduped = catalog.filter((p) => {
                    const k = String(p.id);
                    const nKey = normalizePlayerName(p.name);
                    if (!k || seenIds.has(k) || (nKey && seenNames.has(nKey))) return false;
                    seenIds.add(k);
                    if (nKey) seenNames.add(nKey);
                    return true;
                });

                const shuffledCatalog = shufflePlayersWithinSets(deduped);
                const rpRows = shuffledCatalog.map((p, idx) => {
                    const pidStr = String(p.id);
                    const kept = keptByPid.get(pidStr);
                    return {
                        room: newCode,
                        room_code: newCode,
                        pid: p.id,
                        player_id: pidStr,
                        team: kept ? kept.team : null,
                        price: kept ? kept.price : 0,
                        sold_price: kept ? kept.price : 0,
                        status: kept ? 'sold' : 'pending',
                        is_retained: Boolean(kept),
                        is_rtm: false,
                        set_no: resolveSetNumber(p),
                        order_no: idx + 1,
                    };
                });
                const { error: rpErr } = await supabase.from('room_players').insert(rpRows);
                if (rpErr) throw new Error(`room_players: ${rpErr.message}`);

                const { error: memErr } = await supabase.from('room_members').insert({
                    room_code: newCode,
                    uid: state.uid,
                    name: cleanName,
                    team: null,
                    is_admin: true,
                    removed: false,
                });
                if (memErr) throw new Error(`room_members: ${memErr.message}`);

                await supabase.from('room_chat').insert({
                    room_code: newCode,
                    uid: 'system',
                    name: '2028 Carryover Desk',
                    text: `2028 MINI-AUCTION LOADED from ${payload.roomName}! ₹125 Cr purse cap (+₹5 Cr boost) applied & RTM disabled. Release unwanted 2027 players in the Retention Desk to refund their full fee, then start the auction.`,
                    is_system: true,
                });

                try {
                    localStorage.setItem('ipl_room_code', newCode);
                } catch {
                    // ignore
                }

                activeRoomGuard = newCode;
                hydratedShortlistKey = '';
                set({
                    code: newCode,
                    savedRoomCode: newCode,
                    pausedLeftMs: 0,
                    lotBids: [],
                    passedTeams: [],
                    roomShortlists: [],
                });
                await get().refreshRoom(newCode);
                get().subscribeRoom(newCode);
            } catch (err: any) {
                set({ error: err?.message || 'Failed to launch 2028 Mini-Auction' });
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
                            text: `${cleanName} joined mid-auction. Tap TAKE OVER on any AI team to play.`,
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
                hydratedShortlistKey = '';
                set({
                    code: cleanCode,
                    savedRoomCode: cleanCode,
                    pausedLeftMs: 0,
                    lotBids: [],
                    passedTeams: [],
                    roomShortlists: [],
                });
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
            hydratedShortlistKey = '';
            get().unsubscribeRoom();

            set({
                code: '',
                room: null,
                savedRoomCode: prevCode,
                joinCode: prevCode,
                pausedLeftMs: 0,
                members: [],
                roomTeams: [],
                roomPlayers: [],
                roomShortlists: [],
                retention: [],
                retLock: [],
                lotBids: [],
                passedTeams: [],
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

            const { error: updErr } = await supabase
                .from('room_members')
                .update({ team })
                .eq('room_code', room.code)
                .eq('uid', uid);

            if (updErr) throw new Error(updErr.message);

            // Lock retention for any franchise claimed mid-auction
            if (team && (room.status === 'live' || room.status === 'paused')) {
                await supabase
                    .from('room_teams')
                    .update({ ret_done: true })
                    .eq('room_code', room.code)
                    .eq('team', team);
            }

            const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
            if (team && isAiRoom && (room.status === 'live' || room.status === 'paused')) {
                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: 'System',
                    text: `AI HANDOVER: ${myName || 'A manager'} took over ${team} from AI.`,
                    is_system: true,
                });
            }

            hydratedShortlistKey = '';
            await get().refreshRoom(room.code);
        },

        releaseTeam: async () => {
            await get().pickTeam(null);
        },

        kickMember: async (memberUid) => {
            const { room, uid, members } = get();
            if (!room || room.admin !== uid || memberUid === uid) return;
            const target = members.find((m) => m.uid === memberUid);
            const freedTeam = target?.team ?? null;

            await supabase
                .from('room_members')
                .update({ removed: true, team: null })
                .eq('room_code', room.code)
                .eq('uid', memberUid);

            const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'System',
                text: `${target?.name || 'A manager'} was removed by the host${freedTeam
                    ? isAiRoom
                        ? ` — AI took over ${freedTeam}.`
                        : ` — ${freedTeam} is now open.`
                    : '.'
                    }`,
                is_system: true,
            });

            get().pushToast(`Removed ${target?.name || 'member'} from the room`, 'info');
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

        setSelectedRetPlan: (selectedRetPlan) => {
            set({ selectedRetPlan });
            const { room, uid } = get();
            if (room && (!room.admin || room.admin === uid) && room.status === 'lobby') {
                void supabase
                    .from('rooms')
                    .update({ ret_plan: selectedRetPlan })
                    .eq('code', room.code)
                    .then(() => syncRoomRow(room.code));
            }
        },

        setLateRetOpen: (lateRetOpen) => {
            const { room } = get();
            if (lateRetOpen && room && room.status !== 'lobby' && room.phase !== 'retention') {
                get().pushToast('Retention is locked once the live auction starts', 'warn');
                return;
            }
            set({ lateRetOpen });
        },

        toggleLatePick: () => {
            get().pushToast('Retention is locked once the live auction starts', 'warn');
        },

        commitLateRetention: async () => {
            set({ latePicks: [], lateRetOpen: false });
            get().pushToast('Retention is locked once the live auction starts', 'warn');
        },

        toggleRetention: async (playerId) => {
            if (retentionBusy) return;
            const { room, roomPlayers, playersMap, retainedOrder, retention } = get();
            const myTeam = get().getMyTeam();
            if (!room || !myTeam) return;

            // Strictly block retentions once live auction starts
            if (room.status !== 'lobby' && room.phase !== 'retention') {
                get().pushToast('Retention is locked once the live auction starts', 'error');
                return;
            }

            retentionBusy = true;
            try {
                const pidStr = String(playerId);
                const plan = getActivePlan(room, get().selectedRetPlan);
                const orderKey = `${room.code}:${myTeam}`;
                const isCarryoverRoom = isCarryoverMiniAuction(room);
                const purseCap = getRoomPurseCap(room);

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
                    const { error: relErr } = await updateRoomPlayerRow(
                        room.code,
                        roomPlayers,
                        pidStr,
                        {
                            team: null,
                            status: 'pending',
                            is_retained: false,
                            price: 0,
                            sold_price: 0,
                        }
                    );
                    if (relErr) throw new Error(relErr.message);
                } else {
                    const blockReason = getRetentionBlockReason({
                        pid: pidStr,
                        myTeam,
                        room,
                        roomPlayers,
                        playersMap,
                        retention,
                    });
                    if (blockReason) {
                        get().pushToast(
                            `${playersMap[pidStr]?.name || 'Player'} cannot be retained (${blockReason})`,
                            'error'
                        );
                        return;
                    }

                    if (!isCarryoverRoom && prevOrdered.length >= 6) {
                        get().pushToast('Maximum 6 retentions allowed per franchise', 'warn');
                        return;
                    }
                    if (isCarryoverRoom && prevOrdered.length >= 25) {
                        get().pushToast('Maximum 25 squad slots allowed per franchise', 'warn');
                        return;
                    }

                    nextRetainedPids = [...prevOrdered, pidStr];
                }

                let totalSpent = 0;
                const slotCostMap: Record<string, number> = {};

                for (let idx = 0; idx < nextRetainedPids.length; idx++) {
                    const rPid = nextRetainedPids[idx];
                    const pl = playersMap[rPid];
                    const existingRow = roomPlayers.find(
                        (rp) => String(rp.pid) === rPid || String(rp.player_id) === rPid
                    );
                    const slabCost =
                        isCarryoverRoom && existingRow && Number(existingRow.price || 0) > 0
                            ? Number(existingRow.price)
                            : getCapHit(plan, idx, pl);
                    totalSpent += slabCost;
                    slotCostMap[rPid] = slabCost;

                    // Write status: 'sold' + is_retained: true so retained players NEVER appear as pending
                    const payload = {
                        team: myTeam,
                        status: 'sold',
                        is_retained: true,
                        price: slabCost,
                        sold_price: slabCost,
                    };

                    if (existingRow) {
                        const { error: updErr } = await updateRoomPlayerRow(
                            room.code,
                            roomPlayers,
                            rPid,
                            payload
                        );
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

                const soldSpend = roomPlayers
                    .filter((rp) => rp.team === myTeam && rp.status === 'sold' && !rp.is_retained)
                    .reduce((sum, rp) => sum + Number((rp.price ?? rp.sold_price) ?? 0), 0);

                const newPurse = Math.max(0, Number((purseCap - totalSpent - soldSpend).toFixed(2)));
                const newRtm = isCarryoverRoom
                    ? 0
                    : Math.max(0, 6 - Math.min(6, nextRetainedPids.length));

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
                                status: 'retained',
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
            const { room, roomPlayers } = get();
            const myTeam = get().getMyTeam();
            if (!room || !myTeam) return;

            const isCarryover = isCarryoverMiniAuction(room);
            const retainedCount = roomPlayers.filter(
                (rp) => rp.team === myTeam && (rp.is_retained || rp.status === 'retained')
            ).length;
            const rtmLeft = isCarryover ? 0 : Math.max(0, 6 - Math.min(6, retainedCount));

            await supabase
                .from('room_teams')
                .update({ ret_done: true, rtm: rtmLeft, rtm_left: rtmLeft })
                .eq('room_code', room.code)
                .eq('team', myTeam);

            get().pushToast(
                isCarryover
                    ? `Confirmed ${retainedCount} kept player(s) · RTM off for 2028 Mini-Auction`
                    : `Confirmed ${retainedCount} retention(s) · ${rtmLeft} RTM card(s) ready!`,
                'success'
            );
            await syncTeams(room.code);
        },

        startAuctionPhase: async () => {
            await get().startAuction();
        },

        startAuction: async () => {
            const { room, uid, roomPlayers, roomTeams, playersMap, retention, selectedRetPlan } = get();
            if (!room || advancingLot) return;
            if (room.admin && room.admin !== uid) {
                get().pushToast('Only the room host can start the auction', 'warn');
                return;
            }

            advancingLot = true;
            set({ loading: true, error: null });
            try {
                const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
                const isCarryover = isCarryoverMiniAuction(room);
                let workingRoomPlayers = [...roomPlayers];

                // Lock any existing retained players as status='sold' in DB
                const retainedRows = workingRoomPlayers.filter(
                    (rp) => rp.is_retained || rp.status === 'retained'
                );
                if (retainedRows.length > 0) {
                    const retIds = retainedRows.map((rp) => rp.id).filter(Boolean);
                    if (retIds.length > 0) {
                        await supabase
                            .from('room_players')
                            .update({ status: 'sold', is_retained: true })
                            .eq('room_code', room.code)
                            .in('id', retIds);
                    }
                }

                if (room.mode === 'm2') {
                    const plan = getActivePlan(room, selectedRetPlan);
                    const humanTeams = new Set(
                        get()
                            .members.filter((m) => !m.removed && m.team)
                            .map((m) => m.team as TeamCode)
                    );

                    // Real-owner, recent-form AI Auto-Retention for Mega Auctions (skipped on 2028 Carryover)
                    if (isAiRoom && !isCarryover) {
                        const takenPids = new Set<string>();
                        const takenNames = new Set<string>();
                        for (const rp of workingRoomPlayers) {
                            if (rp.is_retained || rp.status === 'retained' || rp.status === 'sold') {
                                const k = String((rp.pid ?? rp.player_id) ?? '');
                                takenPids.add(k);
                                const n = normalizePlayerName(playersMap[k]?.name);
                                if (n) takenNames.add(n);
                            }
                        }

                        const roomPoolIds = new Set(
                            workingRoomPlayers
                                .map((rp) => String((rp.pid ?? rp.player_id) ?? ''))
                                .filter(Boolean)
                        );
                        const catalog = Object.values(playersMap);
                        const aiSummary: string[] = [];

                        for (const aiTeam of TEAMS) {
                            if (humanTeams.has(aiTeam)) continue;
                            const rt = roomTeams.find((x) => x.team === aiTeam);
                            const existingRet = workingRoomPlayers.filter(
                                (rp) => rp.team === aiTeam && (rp.is_retained || rp.status === 'retained')
                            );
                            if (rt?.ret_done || existingRet.length > 0) continue;

                            const pickResult = chooseAiRetentions({
                                team: aiTeam,
                                catalog,
                                plan,
                                takenPids,
                                takenNames,
                                preferredPoolIds: roomPoolIds,
                                totalPoolSize: workingRoomPlayers.length,
                                roomCode: room.code,
                            });

                            for (const entry of pickResult.entries) {
                                takenPids.add(entry.pid);
                                const n = normalizePlayerName(entry.player.name);
                                if (n) takenNames.add(n);

                                const existingRow = workingRoomPlayers.find(
                                    (rp) =>
                                        String(rp.pid) === entry.pid ||
                                        String(rp.player_id) === entry.pid
                                );
                                if (existingRow) {
                                    await updateRoomPlayerRow(room.code, workingRoomPlayers, entry.pid, {
                                        team: aiTeam,
                                        status: 'sold',
                                        is_retained: true,
                                        price: entry.cost,
                                        sold_price: entry.cost,
                                    });
                                    workingRoomPlayers = workingRoomPlayers.map((rp) =>
                                        String(rp.pid) === entry.pid ||
                                            String(rp.player_id) === entry.pid
                                            ? {
                                                ...rp,
                                                team: aiTeam,
                                                status: 'retained',
                                                is_retained: true,
                                                price: entry.cost,
                                                sold_price: entry.cost,
                                            }
                                            : rp
                                    );
                                } else {
                                    await supabase.from('room_players').insert({
                                        room: room.code,
                                        room_code: room.code,
                                        pid: entry.player.id,
                                        player_id: entry.pid,
                                        team: aiTeam,
                                        status: 'sold',
                                        is_retained: true,
                                        price: entry.cost,
                                        sold_price: entry.cost,
                                    });
                                    workingRoomPlayers.push({
                                        room_code: room.code,
                                        pid: entry.player.id,
                                        player_id: entry.pid,
                                        team: aiTeam,
                                        status: 'retained',
                                        is_retained: true,
                                        price: entry.cost,
                                        sold_price: entry.cost,
                                    } as RoomPlayer);
                                }
                            }

                            await supabase
                                .from('room_teams')
                                .update({
                                    purse: pickResult.remainingPurse,
                                    rtm: pickResult.rtmLeft,
                                    rtm_left: pickResult.rtmLeft,
                                    ret_done: true,
                                })
                                .eq('room_code', room.code)
                                .eq('team', aiTeam);

                            const names =
                                pickResult.entries.length > 0
                                    ? pickResult.entries.map((e) => e.player.name).join(', ')
                                    : 'None';
                            aiSummary.push(
                                `${aiTeam} [${pickResult.strategy}]: ${names} (₹${pickResult.remainingPurse.toFixed(1)}Cr, ${pickResult.rtmLeft} RTM)`
                            );
                        }

                        if (aiSummary.length > 0) {
                            await supabase.from('room_chat').insert({
                                room_code: room.code,
                                uid: 'system',
                                name: 'AI Retention Desk',
                                text: `AI RETENTIONS LOCKED — ${aiSummary.join(' | ')}`,
                                is_system: true,
                            });
                        }
                    }

                    // Lock retention sheets & RTM cards (RTM forced to 0 for 2028 Mini-Auction)
                    if (isCarryover) {
                        await supabase
                            .from('room_teams')
                            .update({ ret_done: true, rtm: 0, rtm_left: 0 })
                            .eq('room_code', room.code);
                    } else {
                        await Promise.all(
                            Array.from(humanTeams).map((t) => {
                                const retCount = workingRoomPlayers.filter(
                                    (rp) => rp.team === t && (rp.is_retained || rp.status === 'retained')
                                ).length;
                                const rtmLeft = Math.max(0, 6 - Math.min(6, retCount));
                                return supabase
                                    .from('room_teams')
                                    .update({ ret_done: true, rtm: rtmLeft, rtm_left: rtmLeft })
                                    .eq('room_code', room.code)
                                    .eq('team', t);
                            })
                        );
                    }
                }

                const firstRp = pickRandomNextPlayerFromActiveSet(
                    workingRoomPlayers,
                    playersMap,
                    retention
                );
                const firstPl = firstRp ? playersMap[String(firstRp.pid)] : undefined;
                const startBid = resolveBasePriceCr(firstPl);
                const bidEnd = firstRp
                    ? new Date(get().serverNow() + Number(room.bid_sec || 8) * 1000).toISOString()
                    : null;

                if (firstRp) {
                    const { error: rpLiveErr } = await updateRoomPlayerRow(
                        room.code,
                        workingRoomPlayers,
                        String(firstRp.pid),
                        { status: 'live' }
                    );
                    if (rpLiveErr) throw new Error(rpLiveErr.message);
                }

                const { error: startErr } = await supabase
                    .from('rooms')
                    .update({
                        status: 'live',
                        phase: 'auction',
                        ai_enabled: isAiRoom,
                        late_join: true,
                        rtm_on: false,
                        rtm_team: null,
                        rtm_stage: null,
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
                        res_setdone: false,
                        next_at: null,
                    })
                    .eq('code', room.code);

                if (startErr) throw new Error(startErr.message);

                set({ pausedLeftMs: 0, lotBids: [], passedTeams: [], lateRetOpen: false, latePicks: [] });
                await get().refreshRoom(room.code);
            } catch (err: any) {
                const msg = err?.message || 'Failed to start auction';
                set({ error: msg });
                get().pushToast(msg, 'error');
                throw err;
            } finally {
                advancingLot = false;
                set({ loading: false });
            }
        },

        placeBid: async (customAmount) => {
            const { room, playersMap, roomPlayers, retention } = get();
            const myTeam = get().getMyTeam();
            if (!room || !myTeam || room.status !== 'live' || !room.cur || room.rtm_on) return;
            if (room.bidder === myTeam) return;

            const lotPid = String(room.cur);
            const pl = playersMap[lotPid];
            const counts = getTeamCounts(roomPlayers, playersMap, myTeam, retention);

            if (counts.total >= 25) {
                get().pushToast('Squad is full (25/25 players)', 'error');
                return;
            }
            const isOs =
                Boolean(pl?.is_overseas) ||
                Boolean(pl?.country && pl.country.toLowerCase() !== 'india');
            if (isOs && counts.overseas >= 8) {
                get().pushToast('Overseas quota full (8/8 overseas players)', 'error');
                return;
            }

            const baseAmt = resolveBasePriceCr(pl);
            const currentBid = room.bidder ? Number(room.bid || baseAmt) : baseAmt;
            const nextBid =
                typeof customAmount === 'number'
                    ? Number(Math.max(baseAmt, customAmount).toFixed(2))
                    : room.bidder
                        ? Number((currentBid + nextBidIncrement(currentBid)).toFixed(2))
                        : baseAmt;

            const maxBidCap = Number((room as any).max_bid || 0);
            if (maxBidCap > 0 && nextBid > maxBidCap) {
                get().pushToast(`Exceeds host max bid cap (₹${maxBidCap.toFixed(2)} Cr)`, 'error');
                return;
            }

            const purse = get().getTeamPurse(myTeam);
            if (nextBid > purse) {
                get().pushToast(`Not enough purse (${purse.toFixed(2)} Cr left)`, 'error');
                return;
            }

            set({ isBidding: true });
            try {
                audio.bid();
                const bidEnd = new Date(
                    get().serverNow() + Number(room.bid_sec || 8) * 1000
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
                    .eq('code', room.code)
                    .eq('cur', lotPid)
                    .eq('status', 'live');

                if (bidErr) throw new Error(bidErr.message);

                await syncRoomRow(room.code);
            } catch (err: any) {
                get().pushToast(err?.message || 'Bid failed', 'error');
            } finally {
                set({ isBidding: false });
            }
        },

        passLot: async () => {
            const { room, passedTeams } = get();
            const myTeam = get().getMyTeam();
            if (!room || !myTeam || room.status !== 'live' || !room.cur || room.rtm_on) return;
            if (room.bidder === myTeam) {
                get().pushToast('You already hold the leading bid on this lot', 'info');
                return;
            }
            if (passedTeams.includes(myTeam)) return;

            const curPid = String(room.cur);
            audio.click();
            set((s) => ({
                passedTeams: s.passedTeams.includes(myTeam)
                    ? s.passedTeams
                    : [...s.passedTeams, myTeam],
                autoBidEnabled: { ...s.autoBidEnabled, [curPid]: false },
            }));
            syncShortlistToSupabase(curPid, Number(get().watchMax[curPid] || 0), false);

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'Auctioneer',
                team: myTeam,
                text: `[PASS #${curPid}] ${myTeam} opted out`,
                is_system: true,
            });

            await syncChat(room.code);
            if (canDriveAuctionEngine()) {
                await get().tickAuction();
            }
        },

        rtmRaise: async (amount) => {
            const { room, playersMap } = get();
            const myTeam = get().getMyTeam();
            if (!room || room.status !== 'live' || !myTeam || !room.rtm_on || !room.cur) return;
            if (Number(room.rtm_stage || 1) !== 1 || myTeam !== room.rtm_team) return;

            const curBid = Number(room.bid || 0);
            const raised =
                typeof amount === 'number' && Number.isFinite(amount)
                    ? Number(Math.max(curBid, amount).toFixed(2))
                    : curBid;

            const purse = get().getTeamPurse(myTeam);
            if (raised > purse) {
                get().pushToast(`Not enough purse (${purse.toFixed(2)} Cr left)`, 'error');
                return;
            }

            const bidEnd = new Date(get().serverNow() + 7000).toISOString();
            const pName = playersMap[String(room.cur)]?.name || 'Player';

            await supabase
                .from('rooms')
                .update({
                    bid: raised,
                    cur_bid: raised,
                    rtm_stage: 2,
                    ends_at: bidEnd,
                    bid_end: bidEnd,
                })
                .eq('code', room.code)
                .eq('cur', String(room.cur))
                .eq('status', 'live');

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'RTM Desk',
                text: `RTM COUNTER: ${myTeam} exercised RTM on ${pName} at ₹${raised.toFixed(2)} Cr! ${room.bidder} to accept or yield.`,
                is_system: true,
            });

            await syncRoomRow(room.code);
        },

        rtmRespond: async (useRtm) => {
            await get().respondRtm(useRtm);
        },

        respondRtm: async (useRtm) => {
            const { room } = get();
            const myTeam = get().getMyTeam();
            if (!room || room.status !== 'live' || !myTeam || !room.rtm_on || !room.cur) return;

            const stage = Number(room.rtm_stage || 1);
            const curBid = Number(room.bid || 0);

            if (stage === 1 && myTeam === room.rtm_team && !useRtm && room.bidder) {
                await finalizeLotSale(room.bidder, curBid, false);
                return;
            }

            if (stage === 2 && myTeam === room.bidder) {
                if (useRtm) {
                    const purse = get().getTeamPurse(myTeam);
                    if (curBid > purse) {
                        get().pushToast(`Not enough purse (${purse.toFixed(2)} Cr left)`, 'error');
                        return;
                    }
                    await finalizeLotSale(room.bidder, curBid, false);
                } else if (room.rtm_team) {
                    await finalizeLotSale(room.rtm_team as TeamCode, curBid, true);
                }
            }
        },

        tickAuction: async () => {
            if (tickingAuction || advancingLot) return;
            const {
                room,
                members,
                passedTeams,
                playersMap,
                roomPlayers,
                roomTeams,
                retention,
                selectedRetPlan,
            } = get();
            if (!room || room.status !== 'live' || !activeRoomGuard || !canDriveAuctionEngine()) {
                return;
            }

            tickingAuction = true;
            try {
                const nowMs = get().serverNow();

                if (!room.cur && room.next_at) {
                    const left = Date.parse(String(room.next_at)) - nowMs;
                    if (left <= 0 && !advancingLot && get().room?.status === 'live') {
                        await get().nextPlayer();
                    }
                    return;
                }

                if (!room.cur) return;

                const curPid = String(room.cur);
                const curPlayer = playersMap[curPid];
                const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);

                // ===== RTM WINDOW HANDLING (AI DECISIONS + TIMER EXPIRY) =====
                if (room.rtm_on && curPlayer && !advancingLot) {
                    const endsMs = room.ends_at ? Date.parse(String(room.ends_at)) : 0;
                    const leftMs = endsMs - nowMs;
                    const stage = Number(room.rtm_stage || 1);
                    const curBid = Number(room.bid || 0);
                    const remainingCount = getUniquePendingPlayers(
                        roomPlayers,
                        playersMap,
                        retention
                    ).length;

                    // AI Stage 1 decision after ~1.5s readable pause
                    if (
                        stage === 1 &&
                        isAiRoom &&
                        room.rtm_team &&
                        get().isTeamAi(room.rtm_team as TeamCode) &&
                        leftMs <= 5500 &&
                        leftMs > 250
                    ) {
                        const rtmTeam = room.rtm_team as TeamCode;
                        const rtmPurse = get().getTeamPurse(rtmTeam);
                        const rtmLeft = getTeamRtm(
                            roomTeams,
                            rtmTeam,
                            retention,
                            getActivePlan(room, selectedRetPlan)
                        );
                        const roster = getSquad(roomPlayers, rtmTeam, playersMap, retention)
                            .map((x) => x.player)
                            .filter((p): p is Player => Boolean(p));

                        const dec = evaluateAiRtmStage1({
                            team: rtmTeam,
                            player: curPlayer,
                            purse: rtmPurse,
                            rtmLeft,
                            rosterPlayers: roster,
                            currentBid: curBid,
                            remainingPlayersCount: remainingCount,
                            totalPoolSize: roomPlayers.length,
                            roomCode: room.code,
                        });

                        if (get().room?.status !== 'live') return;

                        if (dec.useRtm) {
                            const bidEnd = new Date(get().serverNow() + 7000).toISOString();
                            const { data: rtmUpdated } = await supabase
                                .from('rooms')
                                .update({
                                    bid: dec.raiseTo,
                                    cur_bid: dec.raiseTo,
                                    rtm_stage: 2,
                                    ends_at: bidEnd,
                                    bid_end: bidEnd,
                                })
                                .eq('code', room.code)
                                .eq('cur', curPid)
                                .eq('rtm_on', true)
                                .eq('rtm_stage', 1)
                                .eq('status', 'live')
                                .select('code');

                            if (Array.isArray(rtmUpdated) && rtmUpdated.length > 0) {
                                await supabase.from('room_chat').insert({
                                    room_code: room.code,
                                    uid: 'system',
                                    name: 'AI RTM',
                                    text: `${rtmTeam} activated RTM for ${curPlayer.name} at ₹${dec.raiseTo.toFixed(2)} Cr! ${room.bidder} to match or yield.`,
                                    is_system: true,
                                });
                            }
                            await syncRoomRow(room.code);
                        } else if (room.bidder) {
                            const committed = await finalizeLotSale(room.bidder, curBid, false);
                            if (committed) {
                                await supabase.from('room_chat').insert({
                                    room_code: room.code,
                                    uid: 'system',
                                    name: 'AI RTM',
                                    text: `${rtmTeam} declined RTM on ${curPlayer.name}.`,
                                    is_system: true,
                                });
                            }
                        }
                        return;
                    }

                    // AI Stage 2 decision after ~1.5s readable pause
                    if (
                        stage === 2 &&
                        isAiRoom &&
                        room.bidder &&
                        get().isTeamAi(room.bidder) &&
                        leftMs <= 5500 &&
                        leftMs > 250
                    ) {
                        const bidder = room.bidder;
                        const bidderPurse = get().getTeamPurse(bidder);
                        const roster = getSquad(roomPlayers, bidder, playersMap, retention)
                            .map((x) => x.player)
                            .filter((p): p is Player => Boolean(p));

                        const dec = evaluateAiRtmStage2({
                            team: bidder,
                            player: curPlayer,
                            purse: bidderPurse,
                            rosterPlayers: roster,
                            counterPrice: curBid,
                            remainingPlayersCount: remainingCount,
                            totalPoolSize: roomPlayers.length,
                            roomCode: room.code,
                        });

                        if (get().room?.status !== 'live') return;

                        if (dec.accept) {
                            await finalizeLotSale(bidder, curBid, false);
                        } else if (room.rtm_team) {
                            await finalizeLotSale(room.rtm_team as TeamCode, curBid, true);
                        }
                        return;
                    }

                    // RTM countdown expired
                    if (endsMs > 0 && leftMs <= -250 && get().room?.status === 'live') {
                        if (stage === 1 && room.bidder) {
                            await finalizeLotSale(room.bidder, curBid, false);
                        } else if (stage === 2 && room.rtm_team) {
                            await finalizeLotSale(room.rtm_team as TeamCode, curBid, true);
                        }
                    }
                    return;
                }

                // ===== REGULAR LIVE BIDDING =====
                const activeHumanTeams = Array.from(
                    new Set(
                        members
                            .filter((m) => !m.removed && Boolean(m.team))
                            .map((m) => m.team as TeamCode)
                    )
                );
                const nonLeadingHumans = activeHumanTeams.filter((t) => t !== room.bidder);
                const allHumansPassed =
                    nonLeadingHumans.length > 0 &&
                    nonLeadingHumans.every((t) => passedTeams.includes(t));

                if (isAiRoom && curPlayer && !room.rtm_on && !advancingLot) {
                    const endsMs = room.ends_at ? Date.parse(String(room.ends_at)) : 0;
                    const leftMs = endsMs - nowMs;
                    const totalMs = Number(room.bid_sec || 8) * 1000;
                    const minElapsed = allHumansPassed ? 0 : room.bidder === null ? 250 : 400;

                    if (endsMs > 0 && leftMs > 400 && totalMs - leftMs >= minElapsed) {
                        const baseAmt = resolveBasePriceCr(curPlayer);
                        const pick = pickBestAiDecision({
                            aiTeams: get().getAiTeams(),
                            player: curPlayer,
                            roomPlayers,
                            roomTeams,
                            playersMap,
                            retention,
                            currentBid: room.bidder ? Number(room.bid || baseAmt) : baseAmt,
                            currentBidder: room.bidder ?? null,
                            totalPoolSize: roomPlayers.length,
                            roomCode: room.code,
                        });

                        const maxBidCap = Number((room as any).max_bid || 0);
                        const withinCap = maxBidCap <= 0 || (pick ? pick.nextBid <= maxBidCap : false);

                        if (pick && withinCap && get().room?.status === 'live') {
                            const newEnd = new Date(
                                get().serverNow() + Number(room.bid_sec || 8) * 1000
                            ).toISOString();

                            // Optimistic lock prevents duplicate AI bids if host reconnects mid-tick
                            let bidQuery = supabase
                                .from('rooms')
                                .update({
                                    bid: pick.nextBid,
                                    cur_bid: pick.nextBid,
                                    bidder: pick.team,
                                    cur_team: pick.team,
                                    ends_at: newEnd,
                                    bid_end: newEnd,
                                })
                                .eq('code', room.code)
                                .eq('cur', curPid)
                                .eq('status', 'live');

                            bidQuery = room.bidder
                                ? bidQuery.eq('bidder', room.bidder).eq('bid', Number(room.bid || 0))
                                : bidQuery.is('bidder', null);

                            const { data: bidUpdated } = await bidQuery.select('code');
                            if (Array.isArray(bidUpdated) && bidUpdated.length > 0) {
                                audio.bid();
                            }

                            await syncRoomRow(room.code);
                            return;
                        }
                    }
                }

                if (allHumansPassed && !room.rtm_on && !advancingLot && get().room?.status === 'live') {
                    if (room.bidder) {
                        await get().sellNow();
                    } else {
                        await get().markUnsold();
                    }
                    return;
                }

                if (room.ends_at && !room.rtm_on && !advancingLot && get().room?.status === 'live') {
                    const left = Date.parse(String(room.ends_at)) - get().serverNow();
                    if (left <= -250) {
                        if (room.bidder) {
                            await get().sellNow();
                        } else {
                            await get().markUnsold();
                        }
                    }
                }
            } finally {
                tickingAuction = false;
            }
        },

        pauseAuction: async () => {
            const { room, uid } = get();
            if (!room || room.admin !== uid || room.status === 'paused' || room.status === 'ended') {
                return;
            }

            const fallbackMs = Math.round(Number(room.bid_sec || 8) * 1000);
            const remaining =
                room.cur && room.ends_at
                    ? Math.max(1000, Math.round(Date.parse(String(room.ends_at)) - get().serverNow()))
                    : fallbackMs;

            // Freeze immediately in local state so timer & AI bids halt with zero delay
            set((s) => ({
                pausedLeftMs: remaining,
                room: s.room ? { ...s.room, status: 'paused', left_ms: remaining } : null,
            }));

            const { error } = await supabase
                .from('rooms')
                .update({ status: 'paused', left_ms: remaining })
                .eq('code', room.code);

            if (error) {
                const { error: fallbackErr } = await supabase
                    .from('rooms')
                    .update({ status: 'paused' })
                    .eq('code', room.code);
                if (fallbackErr) {
                    get().pushToast(`Could not pause: ${fallbackErr.message}`, 'error');
                    await syncRoomRow(room.code);
                    return;
                }
            }

            get().pushToast('Auction paused', 'info');
            await syncRoomRow(room.code);
        },

        resumeAuction: async () => {
            const { room, uid, pausedLeftMs } = get();
            if (!room || room.admin !== uid || room.status !== 'paused') return;

            const savedMs = Number(room.left_ms || pausedLeftMs || 0);
            const resumeMs =
                savedMs > 500
                    ? Math.round(savedMs)
                    : Math.round(Number(room.bid_sec || 8) * 1000);

            const nowMs = get().serverNow();
            const patch: Record<string, unknown> = { status: 'live', left_ms: null };

            if (room.cur) {
                const bidEnd = new Date(nowMs + resumeMs).toISOString();
                patch.ends_at = bidEnd;
                patch.bid_end = bidEnd;
            } else {
                patch.next_at = new Date(nowMs + 400).toISOString();
            }

            set((s) => ({
                pausedLeftMs: 0,
                room: s.room
                    ? {
                        ...s.room,
                        status: 'live',
                        left_ms: null,
                        ...(room.cur
                            ? { ends_at: patch.ends_at as string, bid_end: patch.bid_end as string }
                            : { next_at: patch.next_at as string }),
                    }
                    : null,
            }));

            const { error } = await supabase
                .from('rooms')
                .update(patch)
                .eq('code', room.code);

            if (error) {
                delete patch.left_ms;
                const { error: fallbackErr } = await supabase
                    .from('rooms')
                    .update(patch)
                    .eq('code', room.code);
                if (fallbackErr) {
                    get().pushToast(`Could not resume: ${fallbackErr.message}`, 'error');
                    await syncRoomRow(room.code);
                    return;
                }
            }

            get().pushToast('Auction resumed', 'success');
            await syncRoomRow(room.code);
        },

        // Smart Skip Player: resolves using Human Shortlist Auto-Bids + Pool-Scaled AI + Tactical RTM
        skipPlayer: async () => {
            const { room, uid, roomTeams, roomPlayers, playersMap, retention } = get();
            if (!room || room.admin !== uid || !room.cur || advancingLot || !activeRoomGuard) return;

            const lotPid = String(room.cur);
            const curPlayer = playersMap[lotPid];
            if (!curPlayer) {
                await get().markUnsold();
                return;
            }

            const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
            const shortlistBids = buildShortlistMap()[lotPid] ?? [];

            if (!isAiRoom && shortlistBids.length === 0) {
                if (room.bidder) {
                    await get().sellNow();
                } else {
                    await get().markUnsold();
                }
                return;
            }

            const result = simulateAiInstantResolution({
                aiTeams: isAiRoom ? get().getAiTeams() : [],
                player: curPlayer,
                roomPlayers,
                roomTeams,
                playersMap,
                retention,
                currentBid: Number(room.bid || resolveBasePriceCr(curPlayer)),
                currentBidder: room.bidder ?? null,
                shortlistBids,
                enableRtm: room.mode === 'm2' && !isCarryoverMiniAuction(room) && isAiRoom,
                totalPoolSize: roomPlayers.length,
                roomCode: room.code,
            });

            if (!result.winner) {
                await get().markUnsold();
                return;
            }

            await finalizeLotSale(result.winner, result.finalPrice, Boolean(result.usedRtm));
        },

        // Smart Skip Set: resolves using Human Shortlist Auto-Bids + Pool-Scaled AI + Tactical RTM
        skipSet: async () => {
            const { room, uid, roomPlayers, roomTeams, playersMap, retention } = get();
            if (!room || room.admin !== uid || advancingLot || !activeRoomGuard) return;
            if (room.status === 'ended' || room.status === 'lobby') return;

            advancingLot = true;
            try {
                let activeSet: number | null = null;
                if (room.cur) {
                    const curPl = playersMap[String(room.cur)];
                    activeSet = curPl ? resolveSetNumber(curPl) : 1;
                } else {
                    const pending = getUniquePendingPlayers(roomPlayers, playersMap, retention);
                    if (pending.length > 0) {
                        activeSet = Math.min(...pending.map((rp) => getRoomPlayerSetNum(rp, playersMap)));
                    }
                }

                if (activeSet === null) return;

                const rowsInSet = roomPlayers.filter((rp) => {
                    if (rp.is_retained || rp.status === 'retained' || rp.status === 'sold' || Boolean(rp.team)) {
                        return false;
                    }
                    if (rp.status !== 'pending' && rp.status !== 'upcoming' && rp.status !== 'live') {
                        return false;
                    }
                    return getRoomPlayerSetNum(rp, playersMap) === activeSet;
                });

                const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
                const aiTeams = isAiRoom ? get().getAiTeams() : [];
                const shortlistByPid = buildShortlistMap();
                const hasAnyShortlistInSet = rowsInSet.some(
                    (rp) => (shortlistByPid[String((rp.pid ?? rp.player_id) ?? '')] ?? []).length > 0
                );
                const setPidSet = new Set(rowsInSet.map((rp) => String((rp.pid ?? rp.player_id) ?? '')));

                const remainingAfterSet = getUniquePendingPlayers(roomPlayers, playersMap, retention).filter(
                    (rp) => !setPidSet.has(String((rp.pid ?? rp.player_id) ?? ''))
                ).length;

                let soldCount = 0;
                let unsoldCount = rowsInSet.length;

                if ((aiTeams.length > 0 || hasAnyShortlistInSet) && rowsInSet.length > 0) {
                    const seenNames = new Set<string>();
                    const setPlayers: Player[] = [];
                    for (const rp of rowsInSet) {
                        const pidStr = String((rp.pid ?? rp.player_id) ?? '');
                        const pl = playersMap[pidStr];
                        if (!pl) continue;
                        const nKey = normalizePlayerName(pl.name) || pidStr;
                        if (seenNames.has(nKey)) continue;
                        seenNames.add(nKey);
                        setPlayers.push(pl);
                    }

                    const sim = simulateAiSetResolution({
                        aiTeams,
                        setPlayers,
                        roomPlayers,
                        roomTeams,
                        playersMap,
                        retention,
                        currentLotPid: room.cur ? String(room.cur) : null,
                        currentBid: Number(room.bid || 0),
                        currentBidder: room.bidder ?? null,
                        remainingPoolAfterSet: remainingAfterSet,
                        shortlistByPid,
                        enableRtm: room.mode === 'm2' && !isCarryoverMiniAuction(room) && isAiRoom,
                        totalPoolSize: roomPlayers.length,
                        roomCode: room.code,
                    });

                    soldCount = sim.sales.length;
                    unsoldCount = sim.unsoldPids.length;

                    const soldPidSet = new Set(sim.sales.map((s) => s.pid));
                    const unsoldRows = rowsInSet.filter(
                        (rp) => !soldPidSet.has(String((rp.pid ?? rp.player_id) ?? ''))
                    );

                    const dbWrites: PromiseLike<any>[] = sim.sales.map((sale) =>
                        updateRoomPlayerRow(room.code, roomPlayers, sale.pid, {
                            team: sale.team,
                            price: sale.price,
                            sold_price: sale.price,
                            status: 'sold',
                            is_rtm: Boolean(sale.usedRtm),
                        })
                    );

                    const unsoldPkIds = unsoldRows.map((rp) => rp.id).filter(Boolean);
                    if (unsoldPkIds.length > 0) {
                        dbWrites.push(
                            supabase
                                .from('room_players')
                                .update({ status: 'unsold', team: null, price: 0, sold_price: 0 })
                                .eq('room_code', room.code)
                                .in('id', unsoldPkIds)
                        );
                    } else if (unsoldRows.length > 0) {
                        const uPids = unsoldRows
                            .map((rp) => String((rp.pid ?? rp.player_id) ?? ''))
                            .filter(Boolean);
                        dbWrites.push(
                            supabase
                                .from('room_players')
                                .update({ status: 'unsold', team: null, price: 0, sold_price: 0 })
                                .eq('room_code', room.code)
                                .in('player_id', uPids)
                        );
                    }

                    const touchedTeamKeys = new Set([
                        ...Object.keys(sim.updatedPurses),
                        ...Object.keys(sim.updatedRtms),
                    ]) as Set<TeamCode>;

                    touchedTeamKeys.forEach((teamKey) => {
                        const patch: Record<string, unknown> = {};
                        if (typeof sim.updatedPurses[teamKey] === 'number') {
                            patch.purse = sim.updatedPurses[teamKey];
                        }
                        if (typeof sim.updatedRtms[teamKey] === 'number') {
                            patch.rtm = sim.updatedRtms[teamKey];
                            patch.rtm_left = sim.updatedRtms[teamKey];
                        }
                        if (Object.keys(patch).length > 0) {
                            dbWrites.push(
                                supabase
                                    .from('room_teams')
                                    .update(patch)
                                    .eq('room_code', room.code)
                                    .eq('team', teamKey)
                            );
                        }
                    });

                    await Promise.all(dbWrites);
                } else {
                    const idsWithPk = rowsInSet.map((rp) => rp.id).filter(Boolean);
                    if (idsWithPk.length > 0) {
                        await supabase
                            .from('room_players')
                            .update({ status: 'unsold', team: null, price: 0, sold_price: 0 })
                            .eq('room_code', room.code)
                            .in('id', idsWithPk);
                    } else if (rowsInSet.length > 0) {
                        const pidStrings = rowsInSet
                            .map((rp) => String((rp.pid ?? rp.player_id) ?? ''))
                            .filter(Boolean);
                        await supabase
                            .from('room_players')
                            .update({ status: 'unsold', team: null, price: 0, sold_price: 0 })
                            .eq('room_code', room.code)
                            .in('player_id', pidStrings);
                    }
                }

                const remainingRows = roomPlayers.map((rp) => {
                    const k = String((rp.pid ?? rp.player_id) ?? '');
                    return setPidSet.has(k) ? { ...rp, status: 'unsold' as const } : rp;
                });
                const nextRp = pickRandomNextPlayerFromActiveSet(remainingRows, playersMap, retention);

                const summaryText =
                    aiTeams.length > 0 || hasAnyShortlistInSet
                        ? `SET ${activeSet} RESOLVED: ${soldCount} signed (AI + Shortlists) · ${unsoldCount} unsold → Moving to ${nextRp ? `Set ${getRoomPlayerSetNum(nextRp, playersMap)}` : 'Auction End'}`
                        : `HOST SKIPPED SET ${activeSet} (${rowsInSet.length} players) → Moving to ${nextRp ? `Set ${getRoomPlayerSetNum(nextRp, playersMap)}` : 'Auction End'}`;

                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: 'Auctioneer',
                    text: summaryText,
                    is_system: true,
                });

                if (!nextRp) {
                    await supabase
                        .from('rooms')
                        .update({
                            status: 'ended',
                            cur: null,
                            cur_player: null,
                            bid: 0,
                            cur_bid: 0,
                            bidder: null,
                            cur_team: null,
                            ends_at: null,
                            bid_end: null,
                            rtm_on: false,
                            rtm_team: null,
                            rtm_stage: null,
                            res_kind: null,
                            res_setdone: true,
                            next_at: null,
                        })
                        .eq('code', room.code);
                    get().pushToast(summaryText, 'info');
                } else {
                    const nextPid = String(nextRp.pid);
                    const nextPl = playersMap[nextPid];
                    const startBid = resolveBasePriceCr(nextPl);
                    const bidEnd = new Date(
                        get().serverNow() + Number(room.bid_sec || 8) * 1000
                    ).toISOString();

                    await updateRoomPlayerRow(room.code, roomPlayers, nextPid, { status: 'live' });

                    await supabase
                        .from('rooms')
                        .update({
                            status: 'live',
                            phase: 'auction',
                            rtm_on: false,
                            rtm_team: null,
                            rtm_stage: null,
                            cur: nextPid,
                            cur_player: nextPid,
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
                            res_setdone: false,
                            next_at: null,
                        })
                        .eq('code', room.code);

                    set({ pausedLeftMs: 0, lotBids: [], passedTeams: [] });
                    get().pushToast(summaryText, 'success');
                }

                await get().refreshRoom(room.code);
            } finally {
                advancingLot = false;
            }
        },

        startAcceleratedRound: async (pids) => {
            const { room, uid, roomPlayers, playersMap } = get();
            if (!room || room.admin !== uid || advancingLot || !activeRoomGuard) return;

            advancingLot = true;
            try {
                const wantSet =
                    Array.isArray(pids) && pids.length > 0 ? new Set(pids.map(String)) : null;

                const seenNames = new Set<string>();
                const eligibleRows = roomPlayers.filter((rp) => {
                    if (rp.status !== 'unsold' || rp.is_retained || Boolean(rp.team)) return false;
                    const pidStr = String((rp.pid ?? rp.player_id) ?? '');
                    if (!pidStr) return false;
                    if (wantSet && !wantSet.has(pidStr)) return false;
                    const nKey = normalizePlayerName(playersMap[pidStr]?.name) || pidStr;
                    if (seenNames.has(nKey)) return false;
                    seenNames.add(nKey);
                    return true;
                });

                if (!eligibleRows.length) {
                    get().pushToast('No unsold players selected for Accelerated Round', 'warn');
                    return;
                }

                const idsWithPk = eligibleRows.map((rp) => rp.id).filter(Boolean);
                if (idsWithPk.length > 0) {
                    await supabase
                        .from('room_players')
                        .update({ status: 'pending', team: null, price: 0, sold_price: 0 })
                        .eq('room_code', room.code)
                        .in('id', idsWithPk);
                } else {
                    const pidStrings = eligibleRows.map((rp) => String((rp.pid ?? rp.player_id) ?? ''));
                    await supabase
                        .from('room_players')
                        .update({ status: 'pending', team: null, price: 0, sold_price: 0 })
                        .eq('room_code', room.code)
                        .in('player_id', pidStrings);
                }

                const firstRp = eligibleRows[secureRandomIndex(eligibleRows.length)];
                const firstPid = String(firstRp.pid ?? firstRp.player_id);
                const firstPl = playersMap[firstPid];
                const startBid = resolveBasePriceCr(firstPl);
                const bidEnd = new Date(
                    get().serverNow() + Number(room.bid_sec || 8) * 1000
                ).toISOString();

                await updateRoomPlayerRow(room.code, roomPlayers, firstPid, { status: 'live' });

                await supabase
                    .from('rooms')
                    .update({
                        status: 'live',
                        phase: 'auction',
                        rtm_on: false,
                        rtm_team: null,
                        rtm_stage: null,
                        cur: firstPid,
                        cur_player: firstPid,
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
                        res_setdone: false,
                        next_at: null,
                    })
                    .eq('code', room.code);

                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: 'Auctioneer',
                    text: `ACCELERATED UNSOLD ROUND STARTED — ${eligibleRows.length} stars returned to the block!`,
                    is_system: true,
                });

                set({ pausedLeftMs: 0, lotBids: [], passedTeams: [] });
                get().pushToast(
                    `Accelerated Round live with ${eligibleRows.length} unsold players!`,
                    'success'
                );
                await get().refreshRoom(room.code);
            } finally {
                advancingLot = false;
            }
        },

        nextPlayer: async () => {
            const { room, roomPlayers, playersMap, retention } = get();
            if (!room || !canDriveAuctionEngine() || advancingLot || !activeRoomGuard) return;
            if (room.status !== 'live' || room.cur) return;

            advancingLot = true;
            try {
                const nextRp = pickRandomNextPlayerFromActiveSet(roomPlayers, playersMap, retention);
                if (!nextRp) {
                    await supabase
                        .from('rooms')
                        .update({
                            status: 'ended',
                            cur: null,
                            cur_player: null,
                            bid: 0,
                            cur_bid: 0,
                            bidder: null,
                            cur_team: null,
                            ends_at: null,
                            bid_end: null,
                            rtm_on: false,
                            rtm_team: null,
                            rtm_stage: null,
                            res_kind: null,
                            next_at: null,
                        })
                        .eq('code', room.code)
                        .eq('status', 'live');
                    await get().refreshRoom(room.code);
                    return;
                }

                const nextPid = String(nextRp.pid);
                const pl = playersMap[nextPid];
                const startBid = resolveBasePriceCr(pl);
                const bidEnd = new Date(
                    get().serverNow() + Number(room.bid_sec || 8) * 1000
                ).toISOString();

                const { data: updatedRows, error: roomUpdErr } = await supabase
                    .from('rooms')
                    .update({
                        status: 'live',
                        phase: 'auction',
                        rtm_on: false,
                        rtm_team: null,
                        rtm_stage: null,
                        cur: nextPid,
                        cur_player: nextPid,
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
                        res_setdone: false,
                        next_at: null,
                    })
                    .eq('code', room.code)
                    .is('cur', null)
                    .eq('status', 'live')
                    .select('code');

                if (roomUpdErr) throw new Error(roomUpdErr.message);

                if (Array.isArray(updatedRows) && updatedRows.length > 0) {
                    await updateRoomPlayerRow(room.code, roomPlayers, nextPid, { status: 'live' });
                    set({ lotBids: [], passedTeams: [] });
                }

                await get().refreshRoom(room.code);
            } finally {
                advancingLot = false;
            }
        },

        sellNow: async () => {
            const {
                room,
                uid,
                roomTeams,
                roomPlayers,
                playersMap,
                members,
                retention,
                selectedRetPlan,
            } = get();
            if (
                !room ||
                room.status !== 'live' ||
                (room.admin !== uid && !canDriveAuctionEngine()) ||
                !room.cur ||
                advancingLot ||
                !activeRoomGuard
            ) {
                return;
            }

            if (!room.bidder) {
                await get().markUnsold();
                return;
            }

            const soldPid = String(room.cur);
            const buyer = room.bidder;
            const price = Number(room.bid || 0);
            const soldPlayer = playersMap[soldPid];
            const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);

            // Check if Mega Retention RTM window should open (disabled in 2028 Carryover Mini-Auction)
            if (room.mode === 'm2' && !isCarryoverMiniAuction(room) && !room.rtm_on && soldPlayer) {
                const origTeam = (
                    soldPlayer.team26 ||
                    soldPlayer.cur_team ||
                    soldPlayer.prev_team ||
                    ''
                ).toUpperCase() as TeamCode;

                const isOrigActive =
                    TEAMS.includes(origTeam) &&
                    origTeam !== buyer &&
                    (isAiRoom || members.some((m) => !m.removed && m.team === origTeam));

                if (isOrigActive) {
                    const origRtm = getTeamRtm(
                        roomTeams,
                        origTeam,
                        retention,
                        getActivePlan(room, selectedRetPlan)
                    );
                    const origPurse = get().getTeamPurse(origTeam);
                    const origCounts = getTeamCounts(roomPlayers, playersMap, origTeam, retention);
                    const isOs =
                        Boolean(soldPlayer.is_overseas) ||
                        Boolean(soldPlayer.country && soldPlayer.country.toLowerCase() !== 'india');

                    if (
                        origRtm > 0 &&
                        origPurse >= price &&
                        origCounts.total < 25 &&
                        (!isOs || origCounts.os < 8)
                    ) {
                        const rtmEnd = new Date(get().serverNow() + 7000).toISOString();
                        await supabase
                            .from('rooms')
                            .update({
                                rtm_on: true,
                                rtm_team: origTeam,
                                rtm_stage: 1,
                                ends_at: rtmEnd,
                                bid_end: rtmEnd,
                            })
                            .eq('code', room.code)
                            .eq('cur', soldPid)
                            .eq('rtm_on', false)
                            .eq('status', 'live');

                        await syncRoomRow(room.code);
                        return;
                    }
                }
            }

            await finalizeLotSale(buyer, price, false);
        },

        markUnsold: async () => {
            const { room, uid, roomPlayers, playersMap, retention } = get();
            if (
                !room ||
                room.status !== 'live' ||
                (room.admin !== uid && !canDriveAuctionEngine()) ||
                !room.cur ||
                advancingLot ||
                !activeRoomGuard
            ) {
                return;
            }

            advancingLot = true;
            try {
                const unsoldPid = String(room.cur);
                const unsoldPlayer = playersMap[unsoldPid];
                const pName = unsoldPlayer?.name || 'Player';
                const unsoldSetNum = unsoldPlayer ? resolveSetNumber(unsoldPlayer) : 1;
                const setCompleted =
                    countRemainingInSet(roomPlayers, playersMap, unsoldSetNum, unsoldPid, retention) ===
                    0;

                const nextAt = new Date(get().serverNow() + 1200).toISOString();

                const { data: closedRows, error: closeErr } = await supabase
                    .from('rooms')
                    .update({
                        cur: null,
                        cur_player: null,
                        bid: 0,
                        cur_bid: 0,
                        bidder: null,
                        cur_team: null,
                        ends_at: null,
                        bid_end: null,
                        rtm_on: false,
                        rtm_team: null,
                        rtm_stage: null,
                        res_kind: 'unsold',
                        res_pid: unsoldPid,
                        res_team: null,
                        res_price: 0,
                        res_setdone: setCompleted,
                        next_at: nextAt,
                    })
                    .eq('code', room.code)
                    .eq('cur', unsoldPid)
                    .eq('status', 'live')
                    .select('code');

                if (closeErr || !Array.isArray(closedRows) || closedRows.length === 0) {
                    await get().refreshRoom(room.code);
                    return;
                }

                await updateRoomPlayerRow(room.code, roomPlayers, unsoldPid, {
                    status: 'unsold',
                    team: null,
                    price: 0,
                    sold_price: 0,
                });

                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: 'Auctioneer',
                    text: `UNSOLD: ${pName}`,
                    is_system: true,
                });

                set({ passedTeams: [] });
                await get().refreshRoom(room.code);
            } finally {
                advancingLot = false;
            }
        },

        undoLastSale: async () => {
            const { room, uid, roomPlayers, roomTeams, playersMap } = get();
            if (!room || room.admin !== uid) return;

            const soldRows = roomPlayers.filter(
                (rp) => rp.status === 'sold' && !rp.is_retained && rp.team
            );
            const lastSold =
                (room.res_kind === 'sold' && room.res_pid
                    ? soldRows.find((rp) => String(rp.pid) === String(room.res_pid))
                    : undefined) || soldRows[soldRows.length - 1];

            if (!lastSold || !lastSold.team) {
                get().pushToast('No completed sale available to undo', 'warn');
                return;
            }

            const pidStr = String(lastSold.pid ?? lastSold.player_id);
            const refundPrice = Number((lastSold.price ?? lastSold.sold_price) ?? 0);
            const buyerTeam = lastSold.team;
            const rt = roomTeams.find((t) => t.team === buyerTeam);

            await updateRoomPlayerRow(room.code, roomPlayers, pidStr, {
                status: 'pending',
                team: null,
                price: 0,
                sold_price: 0,
                is_rtm: false,
            });

            if (rt) {
                await supabase
                    .from('room_teams')
                    .update({ purse: Number((Number(rt.purse) + refundPrice).toFixed(2)) })
                    .eq('room_code', room.code)
                    .eq('team', buyerTeam);
            }

            const pName = playersMap[pidStr]?.name || 'Player';
            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: 'Auctioneer',
                text: `UNDO: Reversed sale of ${pName} (${buyerTeam}, ₹${refundPrice.toFixed(2)} Cr refunded)`,
                is_system: true,
            });

            get().pushToast(`Undid sale of ${pName} (₹${refundPrice.toFixed(2)} Cr refunded)`, 'info');
            await get().refreshRoom(room.code);
        },

        endAuction: async () => {
            const { room, uid } = get();
            if (!room || room.admin !== uid) return;
            await supabase
                .from('rooms')
                .update({
                    status: 'ended',
                    cur: null,
                    cur_player: null,
                    ends_at: null,
                    bid_end: null,
                    rtm_on: false,
                })
                .eq('code', room.code);
            await syncRoomRow(room.code);
        },

        updateRoomSettings: async (patch) => {
            const { room, uid } = get();
            if (!room || room.admin !== uid) return;

            const nextPatch: Record<string, unknown> = { ...(patch as Record<string, unknown>) };
            if (typeof nextPatch.bid_sec === 'number') {
                const sec = Math.max(3, Math.min(30, Math.round(nextPatch.bid_sec)));
                nextPatch.bid_sec = sec;
                if (room.status === 'live' && room.cur && !room.rtm_on) {
                    const newEnd = new Date(get().serverNow() + sec * 1000).toISOString();
                    nextPatch.ends_at = newEnd;
                    nextPatch.bid_end = newEnd;
                }
            }

            const { error } = await supabase
                .from('rooms')
                .update(nextPatch)
                .eq('code', room.code);

            if (error && 'max_bid' in nextPatch) {
                delete nextPatch.max_bid;
                if (Object.keys(nextPatch).length > 0) {
                    await supabase.from('rooms').update(nextPatch).eq('code', room.code);
                }
            } else if (error) {
                get().pushToast(`Setting update failed: ${error.message}`, 'error');
                return;
            }

            if (typeof nextPatch.bid_sec === 'number') {
                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: 'System',
                    text: `Host updated bid countdown timer to ${nextPatch.bid_sec}s.`,
                    is_system: true,
                });
                get().pushToast(`Bid timer updated to ${nextPatch.bid_sec}s`, 'success');
            } else if (typeof nextPatch.max_bid === 'number') {
                const capVal = Number(nextPatch.max_bid);
                get().pushToast(
                    capVal > 0 ? `Max bid cap set to ₹${capVal} Cr` : 'Max bid cap removed',
                    'info'
                );
            } else if (typeof nextPatch.ai_enabled === 'boolean') {
                get().pushToast(
                    nextPatch.ai_enabled ? 'AI Franchises enabled' : 'AI Franchises disabled',
                    'info'
                );
            } else if (typeof nextPatch.late_join === 'boolean') {
                get().pushToast(
                    nextPatch.late_join ? 'Late join enabled' : 'Late join locked',
                    'info'
                );
            }

            await syncRoomRow(room.code);
        },

        updateSetting: async (key, value) => {
            await get().updateRoomSettings({ [key]: value } as Partial<Room>);
        },

        hostControl: async (action) => {
            if (action === 'pause') return get().pauseAuction();
            if (action === 'resume') return get().resumeAuction();
            if (action === 'sell') return get().sellNow();
            if (action === 'unsold') return get().markUnsold();
            if (action === 'skip' || action === 'ai_skip') return get().skipPlayer();
            if (action === 'skip_set' || action === 'skipSet') return get().skipSet();
            if (action === 'undo') return get().undoLastSale();
            if (action === 'end') return get().endAuction();
            if (action === 'start') return get().startAuction();
        },

        toggleWatch: (pid) => {
            const k = String(pid);
            const wasStarred = Boolean(get().watchlist[k]);
            set((s) => {
                const next = { ...s.watchlist };
                if (next[k]) delete next[k];
                else next[k] = true;
                return { watchlist: next };
            });
            if (wasStarred) {
                syncShortlistToSupabase(k, 0, false, true);
            } else {
                const cap = Number(get().watchMax[k] || 0);
                if (cap > 0) syncShortlistToSupabase(k, cap, Boolean(get().autoBidEnabled[k]));
            }
        },

        setWatchMaxPrice: (pid, maxPrice) => {
            const k = String(pid);
            const cleanMax = Math.max(0, Number(Number(maxPrice).toFixed(2)));
            set((s) => ({
                watchMax: { ...s.watchMax, [k]: cleanMax },
            }));
            if (cleanMax > 0) {
                syncShortlistToSupabase(k, cleanMax, Boolean(get().autoBidEnabled[k]));
            } else {
                syncShortlistToSupabase(k, 0, false, true);
            }
        },

        setProxyBid: (pid, maxPrice, enabled) => {
            const k = String(pid);
            const cleanMax = Math.max(0, Number(Number(maxPrice).toFixed(2)));
            set((s) => {
                const nextWatch = { ...s.watchlist };
                const nextMax = { ...s.watchMax };
                const nextAuto = { ...s.autoBidEnabled };
                if (enabled && cleanMax > 0) {
                    nextWatch[k] = true;
                    nextMax[k] = cleanMax;
                    nextAuto[k] = true;
                } else {
                    nextAuto[k] = false;
                    if (cleanMax > 0) nextMax[k] = cleanMax;
                }
                return { watchlist: nextWatch, watchMax: nextMax, autoBidEnabled: nextAuto };
            });
            if (enabled && cleanMax > 0) {
                syncShortlistToSupabase(k, cleanMax, true);
            } else if (cleanMax > 0) {
                syncShortlistToSupabase(k, cleanMax, false);
            } else {
                syncShortlistToSupabase(k, 0, false, true);
            }
        },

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
            await syncChat(room.code);
        },

        sendReact: async (key) => {
            await get().sendChat(`REACT:${key}`);
        },

        sendGifUrl: async (url) => {
            await get().sendChat(`GIF:${url}`);
        },

        setTradeDraft: (patch) =>
            set((s) => {
                const nextTo = ((patch.to ?? patch.toTeam) ?? s.tradeDraft.to) as TeamCode | '';
                const nextGp = (patch.gp ?? patch.givePids) ?? s.tradeDraft.gp;
                const nextRp = (patch.rp ?? patch.getPids) ?? s.tradeDraft.rp;
                const nextGc = Number((((patch.gc ?? patch.giveCash) ?? s.tradeDraft.gc) ?? 0));
                const nextRc = Number((((patch.rc ?? patch.getCash) ?? s.tradeDraft.rc) ?? 0));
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
            const { room, tradeDraft, playersMap, roomPlayers, roomTeams, retention } = get();
            const fromTeam = get().getMyTeam();
            if (!room || !fromTeam) return;

            const toTeam = (
                typeof payload === 'string'
                    ? payload
                    : (((payload?.toTeam || payload?.to) || tradeDraft.toTeam) || tradeDraft.to)
            ) as TeamCode;
            if (!toTeam || toTeam === fromTeam) return;

            const givePids = ((((payload?.offerPlayers ?? payload?.givePids) ?? payload?.gp) ?? tradeDraft.gp) as (number | string)[]).map(String);
            const getPids = ((((payload?.askPlayers ?? payload?.getPids) ?? payload?.rp) ?? tradeDraft.rp) as (number | string)[]).map(String);
            const giveCash = Math.max(0, Number((((payload?.giveCash ?? payload?.gc) ?? tradeDraft.gc) ?? 0)));
            const getCash = Math.max(0, Number((((payload?.getCash ?? payload?.rc) ?? tradeDraft.rc) ?? 0)));

            const partnerIsAi = get().isTeamAi(toTeam);
            let initialStatus: Trade['status'] = 'pending';
            let aiNote = '';

            // Smart AI owner evaluates human trade proposals dynamically by squad balance, stars & purse
            if (partnerIsAi) {
                const evalRes = evaluateAiTradeProposal({
                    aiTeam: toTeam,
                    giveIds: getPids,
                    getIds: givePids,
                    aiCashChange: Number((giveCash - getCash).toFixed(2)),
                    roomPlayers,
                    roomTeams,
                    playersMap,
                    retention,
                    totalPoolSize: roomPlayers.length,
                    roomCode: room.code,
                });
                initialStatus = evalRes.accept ? 'awaiting_host' : 'rejected';
                aiNote = evalRes.reason;
            }

            const { error } = await supabase.from('room_trades').insert({
                room_code: room.code,
                from_team: fromTeam,
                to_team: toTeam,
                offer_players: givePids,
                ask_players: getPids,
                cash_diff: Number((giveCash - getCash).toFixed(2)),
                status: initialStatus,
            });

            if (error) {
                get().pushToast(`Trade failed: ${error.message}`, 'error');
                return;
            }

            const giveLabel = givePids.map((id) => playersMap[id]?.name || `#${id}`).join(', ');
            const getLabel = getPids.map((id) => playersMap[id]?.name || `#${id}`).join(', ');
            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: '🔄 TRADE ALERT',
                text: partnerIsAi
                    ? `${fromTeam} offered [${giveLabel || 'No players'}${giveCash > 0 ? ` + ₹${giveCash}Cr` : ''}] ⇄ [${getLabel || 'No players'}${getCash > 0 ? ` + ₹${getCash}Cr` : ''}] to ${toTeam}. ${aiNote}`
                    : `${fromTeam} proposed a trade with ${toTeam}: [${giveLabel || 'No players'}${giveCash > 0 ? ` + ₹${giveCash}Cr` : ''}] ⇄ [${getLabel || 'No players'}${getCash > 0 ? ` + ₹${getCash}Cr` : ''}]`,
                is_system: true,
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

            if (partnerIsAi) {
                get().pushToast(
                    initialStatus === 'awaiting_host'
                        ? `${aiNote} Tap Host Approve to execute!`
                        : aiNote,
                    initialStatus === 'awaiting_host' ? 'success' : 'warn'
                );
            } else {
                get().pushToast(`Trade proposal sent to ${toTeam}!`, 'success');
            }
            await Promise.all([syncTrades(room.code), syncChat(room.code)]);
        },

        triggerAiAutoTrade: async (silent = false) => {
            const { room, trades, roomPlayers, roomTeams, playersMap, retention } = get();
            if (!room || room.status === 'lobby') return;

            const aiTeams = get().getAiTeams();
            if (!aiTeams.length) {
                if (!silent) get().pushToast('No AI franchises active in this room', 'info');
                return;
            }

            // Avoid flooding pending offers during silent automatic scans
            const openCount = trades.filter(
                (t) => t.status === 'pending' || t.status === 'awaiting_host'
            ).length;
            if (silent && openCount >= 2) return;

            const myTeam = get().getMyTeam();
            const offer = generateSmartAiTradeOffer({
                aiTeams,
                allTeams: [...TEAMS],
                roomPlayers,
                roomTeams,
                playersMap,
                retention,
                totalPoolSize: roomPlayers.length,
                roomCode: room.code,
                preferTargetTeam: !silent && myTeam ? myTeam : null,
            });

            if (!offer) {
                if (!silent) {
                    get().pushToast(
                        'AI franchises checked all squads — no smart trade gap found yet. Draft a few more players!',
                        'info'
                    );
                }
                return;
            }

            const giveNames = offer.givePids.map((id) => playersMap[id]?.name || `#${id}`).join(', ');
            const getNames = offer.getPids.map((id) => playersMap[id]?.name || `#${id}`).join(', ');
            const cashDiff = Number((offer.giveCash - offer.getCash).toFixed(2));
            const fallbackCap = getRoomPurseCap(room);

            // If both franchises are AI and both approved the deal, execute the real swap live!
            if (offer.bothAiApproved) {
                const fromRt = roomTeams.find((x) => x.team === offer.fromTeam);
                const toRt = roomTeams.find((x) => x.team === offer.toTeam);
                const fromNewPurse = Number((Number(fromRt?.purse ?? fallbackCap) - cashDiff).toFixed(2));
                const toNewPurse = Number((Number(toRt?.purse ?? fallbackCap) + cashDiff).toFixed(2));
                if (fromNewPurse < 0 || toNewPurse < 0) return;

                await Promise.all([
                    ...offer.givePids.map((pid) =>
                        updateRoomPlayerRow(room.code, roomPlayers, pid, { team: offer.toTeam })
                    ),
                    ...offer.getPids.map((pid) =>
                        updateRoomPlayerRow(room.code, roomPlayers, pid, { team: offer.fromTeam })
                    ),
                    supabase
                        .from('room_teams')
                        .update({ purse: fromNewPurse })
                        .eq('room_code', room.code)
                        .eq('team', offer.fromTeam),
                    supabase
                        .from('room_teams')
                        .update({ purse: toNewPurse })
                        .eq('room_code', room.code)
                        .eq('team', offer.toTeam),
                    supabase.from('room_trades').insert({
                        room_code: room.code,
                        from_team: offer.fromTeam,
                        to_team: offer.toTeam,
                        offer_players: offer.givePids,
                        ask_players: offer.getPids,
                        cash_diff: cashDiff,
                        status: 'accepted',
                    }),
                ]);

                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: '🔄 TRADE ALERT',
                    text: `AI BLOCKBUSTER TRADE: ${offer.fromTeam} sent ${giveNames || 'Cash'}${offer.giveCash > 0 ? ` + ₹${offer.giveCash}Cr` : ''} ⇄ ${offer.toTeam} sent ${getNames || 'Cash'}${offer.getCash > 0 ? ` + ₹${offer.getCash}Cr` : ''} (${offer.reason})`,
                    is_system: true,
                });

                get().pushToast(
                    `AI Trade: ${offer.fromTeam} ⇄ ${offer.toTeam} (${giveNames || 'Cash'} ↔ ${getNames || 'Cash'})`,
                    'info'
                );
                await get().refreshRoom(room.code);
                return;
            }

            // AI-to-Human offer: send a live pending proposal so the human manager can Accept/Reject
            await supabase.from('room_trades').insert({
                room_code: room.code,
                from_team: offer.fromTeam,
                to_team: offer.toTeam,
                offer_players: offer.givePids,
                ask_players: offer.getPids,
                cash_diff: cashDiff,
                status: 'pending',
            });

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: '🔄 TRADE ALERT',
                text: `AI OFFER TO ${offer.toTeam}: ${offer.reason}! Open Trades tab to Accept or Reject.`,
                is_system: true,
            });

            get().pushToast(
                `New AI Trade Offer from ${offer.fromTeam} to ${offer.toTeam}!`,
                'success'
            );
            await Promise.all([syncTrades(room.code), syncChat(room.code)]);
        },

        respondTrade: async (tradeId, action) => {
            const { room, trades, roomPlayers, roomTeams, playersMap, retention } = get();
            if (!room) return;

            const trade = trades.find((t) => String(t.id) === String(tradeId)) as any;
            if (!trade) return;

            const fromTeam = trade.from_team as TeamCode;
            const toTeam = trade.to_team as TeamCode;

            // Step 1: Receiving partner accepts -> moves to awaiting_host (unless receiver is also host)
            if (action === 'accept' && !get().isHost()) {
                await supabase
                    .from('room_trades')
                    .update({ status: 'awaiting_host' })
                    .eq('id', tradeId);
                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: '🔄 TRADE ALERT',
                    text: `${toTeam} accepted ${fromTeam}'s trade offer — waiting for Host approval.`,
                    is_system: true,
                });
                get().pushToast('Trade accepted — sent to Host for final approval', 'success');
                await Promise.all([syncTrades(room.code), syncChat(room.code)]);
                return;
            }

            // Step 2: Host approves & executes the real player + purse swap
            if (action === 'host_approve' || (action === 'accept' && get().isHost())) {
                if (!get().isHost()) {
                    get().pushToast('Only the host can finalize trades', 'warn');
                    return;
                }

                const offerIds: string[] = Array.isArray(trade.offer_players)
                    ? trade.offer_players.map(String)
                    : [];
                const askIds: string[] = Array.isArray(trade.ask_players)
                    ? trade.ask_players.map(String)
                    : [];
                const cashDiff = Number(trade.cash_diff || 0); // >0 means fromTeam pays toTeam
                const fallbackCap = getRoomPurseCap(room);

                const fromRt = roomTeams.find((x) => x.team === fromTeam);
                const toRt = roomTeams.find((x) => x.team === toTeam);
                const fromNewPurse = Number((Number(fromRt?.purse ?? fallbackCap) - cashDiff).toFixed(2));
                const toNewPurse = Number((Number(toRt?.purse ?? fallbackCap) + cashDiff).toFixed(2));

                if (fromNewPurse < 0 || toNewPurse < 0) {
                    get().pushToast('Trade blocked: insufficient purse for cash transfer', 'error');
                    return;
                }

                const isOsId = (id: string) => {
                    const p = playersMap[id];
                    return Boolean(p?.is_overseas || (p?.country && p.country.toLowerCase() !== 'india'));
                };
                const fromCnt = getTeamCounts(roomPlayers, playersMap, fromTeam, retention);
                const toCnt = getTeamCounts(roomPlayers, playersMap, toTeam, retention);

                const fromNewTotal = fromCnt.total - offerIds.length + askIds.length;
                const toNewTotal = toCnt.total - askIds.length + offerIds.length;
                const fromNewOs =
                    fromCnt.os - offerIds.filter(isOsId).length + askIds.filter(isOsId).length;
                const toNewOs =
                    toCnt.os - askIds.filter(isOsId).length + offerIds.filter(isOsId).length;

                if (fromNewTotal > 25 || toNewTotal > 25 || fromNewOs > 8 || toNewOs > 8) {
                    get().pushToast('Trade blocked: violates 25-squad or 8-overseas limit', 'error');
                    return;
                }

                const writes: PromiseLike<any>[] = [
                    ...offerIds.map((pid) =>
                        updateRoomPlayerRow(room.code, roomPlayers, pid, { team: toTeam })
                    ),
                    ...askIds.map((pid) =>
                        updateRoomPlayerRow(room.code, roomPlayers, pid, { team: fromTeam })
                    ),
                    supabase
                        .from('room_teams')
                        .update({ purse: fromNewPurse })
                        .eq('room_code', room.code)
                        .eq('team', fromTeam),
                    supabase
                        .from('room_teams')
                        .update({ purse: toNewPurse })
                        .eq('room_code', room.code)
                        .eq('team', toTeam),
                    supabase.from('room_trades').update({ status: 'accepted' }).eq('id', tradeId),
                ];

                await Promise.all(writes);

                const offerNames = offerIds.map((id) => playersMap[id]?.name || `#${id}`).join(', ');
                const askNames = askIds.map((id) => playersMap[id]?.name || `#${id}`).join(', ');
                const cashNote =
                    cashDiff > 0
                        ? ` (+₹${cashDiff}Cr from ${fromTeam})`
                        : cashDiff < 0
                            ? ` (+₹${Math.abs(cashDiff)}Cr from ${toTeam})`
                            : '';

                await supabase.from('room_chat').insert({
                    room_code: room.code,
                    uid: 'system',
                    name: '🔄 TRADE ALERT',
                    text: `OFFICIAL TRADE COMPLETED: ${fromTeam} sent ${offerNames || 'Cash'} ⇄ ${toTeam} sent ${askNames || 'Cash'}${cashNote}!`,
                    is_system: true,
                });

                get().pushToast(`Trade completed: ${fromTeam} ⇄ ${toTeam}!`, 'success');
                await get().refreshRoom(room.code);
                return;
            }

            // Reject / Veto / Cancel
            const nextStatus = action === 'cancel' ? 'cancelled' : 'rejected';
            await supabase
                .from('room_trades')
                .update({ status: nextStatus })
                .eq('id', tradeId);

            await supabase.from('room_chat').insert({
                room_code: room.code,
                uid: 'system',
                name: '🔄 TRADE ALERT',
                text: `Trade between ${fromTeam} and ${toTeam} was ${nextStatus}.`,
                is_system: true,
            });
            await Promise.all([syncTrades(room.code), syncChat(room.code)]);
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
    };
});