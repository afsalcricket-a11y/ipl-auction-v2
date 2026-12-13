export const TEAMS = [
    'CSK',
    'MI',
    'RCB',
    'KKR',
    'DC',
    'SRH',
    'RR',
    'PBKS',
    'GT',
    'LSG',
] as const;

export type TeamCode = (typeof TEAMS)[number];

export const TEAM_COLORS: Record<TeamCode, string> = {
    CSK: '#c9a200',
    MI: '#1b6ed1',
    RCB: '#d4202a',
    KKR: '#5b2a86',
    DC: '#2f6bd1',
    SRH: '#f26b21',
    RR: '#e8479b',
    PBKS: '#d9232d',
    GT: '#1f3a5f',
    LSG: '#0891b2',
};

export const TEAM_CITIES: Record<TeamCode, string> = {
    CSK: 'Chennai',
    MI: 'Mumbai',
    RCB: 'Bengaluru',
    KKR: 'Kolkata',
    DC: 'Delhi',
    SRH: 'Hyderabad',
    RR: 'Rajasthan',
    PBKS: 'Punjab',
    GT: 'Gujarat',
    LSG: 'Lucknow',
};

export type RetentionPlanKey = '18_14_11_18_14_8' | '18_14_11';

export interface RetentionPlan {
    label: string;
    slabs: readonly number[];
}

export const RET_PLANS: Record<RetentionPlanKey, RetentionPlan> = {
    '18_14_11_18_14_8': {
        label: '₹18 / 14 / 11 & ₹18 / 14 / 8 (6 Max)',
        slabs: [18, 14, 11, 18, 14, 8],
    },
    '18_14_11': {
        label: '₹18 / 14 / 11 (3 Max)',
        slabs: [18, 14, 11],
    },
    
};

export type ThemeId = 'ipl' | 'jersey' | 'cyber' | 'light';

export const THEMES: ReadonlyArray<{ id: ThemeId; label: string }> = [
    { id: 'ipl', label: '🏟️ Royal Navy' },
    { id: 'jersey', label: '👕 My Team' },
    { id: 'cyber', label: '⚡ Cyber Dark' },
    { id: 'light', label: '☀️ Daylight' },
];

export const REACTS = {
    gavel: '🔨 SOLD! Gavel Slam',
    fire: '🔥 ON FIRE!',
    money: '💰 BIG MONEY!',
    rtm: '⚡ RTM ALERT!',
    steal: '💎 WHAT A STEAL!',
    six: '🏏 MASSIVE SIX!',
    shock: '🤯 SHOCKED!',
    unsold: '😭 UNSOLD!',
} as const;

export type ReactKey = keyof typeof REACTS;

export type AuctionMode = 'm1' | 'm2' | 'ai';
export type RoomStatus = 'lobby' | 'live' | 'paused' | 'ended';
export type RoomPhase = 'lobby' | 'retention' | 'auction';
export type NavTab = 'chat' | 'feed' | 'sq' | 'ppl' | 'tr' | 'set';
export type FeedFilter = 'all' | 'bid' | 'sold' | 'trade';
export type ModalTab = 'up' | 'sold' | 'un';
export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface Player {
    id: number;
    name: string;
    role: string;
    country: string;
    base: number;
    team26?: TeamCode | null;
    cur_team?: TeamCode | null;
    set_order?: number | null;
    set_name?: string | null;
    pool?: 'v2' | 'classic' | string | null;
}

export interface Room {
    code: string;
    admin: string;
    mode: AuctionMode;
    status: RoomStatus;
    phase: RoomPhase;
    bid_sec: number;
    max_bid: number;
    ret_plan?: RetentionPlanKey | null;
    late_join?: boolean;
    spectators?: boolean;
    ret_visible?: boolean;
    listed?: boolean;
    ai_enabled?: boolean;
    cur: number | null;
    bid: number;
    bidder: TeamCode | null;
    rtm_on: boolean;
    rtm_team: TeamCode | null;
    rtm_stage: 1 | 2 | number;
    rtm_orig_bid?: number | null;
    ends_at: string | null;
    left_ms: number | null;
    res_kind: 'sold' | 'unsold' | null;
    res_pid: number | null;
    res_team: TeamCode | null;
    res_price: number | null;
    res_setdone?: boolean;
    res_until: string | null;
    next_at: string | null;
}

export interface Member {
    room: string;
    uid: string;
    name: string;
    team: TeamCode | null;
    removed?: boolean;
}

export interface RoomTeam {
    room: string;
    team: TeamCode;
    purse: number;
    rtm: number | null;
}

export interface RoomPlayer {
    room: string;
    pid: number;
    status: 'pending' | 'sold' | 'unsold';
    team: TeamCode | null;
    price: number;
    sold_at?: string | null;
}

export type TradeStatus = 'pending' | 'awaiting_host' | 'accepted' | 'rejected';

export interface Trade {
    id: number;
    room: string;
    from_team: TeamCode;
    to_team: TeamCode;
    give_pid?: number | null;
    get_pid?: number | null;
    give_pids?: number[] | null;
    get_pids?: number[] | null;
    give_cash: number;
    get_cash: number;
    status: TradeStatus;
}

export interface ChatMessage {
    id: number;
    room: string;
    name: string;
    msg: string;
    ts?: string | null;
}

export interface RetentionRow {
    id?: number;
    room: string;
    team: TeamCode;
    pid: number;
    choice: 'retain' | 'release';
}

export interface RetLockRow {
    room: string;
    team: TeamCode;
}

export interface OpenRoom {
    code: string;
    mode: AuctionMode;
    status: RoomStatus;
    host: string;
    free: number;
}

export type RoomTableKey =
    | 'rooms'
    | 'members'
    | 'room_teams'
    | 'room_players'
    | 'trades'
    | 'chat'
    | 'retention'
    | 'ret_lock';

export interface RoomBundle {
    rooms: Room | null;
    members: Member[];
    room_teams: RoomTeam[];
    room_players: RoomPlayer[];
    trades: Trade[];
    chat: ChatMessage[];
    retention: RetentionRow[];
    ret_lock: RetLockRow[];
}

export interface ActivityEvent {
    id?: string;
    t: number;
    k: 'bid' | 'sold' | 'unsold' | 'trade' | 'info';
    message: string;
    team?: TeamCode | null;
    playerName?: string;
    price?: number;
    isAi?: boolean;
}

export type ToastKind = 'info' | 'bid' | 'rtm' | 'success' | 'error';

export interface ToastItem {
    id: string;
    message: string;
    kind: ToastKind;
}

export interface DialogConfig {
    mode: 'info' | 'confirm' | 'prompt';
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    placeholder?: string;
    defaultValue?: string;
    inputType?: 'text' | 'number';
    danger?: boolean;
    onConfirm?: (value?: string) => void | Promise<void>;
    onCancel?: () => void;
}

export interface OptimisticBid {
    cur: number;
    team: TeamCode;
    bid: number;
    prevRoom: Room;
}

export interface TeamCounts {
    n: number;
    os: number;
    bat: number;
    wk: number;
    ar: number;
    bowl: number;
    pace: number;
    spin: number;
}

export interface TeamRating {
    score: number;
    grade: string;
    purse: number;
}

export interface SimStanding {
    t: TeamCode;
    n: number;
    power: number;
    p: number;
    w: number;
    l: number;
    pts: number;
    nrr: number;
}

export interface SeasonSimResult {
    table: SimStanding[];
    playoffs: Array<{
        stage: string;
        teamA: TeamCode;
        teamB: TeamCode;
        winner: TeamCode;
        isFinal?: boolean;
    }>;
    champ: TeamCode;
}

export interface TradeDraft {
    to?: TeamCode;
    gp: number[];
    rp: number[];
    gc: string;
    rc: string;
}

export function nextBidIncrement(bid: number): number {
    if (bid < 1) return 0.05;
    if (bid < 2) return 0.1;
    if (bid < 5) return 0.2;
    return 0.25;
}

export function formatCr(amount: number): string {
    return `₹${Number(amount).toFixed(2)} Cr`;
}

export function isTeamCode(val: string | null | undefined): val is TeamCode {
    return typeof val === 'string' && (TEAMS as readonly string[]).includes(val);
}