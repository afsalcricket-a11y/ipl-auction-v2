import { useState } from 'react';
import {
    ChevronDown,
    ChevronUp,
    LogOut,
    Palette,
    Share2,
    Volume2,
    VolumeX,
    Wifi,
    WifiOff,
} from 'lucide-react';
import {
    getSafeBid,
    getSquad,
    getTeamCounts,
    getTeamRtm,
    useAuctionStore,
} from '../store/useAuctionStore';
import { formatCr, TEAM_COLORS, TEAMS, type TeamCode } from '../types/auction';

export function TopBar() {
    const code = useAuctionStore((s) => s.code);
    const room = useAuctionStore((s) => s.room);
    const members = useAuctionStore((s) => s.members);
    const roomTeams = useAuctionStore((s) => s.roomTeams);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const retention = useAuctionStore((s) => s.retention);
    const retLock = useAuctionStore((s) => s.retLock);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const onlineUids = useAuctionStore((s) => s.onlineUids);
    const connectionStatus = useAuctionStore((s) => s.connectionStatus);
    const soundEnabled = useAuctionStore((s) => s.soundEnabled);
    const lateRetOpen = useAuctionStore((s) => s.lateRetOpen);
    const tradeBanner = useAuctionStore((s) => s.tradeBanner);

    const getMyMember = useAuctionStore((s) => s.getMyMember);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const pickTeam = useAuctionStore((s) => s.pickTeam);
    const setLateRetOpen = useAuctionStore((s) => s.setLateRetOpen);
    const cycleTheme = useAuctionStore((s) => s.cycleTheme);
    const toggleSound = useAuctionStore((s) => s.toggleSound);
    const openDialog = useAuctionStore((s) => s.openDialog);
    const leaveRoom = useAuctionStore((s) => s.leaveRoom);
    const pushToast = useAuctionStore((s) => s.pushToast);

    const [detailsOpen, setDetailsOpen] = useState(false);

    if (!code || !room) return null;

    const me = getMyMember();
    const myTeam = getMyTeam();
    const activeMembers = members.filter((m) => !m.removed);
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${code}`;

    const handleCopyLink = () => {
        if (navigator.clipboard) {
            void navigator.clipboard.writeText(shareUrl).then(
                () => pushToast('🔗 Room invite link copied!', 'success'),
                () =>
                    openDialog({
                        mode: 'info',
                        title: 'Invite Link',
                        message: shareUrl,
                        confirmLabel: 'Done',
                    })
            );
        } else {
            openDialog({
                mode: 'info',
                title: 'Invite Link',
                message: shareUrl,
                confirmLabel: 'Done',
            });
        }
    };

    const handleExit = () => {
        openDialog({
            mode: 'confirm',
            title: 'Leave Auction Room?',
            message: `You can rejoin room ${code} anytime using the room code.`,
            confirmLabel: 'Leave',
            danger: true,
            onConfirm: () => leaveRoom(),
        });
    };

    const recentSold = roomPlayers
        .filter((x) => x.status === 'sold' && playersMap[String(x.pid)])
        .sort((a, b) => String(b.sold_at || '').localeCompare(String(a.sold_at || '')))
        .slice(0, 4);

    const myCounts = myTeam ? getTeamCounts(roomPlayers, playersMap, myTeam) : null;
    const myRt = myTeam ? roomTeams.find((x) => x.team === myTeam) : undefined;
    const myPurse = Number(myRt?.purse ?? 120);
    const safeBid = myTeam
        ? getSafeBid(roomTeams, roomPlayers, playersMap, myTeam, retention)
        : 0;
    const myRtm = myTeam ? getTeamRtm(roomTeams, myTeam, retention) : 0;
    const canLateRet =
        Boolean(myTeam) &&
        room.mode === 'm2' &&
        room.phase !== 'retention' &&
        room.status !== 'lobby' &&
        room.status !== 'ended' &&
        !retLock.some((x) => x.team === myTeam) &&
        getSquad(roomPlayers, myTeam!).length === 0;

    const gaps: string[] = [];
    if (myCounts && room.status !== 'lobby' && room.status !== 'ended' && room.phase !== 'retention') {
        if (myCounts.wk < 1) gaps.push('1 WK');
        if (myCounts.bat < 4) gaps.push(`${4 - myCounts.bat} BAT`);
        if (myCounts.ar < 2) gaps.push(`${2 - myCounts.ar} AR`);
        if (myCounts.bowl < 4) gaps.push(`${4 - myCounts.bowl} BOWL`);
        if (room.mode !== 'm2' && myCounts.n < 18) {
            gaps.push(`${18 - myCounts.n} to min 18`);
        }
    }

    const freeTeams = TEAMS.filter(
        (t) => !activeMembers.some((m) => m.team === t)
    );

    const isLiveConn = connectionStatus === 'live' || connectionStatus === 'connected';

    return (
        <div className="space-y-1.5">
            {/* Sticky Broadcast Header */}
            <header className="sticky top-0 z-30 -mx-2.5 flex items-center gap-1.5 border-b-2 border-[var(--border-accent)] bg-[#070e22]/95 px-2.5 py-2 shadow-lg backdrop-blur-md">
                <span className="font-display text-2xl leading-none font-bold tracking-widest text-amber-400">
                    {code}
                </span>

                <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${isLiveConn
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        }`}
                >
                    {isLiveConn ? (
                        <Wifi className="h-3 w-3" />
                    ) : (
                        <WifiOff className="h-3 w-3 animate-pulse" />
                    )}
                    {isLiveConn
                        ? `${onlineUids.length}/${activeMembers.length}`
                        : 'Syncing…'}
                </span>

                <div className="flex-1" />

                <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                        `Join my IPL auction! Room ${code} ${shareUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-300"
                >
                    WA
                </a>

                <button
                    type="button"
                    onClick={handleCopyLink}
                    title="Copy Room Link"
                    className="app-soft rounded-lg p-1.5 active:scale-95"
                >
                    <Share2 className="h-3.5 w-3.5" />
                </button>

                <button
                    type="button"
                    onClick={cycleTheme}
                    title="Switch Theme"
                    className="app-soft rounded-lg p-1.5 active:scale-95"
                >
                    <Palette className="h-3.5 w-3.5" />
                </button>

                <button
                    type="button"
                    onClick={toggleSound}
                    title="Toggle Sound"
                    className="app-soft rounded-lg p-1.5 active:scale-95"
                >
                    {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                    )}
                </button>

                <button
                    type="button"
                    onClick={handleExit}
                    title="Exit Room"
                    className="app-soft rounded-lg p-1.5 text-red-400 active:scale-95"
                >
                    <LogOut className="h-3.5 w-3.5" />
                </button>
            </header>

            {/* Compact Franchise Purse Strip */}
            {me && (
                <div className="app-card-accent flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-2.5 py-1.5 text-xs">
                    {myTeam && myCounts ? (
                        <>
                            <span
                                className="rounded-md px-2 py-0.5 font-extrabold text-white shadow-xs"
                                style={{ backgroundColor: TEAM_COLORS[myTeam] }}
                            >
                                {myTeam}
                            </span>
                            <span className="font-extrabold text-emerald-400">
                                {formatCr(myPurse)}
                            </span>
                            {room.mode !== 'm2' &&
                                room.status !== 'lobby' &&
                                room.status !== 'ended' && (
                                    <span className="font-bold text-sky-400">
                                        Safe {formatCr(safeBid)}
                                    </span>
                                )}
                            <span className="text-[var(--text-muted)]">
                                Sq{' '}
                                <b
                                    className={
                                        myCounts.n < 18 ? 'text-red-400' : 'text-[var(--text-main)]'
                                    }
                                >
                                    {myCounts.n}/25
                                </b>{' '}
                                · OS {myCounts.os}/8
                            </span>
                            {room.mode === 'm2' && (
                                <span className="font-extrabold text-amber-400">
                                    ⚡ RTM {myRtm}
                                </span>
                            )}
                            {Number(room.max_bid || 0) > 0 && (
                                <span className="font-bold text-red-400">
                                    Cap ₹{room.max_bid}Cr
                                </span>
                            )}
                            {canLateRet && (
                                <button
                                    type="button"
                                    onClick={() => setLateRetOpen(!lateRetOpen)}
                                    className="ml-auto rounded-lg border border-amber-400/60 bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-300"
                                >
                                    🔒 Retain &amp; RTM
                                </button>
                            )}
                        </>
                    ) : (
                        <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-muted)]">
                                👁️ Spectating
                            </span>
                            {freeTeams.length > 0 ? (
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        if (e.target.value) {
                                            void pickTeam(e.target.value as TeamCode);
                                        }
                                    }}
                                    className="app-soft rounded-lg px-2 py-1 text-xs font-bold"
                                >
                                    <option value="">Pick Franchise ▾</option>
                                    {freeTeams.map((t) => (
                                        <option key={t} value={t}>
                                            {t}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <span className="text-[11px] text-[var(--text-muted)]">
                                    All 10 teams taken
                                </span>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Compact Expandable Pill: Last Sold + Squad Needs (keeps Player Card above the fold!) */}
            {room.status !== 'lobby' &&
                room.phase !== 'retention' &&
                (recentSold.length > 0 || myTeam) && (
                    <div className="app-soft rounded-xl px-2.5 py-1.5 text-xs">
                        <button
                            type="button"
                            onClick={() => setDetailsOpen((v) => !v)}
                            className="flex w-full items-center justify-between gap-2 text-left"
                        >
                            <div className="min-w-0 flex-1 truncate">
                                {recentSold[0] ? (
                                    <span>
                                        <span className="mr-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                            LAST
                                        </span>
                                        <b>{playersMap[String(recentSold[0].pid)]?.name}</b> →{' '}
                                        <span
                                            className="rounded px-1 py-0.5 text-[10px] font-extrabold text-white"
                                            style={{
                                                backgroundColor:
                                                    TEAM_COLORS[recentSold[0].team as TeamCode] || '#334',
                                            }}
                                        >
                                            {recentSold[0].team}
                                        </span>{' '}
                                        <b className="text-emerald-400">
                                            {formatCr(recentSold[0].price)}
                                        </b>
                                    </span>
                                ) : (
                                    <span className="font-semibold text-[var(--text-muted)]">
                                        🧠 {myTeam} Needs: {gaps.length ? gaps.join(' · ') : 'Core Complete'}
                                    </span>
                                )}
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-amber-400">
                                {detailsOpen ? 'Less' : 'Ticker & Needs'}
                                {detailsOpen ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                )}
                            </span>
                        </button>

                        {detailsOpen && (
                            <div className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                                {recentSold.length > 0 && (
                                    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto whitespace-nowrap">
                                        {recentSold.map((x) => (
                                            <span
                                                key={String(x.pid)}
                                                className="inline-flex items-center gap-1 rounded-lg bg-black/25 px-2 py-1 text-[11px]"
                                            >
                                                <b>{playersMap[String(x.pid)]?.name}</b>
                                                <span
                                                    className="rounded px-1 font-extrabold text-white"
                                                    style={{
                                                        backgroundColor:
                                                            TEAM_COLORS[x.team as TeamCode] || '#334',
                                                    }}
                                                >
                                                    {x.team}
                                                </span>
                                                <span className="font-bold text-emerald-400">
                                                    {formatCr(x.price)}
                                                </span>
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {myTeam && (
                                    <div className="text-[11.5px] text-[var(--text-muted)]">
                                        <b className="text-amber-400">🧠 {myTeam} Needs:</b>{' '}
                                        {gaps.length ? (
                                            gaps.join(' · ')
                                        ) : (
                                            <span className="font-bold text-emerald-400">
                                                ✅ Core Squad &amp; Roles Complete!
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

            {/* Live Trade Broadcast Banner */}
            {tradeBanner && (
                <div className="rounded-xl border border-amber-400 bg-gradient-to-r from-amber-900 to-amber-700 px-3 py-2 text-center text-xs font-extrabold text-amber-50 shadow-md">
                    🔄 {tradeBanner}
                </div>
            )}
        </div>
    );
}