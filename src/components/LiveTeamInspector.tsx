import { useState } from 'react';
import { Eye, Layers, Shield, Users } from 'lucide-react';
import { auditSquad } from '../lib/aiBrain';
import { buildSquadAdvice } from '../lib/squadAdvisor';
import {
    formatCr,
    TEAM_COLORS,
    TEAM_NAMES,
    type Player,
    type TeamCode,
} from '../types/auction';
import { PlayerPhoto, TeamShield } from './PlayerPhoto';
import type { FranchiseOverviewData } from './FranchiseViews';

interface LiveTeamInspectorProps {
    franchises: FranchiseOverviewData[];
    myTeam: TeamCode | null;
    leadingBidder: TeamCode | null;
    passedTeams?: TeamCode[];
    onOpenFullModal: (team: TeamCode) => void;
}

export function LiveTeamInspector({
    franchises,
    myTeam,
    leadingBidder,
    passedTeams = [],
    onOpenFullModal,
}: LiveTeamInspectorProps) {
    const [view, setView] = useState<'table' | 'intel'>('table');
    const [inspectedTeam, setInspectedTeam] = useState<TeamCode>(
        myTeam || franchises[0]?.team || 'CSK'
    );

    const activeFranchise =
        franchises.find((f) => f.team === inspectedTeam) ||
        franchises.find((f) => f.team === myTeam) ||
        franchises[0];

    const rosterPlayers: Player[] = (activeFranchise?.squad ?? [])
        .map((s) => s.player)
        .filter((p): p is Player => Boolean(p));
    const audit = auditSquad(rosterPlayers);
    const advice = buildSquadAdvice(audit, activeFranchise?.purse ?? 120);
    const accent = activeFranchise ? TEAM_COLORS[activeFranchise.team] : '#00b8ff';

    const openTeamIntel = (team: TeamCode) => {
        setInspectedTeam(team);
        setView('intel');
    };

    return (
        <aside className="ipl-panel-accent flex flex-col overflow-hidden lg:col-span-4">
            {/* TOP SWITCHER HEADER */}
            <div className="flex items-center justify-between border-b border-[#3898ff]/35 bg-[#07193c] px-2.5 py-2">
                <div className="flex items-center gap-1 font-mono text-[10px] font-black">
                    <button
                        type="button"
                        onClick={() => setView('table')}
                        className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 uppercase transition ${view === 'table'
                                ? 'bg-[#00b8ff] text-[#041024]'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                    >
                        <Layers className="h-3 w-3" />
                        STANDINGS
                    </button>
                    <button
                        type="button"
                        onClick={() => setView('intel')}
                        className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 uppercase transition ${view === 'intel'
                                ? 'bg-[#f5c542] text-[#041024]'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                    >
                        <Eye className="h-3 w-3" />
                        TEAM INTEL
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => onOpenFullModal(activeFranchise?.team || myTeam || 'CSK')}
                    className="font-mono text-[9px] font-black text-[#00b8ff] uppercase hover:underline"
                >
                    EXPAND ALL
                </button>
            </div>

            {view === 'table' ? (
                <>
                    <div className="grid grid-cols-12 border-b border-[#3898ff]/25 bg-[#051230] px-3 py-1.5 font-mono text-[9px] font-black tracking-wider uppercase">
                        <span className="col-span-5 text-slate-300">FRANCHISE</span>
                        <span className="col-span-3 text-right text-[#f5c542]">PURSE</span>
                        <span className="col-span-2 text-right text-[#f5c542]">SQ</span>
                        <span className="col-span-2 text-right text-[#f5c542]">OS</span>
                    </div>

                    <div className="divide-y divide-[#3898ff]/15">
                        {franchises.map((f) => {
                            const players = f.squad
                                .map((s) => s.player)
                                .filter((p): p is Player => Boolean(p));
                            const a = auditSquad(players);
                            const isLead = leadingBidder === f.team;
                            const isMine = myTeam === f.team;
                            const isOut = passedTeams.includes(f.team);

                            return (
                                <button
                                    key={f.team}
                                    type="button"
                                    onClick={() => openTeamIntel(f.team)}
                                    title={`Inspect ${TEAM_NAMES[f.team]} live squad & needs`}
                                    className={`relative grid w-full grid-cols-12 items-center px-3 py-2 text-left transition ${isLead
                                            ? 'bg-[#12453b]/90 ring-1 ring-inset ring-emerald-400/65'
                                            : isMine
                                                ? 'bg-[#0b2759]/85 hover:bg-[#0f3473]'
                                                : 'hover:bg-[#0b214a]/75'
                                        } ${isOut && !isLead ? 'opacity-60' : ''}`}
                                >
                                    {isMine && (
                                        <span className="absolute top-1 bottom-1 left-0.5 w-1 rounded-full bg-[#f5c542]" />
                                    )}
                                    <div className="col-span-5 flex items-center gap-1.5">
                                        <TeamShield team={f.team} size="xs" />
                                        <span className="font-mono text-xs font-black text-white">
                                            {f.team}
                                        </span>
                                        {isOut && !isLead ? (
                                            <span className="rounded-sm bg-rose-500/20 px-1 py-0.5 font-mono text-[8px] font-black text-rose-300">
                                                OUT
                                            </span>
                                        ) : f.isAi ? (
                                            <span className="rounded-sm bg-cyan-500/15 px-1 py-0.5 font-mono text-[8px] font-bold text-cyan-300">
                                                AI
                                            </span>
                                        ) : null}
                                    </div>
                                    <span className="col-span-3 text-right font-mono tabular-nums text-xs font-black text-[#f5c542]">
                                        {f.purse.toFixed(2)} Cr
                                    </span>
                                    <span className="col-span-2 text-right font-mono tabular-nums text-xs font-bold text-white">
                                        {a.total}
                                    </span>
                                    <span className="col-span-2 text-right font-mono tabular-nums text-xs font-bold text-slate-300">
                                        {a.os}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="mt-auto border-t border-[#3898ff]/25 bg-[#061533] px-3 py-2 text-center font-mono text-[9px] font-bold tracking-wider text-slate-300 uppercase">
                        TAP ANY TEAM TO INSPECT LIVE SQUAD &amp; ROLE NEEDS
                    </div>
                </>
            ) : activeFranchise ? (
                <div className="flex flex-1 flex-col">
                    {/* 1-TAP TEAM SELECTOR PILLS */}
                    <div className="flex flex-wrap gap-1 border-b border-[#3898ff]/20 bg-[#051230] p-2">
                        {franchises.map((f) => {
                            const selected = f.team === activeFranchise.team;
                            return (
                                <button
                                    key={f.team}
                                    type="button"
                                    onClick={() => setInspectedTeam(f.team)}
                                    style={
                                        selected
                                            ? {
                                                borderColor: TEAM_COLORS[f.team],
                                                backgroundColor: `${TEAM_COLORS[f.team]}33`,
                                            }
                                            : undefined
                                    }
                                    className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] font-black transition ${selected
                                            ? 'text-white'
                                            : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                                        }`}
                                >
                                    {f.team}
                                </button>
                            );
                        })}
                    </div>

                    {/* SELECTED TEAM HEADER & LIVE BUDGET TELEMETRY */}
                    <div
                        className="border-b border-[#3898ff]/25 p-3"
                        style={{
                            background: `linear-gradient(135deg, ${accent}22 0%, rgba(5,16,41,0.95) 85%)`,
                        }}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                                <TeamShield team={activeFranchise.team} size="sm" />
                                <div className="min-w-0">
                                    <div className="truncate text-xs font-black text-white uppercase">
                                        {TEAM_NAMES[activeFranchise.team]}
                                    </div>
                                    <div className="font-mono text-[9px] text-slate-300">
                                        {activeFranchise.isAi ? 'AUTONOMOUS AI GM' : 'HUMAN MANAGER'}
                                        {typeof activeFranchise.rtm === 'number'
                                            ? ` · ${activeFranchise.rtm} RTM`
                                            : ''}
                                    </div>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="font-mono text-[9px] text-slate-300">PURSE</div>
                                <div className="font-broadcast tabular-nums text-2xl leading-none font-bold text-[#f5c542]">
                                    {activeFranchise.purse.toFixed(2)} Cr
                                </div>
                            </div>
                        </div>

                        {/* ROLE BALANCE MATRIX */}
                        <div className="mt-2.5 grid grid-cols-5 gap-1 text-center font-mono">
                            {[
                                { label: 'BAT', val: audit.bat, target: 5 },
                                { label: 'WK', val: audit.wk, target: 2 },
                                { label: 'AR', val: audit.ar, target: 3 },
                                { label: 'PACE', val: audit.pace, target: 4 },
                                { label: 'SPIN', val: audit.spin, target: 2 },
                            ].map((r) => (
                                <div
                                    key={r.label}
                                    className={`rounded-sm border py-1 ${r.val >= r.target
                                            ? 'border-emerald-400/40 bg-emerald-950/35 text-emerald-300'
                                            : 'border-white/10 bg-[#040d21]/75 text-slate-200'
                                        }`}
                                >
                                    <div className="text-[8px] font-bold opacity-80">{r.label}</div>
                                    <div className="tabular-nums text-xs font-black">{r.val}</div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 font-mono text-[9px]">
                            <span className="text-slate-300">
                                SQ <b className="text-white">{audit.total}/25</b> · OS{' '}
                                <b className="text-white">{audit.os}/8</b> · SAFE{' '}
                                <b className="text-[#f5c542]">{formatCr(advice.safeMax)}</b>
                            </span>
                            {audit.captains > 0 && (
                                <span className="inline-flex items-center gap-0.5 font-bold text-emerald-300">
                                    <Shield className="h-2.5 w-2.5" />
                                    LEADER READY
                                </span>
                            )}
                        </div>

                        {advice.needs.length > 0 && (
                            <div className="mt-1.5 rounded-sm bg-[#040d21]/80 px-2 py-1 font-mono text-[9px] font-bold text-[#00b8ff]">
                                NEEDS: {advice.needs.join(' · ')}
                            </div>
                        )}
                    </div>

                    {/* LIVE ACQUIRED SQUAD LIST WITH PLAYER PHOTOS */}
                    <div className="max-h-[300px] flex-1 divide-y divide-[#3898ff]/15 overflow-y-auto px-2.5 py-1.5">
                        {activeFranchise.squad.length === 0 ? (
                            <div className="flex h-28 flex-col items-center justify-center gap-1.5 text-center font-mono text-[10px] text-[var(--text-muted)]">
                                <Users className="h-5 w-5 opacity-50" />
                                No signings yet — full ₹{activeFranchise.purse.toFixed(2)} Cr ready
                            </div>
                        ) : (
                            activeFranchise.squad
                                .slice()
                                .sort((a, b) => b.price - a.price)
                                .map((item) => (
                                    <div
                                        key={`${activeFranchise.team}-${String(item.pid)}`}
                                        className="flex items-center justify-between gap-2 py-1.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-2">
                                            <PlayerPhoto
                                                player={item.player}
                                                teamAccent={accent}
                                                className="h-8 w-8 rounded-sm"
                                            />
                                            <div className="min-w-0">
                                                <div className="truncate text-[11px] font-extrabold text-white">
                                                    {item.player?.name || `Player #${item.pid}`}
                                                </div>
                                                <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                                    {item.player?.role || 'Player'}
                                                    {item.isRetained ? ' · RET' : ''}
                                                </div>
                                            </div>
                                        </div>
                                        <span className="shrink-0 font-mono tabular-nums text-[11px] font-black text-[#f5c542]">
                                            {item.price.toFixed(2)} Cr
                                        </span>
                                    </div>
                                ))
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => onOpenFullModal(activeFranchise.team)}
                        className="mt-auto border-t border-[#3898ff]/30 bg-[#061533] py-2 font-mono text-[10px] font-black tracking-wider text-[#00b8ff] uppercase hover:bg-[#0c2659]"
                    >
                        OPEN FULL {activeFranchise.team} OVERVIEW MODAL
                    </button>
                </div>
            ) : null}
        </aside>
    );
}