import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../store/useAuctionStore';
import { haptics } from '../lib/haptics';

export const REACTION_ITEMS = [
    { key: 'fire', emoji: '🔥', label: 'Bidding War' },
    { key: 'money', emoji: '💰', label: 'Big Money' },
    { key: 'skull', emoji: '💀', label: 'Overpay / Steal' },
    { key: 'clap', emoji: '👏', label: 'Great Buy' },
] as const;

export type ReactionEmojiKey = (typeof REACTION_ITEMS)[number]['key'];

export interface FloatingReaction {
    id: string;
    emoji: string;
    sender: string;
    leftPct: number;
}

export function useLiveReactions(roomCode: string | null, senderLabel: string) {
    const [items, setItems] = useState<FloatingReaction[]>([]);
    const channelRef = useRef<RealtimeChannel | null>(null);
    const lastSentRef = useRef(0);

    const pushLocalReaction = useCallback((emoji: string, sender: string) => {
        const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const leftPct = 14 + Math.floor(Math.random() * 72);
        setItems((prev) => [...prev.slice(-14), { id, emoji, sender, leftPct }]);
        setTimeout(() => {
            setItems((prev) => prev.filter((item) => item.id !== id));
        }, 2300);
    }, []);

    useEffect(() => {
        if (!roomCode) return;
        const ch = supabase.channel(`react_${roomCode.toUpperCase()}`, {
            config: { broadcast: { self: false } },
        });

        ch.on('broadcast', { event: 'react' }, (msg) => {
            const payload = msg?.payload as { emoji?: string; sender?: string } | undefined;
            if (payload?.emoji) {
                pushLocalReaction(payload.emoji, payload.sender || 'Manager');
            }
        }).subscribe();

        channelRef.current = ch;
        return () => {
            channelRef.current = null;
            void supabase.removeChannel(ch);
        };
    }, [roomCode, pushLocalReaction]);

    const sendReaction = useCallback(
        (emoji: string) => {
            const now = Date.now();
            if (now - lastSentRef.current < 350) return;
            lastSentRef.current = now;

            haptics.tap();
            const label = senderLabel || 'Fan';
            pushLocalReaction(emoji, label);

            if (channelRef.current) {
                void channelRef.current.send({
                    type: 'broadcast',
                    event: 'react',
                    payload: { emoji, sender: label },
                });
            }
        },
        [senderLabel, pushLocalReaction]
    );

    return { reactions: items, sendReaction, pushLocalReaction };
}

export function LiveReactionsOverlay({ reactions }: { reactions: FloatingReaction[] }) {
    return (
        <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
            <AnimatePresence>
                {reactions.map((rx) => (
                    <motion.div
                        key={rx.id}
                        initial={{ opacity: 0, y: 0, scale: 0.7 }}
                        animate={{ opacity: [0, 1, 1, 0], y: -270, scale: [0.8, 1.2, 1.0] }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 2.15, ease: 'easeOut' }}
                        style={{ left: `${rx.leftPct}%`, bottom: '128px' }}
                        className="absolute flex -translate-x-1/2 flex-col items-center"
                    >
                        <span className="text-3xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)] sm:text-4xl">
                            {rx.emoji}
                        </span>
                        <span className="mt-0.5 rounded-sm bg-[#040d21]/85 px-1.5 py-0.5 font-mono text-[9px] font-black text-[#f5c542] shadow">
                            {rx.sender}
                        </span>
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
}

export function ReactionBar({ onReact }: { onReact: (emoji: string) => void }) {
    return (
        <div className="inline-flex items-center gap-1">
            {REACTION_ITEMS.map((item) => (
                <button
                    key={item.key}
                    type="button"
                    title={item.label}
                    onClick={() => onReact(item.emoji)}
                    className="rounded-sm border border-[#3898ff]/30 bg-[#061533]/90 px-2 py-1 text-sm leading-none transition hover:scale-110 hover:border-[#f5c542] active:scale-95"
                >
                    {item.emoji}
                </button>
            ))}
        </div>
    );
}