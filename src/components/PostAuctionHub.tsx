import { useEffect, useMemo, useState } from 'react';
import {
    Award,
    Check,
    Copy,
    Crown,
    Download,
    FastForward,
    Flame,
    MapPin,
    Plane,
    Play,
    RefreshCw,
    RotateCcw,
    Shield,
    Sparkles,
    Trophy,
    Users,
    X,
    Zap,
} from 'lucide-react';
import { audio } from '../lib/audio';
import {
    buildBestPlayingXI,
    buildCarryoverPayload,
    buildThrillerMatchScript,
    classifyPitchRole,
    computeAuctionAwards,
    downloadSquadPosterPng,
    encodeCarryoverCode,
    isPlayerOverseas,
    saveCarryoverSnapshot,
    simulateIplSeason,
    type ThrillerMatchScript,
} from '../lib/postAuctionEngine';
import {
    getPlayerTacticalTags,
    HOME_GROUNDS,
    loadScoutScore,
} from '../lib/squadAdvisor';
import { useAuctionStore } from '../store/useAuctionStore';
import { formatCr, TEAM_COLORS, TEAM_NAMES, type TeamCode } from '../types/auction';
import { PlayerPhoto, TeamShield } from './PlayerPhoto';
import type { FranchiseOverviewData } from './FranchiseViews';

export type PostAuctionTab = 'pitch' | 'awards' | 'playoffs' | 'thriller' | 'carryover';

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
    const room = useAuctionStore((s) => s.room);

    const [tab, setTab] = useState<PostAuctionTab>(initialTab);
    const [selectedTeam, setSelectedTeam] = useState<TeamCode>(
        myTeam || franchises[0]?.team || 'CSK'
    );
    const [customXiByTeam, setCustomXiByTeam] = useState<Record<string, string[]>>({});
    const [captainByTeam, setCaptainByTeam] = useState<Record<string, string>>({});
    const [vcByTeam, setVcByTeam] = useState<Record<string, string>>({});
    const [simSeed, setSimSeed] = useState(0);
    const [toast, setToast] = useState<string | null>(null);

    // Match Thriller State
    const [thrillerA, setThrillerA] = useState<TeamCode>(myTeam || franchises[0]?.team || 'CSK');
    const [thrillerB, setThrillerB] = useState<TeamCode>(
        franchises.find((f) => f.team !== (myTeam || franchises[0]?.team))?.team || 'MI'
    );
    const [thrillerScript, setThrillerScript] = useState<ThrillerMatchScript | null>(null);
    const [visibleBeats, setVisibleBeats] = useState(0);
    const [thrillerPlaying, setThrillerPlaying] = useState(false);

    // 2028 Carryover State
    const [carryCode, setCarryCode] = useState('');
    const [carryCopied, setCarryCopied] = useState(false);

    useEffect(() => {
        if (open) setTab(initialTab);
    }, [open, initialTab]);

    // Auto-step the 20-second Match Thriller beats (~1.8s per beat)
    useEffect(() => {
        if (!thrillerPlaying || !thrillerScript) return;
        if (visibleBeats >= thrillerScript.beats.length) {
            setThrillerPlaying(false);
            return;
        }
        const timer = setTimeout(() => {
            setVisibleBeats((n) => n + 1);
            const nextBeat = thrillerScript.beats[visibleBeats];
            if (nextBeat?.highlight === 'climax') audio.sold();
            else if (nextBeat?.highlight === 'six' || nextBeat?.highlight === 'wicket') audio.bid();
        }, 1750);
        return () => clearTimeout(timer);
    }, [thrillerPlaying, thrillerScript, visibleBeats]);

    const activeFranchise =
        franchises.find((f) => f.team === selectedTeam) || franchises[0];

    const xiResult = useMemo(() => {
        if (!activeFranchise) return buildBestPlayingXI([]);
        return buildBestPlayingXI(
            activeFranchise.squad,
            customXiByTeam[activeFranchise.team],
            activeFranchise.team
        );
    }, [activeFranchise, customXiByTeam]);

    const activeCaptainPid =
        (activeFranchise && captainByTeam[activeFranchise.team]) || xiResult.captainPid;
    const activeVcPid =
        (activeFranchise && vcByTeam[activeFranchise.team]) || xiResult.viceCaptainPid;

    const scoutScore = useMemo(() => loadScoutScore(room?.code), [room?.code, open]);

    const awards = useMemo(
        () => computeAuctionAwards(franchises, { team: myTeam, score: scoutScore }),
        [franchises, myTeam, scoutScore]
    );

    const seasonSim = useMemo(() => {
        void simSeed;
        return simulateIplSeason(franchises);
    }, [franchises, simSeed]);

    if (!open || !activeFranchise) return null;

    const showNotice = (msg: string) => {
        setToast(msg);
        setTimeout(() => setToast(null), 2800);
    };

    const launchThriller = (tA: TeamCode, tB: TeamCode) => {
        const fA = franchises.find((f) => f.team === tA) || franchises[0];
        const fB = franchises.find((f) => f.team === tB) || franchises[1] || franchises[0];
        if (!fA || !fB) return;
        audio.click();
        setThrillerA(fA.team);
        setThrillerB(fB.team);
        const script = buildThrillerMatchScript(fA, fB, fA.team);
        setThrillerScript(script);
        setVisibleBeats(1);
        setThrillerPlaying(true);
        setTab('thriller');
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
    const homeInfo = HOME_GROUNDS[activeFranchise.team];

    const handleSaveCarryover = async () => {
        const payload = buildCarryoverPayload(franchises, room?.name || 'IPL 2027 Season');
        saveCarryoverSnapshot(payload);
        const codeStr = encodeCarryoverCode(payload);
        setCarryCode(codeStr);
        try {
            await navigator.clipboard.writeText(codeStr);
            setCarryCopied(true);
            setTimeout(() => setCarryCopied(false), 2200);
        } catch {
            // ignore clipboard failure
        }
        audio.sold();
        showNotice('2027 Squads saved! Return to Home Screen to launch your 2028 Mini-Auction.');
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                className="ipl-panel-accent flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* TOP HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-4 py-3">
                    <div>
                        <div className="font-mono text-[10px] font-black tracking-widest text-[#f5c542] uppercase">
                            POST-AUCTION FINALE STUDIO
                        </div>
                        <h3 className="font-broadcast text-3xl leading-none font-bold text-white">
                            PITCH XI · THRILLER SIM · 2028 CARRYOVER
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
                                PNG POSTER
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

                {/* 5 MAIN TABS */}
                <div className="grid grid-cols-5 border-b border-[#3898ff]/25 bg-[#051230] font-mono text-[10px] font-black sm:text-xs">
                    {(
                        [
                            { key: 'pitch', label: 'PITCH XI', icon: Users, activeCls: 'border-b-2 border-[#00b8ff] bg-[#0a2352] text-[#00b8ff]' },
                            { key: 'awards', label: 'AWARDS', icon: Award, activeCls: 'border-b-2 border-[#f5c542] bg-[#2a2208]/60 text-[#f5c542]' },
                            { key: 'playoffs', label: 'PLAYOFFS', icon: Trophy, activeCls: 'border-b-2 border-emerald-400 bg-emerald-950/40 text-emerald-300' },
                            { key: 'thriller', label: 'THRILLER', icon: Flame, activeCls: 'border-b-2 border-rose-400 bg-rose-950/45 text-rose-300' },
                            { key: 'carryover', label: '2028 NEXT', icon: RotateCcw, activeCls: 'border-b-2 border-cyan-400 bg-cyan-950/45 text-cyan-300' },
                        ] as const
                    ).map(({ key, label, icon: Icon, activeCls }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => {
                                audio.click();
                                setTab(key);
                            }}
                            className={`flex items-center justify-center gap-1 py-2.5 uppercase transition ${tab === key ? activeCls : 'text-slate-400 hover:text-white'
                                }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            <span className="truncate">{label}</span>
                        </button>
                    ))}
                </div>

                {toast && (
                    <div className="border-b border-[#f5c542]/40 bg-[#2a2208]/90 px-4 py-1.5 text-center font-mono text-[11px] font-black text-[#ffe07d]">
                        {toast}
                    </div>
                )}

                {/* BODY CONTENT */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                    {/* ==================== TAB 1: VISUAL PITCH XI & HOME GROUND SYNERGY ==================== */}
                    {tab === 'pitch' && (
                        <div className="space-y-3">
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

                            {/* HOME GROUND ADVANTAGE BAR */}
                            <div className="ipl-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 font-mono text-[10px]">
                                <div className="flex flex-wrap items-center gap-2">
                                    <MapPin className="h-3.5 w-3.5 text-[#f5c542]" />
                                    <span className="font-black text-white uppercase">
                                        {homeInfo.stadium}
                                    </span>
                                    <span className="rounded-sm bg-[#00b8ff]/20 px-1.5 py-0.5 font-black text-[#00b8ff]">
                                        {homeInfo.pitchTag}
                                    </span>
                                    <span className="text-slate-300">{homeInfo.boostDesc}</span>
                                </div>
                                {xiResult.homeFit && (
                                    <span className="rounded-sm border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 font-black text-emerald-300">
                                        HOME FIT {xiResult.homeFit.fitPct}% (+{xiResult.homeBonus} OVR)
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                                <div className="space-y-3 lg:col-span-8">
                                    <div
                                        className="relative overflow-hidden rounded-sm border border-emerald-400/45 p-3.5 sm:p-4"
                                        style={{
                                            background:
                                                'radial-gradient(ellipse 80% 70% at 50% 50%, #0f5c3e 0%, #093d29 55%, #05261a 100%)',
                                        }}
                                    >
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
                                                                        const tags = getPlayerTacticalTags(entry.player);

                                                                        return (
                                                                            <div
                                                                                key={pidStr}
                                                                                className="flex w-[148px] flex-col items-center rounded-sm border border-white/20 bg-[#041024]/90 p-2 text-center shadow-lg"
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
                                                                                {tags[0] && (
                                                                                    <span className="mt-0.5 rounded-sm bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[8px] font-black text-cyan-300">
                                                                                        {tags[0]}
                                                                                    </span>
                                                                                )}
                                                                                <div className="mt-0.5 font-mono text-[9px] text-[#f5c542]">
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

                                {/* BENCH & IMPACT SUBS */}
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
                                                const tags = getPlayerTacticalTags(entry.player);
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
                                                                    {tags[0] || entry.player?.role} · OVR{' '}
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

                            <div className="ipl-panel overflow-hidden">
                                <div className="border-b border-[#3898ff]/30 bg-[#07193c] px-4 py-2 font-mono text-[11px] font-black text-white uppercase">
                                    FRANCHISE AUCTION POWER RANKINGS (WITH HOME GROUND FIT)
                                </div>
                                <div className="divide-y divide-[#3898ff]/15">
                                    {franchises
                                        .map((f) => ({ f, xi: buildBestPlayingXI(f.squad, undefined, f.team) }))
                                        .sort((a, b) => b.xi.ovr - a.xi.ovr)
                                        .map(({ f, xi }, idx) => (
                                            <div
                                                key={f.team}
                                                className="grid grid-cols-12 items-center px-4 py-2 font-mono text-xs"
                                            >
                                                <span className="col-span-1 font-black text-slate-400">
                                                    #{idx + 1}
                                                </span>
                                                <div className="col-span-4 flex items-center gap-2">
                                                    <TeamShield team={f.team} size="xs" />
                                                    <span className="truncate font-black text-white">
                                                        {TEAM_NAMES[f.team]}
                                                    </span>
                                                </div>
                                                <span className="col-span-3 text-right text-[11px] text-emerald-300">
                                                    HOME {xi.homeFit?.fitPct ?? 0}% (+{xi.homeBonus})
                                                </span>
                                                <span className="col-span-2 text-right font-black text-[#00b8ff]">
                                                    OVR {xi.ovr}
                                                </span>
                                                <span className="col-span-2 text-right font-black text-[#f5c542]">
                                                    {xi.grade}
                                                </span>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==================== TAB 3: PLAYOFF BRACKET + ORANGE & PURPLE CAP ==================== */}
                    {tab === 'playoffs' && (
                        <div className="space-y-4">
                            <div
                                className="ipl-panel-accent flex flex-wrap items-center justify-between gap-3 p-4"
                                style={{ borderColor: TEAM_COLORS[seasonSim.champion] }}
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

                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => launchThriller(seasonSim.champion, seasonSim.runnerUp)}
                                        className="hud-btn-secondary inline-flex items-center gap-1.5 border-rose-400/55 px-3.5 py-2.5 text-xs text-rose-300"
                                    >
                                        <Flame className="h-3.5 w-3.5" />
                                        WATCH FINAL THRILLER
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            audio.click();
                                            setSimSeed((s) => s + 1);
                                        }}
                                        className="paddle-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" />
                                        RE-SIMULATE
                                    </button>
                                </div>
                            </div>

                            {/* ORANGE CAP & PURPLE CAP LEADERBOARDS */}
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <div className="ipl-panel overflow-hidden border-orange-400/40">
                                    <div className="border-b border-orange-400/30 bg-orange-950/40 px-3.5 py-2 font-mono text-[11px] font-black text-orange-300 uppercase">
                                        🧡 ORANGE CAP — TOP RUN SCORERS
                                    </div>
                                    <div className="divide-y divide-white/10 p-2 font-mono text-xs">
                                        {seasonSim.orangeCap.map((c, i) => (
                                            <div key={`${c.playerName}_${i}`} className="flex items-center justify-between px-2 py-1.5">
                                                <span className="flex items-center gap-2">
                                                    <span className="text-slate-400">#{i + 1}</span>
                                                    <TeamShield team={c.team} size="xs" />
                                                    <span className="font-bold text-white">{c.playerName}</span>
                                                </span>
                                                <span className="tabular-nums font-black text-orange-300">
                                                    {c.primaryStat} Runs <span className="text-[10px] text-slate-400">({c.secondaryLabel})</span>
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="ipl-panel overflow-hidden border-purple-400/40">
                                    <div className="border-b border-purple-400/30 bg-purple-950/40 px-3.5 py-2 font-mono text-[11px] font-black text-purple-300 uppercase">
                                        💜 PURPLE CAP — TOP WICKET TAKERS
                                    </div>
                                    <div className="divide-y divide-white/10 p-2 font-mono text-xs">
                                        {seasonSim.purpleCap.map((c, i) => (
                                            <div key={`${c.playerName}_${i}`} className="flex items-center justify-between px-2 py-1.5">
                                                <span className="flex items-center gap-2">
                                                    <span className="text-slate-400">#{i + 1}</span>
                                                    <TeamShield team={c.team} size="xs" />
                                                    <span className="font-bold text-white">{c.playerName}</span>
                                                </span>
                                                <span className="tabular-nums font-black text-purple-300">
                                                    {c.primaryStat} Wkts <span className="text-[10px] text-slate-400">({c.secondaryLabel})</span>
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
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
                                            <button
                                                type="button"
                                                onClick={() => launchThriller(m.teamA, m.teamB)}
                                                className="inline-flex items-center gap-1 rounded-sm border border-rose-400/40 bg-rose-950/40 px-2 py-0.5 text-[9px] text-rose-300 hover:bg-rose-900/50"
                                            >
                                                <Play className="h-2.5 w-2.5 fill-current" />
                                                THRILLER
                                            </button>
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

                                        <div className="flex items-center justify-between font-mono text-[10px]">
                                            <span className="font-bold text-[#f5c542]">{m.margin}</span>
                                            <span className="inline-flex items-center gap-1 text-emerald-300">
                                                <Shield className="h-3 w-3" />
                                                {m.potm}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* POINTS TABLE */}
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
                                                <span className="font-black text-white">{row.team}</span>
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

                    {/* ==================== TAB 4: 20-SECOND BALL-BY-BALL MATCH THRILLER ==================== */}
                    {tab === 'thriller' && (
                        <div className="space-y-4">
                            <div className="ipl-panel flex flex-wrap items-center justify-between gap-3 p-3.5">
                                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                    <span className="font-black text-[#f5c542] uppercase">MATCHUP:</span>
                                    <select
                                        value={thrillerA}
                                        onChange={(e) => setThrillerA(e.target.value as TeamCode)}
                                        className="rounded-sm border border-[#3898ff]/40 bg-[#040d21] px-2.5 py-1.5 font-black text-white outline-none"
                                    >
                                        {franchises.map((f) => (
                                            <option key={f.team} value={f.team}>
                                                {f.team} (Home)
                                            </option>
                                        ))}
                                    </select>
                                    <span className="font-black text-slate-400">VS</span>
                                    <select
                                        value={thrillerB}
                                        onChange={(e) => setThrillerB(e.target.value as TeamCode)}
                                        className="rounded-sm border border-[#3898ff]/40 bg-[#040d21] px-2.5 py-1.5 font-black text-white outline-none"
                                    >
                                        {franchises
                                            .filter((f) => f.team !== thrillerA)
                                            .map((f) => (
                                                <option key={f.team} value={f.team}>
                                                    {f.team} (Chasing)
                                                </option>
                                            ))}
                                    </select>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => launchThriller(thrillerA, thrillerB)}
                                        className="paddle-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                                    >
                                        <Play className="h-3.5 w-3.5 fill-current" />
                                        {thrillerScript ? 'REPLAY NEW THRILLER' : 'START LIVE CHASE'}
                                    </button>
                                    {thrillerScript && visibleBeats < thrillerScript.beats.length && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setVisibleBeats(thrillerScript.beats.length);
                                                setThrillerPlaying(false);
                                            }}
                                            className="hud-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-[10px] text-[#00b8ff]"
                                        >
                                            <FastForward className="h-3.5 w-3.5" />
                                            SKIP TO FINISH
                                        </button>
                                    )}
                                </div>
                            </div>

                            {!thrillerScript ? (
                                <div className="ipl-panel-accent py-14 text-center space-y-2">
                                    <Flame className="mx-auto h-10 w-10 text-rose-400" />
                                    <div className="font-broadcast text-3xl text-white">
                                        WATCH YOUR DRAFTED XI IN A FINAL-OVER THRILLER
                                    </div>
                                    <p className="mx-auto max-w-md text-xs text-slate-400">
                                        Pick any two teams above and click <b>START LIVE CHASE</b> to
                                        watch Powerplay → Middle Overs → Impact Sub → Ball-by-Ball Final Over drama!
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {/* LIVE BROADCAST SCOREBUG */}
                                    <div className="ipl-panel-accent flex flex-wrap items-center justify-between gap-3 p-4">
                                        <div className="flex items-center gap-3">
                                            <TeamShield team={thrillerScript.teamA} size="sm" />
                                            <div>
                                                <div className="font-mono text-[10px] font-black text-[#00b8ff]">
                                                    {thrillerScript.venueName.toUpperCase()} · {thrillerScript.pitchTag}
                                                </div>
                                                <div className="font-broadcast text-3xl leading-none font-bold text-white">
                                                    {thrillerScript.teamA} {thrillerScript.firstInningsTotal}{' '}
                                                    <span className="text-[#f5c542]">vs</span>{' '}
                                                    {thrillerScript.beats[Math.max(0, visibleBeats - 1)]?.scoreLine}
                                                </div>
                                                <div className="font-mono text-[10px] text-slate-300">
                                                    Target: {thrillerScript.target} · Impact Subs: {thrillerScript.impactSubA} / {thrillerScript.impactSubB}
                                                </div>
                                            </div>
                                        </div>

                                        <span className="rounded-sm bg-rose-600/25 px-3 py-1 font-mono text-xs font-black text-rose-300 ring-1 ring-rose-500/40">
                                            {visibleBeats >= thrillerScript.beats.length
                                                ? 'FULL TIME'
                                                : thrillerScript.beats[Math.max(0, visibleBeats - 1)]?.overs}
                                        </span>
                                    </div>

                                    {/* BALL-BY-BALL FEED */}
                                    <div className="space-y-2">
                                        {thrillerScript.beats
                                            .slice(0, visibleBeats)
                                            .reverse()
                                            .map((beat) => (
                                                <div
                                                    key={beat.id}
                                                    className={`rounded-sm border p-3 transition ${beat.highlight === 'climax'
                                                            ? 'border-[#f5c542] bg-[#2a2108]/85'
                                                            : beat.highlight === 'six'
                                                                ? 'border-emerald-400/60 bg-emerald-950/45'
                                                                : beat.highlight === 'wicket'
                                                                    ? 'border-rose-500/60 bg-rose-950/45'
                                                                    : beat.highlight === 'impact'
                                                                        ? 'border-[#00b8ff]/60 bg-[#07224d]/70'
                                                                        : 'border-[#3898ff]/25 bg-[#061533]'
                                                        }`}
                                                >
                                                    <div className="flex items-center justify-between font-mono text-[10px] font-black">
                                                        <span className="text-[#00b8ff]">{beat.phase}</span>
                                                        <span className="text-[#f5c542]">{beat.scoreLine} ({beat.overs})</span>
                                                    </div>
                                                    <div className="mt-1 text-sm font-extrabold text-white">
                                                        {beat.headline}
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-slate-300">
                                                        {beat.commentary}
                                                    </div>
                                                </div>
                                            ))}
                                    </div>

                                    {/* FINAL VERDICT + POTM */}
                                    {visibleBeats >= thrillerScript.beats.length && (
                                        <div className="ipl-panel-accent flex flex-wrap items-center justify-between gap-3 border-emerald-400/60 bg-emerald-950/35 p-4">
                                            <div className="flex items-center gap-3">
                                                <TeamShield team={thrillerScript.winner} size="md" />
                                                <div>
                                                    <div className="font-mono text-[10px] font-black text-emerald-300 uppercase">
                                                        MATCH RESULT
                                                    </div>
                                                    <div className="font-broadcast text-3xl leading-none font-bold text-white">
                                                        {thrillerScript.margin.toUpperCase()}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="rounded-sm border border-[#f5c542]/45 bg-[#040d21]/90 px-3.5 py-2 text-right font-mono">
                                                <div className="text-[9px] font-black text-[#f5c542] uppercase">
                                                    PLAYER OF THE MATCH
                                                </div>
                                                <div className="text-xs font-black text-white">
                                                    {thrillerScript.potm}
                                                </div>
                                                <div className="text-[10px] text-slate-300">
                                                    {thrillerScript.potmStat}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ==================== TAB 5: 2027 -> 2028 MINI-AUCTION CARRYOVER ==================== */}
                    {tab === 'carryover' && (
                        <div className="space-y-4">
                            <div className="ipl-panel-accent space-y-3 p-5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black tracking-widest text-cyan-300 uppercase">
                                            <Zap className="h-3.5 w-3.5" />
                                            MULTI-SEASON DYNASTY MODE
                                        </div>
                                        <h4 className="font-broadcast mt-0.5 text-4xl leading-none font-bold text-white">
                                            CONTINUE TO <span className="text-[#f5c542]">2028 MINI-AUCTION</span>
                                        </h4>
                                        <p className="mt-1 max-w-2xl text-xs text-slate-300">
                                            Save all 10 franchises&apos; 2027 squads right now. On the Home
                                            Screen, launch a <b>2028 Mini-Auction</b> where you can release
                                            overpaid players to free purse, AI franchises smartly trim their
                                            rosters, and every released + unsold star enters the 2028 block!
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => void handleSaveCarryover()}
                                        className="paddle-btn inline-flex items-center gap-2 px-5 py-3 text-xs"
                                    >
                                        {carryCopied ? (
                                            <Check className="h-4 w-4 text-emerald-950" />
                                        ) : (
                                            <Copy className="h-4 w-4" />
                                        )}
                                        {carryCopied
                                            ? 'SAVED & CODE COPIED!'
                                            : 'SAVE FOR 2028 & COPY CODE'}
                                    </button>
                                </div>

                                {carryCode && (
                                    <div className="space-y-1.5 rounded-sm border border-cyan-400/40 bg-[#040d21] p-3">
                                        <div className="font-mono text-[10px] font-black text-cyan-300 uppercase">
                                            SHAREABLE 2028 SEASON CARRYOVER CODE (AUTO-SAVED ON THIS DEVICE)
                                        </div>
                                        <textarea
                                            readOnly
                                            rows={3}
                                            value={carryCode}
                                            onFocus={(e) => e.currentTarget.select()}
                                            className="w-full rounded-sm border border-white/10 bg-black/50 p-2 font-mono text-[10px] text-amber-200 outline-none"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                {franchises.map((f) => (
                                    <div
                                        key={f.team}
                                        style={{ borderTop: `3px solid ${TEAM_COLORS[f.team]}` }}
                                        className="ipl-panel space-y-1 p-3 font-mono text-xs"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-black text-white">{f.team}</span>
                                            <TeamShield team={f.team} size="xs" />
                                        </div>
                                        <div className="text-[11px] font-bold text-[#00b8ff]">
                                            {f.squad.length} Players
                                        </div>
                                        <div className="text-[10px] text-emerald-400">
                                            Carry Purse: {formatCr(f.purse)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}