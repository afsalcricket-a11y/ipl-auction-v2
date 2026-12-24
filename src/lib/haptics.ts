function vibrate(pattern: number | number[]): void {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(pattern);
        }
    } catch {
        // ignore unsupported browsers/iOS Safari
    }
}

export const haptics = {
    tap: () => vibrate(12),
    bid: () => vibrate(24),
    outbid: () => vibrate([35, 35, 35]),
    urgent: () => vibrate(18),
    sold: () => vibrate([40, 30, 70]),
    unsold: () => vibrate([25, 40]),
};