import { useState } from 'react';
import {
    ChevronDown,
    ChevronUp,
    Image as ImageIcon,
    Share2,
    Trophy,
    Zap,
} from 'lucide-react';
import { audio } from '../lib/audio';
import {
    downloadPitchPosterPng,
    downloadSquadPosterPng,
    exportAuctionCsv,
} from '../lib/posters';
import {
    getSquad,
    getTeamCounts,
    getTeamRtm,
    rateTeam,
    useAuctionStore,
} from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_CITIES,
    TEAM_COLORS,
    TEAMS,
    type Player,
    type TeamCode,
} from '../types/auction';

const ROLE_GROUPS: Array<{ title: string; match: (role: string) => boolean }> = [
    { title: '🏏 BATTERS', match: (r) => r === 'Batter' || r === 'BAT' },
    { title: '🧤 WICKET-KEEPERS', match: (r) => r === 'WK-Batter' || r === 'WK' },
    { title: '⚡ ALL-ROUNDERS', match: (r) => r === 'All-rounder' || r === 'AR' },
    { title: '🎯 BOWLERS', match: (r) => /^Bowler/.test(r) || r === 'BOWL' },
    {
        title: '❓ OTHER',
        match: (r) =>
            ![
                'Batter',
                'BAT',
                'WK-Batter',
                'WK',
                'All-rounder',
                'AR',
                'Bowler (pace)',
                'Bowler (spin)',
                'BOWL',
            ].includes(r),
    },
];

function PitchFormation({
    team,
    xi,
}: {
    team: TeamCode;
    xi: (number | string)[];
}) {
    const playersMap = useAuctionStore((s) => s.playersMap);
    const cap = useAuctionStore((s) => s.cap)[team];
    const vc = useAuctionStore((s) => s.vc)[team];

    if (!xi.length) return null;

    const objs = xi
        .map((id) => playersMap[String(id)])
        .filter((p): p is Player => Boolean(p));

    const bats = objs.filter(
        (p) =>
            p.role === 'Batter' ||
            p.role === 'BAT' ||
            p.role === 'WK-Batter' ||
            p.role === 'WK'
    );
    const ars = objs.filter((p) => p.role === 'All-rounder' || p.role === 'AR');
    const bowls = objs.filter(
        (p) =>
            /^Bowler/.test(p.role) ||
            p.role === 'BOWL' ||
            !['Batter', 'BAT', 'WK-Batter', 'WK', 'All-rounder', 'AR'].includes(p.role)
    );

    const renderNode = (p: Player) => (
        <div
            key={String(p.id)}
            className="rounded-lg border border-amber-400/70 bg-[#050a18]/90 px-2 py-1 text-center text-[11px] font-bold text-white shadow-sm"
        >
            <div>
                {p.name}
                {String(p.id) === String(cap) && (
                    <span className="ml-1 text-amber-400">(C)</span>
                )}
                {String(p.id) === String(vc) && (
                    <span className="ml-1 text-emerald-400">(VC)</span>
                )}
            </div>
            <div className="text-[9.5px] font-semibold text-slate-400">
                {p.role === 'WK-Batter' || p.role === 'WK'
                    ? 'WK'
                    : p.role === 'Batter' || p.role === 'BAT'
                        ? 'BAT'
                        : p.role === 'All-rounder' || p.role === 'AR'
                            ? 'AR'
                            : p.role === 'Bowler (spin)'
                                ? 'SPIN'
                                : 'PACE'}
                {p.country !== 'India' ? ' · ✈️' : ''}
            </div>
        </div>
    );

    return (
        <div className="relative my-2 overflow-hidden rounded-2xl border-2 border-white/25 bg-[radial-gradient(ellipse_at_center,#166534_0%,#14532d_55%,#052e16_100%)] p-2.5">
            <div className="pointer-events-none absolute top-[12%] bottom-[12%] left-1/2 w-7 -translate-x-1/2 rounded border border-white/20 bg-amber-200/20" />
            {bats.length > 0 && (
                <div className="relative z-10 my-1">
                    <div className="text-center text-[9.5px] font-extrabold tracking-widest text-emerald-200">
                        BATTERS &amp; WICKET-KEEPER ({bats.length})
                    </div>
                    <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                        {bats.map(renderNode)}
                    </div>
                </div>
            )}
            {ars.length > 0 && (
                <div className="relative z-10 my-1.5">
                    <div className="text-center text-[9.5px] font-extrabold tracking-widest text-emerald-200">
                        ALL-ROUNDERS ({ars.length})
                    </div>
                    <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                        {ars.map(renderNode)}
                    </div>
                </div>
            )}
            {bowls.length > 0 && (
                <div className="relative z-10 my-1">
                    <div className="text-center text-[9.5px] font-extrabold tracking-widest text-emerald-200">
                        BOWLING ATTACK ({bowls.length})
                    </div>
                    <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                        {bowls.map(renderNode)}
                    </div>
                </div>
            )}
        </div>
    );
}

export function SquadsPanel() {
    const code = useAuctionStore((s) => s.code);
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const retention = useAuctionStore((s) => s.retention);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const onlineUids = useAuctionStore((s) => s.onlineUids);

    const xiMap = useAuctionStore((s) => s.xi);
    const impMap = useAuctionStore((s) => s.imp);
    const capMap = useAuctionStore((s) => s.cap);
    const vcMap = useAuctionStore((s) => s.vc);
    const simResult = useAuctionStore((s) => s.simResult);

    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const toggleXI = useAuctionStore((s) => s.toggleXI);
    const toggleImp = useAuctionStore((s) => s.toggleImp);
    const setCaptain = useAuctionStore((s) => s.setCaptain);
    const setViceCaptain = useAuctionStore((s) => s.setViceCaptain);
    const autoPickXI = useAuctionStore((s) => s.autoPickXI);
    const runSeasonSim = useAuctionStore((s) => s.runSeasonSim);
    const pushToast = useAuctionStore((s) => s.pushToast);

    const myTeam = getMyTeam();
    const [expanded, setExpanded] = useState<Partial<Record<TeamCode, boolean>>>(
        () => (myTeam ? { [myTeam]: true } : { CSK: true })
    );
    const [showMatrix, setShowMatrix] = useState(false);
    const [showCompare, setShowCompare] = useState(false);
    const [showSim, setShowSim] = useState(room?.status === 'ended');
    const [cmpA, setCmpA] = useState<TeamCode>(myTeam || 'CSK');
    const [cmpB, setCmpB] = useState<TeamCode>(myTeam === 'MI' ? 'RCB' : 'MI');

    if (!room || !code) return null;

    const activeTeamsCount = TEAMS.filter(
        (t) => getSquad(roomPlayers, t).length > 0
    ).length;

    const rankedTeams = TEAMS.map((t) => {
        const rt = roomTeams.find((x) => x.team === t);
        return {
            team: t,
            member: members.find((m) => m.team === t && !m.removed),
            counts: getTeamCounts(roomPlayers, playersMap, t),
            purse: Number(rt?.purse ?? 120),
            ...rateTeam(roomPlayers, playersMap, t, retention),
        };
    })
        .filter((x) => x.counts.n > 0)
        .sort((a, b) => b.score - a.score || b.purse - a.purse);

    const buildCompareStats = (t: TeamCode) => {
        const s = getSquad(roomPlayers, t);
        const rt = roomTeams.find((x) => x.team === t);
        const c = getTeamCounts(roomPlayers, playersMap, t);
        const sc = rateTeam(roomPlayers, playersMap, t, retention);
        const top = s.slice().sort((a, b) => Number(b.price) - Number(a.price))[0];
        return {
            purse: formatCr(Number(rt?.purse ?? 120)),
            score: `${sc.score}/100`,
            sq: `${c.n}/25`,
            os: `${c.os}/8`,
            roles: `${c.bat}B / ${c.wk}W / ${c.ar}A / ${c.pace}P+${c.spin}S`,
            top: top ? `${playersMap[String(top.pid)]?.name} (${formatCr(top.price)})` : '—',
        };
    };

    const infoA = buildCompareStats(cmpA);
    const infoB = buildCompareStats(cmpB);

    const shareSquadText = (t: TeamCode) => {
        const s = getSquad(roomPlayers, t);
        const rt = roomTeams.find((x) => x.team === t);
        const validXi = (xiMap[t] || []).filter((id) =>
            s.some((x) => String(x.pid) === String(id))
        );
        const text =
            `${t} ${TEAM_CITIES[t]} — IPL Auction ${code}\n` +
            `Purse ${formatCr(Number(rt?.purse ?? 120))} · ${s.length} players\n` +
            (validXi.length
                ? `Playing XI:\n${validXi
                    .map(
                        (id, i) =>
                            `${i + 1}. ${playersMap[String(id)]?.name}${String(id) === String(capMap[t])
                                ? ' (C)'
                                : String(id) === String(vcMap[t])
                                    ? ' (VC)'
                                    : ''
                            }`
                    )
                    .join('\n')}\n\n`
                : '') +
            s
                .map((x) => `• ${playersMap[String(x.pid)]?.name} ${Number(x.price).toFixed(1)} Cr`)
                .join('\n');

        if (navigator.share) {
            void navigator.share({ text }).catch(() => { });
        } else if (navigator.clipboard) {
            void navigator.clipboard.writeText(text).then(() =>
                pushToast('📋 Squad copied to clipboard!', 'success')
            );
        }
    };

    const simChamp = (simResult?.champ || simResult?.champion) as TeamCode | undefined;
    const simTable: Array<{
        t: TeamCode;
        p: number;
        w: number;
        l: number;
        pts: number;
        nrr: number;
    }> = simResult?.table
            ? simResult.table
            : (simResult?.standings ?? []).map((row: any) => ({
                t: row.team as TeamCode,
                p: 14,
                w: Math.floor(Number(row.points ?? 0) / 2),
                l: 14 - Math.floor(Number(row.points ?? 0) / 2),
                pts: Number(row.points ?? 0),
                nrr: Number(((Number(row.rating ?? 75) - 75) / 10).toFixed(2)),
            }));
    const simPlayoffs: Array<{
        stage: string;
        teamA: TeamCode;
        teamB: TeamCode;
        winner: TeamCode;
        isFinal?: boolean;
    }> = simResult?.playoffs ?? [];

    return (
        <div className="space-y-2.5">
            {/* End-of-Auction Leaderboard & Banter Awards */}
            {room.status === 'ended' && rankedTeams.length > 0 && (
                <div className="app-card-accent space-y-2 rounded-2xl p-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-amber-400">
                            🏆 Franchise Balance Leaderboard
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                exportAuctionCsv(code, roomPlayers, playersMap);
                                pushToast('📥 CSV downloaded!', 'success');
                            }}
                            className="app-soft rounded-lg px-2.5 py-1 text-[11px] font-bold text-amber-300"
                        >
                            📥 Export CSV
                        </button>
                    </div>
                    <div className="space-y-1">
                        {rankedTeams.map((row, idx) => (
                            <div
                                key={row.team}
                                className="app-soft flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs"
                            >
                                <span className="w-6 font-extrabold">
                                    {['🥇', '🥈', '🥉'][idx] ?? `#${idx + 1}`}
                                </span>
                                <span
                                    className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                    style={{ backgroundColor: TEAM_COLORS[row.team] }}
                                >
                                    {row.team}
                                </span>
                                <span className="min-w-0 flex-1 truncate">
                                    <b>{row.member?.name || TEAM_CITIES[row.team]}</b>{' '}
                                    <span className="text-[var(--text-muted)]">
                                        ({row.counts.n} pl · {formatCr(row.purse)})
                                    </span>
                                </span>
                                <span className="font-extrabold text-amber-400">
                                    {row.score}/100
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 10-Team Purse & Slots Matrix */}
            <div className="app-card rounded-2xl p-3">
                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        setShowMatrix((v) => !v);
                    }}
                    className="flex w-full items-center justify-between text-xs font-extrabold"
                >
                    <span>📊 All 10 Teams Purse &amp; Slots Matrix</span>
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        {showMatrix ? 'Hide' : 'Show'}
                        {showMatrix ? (
                            <ChevronUp className="h-4 w-4" />
                        ) : (
                            <ChevronDown className="h-4 w-4" />
                        )}
                    </span>
                </button>

                {showMatrix && (
                    <div className="mt-2 overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                            <thead>
                                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                                    <th className="py-1.5">Team</th>
                                    <th className="py-1.5">Purse</th>
                                    <th className="py-1.5">Squad</th>
                                    <th className="py-1.5">OS</th>
                                    {room.mode === 'm2' && <th className="py-1.5">RTM</th>}
                                    <th className="py-1.5">Score</th>
                                </tr>
                            </thead>
                            <tbody>
                                {TEAMS.map((t) => {
                                    const rt = roomTeams.find((x) => x.team === t);
                                    const c = getTeamCounts(roomPlayers, playersMap, t);
                                    const sc = rateTeam(roomPlayers, playersMap, t, retention);
                                    return (
                                        <tr
                                            key={t}
                                            className="border-b border-[var(--border-subtle)]/50"
                                        >
                                            <td className="py-1.5">
                                                <span
                                                    className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                                    style={{ backgroundColor: TEAM_COLORS[t] }}
                                                >
                                                    {t}
                                                </span>
                                            </td>
                                            <td className="py-1.5 font-bold text-emerald-400">
                                                {formatCr(Number(rt?.purse ?? 120))}
                                            </td>
                                            <td className="py-1.5">{c.n}/25</td>
                                            <td className="py-1.5">{c.os}/8</td>
                                            {room.mode === 'm2' && (
                                                <td className="py-1.5 font-bold text-amber-400">
                                                    {rt?.rtm ?? getTeamRtm(roomTeams, t, retention)}
                                                </td>
                                            )}
                                            <td className="py-1.5 font-extrabold">{sc.score}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Head-to-Head Franchise Comparison */}
            <div className="app-card rounded-2xl p-3">
                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        setShowCompare((v) => !v);
                    }}
                    className="flex w-full items-center justify-between text-xs font-extrabold"
                >
                    <span>⚔️ Compare Two Franchises</span>
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        {showCompare ? 'Hide' : 'Show'}
                        {showCompare ? (
                            <ChevronUp className="h-4 w-4" />
                        ) : (
                            <ChevronDown className="h-4 w-4" />
                        )}
                    </span>
                </button>

                {showCompare && (
                    <div className="mt-2.5 space-y-2">
                        <div className="flex items-center gap-2">
                            <select
                                value={cmpA}
                                onChange={(e) => setCmpA(e.target.value as TeamCode)}
                                className="app-soft flex-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold"
                            >
                                {TEAMS.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                            <span className="text-xs font-extrabold text-amber-400">VS</span>
                            <select
                                value={cmpB}
                                onChange={(e) => setCmpB(e.target.value as TeamCode)}
                                className="app-soft flex-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold"
                            >
                                {TEAMS.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <table className="w-full text-xs">
                            <tbody>
                                <tr className="border-b border-[var(--border-subtle)]/60">
                                    <td className="py-1.5 font-bold text-emerald-400">
                                        {infoA.purse}
                                    </td>
                                    <td className="py-1.5 text-center text-[var(--text-muted)]">
                                        Purse
                                    </td>
                                    <td className="py-1.5 text-right font-bold text-emerald-400">
                                        {infoB.purse}
                                    </td>
                                </tr>
                                <tr className="border-b border-[var(--border-subtle)]/60">
                                    <td className="py-1.5 font-bold text-amber-400">
                                        {infoA.score}
                                    </td>
                                    <td className="py-1.5 text-center text-[var(--text-muted)]">
                                        Rating
                                    </td>
                                    <td className="py-1.5 text-right font-bold text-amber-400">
                                        {infoB.score}
                                    </td>
                                </tr>
                                <tr className="border-b border-[var(--border-subtle)]/60">
                                    <td className="py-1.5">
                                        {infoA.sq} · OS {infoA.os}
                                    </td>
                                    <td className="py-1.5 text-center text-[var(--text-muted)]">
                                        Squad / OS
                                    </td>
                                    <td className="py-1.5 text-right">
                                        {infoB.sq} · OS {infoB.os}
                                    </td>
                                </tr>
                                <tr className="border-b border-[var(--border-subtle)]/60">
                                    <td className="py-1.5">{infoA.roles}</td>
                                    <td className="py-1.5 text-center text-[var(--text-muted)]">
                                        Balance
                                    </td>
                                    <td className="py-1.5 text-right">{infoB.roles}</td>
                                </tr>
                                <tr>
                                    <td className="max-w-[115px] truncate py-1.5">{infoA.top}</td>
                                    <td className="py-1.5 text-center text-[var(--text-muted)]">
                                        Top Buy
                                    </td>
                                    <td className="max-w-[115px] truncate py-1.5 text-right">
                                        {infoB.top}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* IPL Season & Playoffs Simulator */}
            {activeTeamsCount >= 2 && (
                <div className="app-card rounded-2xl p-3">
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setShowSim((v) => !v);
                        }}
                        className="flex w-full items-center justify-between text-xs font-extrabold"
                    >
                        <span className="inline-flex items-center gap-1.5">
                            <Trophy className="h-4 w-4 text-amber-400" />
                            IPL Season &amp; Playoffs Simulator
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                            {showSim ? 'Hide' : 'Open'}
                            {showSim ? (
                                <ChevronUp className="h-4 w-4" />
                            ) : (
                                <ChevronDown className="h-4 w-4" />
                            )}
                        </span>
                    </button>

                    {showSim && (
                        <div className="mt-2.5 space-y-2.5">
                            {simResult && simChamp ? (
                                <>
                                    <div className="rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-500/20 to-emerald-500/15 p-3 text-center">
                                        <div className="text-[10px] font-extrabold tracking-widest text-amber-300">
                                            SIMULATED IPL CHAMPION
                                        </div>
                                        <div className="font-display mt-1 text-3xl font-bold text-amber-400">
                                            🏆 {simChamp} — {TEAM_CITIES[simChamp]}
                                        </div>
                                    </div>

                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead>
                                                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                                                    <th className="py-1">#</th>
                                                    <th className="py-1">Team</th>
                                                    <th className="py-1">P</th>
                                                    <th className="py-1">W</th>
                                                    <th className="py-1">L</th>
                                                    <th className="py-1">Pts</th>
                                                    <th className="py-1">NRR</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {simTable.map((row, idx) => (
                                                    <tr
                                                        key={row.t}
                                                        className="border-b border-[var(--border-subtle)]/50"
                                                    >
                                                        <td className="py-1">{idx + 1}</td>
                                                        <td className="py-1">
                                                            <span
                                                                className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                                                style={{ backgroundColor: TEAM_COLORS[row.t] }}
                                                            >
                                                                {row.t}
                                                            </span>
                                                        </td>
                                                        <td className="py-1">{row.p}</td>
                                                        <td className="py-1 font-bold text-emerald-400">
                                                            {row.w}
                                                        </td>
                                                        <td className="py-1">{row.l}</td>
                                                        <td className="py-1 font-bold text-amber-400">
                                                            {row.pts}
                                                        </td>
                                                        <td className="py-1">
                                                            {row.nrr >= 0 ? '+' : ''}
                                                            {row.nrr.toFixed(2)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {simPlayoffs.length > 0 && (
                                        <div className="space-y-1 text-xs">
                                            {simPlayoffs.map((m, idx) => (
                                                <div
                                                    key={idx}
                                                    className={`rounded-lg px-2.5 py-1.5 ${m.isFinal
                                                            ? 'border border-amber-400 bg-amber-500/20 font-extrabold'
                                                            : 'app-soft'
                                                        }`}
                                                >
                                                    <b>{m.stage}:</b> {m.teamA} vs {m.teamB} →{' '}
                                                    <span className="font-extrabold text-emerald-400">
                                                        {m.winner}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p className="text-xs text-[var(--text-muted)]">
                                    Pit your drafted squads against each other in a full double
                                    round-robin IPL League + Playoffs simulation!
                                </p>
                            )}

                            <button
                                type="button"
                                onClick={runSeasonSim}
                                className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-2.5 text-xs font-extrabold text-slate-950 active:scale-[0.98]"
                            >
                                {simResult
                                    ? '🔄 Re-Simulate IPL Season'
                                    : '🏆 Simulate IPL Season & Playoffs'}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* All 10 Franchise Squad Accordions */}
            {TEAMS.map((t) => {
                const owner = members.find((m) => m.team === t && !m.removed);
                const rt = roomTeams.find((x) => x.team === t);
                const squad = getSquad(roomPlayers, t);
                const counts = getTeamCounts(roomPlayers, playersMap, t);
                const rating = rateTeam(roomPlayers, playersMap, t, retention);
                const spent = squad.reduce<number>((acc, x) => acc + Number(x.price), 0);
                const isOpen = Boolean(expanded[t]);
                const online = Boolean(owner && onlineUids.includes(owner.uid));

                const validXi = (xiMap[t] || []).filter((id) =>
                    squad.some((x) => String(x.pid) === String(id))
                );
                const validImp = (impMap[t] || []).filter((id) =>
                    squad.some((x) => String(x.pid) === String(id))
                );
                const xiOs = validXi.filter(
                    (id) => playersMap[String(id)]?.country !== 'India'
                ).length;

                const validXiNums = validXi.map((id) => Number(id));
                const capNum =
                    capMap[t] !== null && capMap[t] !== undefined
                        ? Number(capMap[t])
                        : undefined;
                const vcNum =
                    vcMap[t] !== null && vcMap[t] !== undefined
                        ? Number(vcMap[t])
                        : undefined;

                return (
                    <div key={t} className="app-card rounded-2xl p-3">
                        <button
                            type="button"
                            onClick={() => {
                                audio.click();
                                setExpanded((prev) => ({ ...prev, [t]: !prev[t] }));
                            }}
                            className="flex w-full items-center gap-2 text-left text-xs"
                        >
                            <span className={online ? 'text-emerald-400' : 'text-slate-500'}>
                                ●
                            </span>
                            <span className="truncate font-semibold">
                                {owner ? (
                                    owner.name
                                ) : (
                                    <i className="text-[var(--text-muted)]">open</i>
                                )}
                                {owner && owner.uid === room.admin && (
                                    <span className="ml-1 rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-violet-300">
                                        HOST
                                    </span>
                                )}
                            </span>
                            <div className="flex-1" />
                            <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                                style={{ backgroundColor: TEAM_COLORS[t] }}
                            >
                                {t}
                            </span>
                            <b className="hidden sm:inline">{TEAM_CITIES[t]}</b>
                            <span className="text-[var(--text-muted)]">
                                {squad.length} pl · {rating.score}/100
                            </span>
                            {isOpen ? (
                                <ChevronUp className="h-4 w-4 shrink-0" />
                            ) : (
                                <ChevronDown className="h-4 w-4 shrink-0" />
                            )}
                        </button>

                        {isOpen && (
                            <div className="mt-2.5 space-y-2.5 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                                <div className="text-[var(--text-muted)]">
                                    Purse:{' '}
                                    <b className="text-emerald-400">
                                        {formatCr(Number(rt?.purse ?? 120))}
                                    </b>{' '}
                                    · Spent: <b className="text-amber-400">{formatCr(spent)}</b> ·
                                    Squad:{' '}
                                    <b
                                        className={
                                            counts.n < 18 ? 'text-red-400' : 'text-[var(--text-main)]'
                                        }
                                    >
                                        {counts.n}/25
                                    </b>{' '}
                                    · OS: {counts.os}/8
                                    {room.mode === 'm2' && (
                                        <>
                                            {' '}
                                            ·{' '}
                                            <b className="text-amber-400">
                                                ⚡ RTM {rt?.rtm ?? getTeamRtm(roomTeams, t, retention)}
                                            </b>
                                        </>
                                    )}{' '}
                                    · {rating.grade}
                                </div>

                                {/* Playing XI & Pitch View */}
                                {squad.length > 0 && (
                                    <div className="app-soft space-y-2 rounded-xl p-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <b>
                                                🏏 Playing XI ({validXi.length}/11 · OS {xiOs}/4) &amp;
                                                Impact ({validImp.length}/4)
                                            </b>
                                            <button
                                                type="button"
                                                onClick={() => autoPickXI(t)}
                                                className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2 py-1 text-[11px] font-extrabold text-amber-300 active:scale-95"
                                            >
                                                <Zap className="h-3 w-3" />
                                                Auto-Pick XI
                                            </button>
                                        </div>

                                        <PitchFormation team={t} xi={validXi} />

                                        {validImp.length > 0 && (
                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                Impact Subs:{' '}
                                                {validImp
                                                    .map((id) => playersMap[String(id)]?.name)
                                                    .join(', ')}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Categorized Roster */}
                                {squad.length === 0 ? (
                                    <p className="text-[var(--text-muted)]">
                                        No players acquired yet.
                                    </p>
                                ) : (
                                    ROLE_GROUPS.map((grp) => {
                                        const list = squad.filter((x) =>
                                            grp.match(playersMap[String(x.pid)]?.role || '')
                                        );
                                        if (!list.length) return null;
                                        return (
                                            <div key={grp.title} className="space-y-1">
                                                <div className="font-extrabold text-amber-400">
                                                    {grp.title} ({list.length})
                                                </div>
                                                {list.map((row) => {
                                                    const p = playersMap[String(row.pid)];
                                                    const inXi = validXi.some(
                                                        (id) => String(id) === String(row.pid)
                                                    );
                                                    const inSub = validImp.some(
                                                        (id) => String(id) === String(row.pid)
                                                    );
                                                    const isC = String(capMap[t]) === String(row.pid);
                                                    const isVC = String(vcMap[t]) === String(row.pid);
                                                    return (
                                                        <div
                                                            key={String(row.pid)}
                                                            className="app-soft flex items-center gap-1.5 rounded-xl px-2.5 py-1.5"
                                                        >
                                                            <span className="min-w-0 flex-1 truncate font-semibold">
                                                                {p?.name}{' '}
                                                                {p && p.country !== 'India' ? '🌐' : ''}
                                                            </span>
                                                            <span className="font-bold text-emerald-400">
                                                                {Number(row.price).toFixed(1)} Cr
                                                            </span>
                                                            {inXi && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setCaptain(t, row.pid)}
                                                                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${isC
                                                                                ? 'bg-amber-400 text-slate-950'
                                                                                : 'bg-black/30'
                                                                            }`}
                                                                    >
                                                                        C
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setViceCaptain(t, row.pid)}
                                                                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${isVC
                                                                                ? 'bg-emerald-400 text-slate-950'
                                                                                : 'bg-black/30'
                                                                            }`}
                                                                    >
                                                                        VC
                                                                    </button>
                                                                </>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleXI(t, row.pid)}
                                                                className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${inXi
                                                                        ? 'bg-emerald-500 text-slate-950'
                                                                        : 'bg-black/30'
                                                                    }`}
                                                            >
                                                                {inXi ? '✅ XI' : '+XI'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleImp(t, row.pid)}
                                                                className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${inSub
                                                                        ? 'bg-sky-400 text-slate-950'
                                                                        : 'bg-black/30'
                                                                    }`}
                                                            >
                                                                {inSub ? '⚡ SUB' : '+SUB'}
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })
                                )}

                                {/* Export & Share Bar */}
                                {squad.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                audio.click();
                                                downloadSquadPosterPng({
                                                    code,
                                                    team: t,
                                                    squad,
                                                    roomTeam: rt,
                                                    counts,
                                                    rating,
                                                    xi: validXiNums,
                                                    cap: capNum,
                                                    vc: vcNum,
                                                    playersMap,
                                                });
                                                pushToast('🖼️ Squad Poster PNG downloaded!', 'success');
                                            }}
                                            className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold active:scale-95"
                                        >
                                            <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
                                            Poster PNG
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                audio.click();
                                                const ok = downloadPitchPosterPng({
                                                    code,
                                                    team: t,
                                                    squad,
                                                    rating,
                                                    xi: validXiNums,
                                                    cap: capNum,
                                                    vc: vcNum,
                                                    playersMap,
                                                });
                                                if (!ok) {
                                                    pushToast(
                                                        'Pick your Playing XI (or tap ⚡ Auto-Pick XI) first!',
                                                        'error'
                                                    );
                                                } else {
                                                    pushToast('🏟️ Pitch XI PNG downloaded!', 'success');
                                                }
                                            }}
                                            className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold active:scale-95"
                                        >
                                            🏟️ Pitch PNG
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => shareSquadText(t)}
                                            className="app-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold active:scale-95"
                                        >
                                            <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                                            Share
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}