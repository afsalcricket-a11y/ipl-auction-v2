import { useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertTriangle,
    ArrowLeftRight,
    Bot,
    Check,
    CheckCircle2,
    Clock,
    Filter,
    MessageSquare,
    Search,
    Send,
    XCircle,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { haptics } from '../lib/haptics';
import {
    getSquad,
    getTeamCounts,
    useAuctionStore,
} from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_COLORS,
    TEAMS,
    type FeedFilter,
    type Player,
    type TeamCode,
    type Trade,
} from '../types/auction';
import { PlayerPhoto, TeamShield } from './PlayerPhoto';

const QUICK_CHATS = [
    '🔥 Huge steal!',
    '😂 Overpaid!',
    '💰 Purse bleeding',
    '🃏 Use RTM!',
    '🤝 Open for trade?',
    '⏸️ Wait 1 min',
];

const REACT_LABELS: Record<string, string> = {
    fire: '🔥 FIRE',
    clap: '👏 CLAP',
    laugh: '😂 LOL',
    shock: '😱 WHOA',
    money: '💰 BIG MONEY',
    gavel: '🔨 SOLD!',
};

function formatTime(ts?: string | number | null): string {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function parseTradeDetails(t: Trade & Record<string, any>): {
    offerIds: string[];
    askIds: string[];
    giveCash: number;
    getCash: number;
} {
    const rawOffer = t.offer_players ?? t.give_pids ?? t.gp ?? [];
    const rawAsk = t.ask_players ?? t.get_pids ?? t.rp ?? [];
    const offerIds = Array.isArray(rawOffer) ? rawOffer.map(String) : [];
    const askIds = Array.isArray(rawAsk) ? rawAsk.map(String) : [];

    let giveCash = Number(t.give_cash ?? t.gc ?? 0);
    let getCash = Number(t.get_cash ?? t.rc ?? 0);
    const diff = Number(t.cash_diff ?? 0);
    if (giveCash === 0 && getCash === 0 && diff !== 0) {
        if (diff > 0) giveCash = diff;
        else getCash = Math.abs(diff);
    }

    return {
        offerIds,
        askIds,
        giveCash: Number(giveCash.toFixed(2)),
        getCash: Number(getCash.toFixed(2)),
    };
}

// ==================== 1. CLEAR FRIEND CHAT BOX ====================
export function ChatPanel() {
    const uid = useAuctionStore((s) => s.uid);
    const chat = useAuctionStore((s) => s.chat);
    const members = useAuctionStore((s) => s.members);
    const sendChat = useAuctionStore((s) => s.sendChat);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);

    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [viewMode, setViewMode] = useState<'friends' | 'all'>('friends');
    const bottomRef = useRef<HTMLDivElement>(null);

    const activeCount = members.filter((m) => !m.removed).length;
    const myTeam = getMyTeam();

    const filteredMessages = useMemo(() => {
        return chat.filter((m: any) => {
            const txt = String(m.text ?? m.msg ?? '').trim();
            if (!txt) return false;
            // Always hide raw internal [PASS #...] tokens from chat
            if (txt.startsWith('[PASS #')) return false;

            const isSys =
                Boolean(m.is_system) ||
                m.uid === 'system' ||
                m.name === 'System' ||
                m.name === 'Auctioneer' ||
                m.name === 'RTM Desk' ||
                m.name === 'AI RTM' ||
                m.name === 'AI Retention Desk';

            if (viewMode === 'friends') {
                return !isSys || m.name === '🔄 TRADE ALERT';
            }
            return true;
        });
    }, [chat, viewMode]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, [filteredMessages.length, viewMode]);

    const handleSend = async (explicitText?: string) => {
        const text = (explicitText ?? draft).trim();
        if (!text || sending) return;
        setSending(true);
        try {
            audio.click();
            haptics.tap();
            if (!explicitText) setDraft('');
            await sendChat(text);
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="ipl-panel-accent flex h-full min-h-[70dvh] flex-col overflow-hidden">
            {/* HEADER + VIEW FILTER */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 bg-[#07193c] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#00b8ff]" />
                    <div>
                        <div className="font-mono text-xs font-black tracking-wider text-white uppercase">
                            WAR-ROOM FRIEND CHAT
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                            {activeCount} manager{activeCount === 1 ? '' : 's'} in room
                            {myTeam ? ` · Speaking as ${myTeam}` : ' · Spectator'}
                        </div>
                    </div>
                </div>

                <div className="flex rounded-sm border border-[#3898ff]/35 bg-[#040d21] p-0.5 font-mono text-[10px] font-black">
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setViewMode('friends');
                        }}
                        className={`rounded-sm px-2.5 py-1 uppercase transition ${viewMode === 'friends'
                                ? 'bg-[#00b8ff] text-[#041024]'
                                : 'text-slate-300 hover:text-white'
                            }`}
                    >
                        Friends Only
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setViewMode('all');
                        }}
                        className={`rounded-sm px-2.5 py-1 uppercase transition ${viewMode === 'all'
                                ? 'bg-[#f5c542] text-[#041024]'
                                : 'text-slate-300 hover:text-white'
                            }`}
                    >
                        All Logs
                    </button>
                </div>
            </div>

            {/* FULL-HEIGHT MESSAGE STREAM */}
            <div className="min-h-[48dvh] flex-1 space-y-2.5 overflow-y-auto bg-[#040d21]/70 p-3">
                {filteredMessages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                        <MessageSquare className="mb-2 h-7 w-7 text-slate-500" />
                        <div className="font-mono text-xs font-bold text-slate-300">
                            {viewMode === 'friends'
                                ? 'No friend messages yet — say hi or tap a quick message below!'
                                : 'No room activity logged yet.'}
                        </div>
                    </div>
                ) : (
                    filteredMessages.map((m: any, idx: number) => {
                        const rawTxt = String(m.text ?? m.msg ?? '').trim();
                        const isMine = Boolean(m.uid && m.uid === uid);
                        const isTradeAlert = m.name === '🔄 TRADE ALERT';
                        const isSystem =
                            Boolean(m.is_system) ||
                            m.uid === 'system' ||
                            m.name === 'System' ||
                            m.name === 'Auctioneer' ||
                            m.name === 'RTM Desk' ||
                            m.name === 'AI RTM' ||
                            m.name === 'AI Retention Desk';

                        const displayTxt = rawTxt.startsWith('REACT:')
                            ? REACT_LABELS[rawTxt.slice(6).toLowerCase()] ?? rawTxt.slice(6)
                            : rawTxt;
                        const timeLabel = formatTime(m.ts ?? m.created_at);
                        const msgTeam =
                            m.team && TEAMS.includes(m.team as TeamCode)
                                ? (m.team as TeamCode)
                                : null;

                        if (isTradeAlert) {
                            return (
                                <div
                                    key={m.id ?? `${idx}_${rawTxt.slice(0, 12)}`}
                                    className="rounded-sm border border-[#f5c542]/55 bg-[#2a2108]/85 px-3 py-2 text-center"
                                >
                                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-wider text-[#f5c542] uppercase">
                                        <ArrowLeftRight className="h-3 w-3" />
                                        TRADE BROADCAST {timeLabel ? `· ${timeLabel}` : ''}
                                    </div>
                                    <div className="mt-0.5 text-xs font-bold text-white">
                                        {displayTxt}
                                    </div>
                                </div>
                            );
                        }

                        if (isSystem) {
                            return (
                                <div
                                    key={m.id ?? `${idx}_${rawTxt.slice(0, 12)}`}
                                    className="mx-auto max-w-[92%] rounded-sm border border-[#3898ff]/20 bg-[#07193c]/70 px-3 py-1.5 text-center font-mono text-[10px] text-slate-300"
                                >
                                    <span className="font-black text-[#00b8ff] uppercase">
                                        {m.name || 'SYSTEM'}:{' '}
                                    </span>
                                    <span>{displayTxt}</span>
                                </div>
                            );
                        }

                        return (
                            <div
                                key={m.id ?? `${idx}_${rawTxt.slice(0, 12)}`}
                                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                                <div className="mb-1 flex items-center gap-1.5 px-1 font-mono text-[10px]">
                                    {!isMine && msgTeam && <TeamShield team={msgTeam} size="xs" />}
                                    <span className="font-black text-slate-200">
                                        {isMine ? 'You' : m.name || 'Manager'}
                                    </span>
                                    {msgTeam && (
                                        <span
                                            className="rounded-sm px-1.5 py-0.5 text-[9px] font-black text-white"
                                            style={{ backgroundColor: TEAM_COLORS[msgTeam] }}
                                        >
                                            {msgTeam}
                                        </span>
                                    )}
                                    {timeLabel && (
                                        <span className="text-[9px] text-slate-500">
                                            {timeLabel}
                                        </span>
                                    )}
                                </div>

                                <div
                                    className={`max-w-[85%] rounded-lg px-3.5 py-2 text-xs leading-relaxed font-medium break-words shadow-sm ${isMine
                                            ? 'rounded-tr-xs border border-[#f5c542]/45 bg-[#2a230d] text-[#fff6d6]'
                                            : 'rounded-tl-xs border border-[#3898ff]/35 bg-[#0a1f47] text-slate-100'
                                        }`}
                                >
                                    {rawTxt.startsWith('GIF:') ? (
                                        <img
                                            src={rawTxt.slice(4)}
                                            alt="GIF"
                                            className="max-h-36 rounded-sm object-contain"
                                        />
                                    ) : (
                                        displayTxt
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
                <div ref={bottomRef} />
            </div>

            {/* QUICK-CHAT BAR */}
            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[#3898ff]/20 bg-[#051230] px-3 py-1.5">
                {QUICK_CHATS.map((preset) => (
                    <button
                        key={preset}
                        type="button"
                        disabled={sending}
                        onClick={() => void handleSend(preset)}
                        className="shrink-0 rounded-full border border-[#3898ff]/30 bg-[#071c45] px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-[#f5c542] hover:text-[#ffe07d] active:scale-95 disabled:opacity-40"
                    >
                        {preset}
                    </button>
                ))}
            </div>

            {/* MESSAGE INPUT */}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                }}
                className="flex shrink-0 items-center gap-2 border-t border-[#3898ff]/30 bg-[#07193c] p-2.5"
            >
                <input
                    type="text"
                    maxLength={240}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Message your friends in the war room..."
                    className="flex-1 rounded-sm border border-[#3898ff]/35 bg-[#040d21] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#00b8ff]"
                />
                <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    className="paddle-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-40"
                >
                    <Send className="h-3.5 w-3.5" />
                    SEND
                </button>
            </form>
        </div>
    );
}

// ==================== 2. LIVE AUCTION FEED ====================
export function FeedPanel() {
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const trades = useAuctionStore((s) => s.trades);
    const feedFilter = useAuctionStore((s) => s.feedFilter);
    const setFeedFilter = useAuctionStore((s) => s.setFeedFilter);

    const items = useMemo(() => {
        const list: Array<{
            id: string;
            kind: 'sold' | 'retained' | 'unsold' | 'trade';
            title: string;
            subtitle: string;
            team?: TeamCode | null;
            price?: number;
            badge?: string;
            ts: number;
        }> = [];

        roomPlayers.forEach((rp: any, idx: number) => {
            const pidStr = String(rp.pid ?? rp.player_id ?? '');
            const pl = playersMap[pidStr];
            const name = pl?.name || `Player #${pidStr}`;
            const ts = rp.sold_at ? Date.parse(rp.sold_at) : idx;

            if (rp.is_retained || rp.status === 'retained') {
                list.push({
                    id: `ret_${pidStr}_${idx}`,
                    kind: 'retained',
                    title: name,
                    subtitle: `Retained by ${rp.team}`,
                    team: rp.team,
                    price: Number(rp.price ?? rp.sold_price ?? 0),
                    badge: 'RETAINED',
                    ts,
                });
            } else if (rp.status === 'sold' && rp.team) {
                list.push({
                    id: `sold_${pidStr}_${idx}`,
                    kind: 'sold',
                    title: name,
                    subtitle: `${pl?.role || 'Player'} · Signed by ${rp.team}`,
                    team: rp.team,
                    price: Number(rp.price ?? rp.sold_price ?? 0),
                    badge: rp.is_rtm ? 'RTM SOLD' : 'SOLD',
                    ts,
                });
            } else if (rp.status === 'unsold') {
                list.push({
                    id: `unsold_${pidStr}_${idx}`,
                    kind: 'unsold',
                    title: name,
                    subtitle: `${pl?.role || 'Player'} · Passed unsold`,
                    badge: 'UNSOLD',
                    ts,
                });
            }
        });

        trades
            .filter((t) => t.status === 'accepted')
            .forEach((t: any, idx: number) => {
                const det = parseTradeDetails(t);
                const giveNames = det.offerIds
                    .map((id) => playersMap[id]?.name || `#${id}`)
                    .join(', ');
                const getNames = det.askIds
                    .map((id) => playersMap[id]?.name || `#${id}`)
                    .join(', ');
                list.push({
                    id: `tr_${t.id ?? idx}`,
                    kind: 'trade',
                    title: `${t.from_team} ⇄ ${t.to_team} Trade`,
                    subtitle: `${giveNames || 'Cash'} ⇄ ${getNames || 'Cash'}`,
                    team: t.from_team as TeamCode,
                    badge: 'TRADE',
                    ts: t.created_at ? Date.parse(t.created_at) : Date.now() + idx,
                });
            });

        return list.sort((a, b) => b.ts - a.ts);
    }, [roomPlayers, playersMap, trades]);

    const visible = useMemo(() => {
        if (feedFilter === 'all') return items;
        return items.filter((item) => item.kind === feedFilter);
    }, [items, feedFilter]);

    const filters: Array<{ key: FeedFilter; label: string }> = [
        { key: 'all', label: `ALL (${items.length})` },
        { key: 'sold', label: 'SOLD' },
        { key: 'retained', label: 'RETAINED' },
        { key: 'unsold', label: 'UNSOLD' },
        { key: 'trade' as FeedFilter, label: 'TRADES' },
    ];

    return (
        <div className="ipl-panel-accent overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 bg-[#07193c] px-3.5 py-2.5">
                <div className="flex items-center gap-2 font-mono text-xs font-black tracking-wider text-white uppercase">
                    <Filter className="h-4 w-4 text-[#f5c542]" />
                    LIVE AUCTION LOG
                </div>
                <div className="flex flex-wrap gap-1 font-mono text-[10px] font-black">
                    {filters.map((f) => (
                        <button
                            key={f.key}
                            type="button"
                            onClick={() => {
                                audio.click();
                                setFeedFilter(f.key);
                            }}
                            className={`rounded-sm border px-2 py-1 uppercase transition ${feedFilter === f.key
                                    ? 'border-[#00b8ff] bg-[#00b8ff]/20 text-[#00b8ff]'
                                    : 'border-white/10 bg-[#040d21] text-slate-400 hover:text-white'
                                }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="divide-y divide-[#3898ff]/15 p-2.5">
                {visible.length === 0 ? (
                    <div className="py-10 text-center font-mono text-xs text-slate-400">
                        No auction events match this filter yet.
                    </div>
                ) : (
                    visible.slice(0, 120).map((it) => (
                        <div
                            key={it.id}
                            className="flex items-center justify-between gap-2.5 px-1.5 py-2"
                        >
                            <div className="flex min-w-0 items-center gap-2.5">
                                {it.team ? (
                                    <TeamShield team={it.team} size="xs" />
                                ) : (
                                    <span className="flex h-6 w-6 items-center justify-center rounded-sm bg-rose-950/60 text-rose-400">
                                        <XCircle className="h-3.5 w-3.5" />
                                    </span>
                                )}
                                <div className="min-w-0">
                                    <div className="truncate text-xs font-extrabold text-white">
                                        {it.title}
                                    </div>
                                    <div className="truncate font-mono text-[10px] text-slate-400">
                                        {it.subtitle}
                                    </div>
                                </div>
                            </div>

                            <div className="shrink-0 text-right font-mono">
                                {typeof it.price === 'number' && it.price > 0 && (
                                    <div className="tabular-nums text-xs font-black text-[#f5c542]">
                                        {formatCr(it.price)}
                                    </div>
                                )}
                                <span
                                    className={`inline-block rounded-sm px-1.5 py-0.5 text-[9px] font-black uppercase ${it.kind === 'sold'
                                            ? 'bg-emerald-500/20 text-emerald-300'
                                            : it.kind === 'retained'
                                                ? 'bg-sky-500/20 text-sky-300'
                                                : it.kind === 'trade'
                                                    ? 'bg-amber-500/20 text-amber-300'
                                                    : 'bg-rose-500/20 text-rose-300'
                                        }`}
                                >
                                    {it.badge}
                                </span>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

// ==================== 3. USER-FRIENDLY MULTI-PLAYER & CASH TRADE HUB ====================
export function TradesPanel() {
    const room = useAuctionStore((s) => s.room);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const retention = useAuctionStore((s) => s.retention);
    const trades = useAuctionStore((s) => s.trades);
    const tradeDraft = useAuctionStore((s) => s.tradeDraft);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const getTeamPurse = useAuctionStore((s) => s.getTeamPurse);
    const getAiTeams = useAuctionStore((s) => s.getAiTeams);
    const isHost = useAuctionStore((s) => s.isHost);
    const isTeamAi = useAuctionStore((s) => s.isTeamAi);
    const setTradeDraft = useAuctionStore((s) => s.setTradeDraft);
    const toggleTradePlayer = useAuctionStore((s) => s.toggleTradePlayer);
    const proposeTrade = useAuctionStore((s) => s.proposeTrade);
    const respondTrade = useAuctionStore((s) => s.respondTrade);
    const respondTradeTeam = useAuctionStore((s) => s.respondTradeTeam);
    const finalizeTradeHost = useAuctionStore((s) => s.finalizeTradeHost);
    const triggerAiAutoTrade = useAuctionStore((s) => s.triggerAiAutoTrade);

    const [subTab, setSubTab] = useState<'create' | 'inbox'>('create');
    const [mySearch, setMySearch] = useState('');
    const [partnerSearch, setPartnerSearch] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [scanningAi, setScanningAi] = useState(false);
    const [actionId, setActionId] = useState<string | null>(null);

    const myTeam = getMyTeam();
    const hostFlag = isHost();
    const hasAiTeams = getAiTeams().length > 0;
    const partnerTeam = (tradeDraft.toTeam || tradeDraft.to || '') as TeamCode | '';

    const mySquad = useMemo(
        () => (myTeam ? getSquad(roomPlayers, myTeam, playersMap, retention) : []),
        [roomPlayers, myTeam, playersMap, retention]
    );

    const partnerSquad = useMemo(
        () => (partnerTeam ? getSquad(roomPlayers, partnerTeam, playersMap, retention) : []),
        [roomPlayers, partnerTeam, playersMap, retention]
    );

    const giveIds = useMemo(() => tradeDraft.gp.map(String), [tradeDraft.gp]);
    const getIds = useMemo(() => tradeDraft.rp.map(String), [tradeDraft.rp]);
    const giveCash = Math.max(0, Number(tradeDraft.gc || 0));
    const getCash = Math.max(0, Number(tradeDraft.rc || 0));

    // Live Trade Rules Validation (Purse, 25-Player Cap, 8-Overseas Cap)
    const validation = useMemo(() => {
        if (!myTeam || !partnerTeam) {
            return {
                valid: false,
                errors: [] as string[],
                myNewPurse: 0,
                partnerNewPurse: 0,
                myNewTotal: 0,
                partnerNewTotal: 0,
                myNewOs: 0,
                partnerNewOs: 0,
            };
        }

        const myPurse = getTeamPurse(myTeam);
        const partnerPurse = getTeamPurse(partnerTeam);
        const myCounts = getTeamCounts(roomPlayers, playersMap, myTeam, retention);
        const partnerCounts = getTeamCounts(roomPlayers, playersMap, partnerTeam, retention);

        const isOsId = (id: string) => {
            const p = playersMap[id];
            return Boolean(p?.is_overseas || (p?.country && p.country.toLowerCase() !== 'india'));
        };

        const giveOs = giveIds.filter(isOsId).length;
        const getOs = getIds.filter(isOsId).length;

        const myNewPurse = Number((myPurse - giveCash + getCash).toFixed(2));
        const partnerNewPurse = Number((partnerPurse - getCash + giveCash).toFixed(2));
        const myNewTotal = myCounts.total - giveIds.length + getIds.length;
        const partnerNewTotal = partnerCounts.total - getIds.length + giveIds.length;
        const myNewOs = myCounts.os - giveOs + getOs;
        const partnerNewOs = partnerCounts.os - getOs + giveOs;

        const errors: string[] = [];
        if (giveIds.length === 0 && getIds.length === 0 && giveCash === 0 && getCash === 0) {
            errors.push('Select at least one player or cash amount to trade.');
        }
        if (myNewPurse < 0) errors.push(`${myTeam} does not have enough purse (needs ${formatCr(giveCash)}).`);
        if (partnerNewPurse < 0) errors.push(`${partnerTeam} does not have enough purse (needs ${formatCr(getCash)}).`);
        if (myNewTotal > 25) errors.push(`${myTeam} would exceed the 25-player squad limit (${myNewTotal}/25).`);
        if (partnerNewTotal > 25) errors.push(`${partnerTeam} would exceed the 25-player squad limit (${partnerNewTotal}/25).`);
        if (myNewOs > 8) errors.push(`${myTeam} would exceed the 8 overseas limit (${myNewOs}/8).`);
        if (partnerNewOs > 8) errors.push(`${partnerTeam} would exceed the 8 overseas limit (${partnerNewOs}/8).`);

        return {
            valid: errors.length === 0,
            errors,
            myNewPurse,
            partnerNewPurse,
            myNewTotal,
            partnerNewTotal,
            myNewOs,
            partnerNewOs,
        };
    }, [
        myTeam,
        partnerTeam,
        giveIds,
        getIds,
        giveCash,
        getCash,
        getTeamPurse,
        roomPlayers,
        playersMap,
        retention,
    ]);

    const actionableCount = useMemo(() => {
        return trades.filter(
            (t) =>
                (t.status === 'pending' && t.to_team === myTeam) ||
                (hostFlag && t.status === 'awaiting_host')
        ).length;
    }, [trades, myTeam, hostFlag]);

    const filteredMySquad = useMemo(() => {
        const q = mySearch.trim().toLowerCase();
        return mySquad.filter((rp) => !q || (rp.player?.name || '').toLowerCase().includes(q));
    }, [mySquad, mySearch]);

    const filteredPartnerSquad = useMemo(() => {
        const q = partnerSearch.trim().toLowerCase();
        return partnerSquad.filter((rp) => !q || (rp.player?.name || '').toLowerCase().includes(q));
    }, [partnerSquad, partnerSearch]);

    if (!room) return null;

    const renderPlayerChips = (ids: string[]) => {
        if (!ids.length) return <span className="text-[11px] text-slate-400">No players</span>;
        return (
            <div className="flex flex-wrap gap-1">
                {ids.map((id) => {
                    const p: Player | undefined = playersMap[id];
                    return (
                        <span
                            key={id}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#3898ff]/35 bg-[#061533] px-2 py-0.5 text-[11px] font-bold text-white"
                        >
                            <span>{p?.name || `#${id}`}</span>
                            {p?.role && (
                                <span className="font-mono text-[9px] text-[#f5c542]">
                                    {p.role.split(' ')[0]}
                                </span>
                            )}
                        </span>
                    );
                })}
            </div>
        );
    };

    return (
        <div className="ipl-panel-accent overflow-hidden">
            {/* TOP HEADER + AI TRADE SCANNER + MODE TABS */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/30 bg-[#07193c] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                    <ArrowLeftRight className="h-4 w-4 text-[#f5c542]" />
                    <div>
                        <div className="font-mono text-xs font-black tracking-wider text-white uppercase">
                            FRANCHISE TRADE WINDOW
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                            Multi-Player + Cash Swaps · Smart AI Evaluation &amp; Auto-Offers
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {hasAiTeams && room.status !== 'lobby' && (
                        <button
                            type="button"
                            disabled={scanningAi}
                            onClick={async () => {
                                setScanningAi(true);
                                try {
                                    audio.click();
                                    await triggerAiAutoTrade(false);
                                    setSubTab('inbox');
                                } finally {
                                    setScanningAi(false);
                                }
                            }}
                            title="Ask AI franchises to scan squad gaps and pitch a realistic trade offer"
                            className="hud-btn-secondary inline-flex items-center gap-1 border-cyan-400/50 px-2.5 py-1.5 font-mono text-[10px] text-cyan-300 disabled:opacity-40"
                        >
                            <Bot className="h-3.5 w-3.5" />
                            {scanningAi ? 'SCANNING...' : 'AI TRADE OFFERS'}
                        </button>
                    )}

                    <div className="flex rounded-sm border border-[#3898ff]/35 bg-[#040d21] p-0.5 font-mono text-[10px] font-black">
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setSubTab('create');
                            }}
                            className={`rounded-sm px-2.5 py-1 uppercase transition ${subTab === 'create'
                                    ? 'bg-[#f5c542] text-[#041024]'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                        >
                            Build Trade
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setSubTab('inbox');
                            }}
                            className={`relative rounded-sm px-2.5 py-1 uppercase transition ${subTab === 'inbox'
                                    ? 'bg-[#00b8ff] text-[#041024]'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                        >
                            Deals ({trades.length})
                            {actionableCount > 0 && (
                                <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[9px] text-white">
                                    {actionableCount}
                                </span>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {subTab === 'create' ? (
                <div className="space-y-3.5 p-3.5">
                    {!myTeam ? (
                        <div className="rounded-sm border border-amber-400/40 bg-amber-950/25 p-4 text-center font-mono text-xs text-amber-200">
                            Pick a franchise first to propose player &amp; cash trades.
                        </div>
                    ) : (
                        <>
                            {/* STEP 1: SELECT PARTNER FRANCHISE */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between font-mono text-[10px] font-black uppercase">
                                    <span className="text-[#00b8ff]">
                                        STEP 1 · PICK PARTNER FRANCHISE
                                    </span>
                                    {partnerTeam && (
                                        <span className="text-[#f5c542]">
                                            TRADING WITH {partnerTeam}
                                            {isTeamAi(partnerTeam) ? ' (AI · EVALUATES FAIRNESS)' : ''}
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                                    {TEAMS.filter((t) => t !== myTeam).map((t) => {
                                        const selected = partnerTeam === t;
                                        const purse = getTeamPurse(t);
                                        const cnt = getTeamCounts(roomPlayers, playersMap, t, retention);
                                        const aiTeam = isTeamAi(t);

                                        return (
                                            <button
                                                key={t}
                                                type="button"
                                                onClick={() => {
                                                    audio.click();
                                                    setTradeDraft({
                                                        to: t,
                                                        toTeam: t,
                                                        rp: [],
                                                        getPids: [],
                                                        rc: 0,
                                                        getCash: 0,
                                                    });
                                                }}
                                                className={`flex items-center gap-1.5 rounded-sm border p-2 text-left transition ${selected
                                                        ? 'border-[#f5c542] bg-[#f5c542]/15 ring-1 ring-[#f5c542]/60'
                                                        : 'border-[#3898ff]/25 bg-[#061533] hover:border-[#00b8ff]'
                                                    }`}
                                            >
                                                <TeamShield team={t} size="xs" />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1 font-mono text-[11px] font-black text-white">
                                                        <span>{t}</span>
                                                        {aiTeam && (
                                                            <Bot className="h-2.5 w-2.5 text-cyan-400" />
                                                        )}
                                                    </div>
                                                    <div className="font-mono text-[9px] text-slate-400">
                                                        {purse.toFixed(1)}Cr · {cnt.total}P
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {partnerTeam && (
                                <>
                                    {/* STEP 2: SIDE-BY-SIDE PLAYER & CASH PICKER */}
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {/* YOU SEND */}
                                        <div className="space-y-2 rounded-sm border border-rose-400/35 bg-[#06132b] p-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <TeamShield team={myTeam} size="xs" />
                                                    <span className="font-mono text-[11px] font-black text-rose-300 uppercase">
                                                        YOU SEND ({giveIds.length})
                                                    </span>
                                                </div>
                                                <span className="font-mono text-[10px] text-slate-400">
                                                    Purse: {formatCr(getTeamPurse(myTeam))}
                                                </span>
                                            </div>

                                            <div className="relative">
                                                <Search className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                                                <input
                                                    type="text"
                                                    value={mySearch}
                                                    onChange={(e) => setMySearch(e.target.value)}
                                                    placeholder={`Search ${myTeam} squad...`}
                                                    className="w-full rounded-sm border border-white/10 bg-[#040d21] py-1 pr-2 pl-7 text-[11px] text-white outline-none focus:border-rose-400"
                                                />
                                            </div>

                                            <div className="max-h-52 space-y-1 overflow-y-auto pr-0.5">
                                                {filteredMySquad.length === 0 ? (
                                                    <div className="py-4 text-center font-mono text-[10px] text-slate-500">
                                                        No players in {myTeam} squad yet
                                                    </div>
                                                ) : (
                                                    filteredMySquad.map((rp) => {
                                                        const pidStr = String(rp.pid);
                                                        const picked = giveIds.includes(pidStr);
                                                        return (
                                                            <button
                                                                key={pidStr}
                                                                type="button"
                                                                onClick={() => {
                                                                    audio.click();
                                                                    toggleTradePlayer('give', pidStr);
                                                                }}
                                                                className={`flex w-full items-center justify-between gap-2 rounded-sm border px-2 py-1.5 text-left transition ${picked
                                                                        ? 'border-rose-400 bg-rose-950/55 text-white'
                                                                        : 'border-white/10 bg-[#040d21]/80 text-slate-200 hover:border-white/25'
                                                                    }`}
                                                            >
                                                                <div className="flex min-w-0 items-center gap-1.5">
                                                                    {rp.player && (
                                                                        <PlayerPhoto
                                                                            player={rp.player}
                                                                            className="h-6 w-6"
                                                                            showBadge={false}
                                                                        />
                                                                    )}
                                                                    <div className="min-w-0">
                                                                        <div className="truncate text-[11px] font-bold">
                                                                            {rp.player?.name || `#${pidStr}`}
                                                                        </div>
                                                                        <div className="font-mono text-[9px] text-slate-400">
                                                                            {rp.player?.role || 'Player'} · {formatCr(rp.price)}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                {picked && (
                                                                    <Check className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                                                                )}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>

                                            <div className="space-y-1 border-t border-white/10 pt-2">
                                                <div className="flex items-center justify-between font-mono text-[10px]">
                                                    <span className="text-slate-400">ADD CASH (₹ CR)</span>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        step={0.5}
                                                        max={getTeamPurse(myTeam)}
                                                        value={giveCash || ''}
                                                        placeholder="0"
                                                        onChange={(e) => {
                                                            const v = Math.max(0, Number(e.target.value) || 0);
                                                            setTradeDraft({ gc: v, giveCash: v });
                                                        }}
                                                        className="w-20 rounded-sm border border-rose-400/45 bg-[#040d21] px-2 py-0.5 text-right tabular-nums text-xs font-black text-[#f5c542] outline-none"
                                                    />
                                                </div>
                                                <div className="flex gap-1 font-mono text-[9px] font-black">
                                                    {[0, 1, 2, 5].map((amt) => (
                                                        <button
                                                            key={amt}
                                                            type="button"
                                                            onClick={() => {
                                                                const v = amt === 0 ? 0 : Number((giveCash + amt).toFixed(2));
                                                                setTradeDraft({ gc: v, giveCash: v });
                                                            }}
                                                            className="flex-1 rounded-sm border border-white/10 bg-[#040d21] py-1 text-slate-300 hover:border-rose-400"
                                                        >
                                                            {amt === 0 ? 'CLR' : `+${amt}Cr`}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {/* YOU RECEIVE */}
                                        <div className="space-y-2 rounded-sm border border-emerald-400/35 bg-[#06132b] p-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <TeamShield team={partnerTeam} size="xs" />
                                                    <span className="font-mono text-[11px] font-black text-emerald-300 uppercase">
                                                        YOU GET ({getIds.length})
                                                    </span>
                                                </div>
                                                <span className="font-mono text-[10px] text-slate-400">
                                                    Purse: {formatCr(getTeamPurse(partnerTeam))}
                                                </span>
                                            </div>

                                            <div className="relative">
                                                <Search className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                                                <input
                                                    type="text"
                                                    value={partnerSearch}
                                                    onChange={(e) => setPartnerSearch(e.target.value)}
                                                    placeholder={`Search ${partnerTeam} squad...`}
                                                    className="w-full rounded-sm border border-white/10 bg-[#040d21] py-1 pr-2 pl-7 text-[11px] text-white outline-none focus:border-emerald-400"
                                                />
                                            </div>

                                            <div className="max-h-52 space-y-1 overflow-y-auto pr-0.5">
                                                {filteredPartnerSquad.length === 0 ? (
                                                    <div className="py-4 text-center font-mono text-[10px] text-slate-500">
                                                        No players in {partnerTeam} squad yet
                                                    </div>
                                                ) : (
                                                    filteredPartnerSquad.map((rp) => {
                                                        const pidStr = String(rp.pid);
                                                        const picked = getIds.includes(pidStr);
                                                        return (
                                                            <button
                                                                key={pidStr}
                                                                type="button"
                                                                onClick={() => {
                                                                    audio.click();
                                                                    toggleTradePlayer('get', pidStr);
                                                                }}
                                                                className={`flex w-full items-center justify-between gap-2 rounded-sm border px-2 py-1.5 text-left transition ${picked
                                                                        ? 'border-emerald-400 bg-emerald-950/55 text-white'
                                                                        : 'border-white/10 bg-[#040d21]/80 text-slate-200 hover:border-white/25'
                                                                    }`}
                                                            >
                                                                <div className="flex min-w-0 items-center gap-1.5">
                                                                    {rp.player && (
                                                                        <PlayerPhoto
                                                                            player={rp.player}
                                                                            className="h-6 w-6"
                                                                            showBadge={false}
                                                                        />
                                                                    )}
                                                                    <div className="min-w-0">
                                                                        <div className="truncate text-[11px] font-bold">
                                                                            {rp.player?.name || `#${pidStr}`}
                                                                        </div>
                                                                        <div className="font-mono text-[9px] text-slate-400">
                                                                            {rp.player?.role || 'Player'} · {formatCr(rp.price)}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                {picked && (
                                                                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                                                                )}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>

                                            <div className="space-y-1 border-t border-white/10 pt-2">
                                                <div className="flex items-center justify-between font-mono text-[10px]">
                                                    <span className="text-slate-400">ASK CASH (₹ CR)</span>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        step={0.5}
                                                        max={getTeamPurse(partnerTeam)}
                                                        value={getCash || ''}
                                                        placeholder="0"
                                                        onChange={(e) => {
                                                            const v = Math.max(0, Number(e.target.value) || 0);
                                                            setTradeDraft({ rc: v, getCash: v });
                                                        }}
                                                        className="w-20 rounded-sm border border-emerald-400/45 bg-[#040d21] px-2 py-0.5 text-right tabular-nums text-xs font-black text-[#f5c542] outline-none"
                                                    />
                                                </div>
                                                <div className="flex gap-1 font-mono text-[9px] font-black">
                                                    {[0, 1, 2, 5].map((amt) => (
                                                        <button
                                                            key={amt}
                                                            type="button"
                                                            onClick={() => {
                                                                const v = amt === 0 ? 0 : Number((getCash + amt).toFixed(2));
                                                                setTradeDraft({ rc: v, getCash: v });
                                                            }}
                                                            className="flex-1 rounded-sm border border-white/10 bg-[#040d21] py-1 text-slate-300 hover:border-emerald-400"
                                                        >
                                                            {amt === 0 ? 'CLR' : `+${amt}Cr`}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* STEP 3: LIVE IMPACT SUMMARY & SUBMIT */}
                                    <div className="space-y-2 rounded-sm border border-[#3898ff]/35 bg-[#040d21]/90 p-3">
                                        <div className="font-mono text-[10px] font-black tracking-wider text-[#f5c542] uppercase">
                                            STEP 3 · TRADE PREVIEW &amp; SQUAD IMPACT
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                                            <div className="rounded-sm border border-white/10 bg-[#061533] p-2">
                                                <div className="font-black text-white">{myTeam} AFTER</div>
                                                <div className="text-emerald-400">
                                                    Purse: {formatCr(validation.myNewPurse)}
                                                </div>
                                                <div className="text-slate-300">
                                                    Squad: {validation.myNewTotal}/25 · OS: {validation.myNewOs}/8
                                                </div>
                                            </div>
                                            <div className="rounded-sm border border-white/10 bg-[#061533] p-2">
                                                <div className="font-black text-white">{partnerTeam} AFTER</div>
                                                <div className="text-emerald-400">
                                                    Purse: {formatCr(validation.partnerNewPurse)}
                                                </div>
                                                <div className="text-slate-300">
                                                    Squad: {validation.partnerNewTotal}/25 · OS: {validation.partnerNewOs}/8
                                                </div>
                                            </div>
                                        </div>

                                        {validation.errors.length > 0 && (
                                            <div className="space-y-0.5 rounded-sm border border-rose-500/45 bg-rose-950/50 px-2.5 py-1.5 font-mono text-[10px] font-bold text-rose-200">
                                                {validation.errors.map((err) => (
                                                    <div key={err} className="flex items-center gap-1.5">
                                                        <AlertTriangle className="h-3 w-3 shrink-0" />
                                                        <span>{err}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <button
                                            type="button"
                                            disabled={!validation.valid || submitting}
                                            onClick={async () => {
                                                setSubmitting(true);
                                                try {
                                                    audio.click();
                                                    await proposeTrade({
                                                        toTeam: partnerTeam,
                                                        givePids: giveIds,
                                                        getPids: getIds,
                                                        giveCash,
                                                        getCash,
                                                    });
                                                    setSubTab('inbox');
                                                } finally {
                                                    setSubmitting(false);
                                                }
                                            }}
                                            className="paddle-btn flex w-full items-center justify-center gap-2 py-2.5 text-xs disabled:opacity-40"
                                        >
                                            <ArrowLeftRight className="h-3.5 w-3.5" />
                                            {submitting
                                                ? 'SENDING PROPOSAL...'
                                                : isTeamAi(partnerTeam)
                                                    ? `OFFER TRADE TO ${partnerTeam} (AI EVALUATES)`
                                                    : `PROPOSE TRADE TO ${partnerTeam}`}
                                        </button>
                                    </div>
                                </>
                            )}
                        </>
                    )}
                </div>
            ) : (
                /* TRADES INBOX & APPROVAL DESK */
                <div className="space-y-2.5 p-3.5">
                    {trades.length === 0 ? (
                        <div className="py-10 text-center font-mono text-xs text-slate-400">
                            No trade proposals yet. Switch to <b>Build Trade</b> or tap{' '}
                            <b>AI Trade Offers</b>!
                        </div>
                    ) : (
                        trades.map((t: any) => {
                            const tid = String(t.id);
                            const det = parseTradeDetails(t);
                            const fromTeam = t.from_team as TeamCode;
                            const toTeam = t.to_team as TeamCode;
                            const isReceiver = myTeam === toTeam;
                            const isProposer = myTeam === fromTeam;
                            const busy = actionId === tid;

                            const statusBadge =
                                t.status === 'accepted'
                                    ? { text: 'COMPLETED', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' }
                                    : t.status === 'awaiting_host'
                                        ? { text: 'AWAITING HOST', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' }
                                        : t.status === 'pending'
                                            ? { text: `PENDING ${toTeam}`, cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40' }
                                            : { text: String(t.status || 'CLOSED').toUpperCase(), cls: 'bg-rose-500/20 text-rose-300 border-rose-400/40' };

                            return (
                                <div
                                    key={tid}
                                    className="space-y-2.5 rounded-sm border border-[#3898ff]/35 bg-[#061533]/90 p-3"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                                        <div className="flex items-center gap-2">
                                            <TeamShield team={fromTeam} size="xs" />
                                            <span className="font-mono text-xs font-black text-white">
                                                {fromTeam}
                                            </span>
                                            <ArrowLeftRight className="h-3.5 w-3.5 text-[#f5c542]" />
                                            <TeamShield team={toTeam} size="xs" />
                                            <span className="font-mono text-xs font-black text-white">
                                                {toTeam}
                                            </span>
                                        </div>

                                        <span
                                            className={`rounded-sm border px-2 py-0.5 font-mono text-[9px] font-black uppercase ${statusBadge.cls}`}
                                        >
                                            {statusBadge.text}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <div className="space-y-1 rounded-sm bg-[#040d21]/75 p-2">
                                            <div className="font-mono text-[9px] font-black text-rose-300 uppercase">
                                                {fromTeam} SENDS:
                                            </div>
                                            {renderPlayerChips(det.offerIds)}
                                            {det.giveCash > 0 && (
                                                <div className="font-mono text-[10px] font-black text-[#f5c542]">
                                                    + {formatCr(det.giveCash)} Cash
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-1 rounded-sm bg-[#040d21]/75 p-2">
                                            <div className="font-mono text-[9px] font-black text-emerald-300 uppercase">
                                                {toTeam} SENDS:
                                            </div>
                                            {renderPlayerChips(det.askIds)}
                                            {det.getCash > 0 && (
                                                <div className="font-mono text-[10px] font-black text-[#f5c542]">
                                                    + {formatCr(det.getCash)} Cash
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* PARTNER ACTIONS */}
                                    {t.status === 'pending' && (
                                        <div className="flex flex-wrap gap-2">
                                            {isReceiver && (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={async () => {
                                                            setActionId(tid);
                                                            try {
                                                                audio.click();
                                                                await respondTradeTeam(tid, true);
                                                            } finally {
                                                                setActionId(null);
                                                            }
                                                        }}
                                                        className="flex-1 rounded-sm bg-emerald-500 px-3 py-2 font-mono text-[11px] font-black text-slate-950 uppercase disabled:opacity-40"
                                                    >
                                                        {busy ? '...' : 'Accept Trade'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={async () => {
                                                            setActionId(tid);
                                                            try {
                                                                audio.click();
                                                                await respondTradeTeam(tid, false);
                                                            } finally {
                                                                setActionId(null);
                                                            }
                                                        }}
                                                        className="hud-btn-secondary border-rose-500/50 px-3.5 py-2 text-[11px] text-rose-300"
                                                    >
                                                        Reject
                                                    </button>
                                                </>
                                            )}
                                            {isProposer && (
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={async () => {
                                                        setActionId(tid);
                                                        try {
                                                            audio.click();
                                                            await respondTrade(tid, 'cancel');
                                                        } finally {
                                                            setActionId(null);
                                                        }
                                                    }}
                                                    className="hud-btn-secondary px-3 py-1.5 text-[10px] text-slate-300"
                                                >
                                                    Cancel Proposal
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {/* HOST FINAL APPROVAL */}
                                    {t.status === 'awaiting_host' && hostFlag && (
                                        <div className="flex flex-wrap gap-2 border-t border-amber-400/25 pt-2">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={async () => {
                                                    setActionId(tid);
                                                    try {
                                                        audio.sold();
                                                        await finalizeTradeHost(tid, true);
                                                    } finally {
                                                        setActionId(null);
                                                    }
                                                }}
                                                className="paddle-btn flex-1 py-2 text-[11px] disabled:opacity-40"
                                            >
                                                <span className="inline-flex items-center justify-center gap-1.5">
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    {busy ? 'SWAPPING...' : 'HOST APPROVE & EXECUTE SWAP'}
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={async () => {
                                                    setActionId(tid);
                                                    try {
                                                        audio.click();
                                                        await finalizeTradeHost(tid, false);
                                                    } finally {
                                                        setActionId(null);
                                                    }
                                                }}
                                                className="hud-btn-secondary border-rose-500/50 px-3.5 py-2 text-[11px] text-rose-300"
                                            >
                                                Veto
                                            </button>
                                        </div>
                                    )}

                                    {t.status === 'awaiting_host' && !hostFlag && (
                                        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-amber-300">
                                            <Clock className="h-3 w-3" />
                                            Waiting for room host to finalize this swap...
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}