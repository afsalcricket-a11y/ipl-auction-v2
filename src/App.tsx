import { useEffect, useState } from 'react';
import {
    ArrowLeftRight,
    Briefcase,
    MessageSquare,
    ScrollText,
    Settings,
    Users,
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
import { useAuctionStore } from './store/useAuctionStore';
import type { NavTab } from './types/auction';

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

export default function App() {
    const boot = useAuctionStore((s) => s.boot);
    const booting = useAuctionStore((s) => s.booting);
    const bootStep = useAuctionStore((s) => s.bootStep);
    const code = useAuctionStore((s) => s.code);
    const room = useAuctionStore((s) => s.room);
    const activeTab = useAuctionStore((s) => s.activeTab);
    const setActiveTab = useAuctionStore((s) => s.setActiveTab);
    const trades = useAuctionStore((s) => s.trades);
    const chat = useAuctionStore((s) => s.chat);
    const events = useAuctionStore((s) => s.events);
    const getMyTeam = useAuctionStore((s) => s.getMyTeam);
    const isHost = useAuctionStore((s) => s.isHost);

    const [offlineAiOpen, setOfflineAiOpen] = useState(false);
    const [seenChatCount, setSeenChatCount] = useState(0);
    const [seenFeedCount, setSeenFeedCount] = useState(0);

    useEffect(() => {
        void boot();
    }, [boot]);

    const chatCount = chat.filter((m) => m.name !== '🔄 TRADE ALERT').length;
    const feedCount = events.length;

    useEffect(() => {
        if (activeTab === 'chat') setSeenChatCount(chatCount);
        if (activeTab === 'feed') setSeenFeedCount(feedCount);
    }, [activeTab, chatCount, feedCount]);

    const myTeam = getMyTeam();
    const pendingTrades =
        trades.filter((t) => t.status === 'pending' && t.to_team === myTeam)
            .length +
        (isHost() ? trades.filter((t) => t.status === 'awaiting_host').length : 0);

    const chatBadge = Math.max(0, chatCount - seenChatCount);
    const feedBadge = Math.max(0, feedCount - seenFeedCount);

    const showLiveDock = Boolean(
        room &&
        room.status !== 'lobby' &&
        room.status !== 'ended' &&
        !(room.phase === 'retention' && room.mode === 'm2')
    );

    const tabs: Array<{
        key: NavTab;
        label: string;
        icon: typeof MessageSquare;
        badge?: number;
    }> = [
            { key: 'chat', label: 'Chat', icon: MessageSquare, badge: chatBadge },
            { key: 'feed', label: 'Feed', icon: ScrollText, badge: feedBadge },
            { key: 'sq', label: 'Squads', icon: Briefcase },
            { key: 'ppl', label: 'People', icon: Users },
            { key: 'tr', label: 'Trades', icon: ArrowLeftRight, badge: pendingTrades },
            { key: 'set', label: 'Settings', icon: Settings },
        ];

    return (
        <div
            className={`mx-auto min-h-dvh max-w-[640px] px-2.5 pt-2 ${showLiveDock ? 'pb-24' : 'pb-6'
                }`}
        >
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
                <div className="space-y-2.5">
                    <TopBar />
                    <AiTakeoverBanner />

                    {room.status === 'lobby' ? (
                        <LobbyScreen />
                    ) : room.phase === 'retention' && room.mode === 'm2' ? (
                        <RetentionScreen />
                    ) : (
                        <LiveStage />
                    )}

                    <nav className="grid grid-cols-6 gap-1">
                        {tabs.map(({ key, label, icon: Icon, badge }) => {
                            const active = activeTab === key;
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    title={label}
                                    onClick={() => setActiveTab(key)}
                                    className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 text-[10px] font-bold transition active:scale-95 ${active
                                            ? 'border-[var(--border-accent)] bg-amber-400/15 text-amber-300'
                                            : 'border-[var(--border-subtle)] bg-[var(--surface-soft)] text-[var(--text-muted)]'
                                        }`}
                                >
                                    <Icon className="h-4 w-4" />
                                    <span>{label}</span>
                                    {badge && badge > 0 ? (
                                        <span className="absolute -top-1 -right-1 rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold text-white">
                                            {badge}
                                        </span>
                                    ) : null}
                                </button>
                            );
                        })}
                    </nav>

                    {activeTab === 'chat' && <ChatPanel />}
                    {activeTab === 'feed' && <FeedPanel />}
                    {activeTab === 'sq' && <SquadsPanel />}
                    {activeTab === 'ppl' && <PeoplePanel />}
                    {activeTab === 'tr' && <TradesPanel />}
                    {activeTab === 'set' && <SettingsPanel />}

                    <PlayerModal />
                </div>
            )}
        </div>
    );
}