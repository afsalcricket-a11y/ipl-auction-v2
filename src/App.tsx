import { useEffect, useRef, useState } from 'react';
import {
    ArrowLeftRight,
    Briefcase,
    Clock,
    Gavel,
    MessageSquare,
    ScrollText,
    Settings,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { AiTakeoverBanner } from './components/AiTakeoverBanner';
import { HomeScreen, LobbyScreen, RetentionScreen } from './components/HomeLobby';
import { LiveStage } from './components/LiveStage';
import { OfflineAiArena } from './components/OfflineAiArena';
import { ConfettiBurst, CustomDialog, ToastStack } from './components/Overlays';
import { PeoplePanel, SettingsPanel } from './components/PeopleSettingsPanels';
import { PlayerModal } from './components/PlayerModal';
import { TeamShield } from './components/PlayerPhoto';
import { SquadsPanel } from './components/SquadsPanel';
import { TopBar } from './components/TopBar';
import { ChatPanel, FeedPanel, TradesPanel } from './components/TradesChatPanels';
import { audio } from './lib/audio';
import { haptics } from './lib/haptics';
import {
    getTeamCounts,
    resolveBasePriceCr,
    useAuctionStore,
} from './store/useAuctionStore';
import {
    formatCr,
    nextBidIncrement,
    type NavTab,
} from './types/auction';

function BootSkeleton({ step }: { step: string }) {
    return (
        <div className="mx-auto max-w-[640px] space-y-3 p-2.5">
            <div className="app-card-accent animate-pulse rounded-2xl p-5">
                <div className="mx-auto h-4 w-36 rounded-full bg-white/10" />
                <div className="mx-auto mt-3 h-9 w-56 rounded-xl bg-white/10" />
                <p className="mt-3 text-center text-xs font-semibold text-amber-300">
                    🏏 {step || 'Loading IPL Auction…'}
                </p>
            </div>
            <div className="app-card animate-pulse space-y-2.5 rounded-2xl p-4">
                <div className="h-10 w-full rounded-xl bg-white/10" />
                <div className="grid grid-cols-3 gap-2">
                    <div className="h-16 rounded-xl bg-white/10" />
                    <div className="h-16 rounded-xl bg-white/10" />
                    <div className="h-16 rounded-xl bg-white/10" />
                </div>
                <div className="h-12 w-full rounded-xl bg-emerald-500/20" />
            </div>
        </div>
    );
}

const DRAWER_TITLES: Record<string, string> = {
    chat: 'WAR-ROOM FRIEND CHAT',
    feed: 'LIVE AUCTION FEED',
    sq: 'FRANCHISE SQUADS',
    ppl: 'CONNECTED MANAGERS',
    tr: 'TRADE WINDOW & AI DEALS',
    set: 'HOST CONTROLS & SETTINGS',
};

export default function App() {
    const boot = useAuctionStore((s) => s.boot);
    const booting = useAuctionStore((s) => s.booting);
    const bootStep = useAuctionStore((s) => s.bootStep);
    const code = useAuctionStore((s) => s.code);
    const room = useAuctionStore((s) => s.room);
    const playersMap = useAuctionStore((s) => s.playersMap);
    const activeTab = useAuctionStore((s) => s.activeTab);
    const setActiveTab = useAuctionStore((s) => s.setActiveTab);
    const trades = useAuctionStore((s) => s.trades);
    const chat = useAuctionStore((s) => s.chat);
    const roomPlayers = useAuctionStore((s) => s.roomPlayers);
    const retention = useAuctionStore((s) => s.retention);
    const passedTeams = useAuctionStore((s) => s.passedTeams);
    const isBidding = useAuctionStore((s) => s.isBidding);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const getTeamPurse = useAuctionStore((s) => s.getTeamPurse);
    const isHost = useAuctionStore((s) => s.isHost);
    const placeBid = useAuctionStore((s) => s.placeBid);
    const passLot = useAuctionStore((s) => s.passLot);

    const [offlineAiOpen, setOfflineAiOpen] = useState(false);
    const [seenChatCount, setSeenChatCount] = useState(0);
    const [seenFeedCount, setSeenFeedCount] = useState(0);

    const miniTimerRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        void boot();
    }, [boot]);

    const inActiveRoom = Boolean(code && room);
    const drawerOpen = Boolean(inActiveRoom && activeTab !== 'live');

    // Keep phone/laptop screen awake during active auction rooms (re-acquires on tab return)
    useEffect(() => {
        if (!inActiveRoom || room?.status === 'ended') return;
        const nav = navigator as Navigator & {
            wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (!nav.wakeLock) return;

        let sentinel: { release: () => Promise<void> } | null = null;
        let cancelled = false;

        const acquire = async () => {
            if (cancelled || document.visibilityState !== 'visible') return;
            try {
                sentinel = await nav.wakeLock!.request('screen');
            } catch {
                // ignore if blocked by battery saver or browser policy
            }
        };

        void acquire();
        const onVis = () => {
            if (document.visibilityState === 'visible') void acquire();
        };
        document.addEventListener('visibilitychange', onVis);

        return () => {
            cancelled = true;
            document.removeEventListener('visibilitychange', onVis);
            if (sentinel) void sentinel.release().catch(() => { });
        };
    }, [inActiveRoom, room?.status]);

    // Close side drawer on Escape key
    useEffect(() => {
        if (!drawerOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setActiveTab('live');
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [drawerOpen, setActiveTab]);

    // Live 60 FPS mini-timer inside Chat/Trade panel so you never lose track of the clock
    useEffect(() => {
        if (!drawerOpen) return;
        let rafId = 0;

        const tick = () => {
            rafId = requestAnimationFrame(tick);
            const st = useAuctionStore.getState();
            const r = st.room;
            if (!miniTimerRef.current) return;
            if (!r || !r.cur) {
                miniTimerRef.current.textContent = r?.status === 'paused' ? 'PAUSED' : 'NEXT...';
                return;
            }
            if (r.status === 'paused') {
                const ms = Number(r.left_ms || st.pausedLeftMs || (r.bid_sec || 8) * 1000);
                miniTimerRef.current.textContent = `⏸ ${(ms / 1000).toFixed(1)}s`;
                return;
            }
            const maxMs = ((r.rtm_on ? 7 : r.bid_sec) || 8) * 1000;
            const leftMs = r.ends_at
                ? Math.max(0, Math.min(maxMs, Date.parse(String(r.ends_at)) - st.serverNow()))
                : maxMs;
            miniTimerRef.current.textContent = `${(leftMs / 1000).toFixed(1)}s`;
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [drawerOpen]);

    const chatCount = chat.filter(
        (m: any) =>
            !m.is_system &&
            m.uid !== 'system' &&
            !String(m.text ?? m.msg ?? '').startsWith('[PASS #')
    ).length;
    const feedCount = roomPlayers.filter(
        (rp) => rp.status === 'sold' || rp.status === 'unsold' || rp.is_retained
    ).length;

    useEffect(() => {
        if (activeTab === 'chat') setSeenChatCount(chatCount);
        if (activeTab === 'feed') setSeenFeedCount(feedCount);
    }, [activeTab, chatCount, feedCount]);

    const myTeam = getMyTeam();
    const pendingTrades =
        trades.filter((t) => t.status === 'pending' && t.to_team === myTeam).length +
        (isHost() ? trades.filter((t) => t.status === 'awaiting_host').length : 0);

    const chatBadge = Math.max(0, chatCount - seenChatCount);
    const feedBadge = Math.max(0, feedCount - seenFeedCount);

    // Live lot telemetry for the non-disturbing mini-console inside Chat/Trades
    const curPlayer = room?.cur ? playersMap[String(room.cur)] : null;
    const baseVal = curPlayer ? resolveBasePriceCr(curPlayer) : 0.5;
    const curPrice = curPlayer ? Number(room?.bidder ? room.bid : baseVal) : 0;
    const nextBid = curPlayer
        ? room?.bidder
            ? Number((Number(room.bid) + nextBidIncrement(Number(room.bid))).toFixed(2))
            : baseVal
        : 0;
    const myPurse = myTeam ? getTeamPurse(myTeam) : 0;
    const myCounts = myTeam ? getTeamCounts(roomPlayers, playersMap, myTeam, retention) : null;
    const isOsPlayer = Boolean(
        curPlayer &&
        (Boolean(curPlayer.is_overseas) ||
            Boolean(curPlayer.country && curPlayer.country.toLowerCase() !== 'india'))
    );
    const isLeading = Boolean(myTeam && room?.bidder === myTeam);
    const hasPassed = Boolean(myTeam && passedTeams.includes(myTeam));
    const canQuickBid = Boolean(
        curPlayer &&
        myTeam &&
        room?.status === 'live' &&
        !room?.rtm_on &&
        !isBidding &&
        !isLeading &&
        !hasPassed &&
        myPurse >= nextBid &&
        (!myCounts || (myCounts.total < 25 && (!isOsPlayer || myCounts.os < 8)))
    );
    const canQuickPass = Boolean(
        curPlayer &&
        myTeam &&
        room?.status === 'live' &&
        !room?.rtm_on &&
        !isLeading &&
        !hasPassed
    );

    const tabs: Array<{
        key: NavTab;
        label: string;
        icon: typeof MessageSquare;
        badge?: number;
    }> = [
            { key: 'chat', label: 'Chat', icon: MessageSquare, badge: chatBadge },
            { key: 'tr', label: 'Trades', icon: ArrowLeftRight, badge: pendingTrades },
            { key: 'sq', label: 'Squads', icon: Briefcase },
            { key: 'feed', label: 'Feed', icon: ScrollText, badge: feedBadge },
            { key: 'ppl', label: 'People', icon: Users },
            { key: 'set', label: 'Settings', icon: Settings },
        ];

    return (
        <div
            className={`min-h-dvh px-2 pt-2 pb-4 transition-[padding] duration-200 sm:px-3 ${drawerOpen ? 'lg:pr-[438px]' : ''
                }`}
        >
            <div className="mx-auto max-w-6xl">
                <ToastStack />
                <CustomDialog />
                <ConfettiBurst />

                {booting ? (
                    <BootSkeleton step={bootStep} />
                ) : !inActiveRoom || !room ? (
                    offlineAiOpen ? (
                        <OfflineAiArena onExit={() => setOfflineAiOpen(false)} />
                    ) : (
                        <HomeScreen onOpenOfflineAi={() => setOfflineAiOpen(true)} />
                    )
                ) : (
                    <div className="space-y-2">
                        <TopBar />

                        {/* ALWAYS-REACHABLE TOP WAR-ROOM NAVIGATION BAR */}
                        <nav className="grid grid-cols-6 gap-1 sm:gap-1.5">
                            {tabs.map(({ key, label, icon: Icon, badge }) => {
                                const active = activeTab === key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        title={label}
                                        onClick={() => {
                                            audio.click();
                                            setActiveTab(active ? 'live' : key);
                                        }}
                                        className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-[10px] font-bold transition active:scale-95 sm:flex-row sm:gap-1.5 sm:py-2 sm:text-xs ${active
                                                ? 'border-[#f5c542] bg-[#f5c542]/20 text-[#ffe07d]'
                                                : 'border-[#3898ff]/30 bg-[#07193c]/85 text-slate-200 hover:border-[#00b8ff] hover:text-white'
                                            }`}
                                    >
                                        <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                        <span>{label}</span>
                                        {badge && badge > 0 ? (
                                            <span className="absolute -top-1 -right-1 rounded-full bg-rose-500 px-1.5 text-[9px] font-extrabold text-white shadow">
                                                {badge}
                                            </span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </nav>

                        <AiTakeoverBanner />

                        {room.status === 'lobby' ? (
                            <LobbyScreen />
                        ) : room.phase === 'retention' && room.mode === 'm2' ? (
                            <RetentionScreen />
                        ) : (
                            <LiveStage />
                        )}

                        {/* NON-DISTURBING DOCKED WAR-ROOM PANEL
                            - Desktop (lg+): Docks on the right above the bidding console with NO blocking backdrop
                            - Mobile (<lg): Floating sheet with a live 1-tap BID / PASS mini-console pinned at the top */}
                        {drawerOpen && (
                            <>
                                {/* Subtle mobile-only tap-outside backdrop (desktop has zero backdrop!) */}
                                <div
                                    className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[1px] lg:hidden"
                                    onClick={() => setActiveTab('live')}
                                />

                                <aside
                                    aria-label={DRAWER_TITLES[activeTab] || 'War Room Panel'}
                                    className="fixed right-0 bottom-0 left-0 z-50 flex h-[86dvh] flex-col overflow-hidden rounded-t-xl border-t-2 border-[#3898ff]/65 bg-[#040d21] shadow-2xl lg:top-2 lg:right-2 lg:bottom-[116px] lg:left-auto lg:z-40 lg:h-auto lg:w-[424px] lg:rounded-xl lg:border"
                                >
                                    {/* PANEL HEADER */}
                                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-3 py-2">
                                        <span className="font-mono text-xs font-black tracking-wider text-[#f5c542] uppercase">
                                            {DRAWER_TITLES[activeTab] || 'WAR ROOM'}
                                        </span>

                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab('live')}
                                                className="rounded-sm bg-[#00b8ff] px-2.5 py-1 font-mono text-[10px] font-black text-[#041024] uppercase transition hover:brightness-110 lg:hidden"
                                            >
                                                Auction View
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab('live')}
                                                className="hud-btn-secondary p-1 text-slate-200 hover:text-white"
                                                title="Close panel (Esc)"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* LIVE NON-DISTURBING AUCTION MINI-CONSOLE (ALWAYS BID WITHOUT CLOSING CHAT/TRADES!) */}
                                    {room.status !== 'lobby' && room.status !== 'ended' && (
                                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#f5c542]/35 bg-[#061533] px-3 py-2 font-mono text-[10px]">
                                            <div className="flex min-w-0 items-center gap-2">
                                                {room.bidder ? (
                                                    <TeamShield team={room.bidder} size="xs" />
                                                ) : (
                                                    <Gavel className="h-4 w-4 shrink-0 text-[#f5c542]" />
                                                )}
                                                <div className="min-w-0">
                                                    <div className="truncate text-xs font-extrabold text-white">
                                                        {curPlayer
                                                            ? curPlayer.name
                                                            : room.res_kind === 'sold'
                                                                ? 'HAMMER SOLD · NEXT LOT...'
                                                                : 'DRAWING NEXT PLAYER...'}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 text-[10px]">
                                                        {curPlayer && (
                                                            <span className="font-black text-[#f5c542]">
                                                                {formatCr(curPrice)}
                                                            </span>
                                                        )}
                                                        {room.bidder && (
                                                            <span className="text-emerald-300">
                                                                ({room.bidder}
                                                                {isLeading ? ' YOU' : ''})
                                                            </span>
                                                        )}
                                                        <span className="inline-flex items-center gap-0.5 font-black text-[#00b8ff]">
                                                            <Clock className="h-2.5 w-2.5" />
                                                            <span ref={miniTimerRef}>
                                                                {(room.bid_sec || 8).toFixed(1)}s
                                                            </span>
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* DIRECT 1-TAP BID & PASS RIGHT INSIDE CHAT/TRADE */}
                                            {myTeam && curPlayer && !room.rtm_on && (
                                                <div className="flex shrink-0 items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={!canQuickBid}
                                                        onClick={() => {
                                                            haptics.bid();
                                                            void placeBid();
                                                        }}
                                                        className="paddle-btn px-2.5 py-1.5 text-[10px] disabled:opacity-40"
                                                    >
                                                        {isLeading
                                                            ? 'LEADING'
                                                            : hasPassed
                                                                ? 'OUT'
                                                                : `BID ${formatCr(nextBid)}`}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!canQuickPass}
                                                        onClick={() => {
                                                            haptics.tap();
                                                            void passLot();
                                                        }}
                                                        className="hud-btn-secondary inline-flex items-center gap-0.5 border-rose-400/50 px-2 py-1.5 text-[10px] text-rose-300 disabled:opacity-40"
                                                        title="Pass this lot"
                                                    >
                                                        <XCircle className="h-3 w-3" />
                                                        PASS
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* QUICK TAB SWITCHER */}
                                    <div className="flex shrink-0 items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#3898ff]/20 bg-[#051230] px-2.5 py-1.5">
                                        {tabs.map(({ key, label, icon: Icon, badge }) => {
                                            const active = activeTab === key;
                                            return (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    onClick={() => {
                                                        audio.click();
                                                        setActiveTab(key);
                                                    }}
                                                    className={`relative inline-flex shrink-0 items-center gap-1 rounded-sm border px-2 py-1 font-mono text-[10px] font-black uppercase transition ${active
                                                            ? 'border-[#f5c542] bg-[#f5c542] text-[#041024]'
                                                            : 'border-white/10 bg-[#061533] text-slate-300 hover:text-white'
                                                        }`}
                                                >
                                                    <Icon className="h-3 w-3" />
                                                    <span>{label}</span>
                                                    {badge && badge > 0 ? (
                                                        <span className="rounded-full bg-rose-500 px-1 text-[8px] text-white">
                                                            {badge}
                                                        </span>
                                                    ) : null}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* SCROLLABLE PANEL BODY */}
                                    <div className="flex-1 overflow-y-auto p-2.5 pb-6">
                                        {activeTab === 'chat' && <ChatPanel />}
                                        {activeTab === 'feed' && <FeedPanel />}
                                        {activeTab === 'sq' && <SquadsPanel />}
                                        {activeTab === 'ppl' && <PeoplePanel />}
                                        {activeTab === 'tr' && <TradesPanel />}
                                        {activeTab === 'set' && <SettingsPanel />}
                                    </div>
                                </aside>
                            </>
                        )}

                        <PlayerModal />
                    </div>
                )}
            </div>
        </div>
    );
}