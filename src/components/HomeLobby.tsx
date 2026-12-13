import { Lock, Palette, Play, RefreshCw, WifiOff } from 'lucide-react';
import { audio } from '../lib/audio';
import { getActivePlan, useAuctionStore } from '../store/useAuctionStore';
import {
    RET_PLANS,
    TEAM_COLORS,
    TEAMS,
    THEMES,
    type AuctionMode,
    type RetentionPlanKey,
} from '../types/auction';

const MODE_CARDS: ReadonlyArray<{
    key: AuctionMode;
    title: string;
    desc: string;
}> = [
        {
            key: 'm1',
            title: 'Mode 1 (No Retention)',
            desc: 'Full 280 Players, Direct Start',
        },
        {
            key: 'm2',
            title: 'Mode 2 (Retention + RTM)',
            desc: '2026 Retention + Mega Auction + RTM',
        },
        {
            key: 'ai',
            title: 'Online vs AI Mode',
            desc: 'Play Solo (1+9 AI) or with Friends • Mid-Game AI Takeover',
        },
    ];

export function HomeScreen({
    onOpenOfflineAi,
}: {
    onOpenOfflineAi: () => void;
}) {
    const playerName = useAuctionStore((s) => s.playerName);
    const joinCode = useAuctionStore((s) => s.joinCode);
    const selectedMode = useAuctionStore((s) => s.selectedMode);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);
    const openRooms = useAuctionStore((s) => s.openRooms);
    const theme = useAuctionStore((s) => s.theme);

    const setPlayerName = useAuctionStore((s) => s.setPlayerName);
    const setJoinCode = useAuctionStore((s) => s.setJoinCode);
    const setSelectedMode = useAuctionStore((s) => s.setSelectedMode);
    const setSelectedRetPlan = useAuctionStore((s) => s.setSelectedRetPlan);
    const createRoom = useAuctionStore((s) => s.createRoom);
    const joinRoom = useAuctionStore((s) => s.joinRoom);
    const refreshOpenRooms = useAuctionStore((s) => s.refreshOpenRooms);
    const cycleTheme = useAuctionStore((s) => s.cycleTheme);

    const themeLabel =
        THEMES.find((t) => t.id === theme)?.label ?? THEMES[0].label;

    return (
        <div className="space-y-3 pb-6">
            <div className="app-card-accent rounded-2xl p-4 text-center">
                <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-amber-300">
                        ★ BROADCAST v2 EDITION ★
                    </span>
                    <button
                        type="button"
                        onClick={cycleTheme}
                        className="app-soft inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold active:scale-95"
                    >
                        <Palette className="h-3.5 w-3.5" />
                        {themeLabel}
                    </button>
                </div>

                <h1 className="font-display text-4xl leading-none font-bold tracking-wide text-amber-400">
                    🏏 IPL MEGA AUCTION
                </h1>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Mode 1 • Mode 2 (RTM) • Online vs AI • Offline vs AI
                </p>
            </div>

            <div className="app-card space-y-3 rounded-2xl p-3.5">
                <input
                    type="text"
                    value={playerName}
                    placeholder="Your Name"
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="app-soft w-full rounded-xl px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                />

                <div>
                    <div className="mb-1.5 text-xs font-bold text-[var(--text-muted)]">
                        Choose Multiplayer Mode
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {MODE_CARDS.map((m) => {
                            const active = selectedMode === m.key;
                            return (
                                <button
                                    key={m.key}
                                    type="button"
                                    onClick={() => setSelectedMode(m.key)}
                                    className={`rounded-xl border-2 p-2.5 text-left transition active:scale-[0.98] ${active
                                            ? 'border-amber-400 bg-amber-400/15 shadow-sm'
                                            : 'border-[var(--border-subtle)] bg-[var(--surface-soft)]'
                                        }`}
                                >
                                    <div className="text-xs font-extrabold">{m.title}</div>
                                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                        {m.desc}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {selectedMode === 'm2' && (
                    <div>
                        <div className="mb-1.5 text-xs font-bold text-[var(--text-muted)]">
                            Retention &amp; RTM Slab Option
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {(Object.keys(RET_PLANS) as RetentionPlanKey[]).map((key) => {
                                const active = selectedRetPlan === key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setSelectedRetPlan(key)}
                                        className={`rounded-lg px-2.5 py-1.5 text-xs font-bold active:scale-95 ${active
                                                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                                                : 'app-soft text-[var(--text-main)]'
                                            }`}
                                    >
                                        {RET_PLANS[key].label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => void createRoom()}
                    className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3.5 text-base font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98]"
                >
                    Create Room
                </button>

                <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <input
                        type="text"
                        value={joinCode}
                        placeholder="Room code (e.g. A1B2C)"
                        onChange={(e) => setJoinCode(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') void joinRoom();
                        }}
                        className="app-soft flex-1 rounded-xl px-3 py-2.5 text-sm font-bold uppercase outline-none focus:border-amber-400"
                    />
                    <button
                        type="button"
                        onClick={() => void joinRoom()}
                        className="rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 active:scale-95"
                    >
                        Join
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        onOpenOfflineAi();
                    }}
                    className="app-soft flex w-full items-center justify-center gap-1.5 rounded-xl border-amber-400/40 py-2.5 text-xs font-extrabold text-amber-300 active:scale-[0.98]"
                >
                    <WifiOff className="h-3.5 w-3.5" />
                    Offline vs AI Mode (10 Teams or 3 Teams • No Internet Needed)
                </button>
            </div>

            {/* Live Open Rooms */}
            <div className="app-card rounded-2xl p-3.5">
                <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold">Live Open Rooms</span>
                        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                            {openRooms.length}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => void refreshOpenRooms()}
                        className="app-soft rounded-lg p-1.5 active:scale-95"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                </div>

                {openRooms.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                        No open rooms right now — create one above!
                    </p>
                ) : (
                    <div className="space-y-1.5">
                        {openRooms.map((r) => (
                            <div
                                key={r.code}
                                className="app-soft flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
                            >
                                <span className="font-extrabold tracking-wider text-amber-400">
                                    {r.code}
                                </span>
                                <span className="flex-1 truncate text-[var(--text-muted)]">
                                    {r.mode === 'ai' ? '🤖 Online+AI' : r.mode} · {r.status} ·
                                    host {r.host} · {r.free} free
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setJoinCode(r.code);
                                        void joinRoom(r.code);
                                    }}
                                    className="rounded-lg bg-amber-400 px-3 py-1 font-extrabold text-slate-950 active:scale-95"
                                >
                                    Join
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export function LobbyScreen() {
    const uid = useAuctionStore((s) => s.uid);
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const isHost = useAuctionStore((s) => s.isHost);
    const pickTeam = useAuctionStore((s) => s.pickTeam);
    const startAuction = useAuctionStore((s) => s.startAuction);

    const activeMembers = members.filter((m) => !m.removed);
    const isAiRoom = room?.mode === 'ai' || Boolean(room?.ai_enabled);
    const humanCount = activeMembers.filter((m) => m.team).length;
    const aiCount = TEAMS.length - humanCount;

    return (
        <div className="app-card space-y-3 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold">Pick Your Franchise</span>
                {isAiRoom && (
                    <span className="rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
                        👤 {humanCount} Online + 🤖 {aiCount} AI
                    </span>
                )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {TEAMS.map((team) => {
                    const owner = activeMembers.find((m) => m.team === team);
                    const takenByOther = Boolean(owner && owner.uid !== uid);
                    const isMine = owner?.uid === uid;
                    return (
                        <button
                            key={team}
                            type="button"
                            disabled={takenByOther}
                            onClick={() => void pickTeam(team)}
                            style={{ backgroundColor: TEAM_COLORS[team] }}
                            className={`rounded-xl px-2 py-3 text-center text-white shadow-md transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 ${isMine ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-[#08122b]' : ''
                                }`}
                        >
                            <div className="text-sm font-extrabold tracking-wide">{team}</div>
                            <div className="mt-0.5 truncate text-[11px] opacity-90">
                                {owner ? owner.name : isAiRoom ? '🤖 AI Bot' : 'Open'}
                            </div>
                        </button>
                    );
                })}
            </div>

            <p className="text-xs text-[var(--text-muted)]">
                Online ({activeMembers.length}):{' '}
                {activeMembers.map((m) => m.name).join(', ')}
                {isAiRoom
                    ? ` · ${humanCount} Human + ${aiCount} AI (friends can also join mid-auction & take over any AI team)`
                    : ''}
            </p>

            {isHost() ? (
                <button
                    type="button"
                    onClick={() => void startAuction()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3.5 text-base font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98]"
                >
                    <Play className="h-5 w-5 fill-current" />
                    Start {isAiRoom ? 'Online vs AI Auction' : 'Auction'}
                </button>
            ) : (
                <div className="app-soft rounded-xl py-2.5 text-center text-xs font-semibold text-[var(--text-muted)]">
                    Waiting for the host to start the auction…
                </div>
            )}
        </div>
    );
}

export function RetentionScreen() {
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const retention = useAuctionStore((s) => s.retention);
    const retLock = useAuctionStore((s) => s.retLock);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const isHost = useAuctionStore((s) => s.isHost);
    const setSelectedRetPlan = useAuctionStore((s) => s.setSelectedRetPlan);
    const updateSetting = useAuctionStore((s) => s.updateSetting);
    const retainPick = useAuctionStore((s) => s.retainPick);
    const lockRetention = useAuctionStore((s) => s.lockRetention);
    const finishRetentionAndStart = useAuctionStore(
        (s) => s.finishRetentionAndStart
    );

    if (!room) return null;

    const myTeam = getMyTeam();
    const plan = getActivePlan(room, selectedRetPlan);
    const slabs = plan.slabs;
    const maxRet = slabs.length;
    const curPlanKey = room.ret_plan || selectedRetPlan || '18_14_11_18_14_8';

    const squad26 = myTeam
        ? Object.values(playersMap).filter(
            (p) => p.team26 === myTeam && p.pool === 'v2'
        )
        : [];

    const myRetList = myTeam
        ? retention
            .filter((x) => x.team === myTeam && x.choice === 'retain')
            .sort((a, b) => (a.id || 0) - (b.id || 0))
        : [];

    const locked = Boolean(myTeam && retLock.some((x) => x.team === myTeam));
    const totalCost = myRetList.reduce(
        (acc, _, idx) => acc + (slabs[idx] ?? slabs[slabs.length - 1]),
        0
    );

    return (
        <div className="app-card space-y-3 rounded-2xl p-3.5">
            <div>
                <h2 className="font-display text-2xl leading-none font-bold text-amber-400">
                    Retention Phase
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Slab: <b className="text-amber-400">{plan.label}</b> · Locked:{' '}
                    {retLock.map((x) => x.team).join(', ') || 'none'}
                </p>
            </div>

            {isHost() && (
                <div className="app-soft space-y-1.5 rounded-xl p-2.5">
                    <div className="text-xs font-bold text-amber-400">
                        ⚡ Host Retention Slab Option
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(RET_PLANS) as RetentionPlanKey[]).map((key) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => {
                                    setSelectedRetPlan(key);
                                    void updateSetting('ret_plan', key);
                                }}
                                className={`rounded-lg px-2.5 py-1 text-xs font-bold active:scale-95 ${curPlanKey === key
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'bg-black/25 text-[var(--text-main)]'
                                    }`}
                            >
                                {RET_PLANS[key].label}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div className="app-soft grid grid-cols-2 gap-1 rounded-xl p-2.5 text-xs">
                {members
                    .filter((m) => m.team && !m.removed)
                    .map((m) => {
                        const c = retention.filter(
                            (x) => x.team === m.team && x.choice === 'retain'
                        ).length;
                        const isLk = retLock.some((x) => x.team === m.team);
                        const visible = m.team === myTeam || room.ret_visible;
                        return (
                            <div key={m.uid} className="truncate text-[var(--text-muted)]">
                                <b className="text-[var(--text-main)]">{m.team}</b>:{' '}
                                {visible ? `${c}/${maxRet} · RTM ${6 - c}` : 'hidden'}
                                {isLk ? ' 🔒' : ''}
                            </div>
                        );
                    })}
            </div>

            {myTeam ? (
                <div className="space-y-2">
                    <div className="text-xs font-bold">
                        Your 2026 Squad — Retained{' '}
                        <span className="text-amber-400">
                            {myRetList.length}/{maxRet} (₹{totalCost} Cr)
                        </span>{' '}
                        · RTM Cards: <span className="text-emerald-400">{6 - myRetList.length}</span>
                        {locked ? ' · 🔒 Locked' : ''}
                    </div>

                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
                        {squad26.map((p) => {
                            const choice = retention.find(
                                (x) => x.team === myTeam && x.pid === p.id
                            )?.choice;
                            const retIdx = myRetList.findIndex((x) => x.pid === p.id);
                            return (
                                <div
                                    key={p.id}
                                    className="app-soft flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-bold">
                                            {p.name}
                                            {retIdx > -1 && (
                                                <span className="ml-1 text-amber-400">
                                                    (₹{slabs[retIdx]} Cr)
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[11px] text-[var(--text-muted)]">
                                            {p.role}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={locked}
                                        onClick={() => void retainPick(p.id, 'retain')}
                                        className={`rounded-lg px-2.5 py-1.5 font-bold active:scale-95 disabled:opacity-40 ${choice === 'retain'
                                                ? 'bg-emerald-500 text-slate-950'
                                                : 'bg-black/25 text-[var(--text-main)]'
                                            }`}
                                    >
                                        Retain
                                    </button>
                                    <button
                                        type="button"
                                        disabled={locked}
                                        onClick={() => void retainPick(p.id, 'release')}
                                        className={`rounded-lg px-2.5 py-1.5 font-bold active:scale-95 disabled:opacity-40 ${choice === 'release'
                                                ? 'bg-red-500 text-white'
                                                : 'bg-black/25 text-[var(--text-main)]'
                                            }`}
                                    >
                                        Release
                                    </button>
                                </div>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        disabled={locked}
                        onClick={() => void lockRetention()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3 text-sm font-extrabold text-slate-950 active:scale-[0.98] disabled:opacity-45"
                    >
                        <Lock className="h-4 w-4" />
                        {locked ? 'Choices Locked' : 'Lock My Choices'}
                    </button>
                </div>
            ) : (
                <p className="text-xs text-[var(--text-muted)]">
                    Spectating the retention phase…
                </p>
            )}

            {isHost() && (
                <button
                    type="button"
                    onClick={() => void finishRetentionAndStart()}
                    className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98]"
                >
                    Finish Retention → Start Mega Auction
                </button>
            )}
        </div>
    );
}