import { Bot, UserCheck, UserPlus } from 'lucide-react';
import { audio } from '../lib/audio';
import { getSquad, useAuctionStore } from '../store/useAuctionStore';
import { formatCr, TEAM_COLORS, TEAMS, type TeamCode } from '../types/auction';

export function AiTakeoverBanner() {
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const getMyMember = useAuctionStore((s) => s.getMyMember);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const pickTeam = useAuctionStore((s) => s.pickTeam);
    const openDialog = useAuctionStore((s) => s.openDialog);

    if (!room || room.status === 'lobby' || room.status === 'ended') return null;
    const isAiRoom = room.mode === 'ai' || Boolean(room.ai_enabled);
    if (!isAiRoom) return null;

    const activeMembers = members.filter((m) => !m.removed && m.team);
    const aiTeams = TEAMS.filter(
        (t) => !activeMembers.some((m) => m.team === t)
    );
    const humanCount = TEAMS.length - aiTeams.length;
    const me = getMyMember();
    const myTeam = getMyTeam();
    const canTakeOver = Boolean(me && !myTeam && aiTeams.length > 0);

    if (!aiTeams.length) return null;

    const handleClaimAiTeam = (team: TeamCode) => {
        const rt = roomTeams.find((x) => x.team === team);
        const count = getSquad(roomPlayers, team).length;
        openDialog({
            mode: 'confirm',
            title: `Take Over ${team} from AI?`,
            message: `You will inherit ${team}'s live purse (${formatCr(
                Number(rt?.purse ?? 120)
            )}) and ${count} drafted player${count === 1 ? '' : 's'}. AI will stop bidding for ${team} immediately.`,
            confirmLabel: `Claim ${team}`,
            onConfirm: async () => {
                audio.click();
                await pickTeam(team);
            },
        });
    };

    return (
        <div className="app-soft space-y-2 rounded-xl border border-amber-400/40 px-2.5 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-300">
                    <Bot className="h-3.5 w-3.5" />
                    👤 {humanCount} Online + 🤖 {aiTeams.length} AI Active
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                    {canTakeOver ? (
                        <>
                            <UserPlus className="h-3 w-3" />
                            Tap any AI team to take over
                        </>
                    ) : (
                        <>
                            <UserCheck className="h-3 w-3" />
                            Friends can join &amp; claim AI anytime
                        </>
                    )}
                </span>
            </div>

            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto whitespace-nowrap">
                {aiTeams.map((t) => {
                    const rt = roomTeams.find((x) => x.team === t);
                    const count = getSquad(roomPlayers, t).length;
                    return canTakeOver ? (
                        <button
                            key={t}
                            type="button"
                            onClick={() => handleClaimAiTeam(t)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-950/50 px-2 py-1 text-[11px] font-bold transition active:scale-95"
                        >
                            <span
                                className="rounded px-1 font-extrabold text-white"
                                style={{ backgroundColor: TEAM_COLORS[t] }}
                            >
                                {t}
                            </span>
                            <span className="text-emerald-300">
                                {formatCr(Number(rt?.purse ?? 120))}
                            </span>
                            <span className="text-[var(--text-muted)]">({count})</span>
                            <span className="rounded bg-emerald-500 px-1 text-[10px] font-extrabold text-slate-950">
                                TAKE OVER
                            </span>
                        </button>
                    ) : (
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