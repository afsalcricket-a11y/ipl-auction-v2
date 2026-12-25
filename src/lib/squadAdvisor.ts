import type { Player, TeamCode } from '../types/auction';

export type PoolPreset = 'mega' | 'mini' | 'blitz';

export const POOL_PRESETS: {
    key: PoolPreset;
    label: string;
    countLabel: string;
    limit: number | null;
    duration: string;
    desc: string;
}[] = [
        {
            key: 'mega',
            label: 'MEGA',
            countLabel: 'FULL POOL',
            limit: null,
            duration: '45–60 min',
            desc: 'Complete 250+ player mega auction across all 14 sets.',
        },
        {
            key: 'mini',
            label: 'MINI',
            countLabel: '80 STARS',
            limit: 80,
            duration: '15–20 min',
            desc: 'Role-balanced top 80 players for a fast, competitive auction.',
        },
        {
            key: 'blitz',
            label: 'BLITZ',
            countLabel: '50 MARQUEE',
            limit: 50,
            duration: '8–10 min',
            desc: 'High-speed marquee sprint with the top 50 franchise stars.',
        },
    ];

// ==================== TACTICAL T20 ROLES ====================
export type TacticalTag =
    | 'OPENER'
    | 'ANCHOR'
    | 'FINISHER'
    | 'POWERPLAY'
    | 'DEATH'
    | 'SPIN WIZ';

const KNOWN_OPENERS = new Set([
    'virat kohli', 'rohit sharma', 'shubman gill', 'yashasvi jaiswal', 'ruturaj gaikwad',
    'travis head', 'abhishek sharma', 'phil salt', 'jos buttler', 'quinton de kock',
    'kl rahul', 'ishaan kishan', 'ishan kishan', 'devon conway', 'faf du plessis',
    'david warner', 'sai sudharsan', 'prabhsimran singh', 'rachin ravindra', 'sunil narine',
    'jake fraser-mcgurk', 'mitchell marsh', 'aiden markram', 'sanju samson', 'ryan rickelton',
]);

const KNOWN_FINISHERS = new Set([
    'ms dhoni', 'hardik pandya', 'rinku singh', 'andre russell', 'heinrich klaasen',
    'nicholas pooran', 'david miller', 'shimron hetmyer', 'tim david', 'tristan stubbs',
    'glenn maxwell', 'liam livingstone', 'ravindra jadeja', 'shivam dube', 'rahul tewatia',
    'shashank singh', 'ashutosh sharma', 'jitesh sharma', 'dhruv jurel', 'ramandeep singh',
    'marcus stoinis', 'romario shepherd', 'abdul samad', 'shahrukh khan', 'riyan parag',
]);

const KNOWN_DEATH_BOWLERS = new Set([
    'jasprit bumrah', 'matheesha pathirana', 'arshdeep singh', 'mitchell starc', 'pat cummins',
    't natarajan', 'harshal patel', 'sandeep sharma', 'josh hazlewood', 'jofra archer',
    'kagiso rabada', 'trent boult', 'mohammed shami', 'mohammed siraj', 'mayank yadav',
    'avesh khan', 'harshit rana', 'bhuvneshwar kumar', 'khaleel ahmed', 'yash dayal',
    'mukesh kumar', 'prasidh krishna', 'marco jansen', 'mohsin khan', 'gerald coetzee',
]);

const KNOWN_POWERPLAY_BOWLERS = new Set([
    'trent boult', 'bhuvneshwar kumar', 'deepak chahar', 'mohammed shami', 'mohammed siraj',
    'mitchell starc', 'josh hazlewood', 'arshdeep singh', 'jasprit bumrah', 'kagiso rabada',
    'khaleel ahmed', 'jofra archer', 'marco jansen', 'vaibhav arora', 'akash deep',
    'mukesh choudhary', 'yash dayal', 'tushar deshpande',
]);

function normPlayerName(name?: string | null): string {
    return String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getPlayerTacticalTags(player?: Player | null): TacticalTag[] {
    if (!player) return [];
    const tags: TacticalTag[] = [];
    const n = normPlayerName(player.name);
    const role = (player.role || '').toLowerCase();
    const raw = player as Player & Record<string, any>;
    const style = String(raw.bowl_type ?? raw.style ?? '').toLowerCase();
    const rating = Number(player.rating ?? 78);

    if (KNOWN_OPENERS.has(n)) tags.push('OPENER');
    if (KNOWN_FINISHERS.has(n)) tags.push('FINISHER');
    if (KNOWN_DEATH_BOWLERS.has(n)) tags.push('DEATH');
    if (KNOWN_POWERPLAY_BOWLERS.has(n)) tags.push('POWERPLAY');

    const isSpin =
        role.includes('spin') ||
        style.includes('spin') ||
        style.includes('leg') ||
        style.includes('orthodox') ||
        style.includes('offbreak');

    if (isSpin && rating >= 80) tags.push('SPIN WIZ');

    // Smart deterministic fallback so every player has at least 1 tactical badge
    if (tags.length === 0) {
        if (role.includes('wk')) {
            tags.push(rating >= 85 ? 'FINISHER' : 'OPENER');
        } else if (role.includes('all') || role === 'ar') {
            tags.push(isSpin ? 'SPIN WIZ' : 'FINISHER');
        } else if (isSpin) {
            tags.push('SPIN WIZ');
        } else if (role.includes('bowl') || role.includes('pace')) {
            tags.push(rating >= 83 ? 'DEATH' : 'POWERPLAY');
        } else {
            tags.push(rating >= 85 ? 'ANCHOR' : 'OPENER');
        }
    }

    return Array.from(new Set(tags)).slice(0, 2);
}

// ==================== HOME GROUND ADVANTAGE DNA ====================
export interface HomeGroundInfo {
    stadium: string;
    city: string;
    pitchTag: string;
    boostDesc: string;
    spinNeed: number;
    paceNeed: number;
    finisherNeed: number;
    deathNeed: number;
}

export const HOME_GROUNDS: Record<TeamCode, HomeGroundInfo> = {
    CSK: {
        stadium: 'Chepauk (MA Chidambaram)',
        city: 'Chennai',
        pitchTag: 'SPIN FORTRESS',
        boostDesc: 'Rewards 2+ Spin Wizards & Death specialists',
        spinNeed: 2,
        paceNeed: 2,
        finisherNeed: 2,
        deathNeed: 2,
    },
    MI: {
        stadium: 'Wankhede Stadium',
        city: 'Mumbai',
        pitchTag: 'PACE & POWER',
        boostDesc: 'Rewards 3+ Powerplay/Death Pacers & Finishers',
        spinNeed: 1,
        paceNeed: 3,
        finisherNeed: 2,
        deathNeed: 2,
    },
    RCB: {
        stadium: 'M. Chinnaswamy Stadium',
        city: 'Bengaluru',
        pitchTag: 'HIGH-SCORING BELTER',
        boostDesc: 'Rewards explosive Finishers & Death Bowlers',
        spinNeed: 1,
        paceNeed: 3,
        finisherNeed: 3,
        deathNeed: 2,
    },
    KKR: {
        stadium: 'Eden Gardens',
        city: 'Kolkata',
        pitchTag: 'SPIN & BIG HITTERS',
        boostDesc: 'Rewards Spin Wizards & All-Round Finishers',
        spinNeed: 2,
        paceNeed: 2,
        finisherNeed: 3,
        deathNeed: 1,
    },
    SRH: {
        stadium: 'Rajiv Gandhi Stadium',
        city: 'Hyderabad',
        pitchTag: 'BATTING HIGHWAY',
        boostDesc: 'Rewards aggressive Openers & Death Pace',
        spinNeed: 1,
        paceNeed: 3,
        finisherNeed: 2,
        deathNeed: 2,
    },
    RR: {
        stadium: 'Sawai Mansingh Stadium',
        city: 'Jaipur',
        pitchTag: 'BIG BOUNDARIES · SPIN',
        boostDesc: 'Rewards 2+ Spin Wizards & Powerplay Swing',
        spinNeed: 2,
        paceNeed: 2,
        finisherNeed: 2,
        deathNeed: 1,
    },
    DC: {
        stadium: 'Arun Jaitley Stadium',
        city: 'Delhi',
        pitchTag: 'TRUE TRACK · WRIST SPIN',
        boostDesc: 'Rewards Spin Wizards & explosive Top-Order',
        spinNeed: 2,
        paceNeed: 2,
        finisherNeed: 2,
        deathNeed: 2,
    },
    PBKS: {
        stadium: 'Mullanpur Stadium',
        city: 'New Chandigarh',
        pitchTag: 'TRUE BOUNCE · PACE',
        boostDesc: 'Rewards 3+ Pacers & Power Finishers',
        spinNeed: 1,
        paceNeed: 3,
        finisherNeed: 2,
        deathNeed: 2,
    },
    GT: {
        stadium: 'Narendra Modi Stadium',
        city: 'Ahmedabad',
        pitchTag: 'BALANCED · PACE & SPIN',
        boostDesc: 'Rewards Balanced Pace, Spin & Anchors',
        spinNeed: 2,
        paceNeed: 3,
        finisherNeed: 2,
        deathNeed: 2,
    },
    LSG: {
        stadium: 'Ekana Cricket Stadium',
        city: 'Lucknow',
        pitchTag: 'GRIPPY · CRAFTY BOWLING',
        boostDesc: 'Rewards Spin Wizards & Death Control',
        spinNeed: 2,
        paceNeed: 2,
        finisherNeed: 2,
        deathNeed: 2,
    },
};

export interface HomeGroundFit {
    stadium: string;
    pitchTag: string;
    fitPct: number;
    bonusOvr: number;
    verdict: string;
    missingTactics: string[];
}

export function computeHomeGroundFit(team: TeamCode, roster: Player[]): HomeGroundFit {
    const g = HOME_GROUNDS[team];
    let openers = 0;
    let finishers = 0;
    let death = 0;
    let powerplay = 0;
    let spinWiz = 0;

    for (const p of roster) {
        const tags = getPlayerTacticalTags(p);
        if (tags.includes('OPENER')) openers++;
        if (tags.includes('FINISHER')) finishers++;
        if (tags.includes('DEATH')) death++;
        if (tags.includes('POWERPLAY')) powerplay++;
        if (tags.includes('SPIN WIZ')) spinWiz++;
    }

    const paceCombo = Math.max(death, powerplay);
    const ratios = [
        Math.min(1, spinWiz / Math.max(1, g.spinNeed)),
        Math.min(1, paceCombo / Math.max(1, g.paceNeed)),
        Math.min(1, finishers / Math.max(1, g.finisherNeed)),
        Math.min(1, death / Math.max(1, g.deathNeed)),
    ];
    const fitPct = Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);
    const bonusOvr =
        fitPct >= 90 ? 4 : fitPct >= 75 ? 3 : fitPct >= 55 ? 2 : fitPct >= 35 ? 1 : 0;

    const missingTactics: string[] = [];
    if (openers < 2) missingTactics.push('OPENER');
    if (finishers < g.finisherNeed) missingTactics.push('FINISHER');
    if (death < g.deathNeed) missingTactics.push('DEATH BOWL');
    if (spinWiz < g.spinNeed) missingTactics.push('SPIN WIZ');

    const verdict =
        fitPct >= 85
            ? 'FORTRESS FIT'
            : fitPct >= 65
                ? 'STRONG HOME FIT'
                : fitPct >= 40
                    ? 'DEVELOPING FIT'
                    : 'NEEDS SPECIALISTS';

    return {
        stadium: g.stadium,
        pitchTag: g.pitchTag,
        fitPct,
        bonusOvr,
        verdict,
        missingTactics,
    };
}

// ==================== PASSED-PLAYER SCOUT PREDICTION MINI-GAME ====================
export type PredictionBand = 'unsold' | 'under5' | 'mid5to12' | 'over12';

export const PREDICTION_BANDS: Array<{ key: PredictionBand; label: string }> = [
    { key: 'unsold', label: 'UNSOLD' },
    { key: 'under5', label: '< ₹5 Cr' },
    { key: 'mid5to12', label: '₹5–12 Cr' },
    { key: 'over12', label: '₹12 Cr+' },
];

export interface ScoutPredictionScore {
    points: number;
    hits: number;
    total: number;
    streak: number;
    bestStreak: number;
}

export function resolveActualBand(resKind?: string | null, price?: number | null): PredictionBand {
    if (resKind === 'unsold' || !price || price <= 0) return 'unsold';
    if (price < 5) return 'under5';
    if (price < 12) return 'mid5to12';
    return 'over12';
}

export function loadScoutScore(roomCode?: string | null): ScoutPredictionScore {
    const fallback: ScoutPredictionScore = { points: 0, hits: 0, total: 0, streak: 0, bestStreak: 0 };
    if (!roomCode) return fallback;
    try {
        const raw = localStorage.getItem(`ipl_scout_pred_${roomCode.toUpperCase()}`);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return {
            points: Number(parsed.points || 0),
            hits: Number(parsed.hits || 0),
            total: Number(parsed.total || 0),
            streak: Number(parsed.streak || 0),
            bestStreak: Number(parsed.bestStreak || 0),
        };
    } catch {
        return fallback;
    }
}

export function saveScoutScore(roomCode: string, score: ScoutPredictionScore): void {
    try {
        localStorage.setItem(`ipl_scout_pred_${roomCode.toUpperCase()}`, JSON.stringify(score));
    } catch {
        // ignore
    }
}

// ==================== EXISTING SQUAD ADVISOR + PRESET POOL ====================
export interface AdvisorCounts {
    total: number;
    os: number;
    bat: number;
    wk: number;
    ar: number;
    pace: number;
    spin: number;
}

export interface SquadAdvice {
    needs: string[];
    tacticalNeeds: string[];
    homeFit: HomeGroundFit | null;
    osLeft: number;
    slotsLeft: number;
    minRemaining: number;
    safeMax: number;
}

const DEFAULT_BASE_URL = 'https://afsalcricket-a11y.github.io/ipl-auction-v2/';

function classifyPresetRole(roleRaw?: string): 'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN' {
    const r = (roleRaw || '').toLowerCase();
    if (r.includes('wk') || r.includes('keep')) return 'WK';
    if (r.includes('all') || r === 'ar') return 'AR';
    if (r.includes('spin')) return 'SPIN';
    if (r.includes('bowl') || r.includes('pace')) return 'PACE';
    return 'BAT';
}

export function buildPresetPool(catalog: Player[], preset: PoolPreset): Player[] {
    const cfg = POOL_PRESETS.find((p) => p.key === preset);
    if (!cfg || !cfg.limit || catalog.length <= cfg.limit) {
        return [...catalog];
    }

    const limit = cfg.limit;
    const ranked = [...catalog].sort((a, b) => {
        const rDiff = Number(b.rating ?? 80) - Number(a.rating ?? 80);
        if (rDiff !== 0) return rDiff;
        const bDiff =
            Number((b.base ?? b.base_price) ?? 0.5) - Number((a.base ?? a.base_price) ?? 0.5);
        if (bDiff !== 0) return bDiff;
        return Number((a.set_order ?? a.set_no) ?? 99) - Number((b.set_order ?? b.set_no) ?? 99);
    });

    const quotas: Record<'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN', number> =
        preset === 'blitz'
            ? { BAT: 14, WK: 6, AR: 10, PACE: 13, SPIN: 7 }
            : { BAT: 22, WK: 10, AR: 16, PACE: 20, SPIN: 12 };

    const pickedIds = new Set<string>();
    const picked: Player[] = [];
    const roleCounts: Record<'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN', number> = {
        BAT: 0,
        WK: 0,
        AR: 0,
        PACE: 0,
        SPIN: 0,
    };

    for (const p of ranked) {
        if (picked.length >= limit) break;
        const key = String(p.id);
        const bucket = classifyPresetRole(p.role);
        if (roleCounts[bucket] < quotas[bucket]) {
            roleCounts[bucket]++;
            pickedIds.add(key);
            picked.push(p);
        }
    }

    for (const p of ranked) {
        if (picked.length >= limit) break;
        const key = String(p.id);
        if (!pickedIds.has(key)) {
            pickedIds.add(key);
            picked.push(p);
        }
    }

    return picked;
}

export function buildSquadAdvice(
    counts: AdvisorCounts,
    purse: number,
    rosterPlayers?: Player[],
    team?: TeamCode | null
): SquadAdvice {
    const needs: string[] = [];

    if (counts.wk < 2) needs.push(`${2 - counts.wk} WK`);
    if (counts.pace < 4) needs.push(`${4 - counts.pace} PACE`);
    if (counts.spin < 2) needs.push(`${2 - counts.spin} SPIN`);
    if (counts.ar < 3) needs.push(`${3 - counts.ar} AR`);
    if (counts.bat < 5) needs.push(`${5 - counts.bat} BAT`);

    let homeFit: HomeGroundFit | null = null;
    let tacticalNeeds: string[] = [];

    if (team && Array.isArray(rosterPlayers)) {
        homeFit = computeHomeGroundFit(team, rosterPlayers);
        tacticalNeeds = homeFit.missingTactics.slice(0, 2);
    }

    const minSquad = 18;
    const slotsLeft = Math.max(0, 25 - counts.total);
    const osLeft = Math.max(0, 8 - counts.os);
    const minRemaining = Math.max(0, minSquad - counts.total);
    const reserveSlots = Math.max(0, minSquad - counts.total - 1);
    const safeMax = Math.max(0, Number((Number(purse) - reserveSlots * 0.3).toFixed(2)));

    return {
        needs: needs.slice(0, 4),
        tacticalNeeds,
        homeFit,
        osLeft,
        slotsLeft,
        minRemaining,
        safeMax,
    };
}

export function buildInviteLink(roomCode: string): string {
    const clean = roomCode.trim().toUpperCase();
    try {
        if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
            const base = `${window.location.origin}${window.location.pathname}`;
            return `${base}?join=${encodeURIComponent(clean)}`;
        }
    } catch {
        // fallback below
    }
    return `${DEFAULT_BASE_URL}?join=${encodeURIComponent(clean)}`;
}

export function buildWhatsAppShareUrl(roomCode: string, roomName?: string): string {
    const clean = roomCode.trim().toUpperCase();
    const link = buildInviteLink(clean);
    const title = roomName?.trim() || 'IPL Mega Auction 2027';
    const text = `Join my ${title} room!\nRoom Code: ${clean}\nOne-tap join link: ${link}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function readJoinCodeFromUrl(): string {
    try {
        if (typeof window === 'undefined') return '';
        const params = new URLSearchParams(window.location.search);
        const raw = (params.get('join') || params.get('room') || '').trim().toUpperCase();
        return raw.length >= 4 && raw.length <= 6 ? raw : '';
    } catch {
        return '';
    }
}

export function clearJoinCodeFromUrl(): void {
    try {
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (url.searchParams.has('join') || url.searchParams.has('room')) {
            url.searchParams.delete('join');
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
    } catch {
        // ignore history errors
    }
}