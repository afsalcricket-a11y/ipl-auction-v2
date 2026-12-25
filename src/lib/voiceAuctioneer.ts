const VOICE_STORAGE_KEY = 'ipl_voice_auctioneer_on';

let cachedVoice: SpeechSynthesisVoice | null = null;
let lastSpokenAt = 0;

export function isVoiceSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getVoiceEnabled(): boolean {
    if (!isVoiceSupported()) return false;
    try {
        return localStorage.getItem(VOICE_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

export function setVoiceEnabled(enabled: boolean): void {
    try {
        localStorage.setItem(VOICE_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
        // ignore storage errors
    }
    if (!enabled) stopVoice();
}

export function stopVoice(): void {
    if (!isVoiceSupported()) return;
    try {
        window.speechSynthesis.cancel();
    } catch {
        // ignore
    }
}

function pickVoice(): SpeechSynthesisVoice | null {
    if (!isVoiceSupported()) return null;
    if (cachedVoice) return cachedVoice;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    cachedVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
        voices[0] ||
        null;
    return cachedVoice;
}

function formatSpokenPrice(amountCr: number): string {
    const clean = Number(amountCr || 0);
    if (clean < 1) {
        return `${Math.round(clean * 100)} Lakh`;
    }
    const trimmed = Number.isInteger(clean) ? String(clean) : clean.toFixed(2).replace(/0$/, '');
    return `${trimmed} Crore`;
}

function speakLine(text: string, opts?: { rate?: number; pitch?: number; force?: boolean }): void {
    if (!isVoiceSupported() || !getVoiceEnabled()) return;
    const now = Date.now();
    if (!opts?.force && now - lastSpokenAt < 900) return;
    lastSpokenAt = now;

    try {
        // Cancel queued utterances so rapid bids never lag behind the live timer
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice();
        if (v) u.voice = v;
        u.lang = v?.lang || 'en-IN';
        u.rate = opts?.rate ?? 1.12;
        u.pitch = opts?.pitch ?? 1.02;
        u.volume = 0.95;
        window.speechSynthesis.speak(u);
    } catch {
        // ignore speech synthesis restrictions before user gesture
    }
}

export function announceLot(playerName: string, basePriceCr: number): void {
    speakLine(`Next on the block, ${playerName}. Base price ${formatSpokenPrice(basePriceCr)}.`, {
        rate: 1.08,
        force: true,
    });
}

export function announceBid(teamName: string, amountCr: number): void {
    speakLine(`${formatSpokenPrice(amountCr)} to ${teamName}.`, { rate: 1.18 });
}

export function announceGoingOnce(secLeft: number): void {
    if (secLeft === 2) {
        speakLine('Going once.', { rate: 1.15, force: true });
    } else if (secLeft === 1) {
        speakLine('Going twice.', { rate: 1.2, force: true });
    }
}

export function announceSold(
    playerName: string,
    teamName: string,
    priceCr: number,
    isRtm = false
): void {
    const line = isRtm
        ? `Right to Match! ${playerName} retained by ${teamName} for ${formatSpokenPrice(priceCr)}.`
        : `Sold! ${playerName} goes to ${teamName} for ${formatSpokenPrice(priceCr)}.`;
    speakLine(line, { rate: 1.06, pitch: 1.06, force: true });
}

export function announceUnsold(playerName: string): void {
    speakLine(`${playerName} goes unsold.`, { rate: 1.08, force: true });
}