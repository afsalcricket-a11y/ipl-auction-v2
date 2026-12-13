type WebkitWindow = Window & {
    webkitAudioContext?: typeof AudioContext;
};

let audioCtx: AudioContext | null = null;
let soundEnabled =
    typeof window !== 'undefined' ? localStorage.getItem('snd') !== '0' : true;
let listenersBound = false;

function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
        const Ctor =
            window.AudioContext || (window as WebkitWindow).webkitAudioContext;
        if (!Ctor) return null;
        if (!audioCtx) audioCtx = new Ctor();
        if (audioCtx.state === 'suspended') {
            void audioCtx.resume();
        }
        return audioCtx;
    } catch {
        return null;
    }
}

export function initAudioUnlock(): void {
    if (typeof document === 'undefined' || listenersBound) return;
    listenersBound = true;
    const unlock = () => {
        getAudioContext();
    };
    (['pointerdown', 'touchstart', 'click', 'keydown'] as const).forEach((ev) => {
        document.addEventListener(ev, unlock, { passive: true });
    });
}

export function isSoundEnabled(): boolean {
    return soundEnabled;
}

export function setSoundEnabled(enabled: boolean): void {
    soundEnabled = enabled;
    if (typeof window !== 'undefined') {
        localStorage.setItem('snd', enabled ? '1' : '0');
    }
}

export function haptic(pattern: number | number[] = 15): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
            navigator.vibrate(pattern);
        } catch {
            // Ignore unsupported environments
        }
    }
}

function tone(
    freq: number,
    offsetSec: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.2,
    freqEnd?: number
): void {
    if (!soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + offsetSec;
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        if (freqEnd !== undefined) {
            osc.frequency.exponentialRampToValueAtTime(freqEnd, start + durationSec);
        }
        gain.gain.setValueAtTime(volume, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + durationSec + 0.02);
    } catch {
        // Ignore Web Audio errors when blocked before gesture
    }
}

function gavelStrike(offsetSec: number, volume = 0.55): void {
    if (!soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
        const start = ctx.currentTime + offsetSec;
        const len = Math.floor(ctx.sampleRate * 0.045);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, start);
        filter.Q.setValueAtTime(2.2, start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume * 0.7, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(start);

        tone(175, offsetSec, 0.12, 'triangle', volume, 72);
        tone(320, offsetSec, 0.055, 'sine', volume * 0.4, 120);
    } catch {
        // Ignore
    }
}

export const audio = {
    click(): void {
        tone(720, 0, 0.04, 'triangle', 0.15);
    },
    bid(): void {
        tone(740, 0, 0.07, 'triangle', 0.22, 1108);
        tone(1108, 0.045, 0.13, 'sine', 0.24, 1480);
        tone(1480, 0.08, 0.11, 'triangle', 0.12);
        haptic(15);
    },
    watch(): void {
        tone(987.77, 0, 0.09, 'sine', 0.22);
        tone(1318.51, 0.09, 0.18, 'triangle', 0.25);
        haptic([20, 40, 20]);
    },
    sold(): void {
        gavelStrike(0, 0.62);
        gavelStrike(0.18, 0.72);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            tone(f, 0.34 + i * 0.085, 0.42, 'triangle', 0.24);
            tone(f * 1.5, 0.34 + i * 0.085, 0.28, 'sine', 0.09);
        });
        tone(1046.5, 0.68, 0.55, 'sawtooth', 0.08);
        haptic([25, 50, 40]);
    },
    unsold(): void {
        tone(210, 0, 0.22, 'sawtooth', 0.16, 155);
        tone(150, 0.18, 0.34, 'sawtooth', 0.18, 92);
        tone(110, 0.18, 0.34, 'triangle', 0.22, 78);
    },
    trade(): void {
        [587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
            tone(f, i * 0.09, 0.28, 'sine', 0.2);
        });
        haptic([20, 30, 20]);
    },
    tick(secondsLeft: number): void {
        tone(secondsLeft === 1 ? 1680 : 1120, 0, 0.08, 'triangle', 0.24);
        tone(secondsLeft === 1 ? 220 : 160, 0, 0.06, 'sine', 0.18);
    },
    rtm(): void {
        [523.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => {
            tone(f, i * 0.11, 0.18, 'triangle', 0.24);
        });
        haptic([30, 40, 30]);
    },
};