import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useAuctionStore } from '../store/useAuctionStore';
import type { ToastKind } from '../types/auction';

const TOAST_STYLES: Record<ToastKind, string> = {
    info: 'border-l-blue-500 bg-[#0e1c40]/95 text-slate-100',
    bid: 'border-l-amber-400 bg-[#0e1c40]/95 text-amber-100',
    rtm: 'border-l-orange-500 bg-[#3b2706]/95 text-amber-100',
    success: 'border-l-emerald-500 bg-[#082c22]/95 text-emerald-100',
    error: 'border-l-red-500 bg-[#3a1717]/95 text-red-100',
    warn: 'border-l-amber-500 bg-[#3b2706]/95 text-amber-100',
};

export function ToastStack() {
    const toasts = useAuctionStore((s) => s.toasts);
    const dismissToast = useAuctionStore((s) => s.dismissToast);

    return (
        <div className="pointer-events-none fixed top-2 left-1/2 z-50 flex w-[min(94vw,420px)] -translate-x-1/2 flex-col gap-1.5">
            <AnimatePresence initial={false}>
                {toasts.map((t) => (
                    <motion.div
                        key={t.id}
                        initial={{ opacity: 0, y: -12, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.95 }}
                        transition={{ duration: 0.18 }}
                        onClick={() => dismissToast(t.id)}
                        className={`pointer-events-auto cursor-pointer rounded-xl border border-amber-400/25 border-l-4 px-3 py-2 text-xs font-bold shadow-lg backdrop-blur-md ${TOAST_STYLES[t.kind]}`}
                    >
                        {t.message || t.text}
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
}

export function CustomDialog() {
    const dialog = useAuctionStore((s) => s.dialog);
    const closeDialog = useAuctionStore((s) => s.closeDialog);
    const [inputVal, setInputVal] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setInputVal(dialog?.defaultValue ?? '');
        setBusy(false);
    }, [dialog]);

    const handleConfirm = async () => {
        if (!dialog || busy) return;
        setBusy(true);
        try {
            await dialog.onConfirm?.(
                dialog.mode === 'prompt' ? inputVal : undefined
            );
        } finally {
            setBusy(false);
            closeDialog();
        }
    };

    const handleCancel = () => {
        dialog?.onCancel?.();
        closeDialog();
    };

    return (
        <AnimatePresence>
            {dialog && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={handleCancel}
                    className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-xs sm:items-center"
                >
                    <motion.div
                        initial={{ y: 40, opacity: 0, scale: 0.97 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 40, opacity: 0, scale: 0.97 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        onClick={(e) => e.stopPropagation()}
                        className="app-card-accent w-full max-w-md rounded-2xl p-4"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-extrabold">{dialog.title}</h3>
                            <button
                                type="button"
                                onClick={handleCancel}
                                className="app-soft rounded-lg p-1.5 text-[var(--text-muted)]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <p className="mt-2 text-sm text-[var(--text-muted)]">
                            {dialog.message}
                        </p>

                        {dialog.mode === 'prompt' && (
                            <input
                                type={dialog.inputType ?? 'text'}
                                value={inputVal}
                                placeholder={dialog.placeholder}
                                onChange={(e) => setInputVal(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') void handleConfirm();
                                }}
                                autoFocus
                                className="app-soft mt-3 w-full rounded-xl px-3 py-2.5 text-sm outline-none focus:border-amber-400"
                            />
                        )}

                        <div className="mt-4 flex gap-2">
                            {dialog.mode !== 'info' && (
                                <button
                                    type="button"
                                    onClick={handleCancel}
                                    className="app-soft flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold active:scale-95"
                                >
                                    {dialog.cancelLabel ?? 'Cancel'}
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleConfirm()}
                                className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-extrabold active:scale-95 disabled:opacity-50 ${dialog.danger
                                        ? 'bg-red-600 text-white'
                                        : 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                                    }`}
                            >
                                {dialog.confirmLabel ?? 'OK'}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

const CONFETTI_COLORS = ['#10b981', '#f59e0b', '#8b5cf6', '#3b82f6', '#ef4444'];

export function ConfettiBurst() {
    const confettiTick = useAuctionStore((s) => s.confettiTick);
    const [pieces, setPieces] = useState<
        Array<{ id: string; left: number; color: string; delay: number }>
    >([]);

    useEffect(() => {
        if (confettiTick <= 0) return;
        const next = Array.from({ length: 32 }, (_, i) => ({
            id: `${confettiTick}_${i}`,
            left: Math.random() * 100,
            color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            delay: Math.random() * 0.35,
        }));
        setPieces(next);
        const timer = setTimeout(() => setPieces([]), 2400);
        return () => clearTimeout(timer);
    }, [confettiTick]);

    if (!pieces.length) return null;

    return (
        <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
            {pieces.map((p) => (
                <span
                    key={p.id}
                    className="confetti-piece"
                    style={{
                        left: `${p.left}%`,
                        backgroundColor: p.color,
                        animationDelay: `${p.delay}s`,
                    }}
                />
            ))}
        </div>
    );
}