import { useEffect, useState } from 'react';
import {
    Bot,
    Download,
    Gavel,
    HelpCircle,
    Keyboard,
    ShieldCheck,
    Smartphone,
    Star,
    TrendingUp,
    X,
    Zap,
} from 'lucide-react';
import { audio } from '../lib/audio';
import { haptics } from '../lib/haptics';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface QuickRulesModalProps {
    open: boolean;
    onClose: () => void;
}

export function QuickRulesModal({ open, onClose }: QuickRulesModalProps) {
    const { canInstall, isInstalled, isIos, promptInstall } = usePwaInstall();
    const [installMsg, setInstallMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const handleInstall = async () => {
        audio.click();
        haptics.tap();
        const res = await promptInstall();
        if (res === 'accepted') {
            setInstallMsg('Installed! Launch IPL Auction directly from your Home Screen.');
        } else if (res === 'unavailable') {
            setInstallMsg('Use your browser menu (⋮ or Share) → "Add to Home Screen".');
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                className="ipl-panel-accent flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* HEADER */}
                <div className="flex items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-4 py-3">
                    <div>
                        <div className="font-mono text-[10px] font-black tracking-widest text-[#00b8ff] uppercase">
                            10-SECOND MANAGER BRIEFING
                        </div>
                        <h3 className="font-broadcast text-3xl leading-none font-bold text-white">
                            HOW TO PLAY &amp; SHORTCUTS
                        </h3>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="hud-btn-secondary p-1.5 text-slate-300 hover:text-white"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* BODY */}
                <div className="flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4">
                    {/* FULLSCREEN PWA INSTALL BANNER */}
                    {!isInstalled && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#00b8ff]/55 bg-[#082252]/90 p-3">
                            <div className="flex items-center gap-2.5">
                                <Smartphone className="h-5 w-5 shrink-0 text-[#00b8ff]" />
                                <div>
                                    <div className="font-mono text-[11px] font-black text-white uppercase">
                                        Play Fullscreen Like a Native App
                                    </div>
                                    <div className="text-[11px] text-slate-300">
                                        {isIos
                                            ? 'Tap Safari Share (⬆) → "Add to Home Screen" for zero browser bars.'
                                            : 'Install on your phone or PC for instant fullscreen bidding.'}
                                    </div>
                                </div>
                            </div>

                            {canInstall ? (
                                <button
                                    type="button"
                                    onClick={() => void handleInstall()}
                                    className="paddle-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px]"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    INSTALL APP
                                </button>
                            ) : (
                                <span className="rounded-sm border border-[#00b8ff]/40 bg-[#040d21] px-2.5 py-1 font-mono text-[9px] font-bold text-[#00b8ff]">
                                    {isIos ? 'SAFARI SHARE → ADD' : 'MENU (⋮) → INSTALL'}
                                </span>
                            )}
                        </div>
                    )}

                    {installMsg && (
                        <div className="rounded-sm border border-emerald-400/50 bg-emerald-950/60 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-200">
                            {installMsg}
                        </div>
                    )}

                    {/* CORE RULES GRID */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="ipl-panel space-y-1.5 p-3">
                            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black text-[#f5c542] uppercase">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Franchise Budget &amp; Caps
                            </div>
                            <ul className="space-y-1 text-xs text-slate-200">
                                <li>• Purse: <b className="text-[#f5c542]">₹120.00 Cr</b> per franchise</li>
                                <li>• Squad Size: <b className="text-white">18 to 25 players</b></li>
                                <li>• Overseas Limit: <b className="text-[#00b8ff]">Max 8</b> in squad (<b className="text-white">4</b> in Playing XI)</li>
                                <li>• Increments: +5L (&lt;1Cr) → +10L → +20L → +25L (5Cr+)</li>
                            </ul>
                        </div>

                        <div className="ipl-panel space-y-1.5 p-3">
                            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black text-[#00b8ff] uppercase">
                                <Gavel className="h-3.5 w-3.5" />
                                Live Bidding Controls
                            </div>
                            <ul className="space-y-1 text-xs text-slate-200">
                                <li>• <b className="text-[#f5c542]">+1 / +2 / +5 CR:</b> Jump bids immediately to intimidate rivals</li>
                                <li>• <b className="text-rose-300">PASS:</b> Opt out of a player to fast-forward the lot</li>
                                <li>• <b className="text-[#00b8ff]">AI SKIP / AI SET:</b> AI teams draft skipped lots by real squad need</li>
                                <li>• <b className="text-emerald-300">RTM:</b> Original team matches/raises; highest bidder gets final call</li>
                            </ul>
                        </div>

                        <div className="ipl-panel space-y-1.5 p-3">
                            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black text-[#00b8ff] uppercase">
                                <Bot className="h-3.5 w-3.5" />
                                Auto-Bid &amp; Shortlist
                            </div>
                            <ul className="space-y-1 text-xs text-slate-200">
                                <li>• <Star className="inline h-3 w-3 text-[#f5c542]" /> Star targets in <b>Shortlist</b> &amp; pre-set your Max Cr cap</li>
                                <li>• Toggle <b>AUTO-BID</b> to let the engine bid hands-free up to your cap</li>
                                <li>• <TrendingUp className="inline h-3 w-3 text-emerald-400" /> Watch the live <b>Scout Meter</b> (<span className="text-emerald-300">STEAL</span> → <span className="text-rose-300">OVERPAY</span>)</li>
                            </ul>
                        </div>

                        <div className="ipl-panel space-y-1.5 p-3">
                            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black text-[#f5c542] uppercase">
                                <Keyboard className="h-3.5 w-3.5" />
                                Desktop Keyboard Shortcuts
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 pt-0.5 font-mono text-[11px]">
                                {[
                                    ['SPACE', 'Place Bid'],
                                    ['P', 'Pass Lot'],
                                    ['F', 'Franchises'],
                                    ['U', 'Pool Tracker'],
                                    ['S', 'Shortlist'],
                                    ['?', 'Rules Modal'],
                                ].map(([key, desc]) => (
                                    <div
                                        key={key}
                                        className="flex items-center justify-between rounded-sm bg-[#040d21] px-2 py-1"
                                    >
                                        <span className="rounded-sm border border-[#3898ff]/50 bg-[#082252] px-1.5 py-0.5 text-[10px] font-black text-[#f5c542]">
                                            {key}
                                        </span>
                                        <span className="text-[10px] text-slate-200">{desc}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#3898ff]/25 bg-[#061533] px-3 py-2 font-mono text-[10px] text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                            <Zap className="h-3.5 w-3.5 text-[#f5c542]" />
                            After the auction, open <b className="text-white">XI &amp; PLAYOFFS</b> to
                            download your PNG Squad Poster &amp; simulate the IPL trophy!
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Reusable Masthead Controls: Compact "?" Rules Button + 1-Tap "INSTALL" Pill (auto-hides if installed)
export function MastheadUtilityControls() {
    const [open, setOpen] = useState(false);
    const { canInstall, promptInstall } = usePwaInstall();

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === '?') {
                e.preventDefault();
                setOpen((v) => !v);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    audio.click();
                    haptics.tap();
                    setOpen(true);
                }}
                title="How to Play & Shortcuts (Hotkey: ?)"
                className="hud-btn-secondary inline-flex items-center justify-center p-1.5 text-slate-200 hover:text-[#f5c542]"
            >
                <HelpCircle className="h-3.5 w-3.5 text-[#f5c542]" />
            </button>

            {canInstall && (
                <button
                    type="button"
                    onClick={() => {
                        audio.click();
                        haptics.tap();
                        void promptInstall();
                    }}
                    title="Install IPL Auction as a Fullscreen App"
                    className="hud-btn-secondary inline-flex items-center gap-1 border-[#00b8ff]/55 px-2 py-1 font-mono text-[9px] text-[#00b8ff]"
                >
                    <Download className="h-3 w-3" />
                    <span className="hidden sm:inline">APP</span>
                </button>
            )}

            <QuickRulesModal open={open} onClose={() => setOpen(false)} />
        </>
    );
}