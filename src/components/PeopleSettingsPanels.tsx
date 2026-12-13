import { Pause, Play, SkipForward, Square } from 'lucide-react';
import { useAuctionStore } from '../store/useAuctionStore';
import {
    RET_PLANS,
    TEAM_COLORS,
    type RetentionPlanKey,
} from '../types/auction';

export function PeoplePanel() {
    const uid = useAuctionStore((s) => s.uid);
    const members = useAuctionStore((s) => s.members);
    const onlineUids = useAuctionStore((s) => s.onlineUids);
    const isHost = useAuctionStore((s) => s.isHost);
    const removeMember = useAuctionStore((s) => s.removeMember);
    const transferTeam = useAuctionStore((s) => s.transferTeam);
    const openDialog = useAuctionStore((s) => s.openDialog);

    const active = members.filter((m) => !m.removed);
    const spectators = active.filter((m) => !m.team);
    const host = isHost();

    return (
        <div className="app-card space-y-2 rounded-2xl p-3 text-xs">
            <div className="flex items-center justify-between">
                <b className="text-amber-400">👥 Participants</b>
                <span className="text-[var(--text-muted)]">
                    🟢 {onlineUids.length} online / {active.length} total
                </span>
            </div>

            <div className="space-y-1.5">
                {active.map((m) => (
                    <div
                        key={m.uid}
                        className="app-soft flex flex-wrap items-center gap-2 rounded-xl px-2.5 py-2"
                    >
                        <span>{onlineUids.includes(m.uid) ? '🟢' : '⚪'}</span>
                        <b>{m.name}</b>
                        {m.team ? (
                            <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                style={{ backgroundColor: TEAM_COLORS[m.team] }}
                            >
                                {m.team}
                            </span>
                        ) : (
                            <span className="text-[var(--text-muted)]">spectator</span>
                        )}
                        <div className="flex-1" />

                        {host && m.team && spectators.length > 0 && (
                            <select
                                defaultValue=""
                                onChange={(e) => {
                                    if (e.target.value && m.team) {
                                        void transferTeam(m.team, e.target.value);
                                    }
                                }}
                                className="app-soft rounded-lg px-2 py-1 text-[11px]"
                            >
                                <option value="">Transfer…</option>
                                {spectators.map((sp) => (
                                    <option key={sp.uid} value={sp.uid}>
                                        {sp.name}
                                    </option>
                                ))}
                            </select>
                        )}

                        {host && m.uid !== uid && (
                            <button
                                type="button"
                                onClick={() =>
                                    openDialog({
                                        mode: 'confirm',
                                        title: `Remove ${m.name}?`,
                                        message: 'They will be removed from this room.',
                                        confirmLabel: 'Remove',
                                        danger: true,
                                        onConfirm: () => removeMember(m.uid),
                                    })
                                }
                                className="rounded-lg bg-red-600/25 px-2.5 py-1 font-bold text-red-300"
                            >
                                Remove
                            </button>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

export function SettingsPanel() {
    const room = useAuctionStore((s) => s.room);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const selectedRetPlan = useAuctionStore((s) => s.selectedRetPlan);
    const isHost = useAuctionStore((s) => s.isHost);
    const setSelectedRetPlan = useAuctionStore((s) => s.setSelectedRetPlan);
    const updateSetting = useAuctionStore((s) => s.updateSetting);
    const hostControl = useAuctionStore((s) => s.hostControl);
    const openDialog = useAuctionStore((s) => s.openDialog);

    if (!room) return null;
    if (!isHost()) {
        return (
            <div className="app-card rounded-2xl p-4 text-center text-xs text-[var(--text-muted)]">
                Only the room host can adjust timer, bid cap, and auction controls.
            </div>
        );
    }

    const bidSec = Number(room.bid_sec || 6);
    const maxBid = Number(room.max_bid || 0);
    const curPlan = room.ret_plan || selectedRetPlan || '18_14_11_18_14_8';
    const pendingCount = roomPlayers.filter((x) => x.status === 'pending').length;

    return (
        <div className="space-y-2.5 text-xs">
            <div className="app-card space-y-3 rounded-2xl p-3">
                <div className="font-extrabold text-amber-400">
                    ⚙️ Room &amp; Auction Settings
                </div>

                <div>
                    <div className="mb-1 text-[var(--text-muted)]">
                        <b>Bid Timer</b> — takes effect immediately
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {[
                            [4, '4s Turbo'],
                            [6, '6s Fast'],
                            [8, '8s Normal'],
                            [10, '10s'],
                            [15, '15s'],
                        ].map(([val, label]) => (
                            <button
                                key={val}
                                type="button"
                                onClick={() => void updateSetting('bid_sec', val)}
                                className={`rounded-lg px-2.5 py-1.5 font-bold active:scale-95 ${bidSec === val
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'app-soft'
                                    }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                {room.mode === 'm2' && (
                    <div>
                        <div className="mb-1 text-[var(--text-muted)]">
                            <b>Retention &amp; RTM Slab Option</b>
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
                                    className={`rounded-lg px-2.5 py-1.5 font-bold active:scale-95 ${curPlan === key
                                            ? 'bg-amber-400 text-slate-950'
                                            : 'app-soft'
                                        }`}
                                >
                                    {RET_PLANS[key].label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div>
                    <div className="mb-1 text-[var(--text-muted)]">
                        <b>Max Bid Cap per Player (Cr)</b>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            [0, 'Unlimited'],
                            [15, '₹15 Cr'],
                            [20, '₹20 Cr'],
                            [25, '₹25 Cr'],
                            [30, '₹30 Cr'],
                        ].map(([val, label]) => (
                            <button
                                key={val}
                                type="button"
                                onClick={() => void updateSetting('max_bid', val)}
                                className={`rounded-lg px-2.5 py-1.5 font-bold active:scale-95 ${maxBid === val
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'app-soft'
                                    }`}
                            >
                                {label}
                            </button>
                        ))}
                        <input
                            type="number"
                            min={0}
                            step={0.5}
                            defaultValue={maxBid || ''}
                            placeholder="Custom Cr"
                            onBlur={(e) =>
                                void updateSetting('max_bid', Number(e.target.value) || 0)
                            }
                            className="app-soft w-24 rounded-lg px-2 py-1.5 font-bold"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                    {(
                        [
                            ['late_join', 'Late joining'],
                            ['spectators', 'Spectators'],
                            ['ret_visible', 'Show retentions live'],
                            ['listed', 'Show in open rooms'],
                        ] as const
                    ).map(([key, label]) => (
                        <label key={key} className="inline-flex items-center gap-1.5">
                            <input
                                type="checkbox"
                                checked={Boolean(room[key])}
                                onChange={(e) => void updateSetting(key, e.target.checked)}
                            />
                            <span>{label}</span>
                        </label>
                    ))}
                </div>
            </div>

            {room.status !== 'lobby' &&
                room.status !== 'ended' &&
                room.phase !== 'retention' && (
                    <div className="app-card space-y-2 rounded-2xl p-3">
                        <div className="flex items-center justify-between">
                            <b className="text-amber-400">Host Auction Controls</b>
                            <span className="text-[var(--text-muted)]">
                                {pendingCount} players left
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {room.status === 'paused' ? (
                                <button
                                    type="button"
                                    onClick={() => void hostControl('resume')}
                                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-2 font-extrabold text-slate-950"
                                >
                                    <Play className="h-3.5 w-3.5" /> Resume
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => void hostControl('pause')}
                                    className="app-soft inline-flex items-center gap-1 rounded-xl px-3.5 py-2 font-bold"
                                >
                                    <Pause className="h-3.5 w-3.5" /> Pause
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => void hostControl('skip')}
                                className="app-soft inline-flex items-center gap-1 rounded-xl px-3.5 py-2 font-bold"
                            >
                                <SkipForward className="h-3.5 w-3.5" /> Skip
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    openDialog({
                                        mode: 'confirm',
                                        title: 'End Auction?',
                                        message: 'Close bidding for all teams immediately?',
                                        confirmLabel: 'End Auction',
                                        danger: true,
                                        onConfirm: () => hostControl('end'),
                                    })
                                }
                                className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3.5 py-2 font-bold text-white"
                            >
                                <Square className="h-3.5 w-3.5" /> End
                            </button>
                        </div>
                    </div>
                )}
        </div>
    );
}