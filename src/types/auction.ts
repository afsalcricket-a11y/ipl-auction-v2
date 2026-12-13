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

export type RoomMode = 'm1' | 'm2' | 'ai';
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

export interface Room {
    id?: string;
    code: string;
    name: string;
    admin: string;
    mode: RoomMode;
    ai_enabled?: boolean;
    late_join?: boolean;
    bid_sec: number;
    status: RoomStatus;
    phase: RoomPhase;
    cur_player: string | null;
    cur_bid: number;
    cur_team: TeamCode | null;
    bid_end: string | null;
    rtm_player?: string | null;
    rtm_team?: TeamCode | null;
    rtm_bid?: number;
    rtm_end?: string | null;
    max_cap?: number | null;
    set_idx?: number;
    sold_cnt?: number;
    unsold_cnt?: number;
    created_at?: string;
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
}

export interface RoomTeam {
    id?: string;
    room_code: string;
    team: TeamCode;
    purse: number;
    rtm_left: number;
    ret_done?: boolean;
}

export interface RoomPlayer {
    id?: string;
    room_code: string;
    player_id: string;
    team: TeamCode | null;
    sold_price: number;
    status: 'upcoming' | 'live' | 'sold' | 'unsold' | 'retained';
    is_retained?: boolean;
    is_rtm?: boolean;
    set_no?: number;
    order_no?: number;
}

export interface Player {
    id: string;
    name: string;
    role: 'BAT' | 'BOWL' | 'AR' | 'WK' | string;
    country: string;
    is_overseas?: boolean;
    base_price: number;
    set_no?: number;
    set_name?: string;
    prev_team?: TeamCode | null;
    rating?: number;
    order_no?: number;
}

export interface ChatMsg {
    id: string;
    room_code: string;
    uid: string;
    name: string;
    team?: TeamCode | null;
    text: string;
    is_system?: boolean;
    created_at: string;
}

export interface Trade {
    id: string;
    room_code: string;
    from_team: TeamCode;
    to_team: TeamCode;
    offer_players: string[];
    ask_players: string[];
    cash_diff: number;
    status: 'pending' | 'awaiting_host' | 'accepted' | 'rejected' | 'cancelled';
    created_at?: string;
}

export interface DialogConfig {
    mode: 'confirm' | 'alert';
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm?: () => void | Promise<void>;
}

export function formatCr(val: number): string {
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