import { useMemo, useState } from 'react';
import {
    Award,
    Crown,
    Download,
    Plane,
    RefreshCw,
    Shield,
    Sparkles,
    Trophy,
    Users,
    X,
} from 'lucide-react';
import { audio } from '../lib/audio';
import {
    buildBestPlayingXI,
    classifyPitchRole,
    computeAuctionAwards,
    downloadSquadPosterPng,
    isPlayerOverseas,
    simulateIplSeason,
} from '../lib/postAuctionEngine';
import { formatCr, TEAM_COLORS, TEAM_NAMES, type TeamCode } from '../types/auction';
import { PlayerPhoto, TeamShield } from './PlayerPhoto';
import type { FranchiseOverviewData } from './FranchiseViews';

export type PostAuctionTab = 'pitch' | 'awards' | 'playoffs';

interface PostAuctionHubProps {
    open: boolean;
    initialTab?: PostAuctionTab;
    franchises: FranchiseOverviewData[];
    myTeam: TeamCode | null;
    onClose: () => void;
}

export function PostAuctionHub({
    open,
    initialTab = 'pitch',
    franchises,
    myTeam,
    onClose,
}: PostAuctionHubProps) {
    const [tab, setTab] = useState<PostAuctionTab>(initialTab);
    const [selectedTeam, setSelectedTeam] = useState<TeamCode>(
        myTeam || franchises[0]?.team || 'CSK'
    );
    const [customXiByTeam, setCustomXiByTeam] = useState<Record<string, string[]>>({});
    const [captainByTeam, setCaptainByTeam] = useState<Record<string, string>>({});
    const [vcByTeam, setVcByTeam] = useState<Record<string, string>>({});
    const [simSeed, setSimSeed] = useState(0);
    const [toast, setToast] = useState<string | null>(null);

    const activeFranchise =
        franchises.find((f) => f.team === selectedTeam) || franchises[0];

    const xiResult = useMemo(() => {
        if (!activeFranchise) {
            return buildBestPlayingXI([]);
        }
        return buildBestPlayingXI(activeFranchise.squad, customXiByTeam[activeFranchise.team]);
    }, [activeFranchise, customXiByTeam]);

    const activeCaptainPid =
        (activeFranchise && captainByTeam[activeFranchise.team]) || xiResult.captainPid;
    const activeVcPid =
        (activeFranchise && vcByTeam[activeFranchise.team]) || xiResult.viceCaptainPid;

    const awards = useMemo(() => computeAuctionAwards(franchises), [franchises]);
    const seasonSim = useMemo(() => {
        void simSeed;
        return simulateIplSeason(franchises);
    }, [franchises, simSeed]);

    if (!open || !activeFranchise) return null;

    const showNotice = (msg: string) => {
        setToast(msg);
        setTimeout(() => setToast(null), 2600);
    };

    const togglePlayerInXi = (pidStr: string) => {
        const currentIds = xiResult.xi.map((x) => String(x.pid));
        const exists = currentIds.includes(pidStr);

        if (exists) {
            const next = currentIds.filter((id) => id !== pidStr);
            setCustomXiByTeam((prev) => ({ ...prev, [activeFranchise.team]: next }));
            return;
        }

        if (currentIds.length >= 11) {
            showNotice('Playing XI already has 11 players. Tap a player on the pitch to swap.');
            return;
        }

        const candidate = activeFranchise.squad.find((s) => String(s.pid) === pidStr);
        if (candidate && isPlayerOverseas(candidate.player) && xiResult.osCount >= 4) {
            showNotice('Maximum 4 Overseas players allowed in a Playing XI.');
            return;
        }

        setCustomXiByTeam((prev) => ({
            ...prev,
            [activeFranchise.team]: [...currentIds, pidStr],
        }));
    };

    const groupedPitch = {
        batters: xiResult.xi.filter((s) => {
            const r = classifyPitchRole(s.player?.role);
            return r === 'BAT' || r === 'WK';
        }),
        allRounders: xiResult.xi.filter((s) => classifyPitchRole(s.player?.role) === 'AR'),
        bowlers: xiResult.xi.filter((s) => classifyPitchRole(s.player?.role) === 'BOWL'),
    };

    const xiIdSet = new Set(xiResult.xi.map((s) => String(s.pid)));
    const bench = activeFranchise.squad.filter((s) => !xiIdSet.has(String(s.pid)));
    const accent = TEAM_COLORS[activeFranchise.team] || '#00b8ff';

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                className="ipl-panel-accent flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* TOP HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-4 py-3">
                    <div>
                        <div className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                            POST-AUCTION FINALE STUDIO
                        </div>
                        <h3 className="font-broadcast text-3xl leading-none font-bold text-white">
                            PLAYING XI · AWARDS · IPL PLAYOFFS
                        </h3>
                    </div>

                    <div className="flex items-center gap-2">
                        {tab === 'pitch' && (
                            <button
                                type="button"
                                onClick={() => {
                                    audio.click();
                                    downloadSquadPosterPng({
                                        team: activeFranchise.team,
                                        purseLeft: activeFranchise.purse,
                                        xiResult,
                                        captainPid: activeCaptainPid,
                                        viceCaptainPid: activeVcPid,
                                        squadCount: activeFranchise.squad.length,
                                    });
                                    showNotice(`Downloaded ${activeFranchise.team} Playing XI PNG Poster!`);
                                }}
                                className="paddle-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px]"
                            >
                                <Download className="h-3.5 w-3.5" />
                                DOWNLOAD PNG POSTER
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="hud-btn-secondary p-2 text-slate-300 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* 3 MAIN TABS */}
                <div className="grid grid-cols-3 border-b border-[#3898ff]/25 bg-[#051230] font-mono text-xs font-black">
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setTab('pitch');
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2.5 uppercase transition ${tab === 'pitch'
                                ? 'border-b-2 border-[#00b8ff] bg-[#0a2352] text-[#00b8ff]'
                                : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        <Users className="h-3.5 w-3.5" />
                        PITCH XI &amp; POSTER
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setTab('awards');
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2.5 uppercase transition ${tab === 'awards'
                                ? 'border-b-2 border-[#f5c542] bg-[#2a2208]/60 text-[#f5c542]'
                                : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        <Award className="h-3.5 w-3.5" />
                        AUCTION AWARDS
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setTab('playoffs');
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2.5 uppercase transition ${tab === 'playoffs'
                                ? 'border-b-2 border-emerald-400 bg-emerald-950/40 text-emerald-300'
                                : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        <Trophy className="h-3.5 w-3.5" />
                        PLAYOFF BRACKET
                    </button>
                </div>

                {toast && (
                    <div className="border-b border-[#f5c542]/40 bg-[#2a2208]/90 px-4 py-1.5 text-center font-mono text-[11px] font-black text-[#ffe07d]">
                        {toast}
                    </div>
                )}

                {/* BODY CONTENT */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                    {/* ==================== TAB 1: VISUAL PITCH XI & POSTER ==================== */}
                    {tab === 'pitch' && (
                        <div className="space-y-3">
                            {/* TEAM SELECTOR STRIP */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap gap-1.5">
                                    {franchises.map((f) => (
                                        <button
                                            key={f.team}
                                            type="button"
                                            onClick={() => {
                                                audio.click();
                                                setSelectedTeam(f.team);
                                            }}
                                            style={
                                                f.team === activeFranchise.team
                                                    ? {
                                                        borderColor: TEAM_COLORS[f.team],
                                                        backgroundColor: `${TEAM_COLORS[f.team]}33`,
                                                    }
                                                    : undefined
                                            }
                                            className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[10px] font-black transition ${f.team === activeFranchise.team
                                                    ? 'text-white'
                                                    : 'border-white/10 bg-[#061533] text-slate-400 hover:text-white'
                                                }`}
                                        >
                                            <TeamShield team={f.team} size="xs" />
                                            {f.team}
                                        </button>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setCustomXiByTeam((prev) => {
                                            const copy = { ...prev };
                                            delete copy[activeFranchise.team];
                                            return copy;
                                        });
                                        showNotice(`Auto-picked best balanced XI for ${activeFranchise.team}`);
                                    }}
                                    className="hud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[10px] text-[#00b8ff]"
                                >
                                    <Sparkles className="h-3 w-3" />
                                    AUTO-PICK BEST XI
                                </button>
                            </div>

                            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                                {/* STADIUM PITCH FORMATION (8 COLS) */}
                                <div className="space-y-3 lg:col-span-8">
                                    <div
                                        className="relative overflow-hidden rounded-sm border border-emerald-400/45 p-3.5 sm:p-4"
                                        style={{
                                            background:
                                                'radial-gradient(ellipse 80% 70% at 50% 50%, #0f5c3e 0%, #093d29 55%, #05261a 100%)',
                                        }}
                                    >
                                        {/* Pitch Header Telemetry */}
                                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2">
                                            <div className="flex items-center gap-2">
                                                <TeamShield team={activeFranchise.team} size="sm" />
                                                <div>
                                                    <div className="font-broadcast text-2xl leading-none font-bold text-white">
                                                        {TEAM_NAMES[activeFranchise.team]}
                                                    </div>
                                                    <div className="font-mono text-[10px] text-emerald-200">
                                                        XI {xiResult.xi.length}/11 · OS {xiResult.osCount}/4 · PURSE{' '}
                                                        {formatCr(activeFranchise.purse)}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 font-mono text-xs">
                                                <span className="rounded-sm bg-black/45 px-2.5 py-1 font-black text-white">
                                                    OVR {xiResult.ovr}
                                                </span>
                                                <span className="rounded-sm bg-[#f5c542] px-2.5 py-1 font-black text-[#041024]">
                                                    GRADE {xiResult.grade}
                                                </span>
                                            </div>
                                        </div>

                                        {xiResult.xi.length === 0 ? (
                                            <div className="py-16 text-center font-mono text-xs text-emerald-100/80">
                                                No players signed by {activeFranchise.team} yet.
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                {(
                                                    [
                                                        { label: 'BATTERS & WICKETKEEPERS', list: groupedPitch.batters },
                                                        { label: 'ALL-ROUNDERS & FINISHERS', list: groupedPitch.allRounders },
                                                        { label: 'BOWLING ATTACK', list: groupedPitch.bowlers },
                                                    ] as const
                                                ).map(
                                                    (row) =>
                                                        row.list.length > 0 && (
                                                            <div key={row.label}>
                                                                <div className="mb-1.5 text-center font-mono text-[9px] font-black tracking-widest text-emerald-200/80 uppercase">
                                                                    {row.label}
                                                                </div>
                                                                <div className="flex flex-wrap justify-center gap-2">
                                                                    {row.list.map((entry) => {
                                                                        const pidStr = String(entry.pid);
                                                                        const isC = pidStr === activeCaptainPid;
                                                                        const isVC = pidStr === activeVcPid;
                                                                        const isOs = isPlayerOverseas(entry.player);

                                                                        return (
                                                                            <div
                                                                                key={pidStr}
                                                                                className="flex w-[142px] flex-col items-center rounded-sm border border-white/20 bg-[#041024]/90 p-2 text-center shadow-lg"
                                                                            >
                                                                                <div className="relative">
                                                                                    <PlayerPhoto
                                                                                        player={entry.player}
                                                                                        teamAccent={accent}
                                                                                        className="h-12 w-12"
                                                                                        showBadge={false}
                                                                                    />
                                                                                    {(isC || isVC) && (
                                                                                        <span className="absolute -top-1 -right-1 rounded-sm bg-[#f5c542] px-1 py-0.5 font-mono text-[8px] font-black text-[#041024]">
                                                                                            {isC ? 'C' : 'VC'}
                                                                                        </span>
                                                                                    )}
                                                                                    {isOs && (
                                                                                        <span className="absolute -top-1 -left-1 rounded-sm bg-[#00b8ff] p-0.5 text-[#041024]">
                                                                                            <Plane className="h-2.5 w-2.5" />
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                <div className="mt-1 w-full truncate text-[11px] font-extrabold text-white">
                                                                                    {entry.player?.name}
                                                                                </div>
                                                                                <div className="font-mono text-[9px] text-[#f5c542]">
                                                                                    OVR {entry.player?.rating ?? 80} ·{' '}
                                                                                    {formatCr(entry.price)}
                                                                                </div>
                                                                                <div className="mt-1.5 flex gap-1 font-mono text-[8px] font-black">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() =>
                                                                                            setCaptainByTeam((p) => ({
                                                                                                ...p,
                                                                                                [activeFranchise.team]: pidStr,
                                                                                            }))
                                                                                        }
                                                                                        className={`rounded-sm px-1.5 py-0.5 ${isC
                                                                                                ? 'bg-[#f5c542] text-[#041024]'
                                                                                                : 'bg-white/10 text-slate-300 hover:text-white'
                                                                                            }`}
                                                                                    >
                                                                                        C
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() =>
                                                                                            setVcByTeam((p) => ({
                                                                                                ...p,
                                                                                                [activeFranchise.team]: pidStr,
                                                                                            }))
                                                                                        }
                                                                                        className={`rounded-sm px-1.5 py-0.5 ${isVC
                                                                                                ? 'bg-[#00b8ff] text-[#041024]'
                                                                                                : 'bg-white/10 text-slate-300 hover:text-white'
                                                                                            }`}
                                                                                    >
                                                                                        VC
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => togglePlayerInXi(pidStr)}
                                                                                        className="rounded-sm bg-rose-500/20 px-1.5 py-0.5 text-rose-300 hover:bg-rose-500/40"
                                                                                    >
                                                                                        OUT
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>
                                                        )
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* BENCH & IMPACT SUBS (4 COLS) */}
                                <div className="ipl-panel flex flex-col overflow-hidden lg:col-span-4">
                                    <div className="border-b border-[#3898ff]/30 bg-[#07193c] px-3 py-2 font-mono text-[10px] font-black text-[#00b8ff] uppercase">
                                        SQUAD BENCH &amp; IMPACT SUBS ({bench.length})
                                    </div>
                                    <div className="max-h-[420px] flex-1 divide-y divide-[#3898ff]/15 overflow-y-auto p-2.5">
                                        {bench.length === 0 ? (
                                            <div className="py-10 text-center font-mono text-[10px] text-[var(--text-muted)]">
                                                All signed players are currently in the Playing XI.
                                            </div>
                                        ) : (
                                            bench.map((entry) => {
                                                const pidStr = String(entry.pid);
                                                return (
                                                    <div
                                                        key={pidStr}
                                                        className="flex items-center justify-between gap-2 py-1.5"
                                                    >
                                                        <div className="flex min-w-0 items-center gap-2">
                                                            <PlayerPhoto
                                                                player={entry.player}
                                                                teamAccent={accent}
                                                                className="h-8 w-8"
                                                                showBadge={false}
                                                            />
                                                            <div className="min-w-0">
                                                                <div className="truncate text-[11px] font-extrabold text-white">
                                                                    {entry.player?.name}
                                                                </div>
                                                                <div className="font-mono text-[9px] text-[var(--text-muted)]">
                                                                    {entry.player?.role} · OVR{' '}
                                                                    {entry.player?.rating ?? 78}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => togglePlayerInXi(pidStr)}
                                                            className="hud-btn-secondary shrink-0 px-2 py-1 font-mono text-[9px] text-emerald-300"
                                                        >
                                                            + XI
                                                        </button>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==================== TAB 2: AUCTION AWARDS CEREMONY ==================== */}
                    {tab === 'awards' && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {awards.map((aw) => (
                                    <div
                                        key={aw.id}
                                        style={{ borderTop: `3px solid ${TEAM_COLORS[aw.team]}` }}
                                        className="ipl-panel space-y-2 p-4"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                                                {aw.title}
                                            </span>
                                            <TeamShield team={aw.team} size="xs" />
                                        </div>
                                        <div className="font-broadcast text-3xl leading-none font-bold text-white">
                                            {aw.winner}
                                        </div>
                                        <div className="font-mono text-xs font-black text-[#00b8ff]">
                                            {aw.stat}
                                        </div>
                                        <div className="text-[11px] text-[var(--text-muted)]">
                                            {aw.subtitle}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* POWER RANKINGS SUMMARY */}
                            <div className="ipl-panel overflow-hidden">
                                <div className="border-b border-[#3898ff]/30 bg-[#07193c] px-4 py-2 font-mono text-[11px] font-black text-white uppercase">
                                    FRANCHISE AUCTION POWER RANKINGS
                                </div>
                                <div className="divide-y divide-[#3898ff]/15">
                                    {franchises
                                        .map((f) => ({ f, xi: buildBestPlayingXI(f.squad) }))
                                        .sort((a, b) => b.xi.ovr - a.xi.ovr)
                                        .map(({ f, xi }, idx) => (
                                            <div
                                                key={f.team}
                                                className="grid grid-cols-12 items-center px-4 py-2 font-mono text-xs"
                                            >
                                                <span className="col-span-1 font-black text-slate-400">
                                                    #{idx + 1}
                                                </span>
                                                <div className="col-span-5 flex items-center gap-2">
                                                    <TeamShield team={f.team} size="xs" />
                                                    <span className="font-black text-white">
                                                        {TEAM_NAMES[f.team]}
                                                    </span>
                                                </div>
                                                <span className="col-span-2 text-right text-slate-300">
                                                    BAT {xi.batRating} / BOWL {xi.bowlRating}
                                                </span>
                                                <span className="col-span-2 text-right font-black text-[#00b8ff]">
                                                    OVR {xi.ovr}
                                                </span>
                                                <span className="col-span-2 text-right font-black text-[#f5c542]">
                                                    GRADE {xi.grade}
                                                </span>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==================== TAB 3: FULL IPL PLAYOFF BRACKET SIMULATOR ==================== */}
                    {tab === 'playoffs' && (
                        <div className="space-y-4">
                            {/* CHAMPION BANNER */}
                            <div
                                className="ipl-panel-accent flex flex-wrap items-center justify-between gap-3 p-4"
                                style={{
                                    borderColor: TEAM_COLORS[seasonSim.champion],
                                }}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-sm bg-[#f5c542]/20 text-[#f5c542]">
                                        <Crown className="h-7 w-7" />
                                    </div>
                                    <div>
                                        <div className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                                            IPL 2027 SIMULATED CHAMPIONS
                                        </div>
                                        <div className="font-broadcast text-4xl leading-none font-bold text-white">
                                            {TEAM_NAMES[seasonSim.champion]}
                                        </div>
                                        <div className="font-mono text-[11px] text-slate-300">
                                            Defeated {TEAM_NAMES[seasonSim.runnerUp]} in the Grand Final
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        audio.click();
                                        setSimSeed((s) => s + 1);
                                    }}
                                    className="paddle-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
                                >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    RE-SIMULATE SEASON
                                </button>
                            </div>

                            {/* PLAYOFF BRACKET MATCHES */}
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {seasonSim.matches.map((m) => (
                                    <div
                                        key={m.stage}
                                        className={`ipl-panel space-y-2 p-3.5 ${m.stage === 'GRAND FINAL'
                                                ? 'border-[#f5c542] bg-[#1a1808]/60'
                                                : ''
                                            }`}
                                    >
                                        <div className="flex items-center justify-between font-mono text-[10px] font-black">
                                            <span
                                                className={
                                                    m.stage === 'GRAND FINAL'
                                                        ? 'text-[#f5c542]'
                                                        : 'text-[#00b8ff]'
                                                }
                                            >
                                                {m.stage}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-emerald-300">
                                                <Shield className="h-3 w-3" />
                                                POTM: {m.potm}
                                            </span>
                                        </div>

                                        <div className="space-y-1.5 font-mono text-xs">
                                            <div
                                                className={`flex items-center justify-between rounded-sm px-2.5 py-1.5 ${m.winner === m.teamA
                                                        ? 'bg-emerald-950/50 font-black text-white ring-1 ring-emerald-400/50'
                                                        : 'bg-black/30 text-slate-300'
                                                    }`}
                                            >
                                                <span className="flex items-center gap-2">
                                                    <TeamShield team={m.teamA} size="xs" />
                                                    {m.teamA}
                                                </span>
                                                <span className="tabular-nums">{m.scoreA}</span>
                                            </div>

                                            <div
                                                className={`flex items-center justify-between rounded-sm px-2.5 py-1.5 ${m.winner === m.teamB
                                                        ? 'bg-emerald-950/50 font-black text-white ring-1 ring-emerald-400/50'
                                                        : 'bg-black/30 text-slate-300'
                                                    }`}
                                            >
                                                <span className="flex items-center gap-2">
                                                    <TeamShield team={m.teamB} size="xs" />
                                                    {m.teamB}
                                                </span>
                                                <span className="tabular-nums">{m.scoreB}</span>
                                            </div>
                                        </div>

                                        <div className="font-mono text-[10px] font-bold text-[#f5c542]">
                                            {m.margin}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* LEAGUE STAGE POINTS TABLE */}
                            <div className="ipl-panel overflow-hidden">
                                <div className="grid grid-cols-12 border-b border-[#3898ff]/30 bg-[#07193c] px-3 py-2 font-mono text-[10px] font-black text-[#f5c542] uppercase">
                                    <span className="col-span-1">#</span>
                                    <span className="col-span-5 text-white">TEAM</span>
                                    <span className="col-span-1 text-right">P</span>
                                    <span className="col-span-1 text-right">W</span>
                                    <span className="col-span-1 text-right">L</span>
                                    <span className="col-span-1 text-right">PTS</span>
                                    <span className="col-span-2 text-right">NRR</span>
                                </div>
                                <div className="divide-y divide-[#3898ff]/15 font-mono text-xs">
                                    {seasonSim.standings.map((row, idx) => (
                                        <div
                                            key={row.team}
                                            className={`grid grid-cols-12 items-center px-3 py-2 ${idx < 4 ? 'bg-emerald-950/20' : ''
                                                }`}
                                        >
                                            <span className="col-span-1 font-black text-slate-400">
                                                {idx + 1}
                                            </span>
                                            <div className="col-span-5 flex items-center gap-2">
                                                <TeamShield team={row.team} size="xs" />
                                                <span className="font-black text-white">
                                                    {row.team}
                                                </span>
                                                {idx < 4 && (
                                                    <span className="rounded-sm bg-emerald-500/20 px-1 text-[8px] font-black text-emerald-300">
                                                        Q
                                                    </span>
                                                )}
                                            </div>
                                            <span className="col-span-1 text-right tabular-nums text-slate-300">
                                                {row.played}
                                            </span>
                                            <span className="col-span-1 text-right tabular-nums text-emerald-300">
                                                {row.won}
                                            </span>
                                            <span className="col-span-1 text-right tabular-nums text-rose-300">
                                                {row.lost}
                                            </span>
                                            <span className="col-span-1 text-right tabular-nums font-black text-[#f5c542]">
                                                {row.points}
                                            </span>
                                            <span className="col-span-2 text-right tabular-nums text-slate-300">
                                                {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}