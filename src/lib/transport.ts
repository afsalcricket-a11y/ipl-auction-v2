/// <reference types="vite/client" />

import { createClient } from '@supabase/supabase-js';
import type {
    AuctionMode,
    ChatMessage,
    ConnectionStatus,
    Member,
    OpenRoom,
    Player,
    RetentionPlanKey,
    RetentionRow,
    RetLockRow,
    Room,
    RoomBundle,
    RoomPlayer,
    RoomTableKey,
    RoomTeam,
    TeamCode,
    Trade,
} from '../types/auction';

const SB_URL =
    import.meta.env.VITE_SUPABASE_URL ||
    'https://bunbqappmhcuzyyjvrpv.supabase.co';
const SB_KEY =
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    'sb_publishable_Vk_N_FRdKWzNxrIQnWraOg_t5OJkzs8';
const API_URL =
    import.meta.env.VITE_API_URL || 'https://ipl-auction-27.onrender.com';

const TABLE_FILTER_KEY: Record<RoomTableKey, string> = {
    rooms: 'code',
    members: 'room',
    room_teams: 'room',
    room_players: 'room',
    trades: 'room',
    chat: 'room',
    retention: 'room',
    ret_lock: 'room',
};

export interface ApiActionResult {
    ok: boolean;
    status: number;
    message?: string;
    room?: Room;
    serverMs?: number;
}

export interface ClockSyncResult {
    offsetMs: number;
    rttMs: number;
}

export interface RoomSubscriptionCallbacks {
    onRoomChange: (room: Room) => void;
    onTableChange: (table: RoomTableKey) => void;
    onPresenceSync: (onlineUids: string[]) => void;
    onStatusChange: (status: ConnectionStatus) => void;
    onSubscribed: () => void;
}

export interface AuctionTransport {
    initSession(): Promise<string>;
    loadPlayers(): Promise<Player[]>;
    listOpenRooms(): Promise<OpenRoom[]>;
    loadRoomBundle(code: string): Promise<RoomBundle>;
    loadTable(code: string, table: RoomTableKey): Promise<unknown>;
    syncClock(attempts?: number): Promise<ClockSyncResult | null>;
    createRoom(
        name: string,
        mode: AuctionMode,
        retPlan: RetentionPlanKey
    ): Promise<{ code?: string; error?: string }>;
    joinRoom(code: string, name: string): Promise<{ ok: boolean; error?: string }>;
    pickTeam(code: string, team: TeamCode): Promise<{ ok: boolean; error?: string }>;
    removeMember(
        code: string,
        targetUid: string
    ): Promise<{ ok: boolean; error?: string }>;
    transferTeam(
        code: string,
        team: TeamCode,
        targetUid: string
    ): Promise<{ ok: boolean; error?: string }>;
    retainPick(
        code: string,
        pid: number,
        choice: 'retain' | 'release'
    ): Promise<{ ok: boolean; error?: string }>;
    lockRetention(code: string): Promise<{ ok: boolean; error?: string }>;
    commitLateRetention(
        code: string,
        team: TeamCode,
        pids: number[],
        plan: RetentionPlanKey
    ): Promise<{ ok: boolean; error?: string }>;
    placeBid(code: string, cur: number, bid: number): Promise<ApiActionResult>;
    rtmAction(
        code: string,
        payload: { action: 'raise' | 'respond'; amt?: number; m?: boolean }
    ): Promise<ApiActionResult>;
    hostControl(
        code: string,
        act: string,
        payload?: Record<string, unknown>
    ): Promise<ApiActionResult>;
    startRetention(code: string): Promise<{ ok: boolean; error?: string }>;
    startDirectFallback(code: string): Promise<void>;
    finishRetentionRpc(code: string, plan: RetentionPlanKey): Promise<void>;
    setBidSecFallback(code: string, sec: number): Promise<void>;
    sendChat(code: string, message: string): Promise<{ ok: boolean; error?: string }>;
    proposeTrade(params: {
        code: string;
        fromTeam: TeamCode;
        toTeam: TeamCode;
        givePids: number[];
        giveCash: number;
        getPids: number[];
        getCash: number;
    }): Promise<{ ok: boolean; error?: string }>;
    respondTradeTeam(
        tradeId: number,
        approve: boolean
    ): Promise<{ ok: boolean; error?: string }>;
    finalizeTradeHost(
        tradeId: number,
        approve: boolean
    ): Promise<{ ok: boolean; error?: string }>;
    subscribeRoom(
        code: string,
        uid: string,
        callbacks: RoomSubscriptionCallbacks
    ): () => void;
}

export const sb = createClient(SB_URL, SB_KEY);

function withTimeout<T>(promise: PromiseLike<T>, ms = 5000): Promise<T> {
    return Promise.race([
        Promise.resolve(promise),
        new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Request timed out')), ms)
        ),
    ]);
}

async function postBackend(
    code: string,
    path: string,
    body: Record<string, unknown>
): Promise<ApiActionResult> {
    try {
        const t0 = performance.now();
        const {
            data: { session },
        } = await sb.auth.getSession();

        const response = await fetch(`${API_URL}/rooms/${code}/${path}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session?.access_token ?? ''}`,
            },
            body: JSON.stringify(body),
        });

        const rtt = performance.now() - t0;
        const json = (await response.json().catch(() => null)) as {
            room?: Room;
            server_ms?: number;
            detail?:
            | string
            | {
                message?: string;
                room?: Room;
                server_ms?: number;
            };
        } | null;

        const detail = json?.detail;
        const detailObj = typeof detail === 'object' && detail !== null ? detail : null;
        const rawSrvMs = json?.server_ms ?? detailObj?.server_ms ?? undefined;
        const adjSrvMs = rawSrvMs !== undefined ? rawSrvMs + rtt / 2 : undefined;

        if (!response.ok) {
            const msg =
                detailObj?.message ||
                (typeof detail === 'string' ? detail : response.statusText);
            return {
                ok: false,
                status: response.status,
                message: msg,
                room: detailObj?.room,
                serverMs: adjSrvMs,
            };
        }

        return {
            ok: true,
            status: response.status,
            room: json?.room,
            serverMs: adjSrvMs,
        };
    } catch (err) {
        return {
            ok: false,
            status: 0,
            message:
                err instanceof Error ? err.message : 'Network error — retrying sync',
        };
    }
}

async function callRpc(
    fn: string,
    args?: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
    try {
        const { data, error } = await sb.rpc(fn, args);
        if (error) return { ok: false, error: error.message };
        return { ok: true, data };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : 'Network request failed',
        };
    }
}

export const cloudTransport: AuctionTransport = {
    async initSession(): Promise<string> {
        try {
            const sRes = await withTimeout(sb.auth.getSession(), 2500);
            let session = sRes.data.session;
            if (!session) {
                const aRes = await withTimeout(sb.auth.signInAnonymously(), 3000);
                session = aRes.data.session;
            }
            if (session?.user?.id) {
                return session.user.id;
            }
        } catch {
            // Fall back to persistent local guest ID if anonymous auth times out
        }
        let localUid = localStorage.getItem('uid_v14');
        if (!localUid) {
            localUid = `guest_${Math.random().toString(36).slice(2, 12)}`;
            localStorage.setItem('uid_v14', localUid);
        }
        return localUid;
    },

    async loadPlayers(): Promise<Player[]> {
        const { data, error } = await withTimeout(
            sb.from('players').select('*').limit(1000),
            5000
        );
        if (error || !data) return [];
        return data as Player[];
    },

    async listOpenRooms(): Promise<OpenRoom[]> {
        try {
            const { data } = await withTimeout(sb.rpc('open_rooms'), 4000);
            return (data as OpenRoom[] | null) ?? [];
        } catch {
            return [];
        }
    },

    async loadTable(code: string, table: RoomTableKey): Promise<unknown> {
        let query = sb.from(table).select('*').eq(TABLE_FILTER_KEY[table], code);
        if (table === 'chat') {
            query = query.order('id', { ascending: false }).limit(80);
        }
        const { data } = await query;
        if (table === 'rooms') {
            return (data?.[0] as Room | undefined) ?? null;
        }
        return data ?? [];
    },

    async loadRoomBundle(code: string): Promise<RoomBundle> {
        const tables = Object.keys(TABLE_FILTER_KEY) as RoomTableKey[];
        const results = await withTimeout(
            Promise.all(tables.map((t) => cloudTransport.loadTable(code, t))),
            6500
        );
        const map = Object.fromEntries(tables.map((t, i) => [t, results[i]]));
        const room = (map.rooms as Room | null) ?? null;
        return {
            room,
            rooms: room ? [room] : [],
            members: (map.members as Member[]) ?? [],
            room_teams: (map.room_teams as RoomTeam[]) ?? [],
            room_players: (map.room_players as RoomPlayer[]) ?? [],
            trades: (map.trades as Trade[]) ?? [],
            chat: (map.chat as ChatMessage[]) ?? [],
            retention: (map.retention as RetentionRow[]) ?? [],
            ret_lock: (map.ret_lock as RetLockRow[]) ?? [],
        };
    },

    async syncClock(attempts = 3): Promise<ClockSyncResult | null> {
        let best: ClockSyncResult | null = null;
        for (let i = 0; i < attempts; i++) {
            try {
                const t0 = performance.now();
                const res = await withTimeout(
                    fetch(`${API_URL}/time`, { cache: 'no-store' }),
                    3000
                );
                const json = (await res.json()) as { server_ms?: number };
                const rtt = performance.now() - t0;
                if (typeof json.server_ms === 'number') {
                    const offsetMs = json.server_ms + rtt / 2 - Date.now();
                    if (!best || rtt < best.rttMs) {
                        best = { offsetMs, rttMs: rtt };
                    }
                }
            } catch {
                // Ignore single probe failure
            }
            if (i < attempts - 1) {
                await new Promise((r) => setTimeout(r, 80));
            }
        }
        if (best) return best;

        try {
            const { data } = await withTimeout(sb.rpc('srv_now'), 3000);
            if (typeof data === 'string') {
                return { offsetMs: Date.parse(data) - Date.now(), rttMs: 250 };
            }
        } catch {
            // Ignore fallback error
        }
        return null;
    },

    async createRoom(
        name: string,
        mode: AuctionMode,
        retPlan: RetentionPlanKey
    ): Promise<{ code?: string; error?: string }> {
        const res = await callRpc('create_room2', { nm: name, md: mode });
        if (!res.ok || typeof res.data !== 'string') {
            return { error: res.error || 'Failed to create room' };
        }
        const code = res.data;
        if (mode === 'm2') {
            await postBackend(code, 'control', {
                act: 'settings',
                p: { ret_plan: retPlan },
            });
        }
        return { code };
    },

    async joinRoom(code: string, name: string) {
        const res = await callRpc('join_room', { c: code, nm: name });
        return { ok: res.ok, error: res.error };
    },

    async pickTeam(code: string, team: TeamCode) {
        const res = await callRpc('pick_team', { c: code, t: team });
        return { ok: res.ok, error: res.error };
    },

    async removeMember(code: string, targetUid: string) {
        const res = await callRpc('remove_member', { c: code, u: targetUid });
        return { ok: res.ok, error: res.error };
    },

    async transferTeam(code: string, team: TeamCode, targetUid: string) {
        const res = await callRpc('transfer_team', {
            c: code,
            t: team,
            u: targetUid,
        });
        return { ok: res.ok, error: res.error };
    },

    async retainPick(code: string, pid: number, choice: 'retain' | 'release') {
        const res = await callRpc('retain_pick', { c: code, i: pid, ch: choice });
        return { ok: res.ok, error: res.error };
    },

    async lockRetention(code: string) {
        const res = await callRpc('lock_retention', { c: code });
        return { ok: res.ok, error: res.error };
    },

    async commitLateRetention(
        code: string,
        team: TeamCode,
        pids: number[],
        plan: RetentionPlanKey
    ) {
        const v2 = await callRpc('late_retain_commit2', {
            c: code,
            t: team,
            pids,
            plan,
        });
        if (v2.ok) return { ok: true };
        const v1 = await callRpc('late_retain_commit', { c: code, t: team, pids });
        return { ok: v1.ok, error: v1.error };
    },

    async placeBid(code: string, cur: number, bid: number) {
        return postBackend(code, 'bid', { cur, bid });
    },

    async rtmAction(code: string, payload) {
        return postBackend(code, 'rtm', payload);
    },

    async hostControl(
        code: string,
        act: string,
        payload?: Record<string, unknown>
    ) {
        return postBackend(code, 'control', { act, p: payload });
    },

    async startRetention(code: string) {
        const res = await callRpc('start_retention', { c: code });
        return { ok: res.ok, error: res.error };
    },

    async startDirectFallback(code: string) {
        await callRpc('start_direct_auction', { c: code });
    },

    async finishRetentionRpc(code: string, plan: RetentionPlanKey) {
        const v2 = await callRpc('finish_retention2', { c: code, plan });
        if (!v2.ok) {
            await callRpc('finish_retention', { c: code });
        }
    },

    async setBidSecFallback(code: string, sec: number) {
        await callRpc('set_bid_sec', { c: code, sec });
    },

    async sendChat(code: string, message: string) {
        const res = await callRpc('send_chat', { c: code, m: message });
        return { ok: res.ok, error: res.error };
    },

    async proposeTrade({
        code,
        toTeam,
        givePids,
        giveCash,
        getPids,
        getCash,
    }) {
        const res = await callRpc('propose_trade_v3', {
            c: code,
            to_t: toTeam,
            gps: givePids,
            gc: giveCash,
            rps: getPids,
            rc: getCash,
        });
        return { ok: res.ok, error: res.error };
    },

    async respondTradeTeam(tradeId: number, approve: boolean) {
        const res = await callRpc('team_respond_trade_v3', {
            p_id: Number(tradeId),
            p_ok: approve,
        });
        return { ok: res.ok, error: res.error };
    },

    async finalizeTradeHost(tradeId: number, approve: boolean) {
        const res = await callRpc('host_finalize_trade_v3', {
            p_id: Number(tradeId),
            p_ok: approve,
        });
        return { ok: res.ok, error: res.error };
    },

    subscribeRoom(
        code: string,
        uid: string,
        callbacks: RoomSubscriptionCallbacks
    ): () => void {
        callbacks.onStatusChange('connecting');
        const channel = sb.channel(`r${code}`, {
            config: { presence: { key: String(uid || 'anon') } },
        });

        (Object.keys(TABLE_FILTER_KEY) as RoomTableKey[]).forEach((table) => {
            channel.on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table,
                    filter: `${TABLE_FILTER_KEY[table]}=eq.${code}`,
                },
                (payload: { new?: Record<string, unknown> }) => {
                    if (table === 'rooms' && payload.new) {
                        callbacks.onRoomChange(payload.new as unknown as Room);
                        return;
                    }
                    callbacks.onTableChange(table);
                }
            );
        });

        channel
            .on('presence', { event: 'sync' }, () => {
                callbacks.onPresenceSync(Object.keys(channel.presenceState()));
            })
            .subscribe((status: string) => {
                if (status === 'SUBSCRIBED') {
                    callbacks.onStatusChange('live');
                    void channel.track({ t: 1 });
                    callbacks.onSubscribed();
                } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    callbacks.onStatusChange('reconnecting');
                } else if (status === 'CLOSED') {
                    callbacks.onStatusChange('offline');
                }
            });

        return () => {
            void sb.removeChannel(channel);
        };
    },
};