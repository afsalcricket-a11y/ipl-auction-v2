import { useEffect, useState } from 'react';
import {
    ArrowLeftRight,
    Briefcase,
    Gavel,
    MessageSquare,
    ScrollText,
    Settings,
    Users,
    X,
} from 'lucide-react';
import { AiTakeoverBanner } from './components/AiTakeoverBanner';
import { HomeScreen, LobbyScreen, RetentionScreen } from './components/HomeLobby';
import { LiveStage } from './components/LiveStage';
import { OfflineAiArena } from './components/OfflineAiArena';
import { ConfettiBurst, CustomDialog, ToastStack } from './components/Overlays';
import { PeoplePanel, SettingsPanel } from './components/PeopleSettingsPanels';
import { PlayerModal } from './components/PlayerModal';
import { SquadsPanel } from './components/SquadsPanel';
import { TopBar } from './components/TopBar';
import { ChatPanel, FeedPanel, TradesPanel } from './components/TradesChatPanels';
import { resolveBasePriceCr, useAuctionStore } from './store/useAuctionStore';
import { formatCr, type NavTab } from './types/auction';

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
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const isHost = useAuctionStore((s) => s.isHost);

    const [offlineAiOpen, setOfflineAiOpen] = useState(false);
    const [seenChatCount, setSeenChatCount] = useState(0);
    const [seenFeedCount, setSeenFeedCount] = useState(0);

    useEffect(() => {
        void boot();
    }, [boot]);

    const drawerOpen = Boolean(code && room && activeTab !== 'live');

    // Close drawer on Escape key
    useEffect(() => {
        if (!drawerOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setActiveTab('live');
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [drawerOpen, setActiveTab]);

    const chatCount = chat.filter(
        (m: any) => !m.is_system && m.uid !== 'system' && !String(m.text ?? m.msg ?? '').startsWith('[PASS #')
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

    const curPlayer = room?.cur ? playersMap[String(room.cur)] : null;
    const curPrice = curPlayer
        ? Number(room?.bidder ? room.bid : resolveBasePriceCr(curPlayer))
        : 0;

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
        <div className="mx-auto min-h-dvh max-w-6xl px-2 pt-2 pb-4 sm:px-3">
            <ToastStack />
            <CustomDialog />
            <ConfettiBurst />

            {booting ? (
                <BootSkeleton step={bootStep} />
            ) : !code || !room ? (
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
                                    onClick={() => setActiveTab(active ? 'live' : key)}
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

                    {/* FULL-HEIGHT OVERLAY DRAWER FOR CHAT / TRADES / SETTINGS / SQUADS / PEOPLE / FEED */}
                    {drawerOpen && (
                        <div
                            className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-xs sm:items-center sm:p-4"
                            onClick={() => setActiveTab('live')}
                        >
                            <div
                                className="flex h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-xl border border-[#3898ff]/50 bg-[#040d21] shadow-2xl sm:h-[88dvh] sm:rounded-xl"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* DRAWER HEADER + LIVE LOT MINI-TICKER */}
                                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-3.5 py-2.5">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <span className="font-mono text-xs font-black tracking-wider text-[#f5c542] uppercase">
                                            {DRAWER_TITLES[activeTab] || 'WAR ROOM'}
                                        </span>
                                        {room.status === 'live' && curPlayer && (
                                            <span className="inline-flex items-center gap-1 rounded-sm border border-[#00b8ff]/40 bg-[#040d21] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                                                <Gavel className="h-3 w-3 text-[#00b8ff]" />
                                                <span className="max-w-[120px] truncate">
                                                    {curPlayer.name}
                                                </span>
                                                <span className="text-[#f5c542]">
                                                    {formatCr(curPrice)}
                                                </span>
                                                {room.bidder && (
                                                    <span className="text-emerald-300">
                                                        ({room.bidder})
                                                    </span>
                                                )}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('live')}
                                            className="rounded-sm bg-[#00b8ff] px-3 py-1 font-mono text-[10px] font-black text-[#041024] uppercase transition hover:brightness-110"
                                        >
                                            Back to Auction
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('live')}
                                            className="hud-btn-secondary p-1.5 text-slate-200 hover:text-white"
                                            title="Close panel"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* QUICK TAB SWITCHER INSIDE DRAWER */}
                                <div className="flex shrink-0 items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#3898ff]/20 bg-[#051230] px-3 py-1.5">
                                    {tabs.map(({ key, label, icon: Icon, badge }) => {
                                        const active = activeTab === key;
                                        return (
                                            <button
                                                key={key}
                                                type="button"
                                                onClick={() => setActiveTab(key)}
                                                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[10px] font-black uppercase transition ${active
                                                        ? 'border-[#f5c542] bg-[#f5c542] text-[#041024]'
                                                        : 'border-white/10 bg-[#061533] text-slate-300 hover:text-white'
                                                    }`}
                                            >
                                                <Icon className="h-3 w-3" />
                                                <span>{label}</span>
                                                {badge && badge > 0 ? (
                                                    <span className="rounded-full bg-rose-500 px-1.5 text-[9px] text-white">
                                                        {badge}
                                                    </span>
                                                ) : null}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* FULL-HEIGHT SCROLLABLE CONTENT */}
                                <div className="flex-1 overflow-y-auto p-3 pb-8">
                                    {activeTab === 'chat' && <ChatPanel />}
                                    {activeTab === 'feed' && <FeedPanel />}
                                    {activeTab === 'sq' && <SquadsPanel />}
                                    {activeTab === 'ppl' && <PeoplePanel />}
                                    {activeTab === 'tr' && <TradesPanel />}
                                    {activeTab === 'set' && <SettingsPanel />}
                                </div>
                            </div>
                        </div>
                    )}

                    <PlayerModal />
                </div>
            )}
        </div>
    );
}