import { useState } from 'react';
import { Send, ShieldCheck } from 'lucide-react';
import { audio } from '../lib/audio';
import { getSquad, useAuctionStore } from '../store/useAuctionStore';
import {
    formatCr,
    REACTS,
    TEAM_COLORS,
    TEAMS,
    type FeedFilter,
    type ReactKey,
    type TeamCode,
} from '../types/auction';

const REACT_MAP: Record<string, string> = REACTS as Record<string, string>;

function ChatBody({ raw }: { raw: string }) {
    const s = String(raw || '').trim();
    if (s.startsWith('[REACT:') && s.endsWith(']')) {
        const key = s.slice(7, -1);
        const label = REACT_MAP[key] || key;
        return (
            <span className="inline-flex items-center rounded-full border border-amber-400 bg-gradient-to-r from-blue-900 to-indigo-900 px-2.5 py-0.5 text-xs font-extrabold text-amber-300">
                {label}
            </span>
        );
    }
    if (s.startsWith('[GIF:') && s.endsWith(']')) {
        const url = s.slice(5, -1).trim();
        if (/^https?:\/\//i.test(url)) {
            return (
                <img
                    src={url}
                    alt="GIF"
                    loading="lazy"
                    className="mt-1 max-h-28 max-w-[190px] rounded-lg border border-amber-400/40"
                />
            );
        }
    }
    return <span className="break-words">{s}</span>;
}

export function ChatPanel() {
    const chat = useAuctionStore((s) => s.chat);
    const sendChat = useAuctionStore((s) => s.sendChat);
    const sendReact = useAuctionStore((s) => s.sendReact);
    const sendGifUrl = useAuctionStore((s) => s.sendGifUrl);

    const [msg, setMsg] = useState('');
    const [gifOpen, setGifOpen] = useState(false);
    const [gifUrl, setGifUrl] = useState('');

    const messages = chat
        .filter((m) => m.name !== '🔄 TRADE ALERT')
        .map((m) => ({
            ...m,
            bodyText: m.msg ?? m.text ?? '',
            tsNum: Date.parse(String(m.ts || m.created_at || '')) || 0,
        }))
        .sort((a, b) => b.tsNum - a.tsNum);

    const handleSend = () => {
        if (!msg.trim()) return;
        const text = msg;
        setMsg('');
        void sendChat(text);
    };

    const handleSendGif = () => {
        if (!gifUrl.trim()) return;
        const url = gifUrl;
        setGifUrl('');
        setGifOpen(false);
        void sendGifUrl(url);
    };

    return (
        <div className="space-y-2">
            <div className="app-card rounded-2xl p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                    <b className="text-amber-400">💬 Room Messages</b>
                    <span className="text-[var(--text-muted)]">{messages.length}</span>
                </div>

                <div className="max-h-64 divide-y divide-[var(--border-subtle)]/50 overflow-y-auto text-xs">
                    {messages.length === 0 ? (
                        <p className="py-4 text-center text-[var(--text-muted)]">
                            No messages yet — say hello or drop a reaction!
                        </p>
                    ) : (
                        messages.map((m) => (
                            <div key={m.id} className="flex items-baseline gap-1.5 py-1.5">
                                <span className="shrink-0 font-extrabold text-amber-400">
                                    {m.name}:
                                </span>
                                <div className="min-w-0 flex-1">
                                    <ChatBody raw={m.bodyText} />
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {gifOpen && (
                <div className="app-card-accent space-y-2 rounded-2xl p-3 text-xs">
                    <div className="flex items-center justify-between">
                        <b>🎞️ Animated Reactions &amp; GIFs</b>
                        <button
                            type="button"
                            onClick={() => setGifOpen(false)}
                            className="app-soft rounded px-2 py-0.5 font-bold"
                        >
                            ×
                        </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                        {Object.keys(REACT_MAP).map((key) => {
                            const label = String(REACT_MAP[key] || key);
                            const parts = label.split(' ');
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => {
                                        setGifOpen(false);
                                        void sendReact(key as ReactKey);
                                    }}
                                    className="app-soft rounded-xl p-1.5 text-center font-bold active:scale-95"
                                >
                                    <div className="text-base">{parts[0]}</div>
                                    <div className="truncate text-[10px]">
                                        {parts.slice(1).join(' ')}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <div className="flex gap-1.5">
                        <input
                            type="url"
                            value={gifUrl}
                            onChange={(e) => setGifUrl(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSendGif();
                            }}
                            placeholder="Paste any .gif URL (https://…)"
                            className="app-soft flex-1 rounded-xl px-2.5 py-1.5 text-xs outline-none"
                        />
                        <button
                            type="button"
                            onClick={handleSendGif}
                            className="rounded-xl bg-amber-400 px-3 py-1.5 font-extrabold text-slate-950"
                        >
                            Send GIF
                        </button>
                    </div>
                </div>
            )}

            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        setGifOpen((v) => !v);
                    }}
                    className="app-soft rounded-xl border-amber-400/50 px-3 py-2.5 text-xs font-extrabold text-amber-300 active:scale-95"
                >
                    GIF
                </button>
                <input
                    type="text"
                    value={msg}
                    onChange={(e) => setMsg(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSend();
                    }}
                    placeholder="Type a message…"
                    className="app-soft flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-amber-400"
                />
                <button
                    type="button"
                    onClick={handleSend}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-4 py-2.5 text-xs font-extrabold text-slate-950 active:scale-95"
                >
                    <Send className="h-3.5 w-3.5" />
                    Send
                </button>
            </div>
        </div>
    );
}

export function FeedPanel() {
    const events = useAuctionStore((s) => s.events);
    const chat = useAuctionStore((s) => s.chat);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const feedFilter = useAuctionStore((s) => s.feedFilter);
    const setFeedFilter = useAuctionStore((s) => s.setFeedFilter);

    const trAlerts = chat
        .filter((m) => m.name === '🔄 TRADE ALERT')
        .map((m) => ({
            id: `tr_${m.id}`,
            t: Date.parse(String(m.ts || m.created_at || '')) || 0,
            k: 'trade' as const,
            message: `🔄 TRADE: ${m.msg ?? m.text ?? ''}`,
        }));

    const liveIds = new Set(events.filter((x) => x.id).map((x) => x.id));
    const histSold = roomPlayers
        .filter(
            (x) =>
                x.status === 'sold' &&
                x.sold_at &&
                playersMap[String(x.pid)] &&
                !liveIds.has(`s_${x.pid}`)
        )
        .map((x) => ({
            id: `s_${x.pid}`,
            t: Date.parse(String(x.sold_at || '')) || 0,
            k: 'sold' as const,
            message: `🏆 SOLD: ${playersMap[String(x.pid)]?.name} to ${x.team} for ${formatCr(x.price)}`,
        }));

    const all = [...events, ...trAlerts, ...histSold].sort((a, b) => b.t - a.t);
    const filtered = all.filter((x) =>
        feedFilter === 'all'
            ? true
            : feedFilter === 'sold'
                ? x.k === 'sold' || x.k === 'unsold'
                : feedFilter === 'bid'
                    ? x.k === 'bid'
                    : x.k === 'trade'
    );

    return (
        <div className="app-card space-y-2 rounded-2xl p-3">
            <div className="flex items-center justify-between text-xs">
                <b className="text-amber-400">📜 Live Bids, Sold Prices &amp; Trades</b>
                <span className="text-[var(--text-muted)]">{filtered.length}</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
                {(
                    [
                        ['all', 'All'],
                        ['bid', '🔨 Bids'],
                        ['sold', '🏆 Sold/Unsold'],
                        ['trade', '🔄 Trades'],
                    ] as Array<[FeedFilter, string]>
                ).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setFeedFilter(key)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold active:scale-95 ${feedFilter === key
                                ? 'bg-amber-400 text-slate-950'
                                : 'app-soft text-[var(--text-main)]'
                            }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
                {filtered.length === 0 ? (
                    <p className="py-4 text-center text-[var(--text-muted)]">
                        No auction activity yet.
                    </p>
                ) : (
                    filtered.map((item, idx) => (
                        <div
                            key={item.id ?? `${item.t}_${idx}`}
                            className={`rounded-xl border px-2.5 py-2 ${item.k === 'sold'
                                    ? 'border-emerald-500/50 bg-emerald-950/50'
                                    : item.k === 'unsold'
                                        ? 'border-red-500/50 bg-red-950/50'
                                        : item.k === 'trade'
                                            ? 'border-amber-400/50 bg-amber-950/50'
                                            : 'border-[var(--border-subtle)] bg-[var(--surface-soft)]'
                                }`}
                        >
                            {item.message}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

export function TradesPanel() {
    const members = useAuctionStore((s) => s.members);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const trades = useAuctionStore((s) => s.trades);
    const tradeDraft = useAuctionStore((s) => s.tradeDraft);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const isHost = useAuctionStore((s) => s.isHost);
    const setTradeDraft = useAuctionStore((s) => s.setTradeDraft);
    const toggleTradePlayer = useAuctionStore((s) => s.toggleTradePlayer);
    const proposeTrade = useAuctionStore((s) => s.proposeTrade);
    const respondTradeTeam = useAuctionStore((s) => s.respondTradeTeam);
    const finalizeTradeHost = useAuctionStore((s) => s.finalizeTradeHost);

    const myTeam = getMyTeam();
    const host = isHost();
    const hostQueue = host
        ? trades.filter((t) => t.status === 'awaiting_host')
        : [];

    const otherActiveTeams = TEAMS.filter(
        (t) =>
            t !== myTeam && members.some((m) => m.team === t && !m.removed)
    );
    const targetTeam: TeamCode | undefined =
        tradeDraft.to && otherActiveTeams.includes(tradeDraft.to)
            ? tradeDraft.to
            : otherActiveTeams[0];

    const formatPidNames = (
        pids?: (number | string)[] | null,
        singlePid?: number | string | null
    ) => {
        const arr = pids ?? (singlePid !== null && singlePid !== undefined ? [singlePid] : []);
        return arr.map((id) => playersMap[String(id)]?.name).filter(Boolean).join(', ') || '—';
    };

    return (
        <div className="space-y-3">
            {/* Host Trade Finalization Queue */}
            {hostQueue.length > 0 && (
                <div className="app-card space-y-2 rounded-2xl border-2 border-amber-400 bg-amber-950/30 p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
                        <ShieldCheck className="h-4 w-4" />
                        Host Trade Approval Queue ({hostQueue.length})
                    </div>
                    {hostQueue.map((tr) => (
                        <div
                            key={tr.id}
                            className="app-soft space-y-2 rounded-xl border-amber-400/50 p-2.5"
                        >
                            <div>
                                <b>{tr.from_team}</b> gives{' '}
                                <b>{formatPidNames(tr.give_pids ?? tr.offer_players, tr.give_pid)}</b>
                                {Number(tr.give_cash ?? 0) > 0 && ` +${formatCr(tr.give_cash)}`} ⇄{' '}
                                <b>{tr.to_team}</b> gives{' '}
                                <b>{formatPidNames(tr.get_pids ?? tr.ask_players, tr.get_pid)}</b>
                                {Number(tr.get_cash ?? 0) > 0 && ` +${formatCr(tr.get_cash)}`}
                            </div>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => void finalizeTradeHost(tr.id, true)}
                                    className="flex-1 rounded-lg bg-emerald-500 py-1.5 font-extrabold text-slate-950"
                                >
                                    🛡️ Finalize Trade
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void finalizeTradeHost(tr.id, false)}
                                    className="app-soft rounded-lg px-3 py-1.5 font-bold text-red-400"
                                >
                                    Reject
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Trade Proposal Builder */}
            <div className="app-card space-y-2.5 rounded-2xl p-3 text-xs">
                <div className="font-extrabold text-amber-400">
                    🤝 Flexible Trade (Players + Cash)
                </div>

                {!myTeam ? (
                    <p className="text-[var(--text-muted)]">
                        Pick a franchise first to propose trades.
                    </p>
                ) : !targetTeam ? (
                    <p className="text-[var(--text-muted)]">
                        No other active franchises in the room yet.
                    </p>
                ) : (
                    <>
                        <div className="flex items-center gap-2">
                            <span className="text-[var(--text-muted)]">Trade with:</span>
                            <select
                                value={targetTeam}
                                onChange={(e) =>
                                    setTradeDraft({ to: e.target.value as TeamCode, rp: [] })
                                }
                                className="app-soft rounded-xl px-3 py-1.5 font-extrabold"
                            >
                                {otherActiveTeams.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <div className="mb-1 font-bold">
                                You give ({myTeam}) — tap 0, 1, or multiple:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {getSquad(roomPlayers, myTeam).map((row) => {
                                    const p = playersMap[String(row.pid)];
                                    if (!p) return null;
                                    const sel = tradeDraft.gp.some((x) => String(x) === String(row.pid));
                                    return (
                                        <button
                                            key={String(row.pid)}
                                            type="button"
                                            onClick={() => toggleTradePlayer('gp', row.pid)}
                                            className={`rounded-lg border px-2.5 py-1 font-semibold active:scale-95 ${sel
                                                    ? 'border-emerald-400 bg-emerald-900/70 text-white'
                                                    : 'app-soft'
                                                }`}
                                        >
                                            {sel ? '✅' : '⬜'} {p.name}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                                <span className="text-[var(--text-muted)]">+ Cash you send:</span>
                                <input
                                    type="number"
                                    min={0}
                                    step={0.25}
                                    value={tradeDraft.gc}
                                    onChange={(e) => setTradeDraft({ gc: Number(e.target.value) || 0 })}
                                    placeholder="0"
                                    className="app-soft w-24 rounded-lg px-2 py-1 font-bold"
                                />
                                <span>Cr</span>
                            </div>
                        </div>

                        <div>
                            <div className="mb-1 font-bold">
                                You get from {targetTeam} — tap 0, 1, or multiple:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {getSquad(roomPlayers, targetTeam).map((row) => {
                                    const p = playersMap[String(row.pid)];
                                    if (!p) return null;
                                    const sel = tradeDraft.rp.some((x) => String(x) === String(row.pid));
                                    return (
                                        <button
                                            key={String(row.pid)}
                                            type="button"
                                            onClick={() => toggleTradePlayer('rp', row.pid)}
                                            className={`rounded-lg border px-2.5 py-1 font-semibold active:scale-95 ${sel
                                                    ? 'border-emerald-400 bg-emerald-900/70 text-white'
                                                    : 'app-soft'
                                                }`}
                                        >
                                            {sel ? '✅' : '⬜'} {p.name}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                                <span className="text-[var(--text-muted)]">+ Cash you ask:</span>
                                <input
                                    type="number"
                                    min={0}
                                    step={0.25}
                                    value={tradeDraft.rc}
                                    onChange={(e) => setTradeDraft({ rc: Number(e.target.value) || 0 })}
                                    placeholder="0"
                                    className="app-soft w-24 rounded-lg px-2 py-1 font-bold"
                                />
                                <span>Cr</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => void proposeTrade(targetTeam)}
                            className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-sm font-extrabold text-slate-950 active:scale-[0.98]"
                        >
                            📤 Send Trade Proposal
                        </button>
                    </>
                )}

                {/* Trade History */}
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                    <b>Trade History &amp; Offers</b>
                    {trades.length === 0 ? (
                        <p className="text-[var(--text-muted)]">No trades yet.</p>
                    ) : (
                        [...trades].reverse().map((tr) => (
                            <div key={tr.id} className="app-soft space-y-1.5 rounded-xl p-2.5">
                                <div>
                                    <span
                                        className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                        style={{ backgroundColor: TEAM_COLORS[tr.from_team] }}
                                    >
                                        {tr.from_team}
                                    </span>{' '}
                                    gives <b>{formatPidNames(tr.give_pids ?? tr.offer_players, tr.give_pid)}</b>
                                    {Number(tr.give_cash ?? 0) > 0 && ` +${formatCr(tr.give_cash)}`} ⇄{' '}
                                    <span
                                        className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                        style={{ backgroundColor: TEAM_COLORS[tr.to_team] }}
                                    >
                                        {tr.to_team}
                                    </span>{' '}
                                    gives <b>{formatPidNames(tr.get_pids ?? tr.ask_players, tr.get_pid)}</b>
                                    {Number(tr.get_cash ?? 0) > 0 && ` +${formatCr(tr.get_cash)}`} —{' '}
                                    <b
                                        className={
                                            tr.status === 'accepted'
                                                ? 'text-emerald-400'
                                                : tr.status === 'rejected'
                                                    ? 'text-red-400'
                                                    : 'text-amber-400'
                                        }
                                    >
                                        {tr.status === 'awaiting_host'
                                            ? '⏳ AWAITING HOST'
                                            : tr.status.toUpperCase()}
                                    </b>
                                </div>

                                {tr.status === 'pending' && tr.to_team === myTeam && (
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => void respondTradeTeam(tr.id, true)}
                                            className="rounded-lg bg-emerald-500 px-3 py-1 font-extrabold text-slate-950"
                                        >
                                            ✅ Confirm Trade
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void respondTradeTeam(tr.id, false)}
                                            className="app-soft rounded-lg px-3 py-1 font-bold text-red-400"
                                        >
                                            ❌ Reject
                                        </button>
                                    </div>
                                )}

                                {tr.status === 'awaiting_host' && host && (
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => void finalizeTradeHost(tr.id, true)}
                                            className="rounded-lg bg-amber-400 px-3 py-1 font-extrabold text-slate-950"
                                        >
                                            🛡️ Host Finalize
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void finalizeTradeHost(tr.id, false)}
                                            className="app-soft rounded-lg px-3 py-1 font-bold text-red-400"
                                        >
                                            ❌ Reject
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}