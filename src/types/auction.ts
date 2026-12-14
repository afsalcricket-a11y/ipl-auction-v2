export type TeamCode =
    | 'CSK'
    | 'MI'
    | 'RCB'
    | 'KKR'
    | 'SRH'
    | 'RR'
    | 'DC'
    | 'PBKS'
    | 'GT'
    | 'LSG';

export const TEAMS: TeamCode[] = [
    'CSK',
    'MI',
    'RCB',
    'KKR',
    'SRH',
    'RR',
    'DC',
    'PBKS',
    'GT',
    'LSG',
];

export const TEAM_COLORS: Record<TeamCode, string> = {
    CSK: '#f59e0b',
    MI: '#2563eb',
    RCB: '#dc2626',
    KKR: '#7c3aed',
    SRH: '#ea580c',
    RR: '#db2777',
    DC: '#0284c7',
    PBKS: '#e11d48',
    GT: '#0f766e',
    LSG: '#0891b2',
};

export const TEAM_NAMES: Record<TeamCode, string> = {
    CSK: 'Chennai Super Kings',
    MI: 'Mumbai Indians',
    RCB: 'Royal Challengers Bengaluru',
    KKR: 'Kolkata Knight Riders',
    SRH: 'Sunrisers Hyderabad',
    RR: 'Rajasthan Royals',
    DC: 'Delhi Capitals',
    PBKS: 'Punjab Kings',
    GT: 'Gujarat Titans',
    LSG: 'Lucknow Super Giants',
};
export const TEAM_CITIES: Record<TeamCode, string> = {
    CSK: 'Chennai',
    MI: 'Mumbai',
    RCB: 'Bengaluru',
    KKR: 'Kolkata',
    SRH: 'Hyderabad',
    RR: 'Jaipur',
    DC: 'Delhi',
    PBKS: 'Mohali',
    GT: 'Ahmedabad',
    LSG: 'Lucknow',
};

export type RoomMode = 'm1' | 'm2' | 'ai';
export type AuctionMode = RoomMode;
export type RoomStatus = 'lobby' | 'live' | 'paused' | 'ended';
export type RoomPhase = 'retention' | 'auction' | 'rtm';

export type NavTab =
    | 'live'
    | 'auction'
    | 'squads'
    | 'trades'
    | 'chat'
    | 'people'
    | 'settings'
    | (string & {});

export type FeedFilter = 'all' | 'sold' | 'unsold' | 'retained' | 'rtm' | (string & {});
export type ModalTab = 'overview' | 'stats' | 'bid' | 'watchlist' | (string & {});
export type ReactKey = string;

export type ToastKind = 'info' | 'bid' | 'rtm' | 'success' | 'error' | 'warn';

export interface ToastItem {
    id: string;
    kind: ToastKind;
    text: string;
    message?: string;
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

export type ConnectionStatus =
    | 'connected'
    | 'connecting'
    | 'disconnected'
    | 'live'
    | 'reconnecting'
    | 'offline'
    | (string & {});

export type RetentionPlanKey = '18_14_11' | '16_12_8_6' | '15_11_7' | (string & {});

export interface RetentionPlan {
    key: RetentionPlanKey;
    label: string;
    maxRet: number;
    maxRtm?: number;
    slabs: number[];
    costs?: number[];
    uncappedCost: number;
}

export const RET_PLANS: Record<string, RetentionPlan> = {
    '18_14_11': {
        key: '18_14_11',
        label: 'IPL 2025 Mega (18 / 14 / 11 / 18 / 14 Cr)',
        maxRet: 6,
        maxRtm: 6,
        slabs: [18, 14, 11, 18, 14],
        costs: [18, 14, 11, 18, 14],
        uncappedCost: 4,
    },
    '16_12_8_6': {
        key: '16_12_8_6',
        label: 'Classic 4-Retention (16 / 12 / 8 / 6 Cr)',
        maxRet: 4,
        maxRtm: 4,
        slabs: [16, 12, 8, 6],
        costs: [16, 12, 8, 6],
        uncappedCost: 4,
    },
    '15_11_7': {
        key: '15_11_7',
        label: 'Budget 3-Retention (15 / 11 / 7 Cr)',
        maxRet: 3,
        maxRtm: 3,
        slabs: [15, 11, 7],
        costs: [15, 11, 7],
        uncappedCost: 4,
    },
};
export const REACTS: Record<string, string> = {
    fire: '🔥 Fire',
    steal: '💎 Steal',
    overpay: '💸 Overpay',
    wow: '🤯 Wow',
    gg: '👏 GG',
    rtm: '⚡ RTM',
    laugh: '😂 LOL',
    salute: '🫡 Salute',
};

export interface RetentionRow {
    id?: string | number;
    room?: string;
    room_code?: string;
    team: TeamCode;
    pid: number | string;
    cost?: number;
    price?: number;
    [key: string]: any;
}

export interface RetLockRow {
    id?: string | number;
    room?: string;
    room_code?: string;
    team: TeamCode;
    locked?: boolean;
    [key: string]: any;
}

export interface OpenRoom {
    code: string;
    name: string;
    mode: AuctionMode;
    status: RoomStatus;
    members_count?: number;
    teams_taken?: number;
    [key: string]: any;
}

export interface Room {
    id?: string;
    code: string;
    name: string;
    admin: string;
    mode: RoomMode;
    ret_plan?: RetentionPlanKey;
    ai_enabled?: boolean;
    late_join?: boolean;
    bid_sec: number;
    status: RoomStatus;
    phase: RoomPhase;
    cur?: any;
    cur_player: any;
    bid?: number;
    cur_bid: number;
    bidder?: TeamCode | null;
    cur_team: TeamCode | null;
    ends_at?: string | number | null;
    bid_end: string | null;
    rtm_on?: boolean;
    rtm_stage?: string | null;
    rtm_player?: any;
    rtm_team?: TeamCode | null;
    rtm_bid?: number;
    rtm_end?: string | null;
    max_cap?: number | null;
    max_bid?: number | null;
    set_idx?: number;
    sold_cnt?: number;
    unsold_cnt?: number;
    created_at?: string;
    [key: string]: any;
}

export interface Member {
    id: string;
    room_code: string;
    uid: string;
    name: string;
    team: TeamCode | null;
    removed?: boolean;
    is_admin?: boolean;
    joined_at?: string;
    [key: string]: any;
}

export interface RoomTeam {
    id?: string;
    room_code: string;
    team: TeamCode;
    purse: number;
    rtm?: number;
    rtm_left: number;
    ret_done?: boolean;
    [key: string]: any;
}

export interface RoomPlayer {
    id?: string;
    room_code: string;
    pid?: any;
    player_id: any;
    team: TeamCode | null;
    sold_price: number;
    price?: number;
    status: 'upcoming' | 'live' | 'sold' | 'unsold' | 'retained' | (string & {});
    is_retained?: boolean;
    is_rtm?: boolean;
    set_no?: number;
    order_no?: number;
    [key: string]: any;
}

export interface Player {
    id: any;
    name: string;
    role: 'BAT' | 'BOWL' | 'AR' | 'WK' | (string & {});
    country: string;
    is_overseas?: boolean;
    uncapped?: boolean;
    base_price?: number;
    base?: number;
    set_no?: number;
    set_order?: number;
    set_name?: string;
    prev_team?: TeamCode | null;
    rating?: number;
    order_no?: number;
    bowl_type?: string;
    [key: string]: any;
}

export interface ChatMsg {
    id: string;
    room_code: string;
    uid: string;
    name: string;
    team?: TeamCode | null;
    text: string;
    msg?: string;
    ts?: number | string;
    kind?: string;
    is_system?: boolean;
    created_at: string;
    [key: string]: any;
}

export type ChatMessage = ChatMsg;

export interface Trade {
    id: string;
    room_code: string;
    from_team: TeamCode;
    to_team: TeamCode;
    offer_players: any[];
    ask_players: any[];
    cash_diff: number;
    give_cash?: number;
    get_cash?: number;
    status: 'pending' | 'awaiting_host' | 'accepted' | 'rejected' | 'cancelled' | (string & {});
    created_at?: string;
    [key: string]: any;
}

export interface TradeDraftState {
    to: TeamCode | '';
    toTeam?: TeamCode | '';
    to_team?: TeamCode | '';
    gp: any[];
    rp: any[];
    gc: number;
    rc: number;
    give?: any[];
    get?: any[];
    givePids?: any[];
    getPids?: any[];
    giveCash?: number;
    getCash?: number;
    [key: string]: any;
}

export interface TeamCounts {
    total: number;
    n: number;
    overseas: number;
    os: number;
    indian: number;
    bat: number;
    bowl: number;
    ar: number;
    wk: number;
    pace: number;
    spin: number;
    [key: string]: any;
}

export interface TeamRating {
    overall: number;
    score: number;
    grade: string;
    bat: number;
    batting: number;
    bowl: number;
    bowling?: number;
    ar: number;
    wk: number;
    balance: number;
    depth?: number;
    [key: string]: any;
}

export interface OfflineSold {
    pid: any;
    team: TeamCode;
    price: number;
    [key: string]: any;
}

export type PracticeSold = OfflineSold;

export interface RoomBundle {
    room?: Room | null;
    rooms?: Room[];
    members?: Member[];
    room_members?: Member[];
    roomTeams?: RoomTeam[];
    room_teams?: RoomTeam[];
    teams?: RoomTeam[];
    roomPlayers?: RoomPlayer[];
    room_players?: RoomPlayer[];
    players?: Player[];
    chat?: ChatMsg[];
    room_chat?: ChatMsg[];
    trades?: Trade[];
    room_trades?: Trade[];
    events?: any[];
    room_events?: any[];
    retention?: RetentionRow[];
    ret_lock?: RetLockRow[];
    [key: string]: any;
}

export interface DialogConfig {
    mode: 'confirm' | 'alert' | 'prompt' | 'info';
    title: string;
    message: string;
    defaultValue?: string;
    inputType?: string;
    placeholder?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm?: (val?: string) => void | Promise<void>;
    onCancel?: () => void;
}

export function formatCr(val: number | undefined | null): string {
    const num = Number(val ?? 0);
    if (num >= 1) {
        return `₹${num.toFixed(num % 1 === 0 ? 0 : 2)} Cr`;
    }
    return `₹${Math.round(num * 100)} L`;
}

export function nextBidIncrement(currentBid: number): number {
    if (currentBid < 1) return 0.05;
    if (currentBid < 2) return 0.1;
    if (currentBid < 5) return 0.2;
    return 0.25;
}