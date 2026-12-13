import { Bot } from 'lucide-react';
import { getSquad, useAuctionStore } from '../store/useAuctionStore';
import { formatCr, TEAM_COLORS, TEAMS } from '../types/auction';

export function AiStatusBanner() {
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);

    if (!room || room.status === 'lobby' || room.status === 'ended') return null;
    const isAiActive = room.mode === 'ai' || Boolean(room.ai_enabled);
    if (!isAiActive) return null;

    const activeMembers = members.filter((m) => !m.removed && m.team) 
    const aiTeams = TEAMS.filter(
        (t) => !activeMembers.some((m) => m.team === t)
    );

    if (!aiTeams.length) return null;

    return (
        <div className="app-soft rounded-xl border-amber-400/35 px-2.5 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-300">
                    <Bot className="h-3.5 w-3.5" />
                    AI Controlling {aiTeams.length} Franchise{aiTeams.length > 1 ? 's' : ''}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                    All 280 Players • Live Auto-Bid
                </span>
            </div>

            <div className="no-scrollbar mt-1.5 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap">
                {aiTeams.map((t) => {
                    const rt = roomTeams.find((x) => x.team === t);
                    const count = getSquad(roomPlayers, t).length;
                    return (
                        <span
                            key={t}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black/30 px-2 py-0.5 text-[11px]"
                        >
                            <span
                                className="rounded px-1 font-extrabold text-white"
                                style={{ backgroundColor: TEAM_COLORS[t] }}
                            >
                                {t}
                            </span>
                            <span className="font-bold text-emerald-400">
                                {formatCr(Number(rt?.purse ?? 120))}
                            </span>
                            <span className="text-[var(--text-muted)]">({count})</span>
                        </span>
                    );
                })}
            </div>
        </div>
    );
}