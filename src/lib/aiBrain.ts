import {
    nextBidIncrement,
    type Player,
    type RetentionPlan,
    type RetentionRow,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
} from '../types/auction';

const OFFICIAL_BASE_SLABS = [0.3, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

const KNOWN_LEADERS = new Set([
    'virat kohli',
    'rohit sharma',
    'ms dhoni',
    'hardik pandya',
    'suryakumar yadav',
    'ruturaj gaikwad',
    'shreyas iyer',
    'rishabh pant',
    'sanju samson',
    'kl rahul',
    'shubman gill',
    'pat cummins',
    'axar patel',
    'rajat patidar',
    'ajinkya rahane',
    'jos buttler',
    'faf du plessis',
    'aiden markram',
    'david warner',
    'kane williamson',
    'mitchell marsh',
    'nicholas pooran',
    'rashid khan',
    'jasprit bumrah',
    'ravindra jadeja',
    'sam curran',
    'mitchell santner',
    'nitish rana',
    'ben stokes',
]);

// Priority franchise core pillars protected in retentions & RTMs
const FRANCHISE_CORE_STARS: Record<TeamCode, string[]> = {
    CSK: [
        'ruturaj gaikwad',
        'ravindra jadeja',
        'matheesha pathirana',
        'shivam dube',
        'ms dhoni',
        'noor ahmad',
        'rachin ravindra',
        'devon conway',
        'khaleel ahmed',
    ],
    MI: [
        'jasprit bumrah',
        'suryakumar yadav',
        'hardik pandya',
        'rohit sharma',
        'tilak varma',
        'trent boult',
        'naman dhir',
        'mitchell santner',
        'deepak chahar',
    ],
    RCB: [
        'virat kohli',
        'rajat patidar',
        'josh hazlewood',
        'phil salt',
        'bhuvneshwar kumar',
        'jitesh sharma',
        'yash dayal',
        'liam livingstone',
        'krunal pandya',
    ],
    KKR: [
        'sunil narine',
        'varun chakravarthy',
        'rinku singh',
        'andre russell',
        'harshit rana',
        'ramandeep singh',
        'venkatesh iyer',
        'ajinkya rahane',
        'quinton de kock',
    ],
    SRH: [
        'heinrich klaasen',
        'pat cummins',
        'abhishek sharma',
        'travis head',
        'nitish kumar reddy',
        'ishan kishan',
        'mohammed shami',
        'harshal patel',
    ],
    RR: [
        'sanju samson',
        'yashasvi jaiswal',
        'riyan parag',
        'dhruv jurel',
        'jofra archer',
        'shimron hetmyer',
        'sandeep sharma',
        'wanindu hasaranga',
    ],
    DC: [
        'axar patel',
        'kuldeep yadav',
        'kl rahul',
        'tristan stubbs',
        'mitchell starc',
        't natarajan',
        'abishek porel',
        'jake fraser-mcgurk',
    ],
    PBKS: [
        'shreyas iyer',
        'arshdeep singh',
        'yuzvendra chahal',
        'shashank singh',
        'prabhsimran singh',
        'marco jansen',
        'marcus stoinis',
        'glenn maxwell',
    ],
    GT: [
        'shubman gill',
        'rashid khan',
        'sai sudharsan',
        'jos buttler',
        'mohammed siraj',
        'kagiso rabada',
        'prasidh krishna',
        'rahul tewatia',
    ],
    LSG: [
        'nicholas pooran',
        'rishabh pant',
        'ravi bishnoi',
        'mayank yadav',
        'mitchell marsh',
        'david miller',
        'avesh khan',
        'ayush badoni',
        'mohsin khan',
    ],
};

// Recent IPL performance tiers drive retention count vs rebuild/bargain-hunting strategy:
// contender = strong recent form -> retain 4-5 (up to 6) core stars
// midtable  = mixed recent form  -> retain 2-4 selective pillars
// rebuild   = struggled recently -> release most, retain 0-2, enter with huge purse + 4-6 RTMs
const FRANCHISE_DNA: Record<
    TeamCode,
    {
        spinBias: number;
        paceBias: number;
        arBias: number;
        wkBias: number;
        starAggression: number;
        recentForm: 'contender' | 'midtable' | 'rebuild';
    }
> = {
    KKR: { spinBias: 1.18, paceBias: 1.06, arBias: 1.2, wkBias: 1.05, starAggression: 1.07, recentForm: 'contender' },
    SRH: { spinBias: 1.02, paceBias: 1.16, arBias: 1.1, wkBias: 1.1, starAggression: 1.1, recentForm: 'contender' },
    RCB: { spinBias: 1.03, paceBias: 1.15, arBias: 1.08, wkBias: 1.08, starAggression: 1.12, recentForm: 'contender' },
    MI: { spinBias: 1.0, paceBias: 1.2, arBias: 1.14, wkBias: 1.04, starAggression: 1.09, recentForm: 'contender' },
    GT: { spinBias: 1.14, paceBias: 1.16, arBias: 1.1, wkBias: 1.04, starAggression: 1.05, recentForm: 'contender' },
    RR: { spinBias: 1.14, paceBias: 1.1, arBias: 1.06, wkBias: 1.1, starAggression: 1.04, recentForm: 'midtable' },
    CSK: { spinBias: 1.2, paceBias: 1.02, arBias: 1.18, wkBias: 1.06, starAggression: 1.04, recentForm: 'midtable' },
    DC: { spinBias: 1.14, paceBias: 1.12, arBias: 1.1, wkBias: 1.08, starAggression: 1.06, recentForm: 'midtable' },
    PBKS: { spinBias: 1.05, paceBias: 1.15, arBias: 1.14, wkBias: 1.05, starAggression: 1.12, recentForm: 'rebuild' },
    LSG: { spinBias: 1.08, paceBias: 1.14, arBias: 1.12, wkBias: 1.08, starAggression: 1.08, recentForm: 'rebuild' },
};

export interface PoolSizingProfile {
    modeLabel: 'mega' | 'mini' | 'blitz';
    minTotal: number;
    idealTotal: number;
    maxTotal: number;
    maxOs: number;
    idealPlayingOs: number;
    bat: number;
    wk: number;
    maxWk: number;
    ar: number;
    pace: number;
    spin: number;
    budgetMultiplier: number; // Scales fair values up for 80-player & 40-player formats
    hardCapMultiplier: number;
    reservePerSlot: number;
}

/**
 * Dynamically adapts AI squad targets & spending aggression to the room's pool size:
 *  - ~250 players (Mega): 18-25 squad, ₹120 Cr paced across ~22-25 players
 *  - ~80 players  (Mini): 10-12 squad, AI spends heavily (1.8x) on key Playing XI stars
 *  - ~40 players (Blitz): 6-7 squad, AI goes all-out (2.6x) on marquee pillars
 */
export function getPoolSizingProfile(totalPoolSize?: number): PoolSizingProfile {
    const n = Number(totalPoolSize || 250);

    // Blitz format (~30-55 players total -> 6-7 stars per franchise)
    if (n > 0 && n <= 55) {
        return {
            modeLabel: 'blitz',
            minTotal: 5,
            idealTotal: 6,
            maxTotal: 8,
            maxOs: 4,
            idealPlayingOs: 3,
            bat: 2,
            wk: 1,
            maxWk: 2,
            ar: 2,
            pace: 2,
            spin: 1,
            budgetMultiplier: 2.55,
            hardCapMultiplier: 2.35,
            reservePerSlot: 1.0,
        };
    }

    // Mini / 80-player format (~56-135 players total -> 11-12 man XI per franchise)
    if (n > 55 && n <= 135) {
        return {
            modeLabel: 'mini',
            minTotal: 10,
            idealTotal: 12,
            maxTotal: 14,
            maxOs: 5,
            idealPlayingOs: 4,
            bat: 3,
            wk: 1,
            maxWk: 2,
            ar: 3,
            pace: 3,
            spin: 2,
            budgetMultiplier: 1.78,
            hardCapMultiplier: 1.7,
            reservePerSlot: 0.65,
        };
    }

    // Mega Auction (~136-250+ players -> full 22-25 squad per franchise)
    return {
        modeLabel: 'mega',
        minTotal: 18,
        idealTotal: 23,
        maxTotal: 25,
        maxOs: 8,
        idealPlayingOs: 4,
        bat: 6,
        wk: 2,
        maxWk: 3,
        ar: 4,
        pace: 6,
        spin: 3,
        budgetMultiplier: 1.0,
        hardCapMultiplier: 1.0,
        reservePerSlot: 0.35,
    };
}

export interface SquadAudit {
    total: number;
    os: number;
    eliteOs: number;
    indian: number;
    bat: number;
    wk: number;
    ar: number;
    pace: number;
    spin: number;
    eliteBat: number;
    eliteBowl: number;
    eliteAr: number;
    eliteWk: number;
    captains: number;
    marqueeStars: number;
    avgRating: number;
}

export interface ShortlistBidEntry {
    team: TeamCode;
    maxBid: number;
}

export interface AiSetSale {
    pid: string;
    player: Player;
    team: TeamCode;
    price: number;
    reason: string;
    usedRtm?: boolean;
}

export interface AiRetentionPick {
    pid: string;
    player: Player;
    cost: number;
}

export interface AiTradeEvaluation {
    accept: boolean;
    scoreDelta: number;
    reason: string;
}

export interface AiGeneratedTrade {
    fromTeam: TeamCode;
    toTeam: TeamCode;
    givePids: string[];
    getPids: string[];
    giveCash: number;
    getCash: number;
    reason: string;
    bothAiApproved: boolean;
}

type SessionPersona =
    | 'aggressive_shark'
    | 'value_sniper'
    | 'war_spoiler'
    | 'bowling_first'
    | 'batting_heavy'
    | 'late_whale';

function hashStr(input: string): number {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function seededUnit(seedKey: string): number {
    return (hashStr(seedKey) % 10000) / 10000;
}

// Each room generates a different unpredictable mood/persona per AI franchise
function getRoomPersona(roomCode: string, team: TeamCode): {
    persona: SessionPersona;
    aggressionMod: number;
    spoilerChance: number;
    earlySpendMod: number;
} {
    const personas: SessionPersona[] = [
        'aggressive_shark',
        'value_sniper',
        'war_spoiler',
        'bowling_first',
        'batting_heavy',
        'late_whale',
    ];
    const idx = hashStr(`${roomCode || 'LIVE'}:persona:${team}`) % personas.length;
    const persona = personas[idx];

    switch (persona) {
        case 'aggressive_shark':
            return { persona, aggressionMod: 1.13, spoilerChance: 0.28, earlySpendMod: 1.15 };
        case 'value_sniper':
            return { persona, aggressionMod: 0.91, spoilerChance: 0.1, earlySpendMod: 0.88 };
        case 'war_spoiler':
            return { persona, aggressionMod: 1.05, spoilerChance: 0.42, earlySpendMod: 1.02 };
        case 'bowling_first':
            return { persona, aggressionMod: 1.02, spoilerChance: 0.2, earlySpendMod: 1.0 };
        case 'batting_heavy':
            return { persona, aggressionMod: 1.04, spoilerChance: 0.22, earlySpendMod: 1.04 };
        case 'late_whale':
            return { persona, aggressionMod: 0.96, spoilerChance: 0.16, earlySpendMod: 0.84 };
    }
}

function normName(name?: string | null): string {
    return String(name ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

function getRoleBucket(player: Player): 'wk' | 'ar' | 'spin' | 'pace' | 'bat' {
    const role = (player.role || '').toLowerCase();
    const raw = player as Player & Record<string, any>;
    const style = String(raw.bowl_type ?? raw.style ?? '').toLowerCase();
    if (role.includes('wk') || role.includes('keep')) return 'wk';
    if (role.includes('all') || role === 'ar') return 'ar';
    if (
        role.includes('spin') ||
        style.includes('spin') ||
        style.includes('legbreak') ||
        style.includes('orthodox') ||
        style.includes('offbreak')
    ) {
        return 'spin';
    }
    if (
        role.includes('bowler') ||
        role.includes('bowl') ||
        role.includes('pace') ||
        role.includes('fast')
    ) {
        return 'pace';
    }
    return 'bat';
}

function getCoreStarRank(team: TeamCode, player?: Player | null): number {
    if (!player) return -1;
    const n = normName(player.name);
    if (!n) return -1;
    const list = FRANCHISE_CORE_STARS[team] ?? [];
    const exact = list.indexOf(n);
    if (exact >= 0) return exact;
    const parts = n.split(' ');
    const last = parts[parts.length - 1];
    if (last && last.length >= 5) {
        return list.findIndex((star) => star.endsWith(` ${last}`) || star === last);
    }
    return -1;
}

export function isCaptainCandidate(player?: Player | null): boolean {
    if (!player) return false;
    const n = normName(player.name);
    if (KNOWN_LEADERS.has(n)) return true;
    const raw = player as Player & Record<string, any>;
    if (Boolean(raw.is_captain || raw.captain)) return true;
    return Number(player.rating ?? 0) >= 90;
}

export function resolveSetNumber(raw?: any): number {
    const candidates = [raw?.set_order, raw?.set_no, raw?.set_num, raw?.set_id, raw?.set];
    for (const c of candidates) {
        if (c === null || c === undefined || c === '') continue;
        const parsed = Number(c);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50) {
            return Math.floor(parsed);
        }
    }
    const nameMatch = String(raw?.set_name ?? '').match(/\d+/);
    if (nameMatch) {
        const fromName = Number(nameMatch[0]);
        if (Number.isFinite(fromName) && fromName >= 1 && fromName <= 50) {
            return Math.floor(fromName);
        }
    }
    return 1;
}

function snapToOfficialSlab(valueCr: number): number {
    let best: number = OFFICIAL_BASE_SLABS[0];
    let minDiff = Number.POSITIVE_INFINITY;
    for (const slab of OFFICIAL_BASE_SLABS) {
        const diff = Math.abs(valueCr - slab);
        if (diff < minDiff) {
            minDiff = diff;
            best = slab;
        }
    }
    return best;
}

export function resolveBasePriceCr(raw?: any): number {
    if (!raw) return 0.5;

    let parsedVal = 0;
    const candidates = [raw.base, raw.base_price, raw.bp, raw.basePrice];
    for (const c of candidates) {
        if (c === null || c === undefined || c === '') continue;
        const cleaned = String(c).replace(/[^\d.]/g, '');
        if (!cleaned) continue;
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed) && parsed > 0) {
            if (parsed >= 20) {
                parsedVal = parsed / 100;
            } else if (parsed < 0.2) {
                parsedVal = parsed * 10;
            } else {
                parsedVal = parsed;
            }
            break;
        }
    }

    const setNum = resolveSetNumber(raw);
    const rating = Number(raw.rating ?? 80);
    const isOs =
        Boolean(raw.is_overseas) ||
        Boolean(raw.country && String(raw.country).toLowerCase() !== 'india');
    const isLeader = KNOWN_LEADERS.has(normName(raw.name));

    let tierFloor = 0.3;
    if (setNum <= 2 || rating >= 88 || isLeader) {
        tierFloor = 2.0;
    } else if (setNum <= 4 || rating >= 84) {
        tierFloor = 1.5;
    } else if (setNum <= 6 || rating >= 80) {
        tierFloor = 1.0;
    } else if (setNum <= 8 || rating >= 76 || isOs) {
        tierFloor = 0.75;
    } else if (rating >= 72) {
        tierFloor = 0.5;
    }

    const effective = Math.max(parsedVal > 0 ? parsedVal : tierFloor, tierFloor);
    return snapToOfficialSlab(Math.min(2.0, effective));
}

export function auditSquad(rosterPlayers: Player[]): SquadAudit {
    let os = 0;
    let eliteOs = 0;
    let bat = 0;
    let wk = 0;
    let ar = 0;
    let pace = 0;
    let spin = 0;
    let eliteBat = 0;
    let eliteBowl = 0;
    let eliteAr = 0;
    let eliteWk = 0;
    let captains = 0;
    let marqueeStars = 0;
    let ratingSum = 0;

    for (const p of rosterPlayers) {
        const isOs = Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';
        const parsedRating = Number(p.rating ?? 78);
        const safeRating = Number.isFinite(parsedRating) ? parsedRating : 78;
        ratingSum += safeRating;

        if (isOs) {
            os++;
            if (safeRating >= 83) eliteOs++;
        }

        if (isCaptainCandidate(p)) captains++;
        if (safeRating >= 88) marqueeStars++;

        const bucket = getRoleBucket(p);
        if (bucket === 'wk') {
            wk++;
            if (safeRating >= 82) eliteWk++;
        } else if (bucket === 'ar') {
            ar++;
            if (safeRating >= 82) eliteAr++;
        } else if (bucket === 'spin') {
            spin++;
            if (safeRating >= 82) eliteBowl++;
        } else if (bucket === 'pace') {
            pace++;
            if (safeRating >= 82) eliteBowl++;
        } else {
            bat++;
            if (safeRating >= 82) eliteBat++;
        }
    }

    const total = rosterPlayers.length;
    return {
        total,
        os,
        eliteOs,
        indian: total - os,
        bat,
        wk,
        ar,
        pace,
        spin,
        eliteBat,
        eliteBowl,
        eliteAr,
        eliteWk,
        captains,
        marqueeStars,
        avgRating: total > 0 ? ratingSum / total : 0,
    };
}

/**
 * Unpredictable room-seeded affinity:
 * Every new auction room gives each franchise secret "must-have" crushes (+20-30%)
 * and quiet "cool-offs" (-15-20%) so no two auctions play out the same way.
 */
function dynamicRoomAffinity(roomCode: string, team: TeamCode, playerId: number | string): number {
    const roll = seededUnit(`${roomCode || 'LIVE'}:aff:${team}:${String(playerId)}`);
    if (roll > 0.9) return 1.24 + (roll - 0.9) * 0.8; // Secret pet target!
    if (roll < 0.14) return 0.78 + roll * 0.5;       // Cool on this player today
    return 0.9 + roll * 0.24;
}

function getTierEconomics(
    rating: number,
    base: number,
    setOrd: number,
    profile: PoolSizingProfile
): {
    fairValue: number;
    hardCap: number;
    tier: 'marquee' | 'starter' | 'regular' | 'depth';
} {
    const bm = profile.budgetMultiplier;
    const hm = profile.hardCapMultiplier;

    if (rating >= 94 || (setOrd === 1 && rating >= 91)) {
        return {
            fairValue: (17.0 + Math.max(0, rating - 93) * 1.4) * bm,
            hardCap: Math.min(62.0, 26.5 * hm),
            tier: 'marquee',
        };
    }
    if (rating >= 90 || setOrd === 1) {
        return {
            fairValue: (13.0 + Math.max(0, rating - 89) * 1.2) * bm,
            hardCap: Math.min(54.0, 21.5 * hm),
            tier: 'marquee',
        };
    }
    if (rating >= 86 || setOrd === 2) {
        return {
            fairValue: (8.75 + Math.max(0, rating - 85) * 1.05) * bm,
            hardCap: Math.min(42.0, 16.0 * hm),
            tier: 'starter',
        };
    }
    if (rating >= 82 || setOrd <= 4) {
        return {
            fairValue: (4.8 + Math.max(0, rating - 81) * 0.9) * bm,
            hardCap: Math.min(30.0, 11.25 * hm),
            tier: 'starter',
        };
    }
    if (rating >= 78 || setOrd <= 7) {
        return {
            fairValue: (2.15 + Math.max(0, rating - 77) * 0.58) * bm,
            hardCap: Math.min(18.0, 6.5 * hm),
            tier: 'regular',
        };
    }
    if (rating >= 74) {
        return {
            fairValue: Math.max(base * 1.45, (0.95 + Math.max(0, rating - 73) * 0.28) * bm),
            hardCap: Math.min(10.0, 3.5 * hm),
            tier: 'depth',
        };
    }
    return {
        fairValue: Math.max(base, (0.5 + Math.max(0, rating - 68) * 0.14) * bm),
        hardCap: Math.max(base * 2.2, 1.85 * hm),
        tier: 'depth',
    };
}

function estimateMegaAuctionMarketPrice(team: TeamCode, p: Player, roomCode = ''): number {
    const rating = Number(p.rating ?? 78);
    const setOrd = resolveSetNumber(p);
    const base = resolveBasePriceCr(p);
    const isOs = Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';
    const bucket = getRoleBucket(p);
    const dna = FRANCHISE_DNA[team];
    const coreRank = getCoreStarRank(team, p);

    let est: number;
    if (rating >= 95) est = 22.5;
    else if (rating >= 92) est = 18.5 + (rating - 92) * 1.25;
    else if (rating >= 89) est = 14.8 + (rating - 89) * 1.15;
    else if (rating >= 86) est = 11.5 + (rating - 86) * 1.1;
    else if (rating >= 83) est = 8.4 + (rating - 83) * 1.0;
    else if (rating >= 80) est = 5.4 + (rating - 80) * 0.95;
    else est = Math.max(base * 2.2, 2.5 + Math.max(0, rating - 75) * 0.55);

    if (setOrd === 1 && est < 15.5) est = 15.5;
    if (!isOs && rating >= 83) est *= 1.14;
    if (isCaptainCandidate(p)) est *= 1.12;
    if (bucket === 'ar') est *= 1.07 * (dna.arBias / 1.1);
    if (bucket === 'wk' && rating >= 84) est *= 1.08;
    if (bucket === 'pace' && !isOs && rating >= 84) est *= 1.12;
    if (bucket === 'spin') est *= dna.spinBias / 1.08;

    if (coreRank >= 0 && coreRank <= 2) est += 2.6;
    else if (coreRank >= 3 && coreRank <= 5) est += 1.6;
    else if (coreRank >= 6) est += 0.8;

    const jitter = 0.93 + seededUnit(`${roomCode}:mkt:${team}:${String(p.id)}`) * 0.14;
    return Number((est * jitter).toFixed(2));
}

export function evaluateFranchiseBid(params: {
    team: TeamCode;
    player: Player;
    purse: number;
    rosterPlayers: Player[];
    currentBid: number;
    currentBidder: TeamCode | null;
    remainingPlayersCount: number;
    totalPoolSize?: number;
    roomCode?: string;
    marketAvgPurse?: number;
}): { shouldBid: boolean; maxValuation: number; nextBid: number; reason: string } {
    const {
        team,
        player,
        purse,
        rosterPlayers,
        currentBid,
        currentBidder,
        remainingPlayersCount,
        totalPoolSize = 250,
        roomCode = '',
        marketAvgPurse,
    } = params;

    const profile = getPoolSizingProfile(totalPoolSize);
    const base = resolveBasePriceCr(player);
    const parsedCur = Number(currentBid);
    const safeCurrentBid = Number.isFinite(parsedCur) && parsedCur >= base ? parsedCur : base;
    const nextBid = currentBidder
        ? Number((safeCurrentBid + nextBidIncrement(safeCurrentBid)).toFixed(2))
        : base;

    if (currentBidder === team) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Leading' };
    }

    const audit = auditSquad(rosterPlayers);
    const isOs = Boolean(player.is_overseas) || (player.country || '').toLowerCase() !== 'india';
    const rawRating = Number(player.rating ?? 80);
    const rating = Number.isFinite(rawRating) ? rawRating : 80;
    const bucket = getRoleBucket(player);

    if (audit.total >= profile.maxTotal) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: `Squad full (${profile.maxTotal})` };
    }
    if (isOs && audit.os >= profile.maxOs) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: `Overseas full (${profile.maxOs})` };
    }

    // Anti-hoarding guards scaled to pool size
    if (bucket === 'wk' && audit.wk >= profile.maxWk && rating < 90) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'WK room full' };
    }
    if (bucket === 'spin' && audit.spin >= profile.spin + 1 && rating < 88) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Spin room full' };
    }
    if (bucket === 'pace' && audit.pace >= profile.pace + 2 && rating < 88) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Pace room full' };
    }

    const slotsToMin = Math.max(0, profile.minTotal - audit.total - 1);
    const slotsToIdeal = Math.max(0, profile.idealTotal - audit.total - 1);
    const hardReserve = slotsToMin * profile.reservePerSlot;
    const spendablePurse = Math.max(0, Number((Number(purse) - hardReserve).toFixed(2)));
    if (spendablePurse < nextBid) {
        return { shouldBid: false, maxValuation: spendablePurse, nextBid, reason: 'Purse reserve' };
    }

    const dna = FRANCHISE_DNA[team];
    const session = getRoomPersona(roomCode, team);

    // Role need + dynamic session persona focus
    let roleNeed = 1.0;
    let roleLabel = 'BAT';

    if (bucket === 'wk') {
        roleLabel = 'WK';
        if (audit.wk === 0) roleNeed = 1.42 * dna.wkBias;
        else if (audit.eliteWk === 0 && rating >= 84) roleNeed = 1.24 * dna.wkBias;
        else if (audit.wk < profile.wk) roleNeed = 0.92;
        else roleNeed = 0.38;
    } else if (bucket === 'ar') {
        roleLabel = 'AR';
        if (audit.ar === 0) roleNeed = 1.38 * dna.arBias;
        else if (audit.ar < Math.max(2, profile.ar - 1)) roleNeed = 1.18 * dna.arBias;
        else if (audit.ar < profile.ar) roleNeed = 0.94;
        else if (audit.ar === profile.ar) roleNeed = 0.58;
        else roleNeed = 0.28;
    } else if (bucket === 'spin') {
        roleLabel = 'SPIN';
        const pBoost = session.persona === 'bowling_first' ? 1.12 : 1.0;
        if (audit.spin === 0) roleNeed = 1.38 * dna.spinBias * pBoost;
        else if (audit.spin < profile.spin) roleNeed = 1.1 * dna.spinBias * pBoost;
        else roleNeed = 0.34;
    } else if (bucket === 'pace') {
        roleLabel = 'PACE';
        const pBoost = session.persona === 'bowling_first' ? 1.12 : 1.0;
        if (audit.pace < Math.max(1, Math.floor(profile.pace * 0.45))) roleNeed = 1.34 * dna.paceBias * pBoost;
        else if (audit.pace < profile.pace) roleNeed = 1.12 * dna.paceBias * pBoost;
        else roleNeed = 0.38;
    } else {
        roleLabel = 'BAT';
        const bBoost = session.persona === 'batting_heavy' ? 1.12 : 1.0;
        if (audit.bat < Math.max(1, Math.floor(profile.bat * 0.45))) roleNeed = 1.3 * bBoost;
        else if (audit.bat < profile.bat) roleNeed = 1.06 * bBoost;
        else roleNeed = 0.38;
    }

    // Condition-aware Scarcity Panic: late in pool with a missing starter role -> surge!
    const poolProgress = totalPoolSize > 0 ? 1 - remainingPlayersCount / totalPoolSize : 0.5;
    const isCriticalMissing =
        (bucket === 'wk' && audit.wk === 0) ||
        (bucket === 'spin' && audit.spin === 0) ||
        (bucket === 'ar' && audit.ar === 0) ||
        (bucket === 'pace' && audit.pace === 0);

    if (isCriticalMissing && poolProgress >= 0.45) {
        roleNeed *= 1.24;
    }

    // Leadership & marquee pacing
    const isLeader = isCaptainCandidate(player);
    let leaderMult = 1.0;
    if (isLeader) {
        if (audit.captains === 0) {
            leaderMult = 1.26;
            roleLabel = `${roleLabel}·CAP`;
        } else if (audit.captains >= 2) {
            leaderMult = 0.85;
        }
    }

    // Playing-XI overseas saturation vs Indian core value
    let balanceMult = 1.0;
    if (isOs) {
        if (audit.os >= profile.maxOs - 2 && rating < 86) {
            balanceMult = 0.42;
        } else if (audit.eliteOs >= profile.idealPlayingOs && !isCriticalMissing) {
            balanceMult = rating >= 91 ? 0.88 : 0.58;
        } else if (audit.os >= profile.idealPlayingOs && rating < 81) {
            balanceMult = 0.62;
        }
    } else {
        if (audit.os >= Math.max(2, profile.idealPlayingOs - 1) && rating >= 82) {
            balanceMult = 1.2;
        } else if (audit.indian < Math.floor(profile.idealTotal * 0.6) && audit.total >= 6) {
            balanceMult = 1.16;
        }
    }

    const setOrd = resolveSetNumber(player);
    const econ = getTierEconomics(rating, base, setOrd, profile);

    const prevTeam = (player.prev_team || player.team26 || player.cur_team || '').trim().toUpperCase();
    const coreRank = getCoreStarRank(team, player);
    const loyaltyBoost =
        prevTeam === team && coreRank >= 0
            ? 1.14
            : prevTeam === team
                ? 1.08
                : coreRank >= 0
                    ? 1.05
                    : 1.0;

    // Unpredictable room-specific affinity & persona aggression
    const affinity = dynamicRoomAffinity(roomCode, team, player.id);
    const stageTimingMod =
        poolProgress < 0.35
            ? session.earlySpendMod
            : session.persona === 'late_whale'
                ? 1.18
                : 1.0;

    // Condition-aware market inflation: if this team has way more cash than league average, push harder!
    const purseAdvantage =
        typeof marketAvgPurse === 'number' && marketAvgPurse > 5
            ? Math.min(1.22, Math.max(0.84, purse / marketAvgPurse))
            : 1.0;

    const rawMult =
        roleNeed *
        leaderMult *
        balanceMult *
        dna.starAggression *
        session.aggressionMod *
        stageTimingMod *
        loyaltyBoost *
        affinity *
        (0.65 + purseAdvantage * 0.35);

    const clampedMult = Math.min(1.62, Math.max(0.28, rawMult));

    // Pool-size-aware purse pacing (80-player & 40-player formats allow spending huge % on key stars!)
    const avgBudgetPerSlot = spendablePurse / Math.max(1, slotsToIdeal + 1);
    const maxShareMarquee =
        profile.modeLabel === 'blitz'
            ? 0.52
            : profile.modeLabel === 'mini'
                ? 0.42
                : 0.36;
    const maxShareStarter =
        profile.modeLabel === 'blitz'
            ? 0.38
            : profile.modeLabel === 'mini'
                ? 0.32
                : 0.27;

    // Flush-purse boost when nearing the end of the pool with lots of unspent cash
    const flushBoost =
        poolProgress >= 0.4 && avgBudgetPerSlot >= 6.5
            ? Math.min(1.38, 1 + (avgBudgetPerSlot - 6.0) * 0.045)
            : 1.0;

    let pursePacingCap = spendablePurse;
    if (econ.tier === 'marquee') {
        pursePacingCap = Math.min(
            econ.hardCap * flushBoost,
            avgBudgetPerSlot * (profile.modeLabel === 'mega' ? 4.6 : 3.2),
            spendablePurse * maxShareMarquee
        );
    } else if (econ.tier === 'starter') {
        pursePacingCap = Math.min(
            econ.hardCap * flushBoost,
            avgBudgetPerSlot * (profile.modeLabel === 'mega' ? 3.0 : 2.3),
            spendablePurse * maxShareStarter
        );
    } else if (econ.tier === 'regular') {
        pursePacingCap = Math.min(
            econ.hardCap * flushBoost,
            avgBudgetPerSlot * 1.9,
            spendablePurse * 0.22
        );
    } else {
        pursePacingCap = Math.min(
            econ.hardCap,
            avgBudgetPerSlot * 1.25,
            spendablePurse * 0.14
        );
    }

    // Protect minimum bowling skeleton before overspending on luxury batters
    if (
        bucket === 'bat' &&
        audit.bat >= Math.max(2, Math.floor(profile.bat * 0.55)) &&
        audit.pace + audit.spin < Math.max(2, Math.floor(profile.pace * 0.45)) &&
        spendablePurse < 32
    ) {
        pursePacingCap = Math.min(pursePacingCap, spendablePurse * 0.26);
    }

    const urgentSquadFill =
        audit.total < profile.minTotal &&
        remainingPlayersCount <= Math.max(18, Math.round(totalPoolSize * 0.22));

    let computedMax = Math.min(
        econ.fairValue * clampedMult * flushBoost,
        pursePacingCap,
        spendablePurse
    );

    if (urgentSquadFill && computedMax < base && spendablePurse >= base) {
        computedMax = base;
    }

    const maxValuation =
        computedMax < base
            ? 0
            : Number(Math.max(base, Math.floor(computedMax * 4) / 4).toFixed(2));

    return {
        shouldBid: maxValuation >= nextBid,
        maxValuation,
        nextBid,
        reason: `${team} [${session.persona.replace('_', ' ')}] targets ${roleLabel} (cap ₹${maxValuation.toFixed(2)}Cr)`,
    };
}

// ==================== RECENT-FORM & PERFORMANCE-DRIVEN AI RETENTIONS ====================
export function chooseAiRetentions(params: {
    team: TeamCode;
    catalog: Player[];
    plan: RetentionPlan;
    takenPids: Set<string>;
    takenNames: Set<string>;
    preferredPoolIds?: Set<string>;
    roomCode?: string;
    totalPoolSize?: number;
}): {
    entries: AiRetentionPick[];
    totalCost: number;
    remainingPurse: number;
    rtmLeft: number;
    strategy: string;
} {
    const {
        team,
        catalog,
        plan,
        takenPids,
        takenNames,
        preferredPoolIds,
        roomCode = '',
        totalPoolSize = 250,
    } = params;

    const slabs =
        plan.key === '18_14_8' ? [18, 14, 8, 18, 14, 8] : [18, 14, 11, 18, 14, 8];
    const dna = FRANCHISE_DNA[team];
    const profile = getPoolSizingProfile(totalPoolSize);

    const filterEligible = (restrictToPool: boolean) =>
        catalog.filter((p) => {
            const pidStr = String(p.id);
            const nKey = normName(p.name);
            if (!pidStr || takenPids.has(pidStr) || (nKey && takenNames.has(nKey))) {
                return false;
            }
            if (restrictToPool && preferredPoolIds && !preferredPoolIds.has(pidStr)) {
                return false;
            }
            const prev = (p.prev_team || p.team26 || p.cur_team || '').trim().toUpperCase();
            return prev === team;
        });

    let candidates = filterEligible(Boolean(preferredPoolIds && preferredPoolIds.size > 0));
    if (candidates.length < 4) {
        candidates = filterEligible(false);
    }

    const scored = candidates
        .map((p) => ({
            player: p,
            marketVal: estimateMegaAuctionMarketPrice(team, p, roomCode),
            coreRank: getCoreStarRank(team, p),
            rating: Number(p.rating ?? 78),
            isOs: Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india',
            bucket: getRoleBucket(p),
            isCap: isCaptainCandidate(p),
        }))
        .sort(
            (a, b) =>
                b.marketVal - a.marketVal ||
                (a.coreRank >= 0 ? 0 : 1) - (b.coreRank >= 0 ? 0 : 1) ||
                b.rating - a.rating
        );

    // Combine recent franchise performance with actual top-4 roster strength + room-seeded unpredictability
    const top4Avg =
        scored.length > 0
            ? scored.slice(0, 4).reduce((acc, x) => acc + x.rating, 0) / Math.min(4, scored.length)
            : 78;

    const moodRoll = seededUnit(`${roomCode}:ret_mood:${team}`);
    let effectiveForm: 'contender' | 'midtable' | 'rebuild' = dna.recentForm;
    if (top4Avg >= 88.5 && effectiveForm === 'midtable' && moodRoll > 0.45) {
        effectiveForm = 'contender';
    } else if (top4Avg < 84.5 && effectiveForm === 'midtable' && moodRoll < 0.55) {
        effectiveForm = 'rebuild';
    }

    // Scale max retentions for Blitz/Mini vs Mega + recent form:
    // Strong recent teams lock 4-6 stars; underperforming teams release most to buy back cheaper!
    let maxSlotsToConsider =
        effectiveForm === 'contender'
            ? moodRoll > 0.72
                ? 6
                : 5
            : effectiveForm === 'midtable'
                ? moodRoll > 0.5
                    ? 4
                    : 3
                : moodRoll > 0.6
                    ? 2
                    : 1;

    if (profile.modeLabel === 'blitz') {
        maxSlotsToConsider = Math.min(maxSlotsToConsider, effectiveForm === 'contender' ? 3 : 1);
    } else if (profile.modeLabel === 'mini') {
        maxSlotsToConsider = Math.min(maxSlotsToConsider, effectiveForm === 'contender' ? 4 : 2);
    }

    const entries: AiRetentionPick[] = [];
    let purse = 120;
    let osCount = 0;
    let captainCount = 0;
    let bowlerOrArCount = 0;
    const roleCount: Record<string, number> = { wk: 0, bat: 0, ar: 0, pace: 0, spin: 0 };
    const pickedIds = new Set<string>();

    for (let slot = 0; slot < Math.min(slabs.length, maxSlotsToConsider); slot++) {
        const cost = slabs[slot];
        const minPurseAfter =
            effectiveForm === 'rebuild'
                ? 82
                : slot >= 5
                    ? 36
                    : slot === 4
                        ? 44
                        : slot === 3
                            ? 54
                            : 66;
        if (purse - cost < minPurseAfter) break;

        // Rebuilding teams demand massive value to lock a slab; otherwise they release & buy back cheaper!
        const formThresholdBump =
            effectiveForm === 'contender' ? -0.9 : effectiveForm === 'rebuild' ? 3.2 : 0.4;

        const minMarketReq =
            (slot === 0
                ? 11.5
                : slot === 1
                    ? 10.2
                    : slot === 2
                        ? Math.max(8.5, cost * 0.82)
                        : slot === 3
                            ? 14.2
                            : slot === 4
                                ? 12.2
                                : 8.2) + formThresholdBump;

        let bestCand: (typeof scored)[number] | null = null;
        let bestScore = -1;

        for (const c of scored) {
            const pidStr = String(c.player.id);
            if (pickedIds.has(pidStr)) continue;
            if (c.isOs && osCount >= 2) continue;

            const curRoleCnt = roleCount[c.bucket] ?? 0;
            if (c.bucket === 'wk' && curRoleCnt >= 1 && c.rating < 90) continue;
            if (curRoleCnt >= 2 && c.rating < 91) continue;

            let effVal = c.marketVal;
            if (c.isCap && captainCount === 0) effVal += 1.8;
            if (
                slot >= 1 &&
                bowlerOrArCount === 0 &&
                (c.bucket === 'pace' || c.bucket === 'spin' || c.bucket === 'ar')
            ) {
                effVal += 1.4;
            }
            if (curRoleCnt === 0 && slot >= 1) effVal += 0.8;
            if (!c.isOs && slot <= 2) effVal += 0.7;
            if (c.isOs && osCount >= 1 && slot < 2) effVal -= 1.0;

            if (effVal >= minMarketReq && effVal > bestScore) {
                bestScore = effVal;
                bestCand = c;
            }
        }

        // Contenders & midtable teams always protect at least their #1 star; rebuild teams may go full reset!
        if (
            !bestCand &&
            slot === 0 &&
            effectiveForm !== 'rebuild' &&
            scored.length > 0 &&
            scored[0].rating >= 83
        ) {
            bestCand = scored[0];
        }

        if (!bestCand) break;

        const pidStr = String(bestCand.player.id);
        pickedIds.add(pidStr);
        entries.push({ pid: pidStr, player: bestCand.player, cost });
        purse = Number((purse - cost).toFixed(2));
        if (bestCand.isOs) osCount++;
        if (bestCand.isCap) captainCount++;
        if (
            bestCand.bucket === 'pace' ||
            bestCand.bucket === 'spin' ||
            bestCand.bucket === 'ar'
        ) {
            bowlerOrArCount++;
        }
        roleCount[bestCand.bucket] = (roleCount[bestCand.bucket] ?? 0) + 1;
    }

    const totalCost = Number((120 - purse).toFixed(2));
    const rtmLeft = Math.max(0, 6 - entries.length);
    const strategy =
        entries.length >= 4
            ? 'Core Lock (Strong Form)'
            : entries.length === 3
                ? 'Balanced Core'
                : entries.length >= 1
                    ? 'Rebuild · Bargain Hunt'
                    : 'Full Reset (6 RTM · ₹120Cr)';

    return {
        entries,
        totalCost,
        remainingPurse: purse,
        rtmLeft,
        strategy,
    };
}

// ==================== TACTICAL AI RTM STAGE 1 & STAGE 2 ====================
export function evaluateAiRtmStage1(params: {
    team: TeamCode;
    player: Player;
    purse: number;
    rtmLeft: number;
    rosterPlayers: Player[];
    currentBid: number;
    remainingPlayersCount: number;
    totalPoolSize?: number;
    roomCode?: string;
}): { useRtm: boolean; raiseTo: number } {
    const {
        team,
        player,
        purse,
        rtmLeft,
        rosterPlayers,
        currentBid,
        remainingPlayersCount,
        totalPoolSize = 250,
        roomCode = '',
    } = params;

    if (rtmLeft <= 0 || purse < currentBid) {
        return { useRtm: false, raiseTo: currentBid };
    }

    const profile = getPoolSizingProfile(totalPoolSize);
    const audit = auditSquad(rosterPlayers);
    const rating = Number(player.rating ?? 78);
    const bucket = getRoleBucket(player);
    const coreRank = getCoreStarRank(team, player);
    const isCoreStar = coreRank >= 0 || rating >= 86;

    const ev = evaluateFranchiseBid({
        team,
        player,
        purse,
        rosterPlayers,
        currentBid,
        currentBidder: null,
        remainingPlayersCount,
        totalPoolSize,
        roomCode,
    });

    const fillsCriticalGap =
        (bucket === 'wk' && audit.wk === 0) ||
        (bucket === 'spin' && audit.spin === 0) ||
        (bucket === 'ar' && audit.ar === 0) ||
        (bucket === 'pace' && audit.pace < 2) ||
        (isCaptainCandidate(player) && audit.captains === 0);

    if (rtmLeft === 1 && !isCoreStar && !fillsCriticalGap && currentBid > ev.maxValuation * 0.8) {
        return { useRtm: false, raiseTo: currentBid };
    }
    if (rtmLeft <= 2 && rating < 79 && !fillsCriticalGap) {
        return { useRtm: false, raiseTo: currentBid };
    }

    const loyaltyMult =
        isCoreStar && rtmLeft >= 3
            ? 1.22
            : isCoreStar
                ? 1.16
                : rtmLeft >= 3
                    ? 1.12
                    : 1.07;

    const slotsAfter = Math.max(0, profile.minTotal - audit.total - 1);
    const safePurse = Math.max(0, Number((purse - slotsAfter * profile.reservePerSlot).toFixed(2)));
    const rtmCap = Number(Math.min(safePurse, ev.maxValuation * loyaltyMult).toFixed(2));

    if (ev.maxValuation <= 0 || currentBid > rtmCap) {
        return { useRtm: false, raiseTo: currentBid };
    }

    let offer = Number(currentBid.toFixed(2));
    const headroom = rtmCap - offer;
    const tacticRoll = seededUnit(`${roomCode}:rtm:${team}:${String(player.id)}`);

    const desiredSteps =
        isCoreStar && headroom >= 3.0
            ? tacticRoll > 0.35
                ? 3
                : 2
            : headroom >= 1.75
                ? tacticRoll > 0.4
                    ? 2
                    : 1
                : headroom >= 0.75
                    ? 1
                    : 0;

    for (let i = 0; i < desiredSteps; i++) {
        const nextOffer = Number((offer + nextBidIncrement(offer)).toFixed(2));
        if (nextOffer <= Number((rtmCap * 0.92).toFixed(2)) && nextOffer <= safePurse) {
            offer = nextOffer;
        } else {
            break;
        }
    }

    return { useRtm: true, raiseTo: offer };
}

export function evaluateAiRtmStage2(params: {
    team: TeamCode;
    player: Player;
    purse: number;
    rosterPlayers: Player[];
    counterPrice: number;
    remainingPlayersCount: number;
    totalPoolSize?: number;
    roomCode?: string;
}): { accept: boolean } {
    const {
        team,
        player,
        purse,
        rosterPlayers,
        counterPrice,
        remainingPlayersCount,
        totalPoolSize = 250,
        roomCode = '',
    } = params;

    const profile = getPoolSizingProfile(totalPoolSize);
    const audit = auditSquad(rosterPlayers);
    const slotsAfter = Math.max(0, profile.minTotal - audit.total - 1);
    const safePurse = Math.max(0, Number((purse - slotsAfter * profile.reservePerSlot).toFixed(2)));

    if (safePurse < counterPrice) return { accept: false };

    const ev = evaluateFranchiseBid({
        team,
        player,
        purse,
        rosterPlayers,
        currentBid: counterPrice,
        currentBidder: null,
        remainingPlayersCount,
        totalPoolSize,
        roomCode,
    });

    const maxAccept =
        Number(player.rating ?? 80) >= 88
            ? Number((ev.maxValuation * 1.05).toFixed(2))
            : ev.maxValuation;

    return { accept: maxAccept >= counterPrice };
}

function getTeamRosterPlayers(
    team: TeamCode,
    roomPlayers: RoomPlayer[],
    playersMap: Record<string, Player>,
    retention: RetentionRow[]
): Player[] {
    const ids = new Set<string>();
    for (const rp of roomPlayers) {
        if (
            rp.team === team &&
            (rp.status === 'sold' || rp.status === 'retained' || rp.is_retained)
        ) {
            ids.add(String((rp.pid ?? rp.player_id) ?? ''));
        }
    }
    for (const ret of retention) {
        if (ret.team === team) ids.add(String(ret.pid));
    }
    return Array.from(ids)
        .map((id) => playersMap[id])
        .filter((p): p is Player => Boolean(p));
}

// ==================== SMART AI TRADE EVALUATION & AUTONOMOUS TRADE PROPOSALS ====================

function computeSquadStrengthScore(
    team: TeamCode,
    roster: Player[],
    purse: number,
    profile: PoolSizingProfile,
    roomCode = ''
): number {
    const audit = auditSquad(roster);
    let score = 0;

    // 1. Player quality weighted by franchise DNA & core synergy
    const dna = FRANCHISE_DNA[team];
    for (const p of roster) {
        const rating = Number(p.rating ?? 78);
        const bucket = getRoleBucket(p);
        const baseVal = Math.max(1, (rating - 68) * 1.25);
        const roleBias =
            bucket === 'spin'
                ? dna.spinBias
                : bucket === 'pace'
                    ? dna.paceBias
                    : bucket === 'ar'
                        ? dna.arBias
                        : 1.0;
        const capBonus = isCaptainCandidate(p) ? 2.8 : 0;
        const coreBonus = getCoreStarRank(team, p) >= 0 ? 2.4 : 0;
        const indBonus =
            !(Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india') && rating >= 83
                ? 2.2
                : 0;
        score += baseVal * roleBias + capBonus + coreBonus + indBonus;
    }

    // 2. Role coverage rewards (fills real Playing XI gaps) & bloat penalties
    score += Math.min(audit.wk, profile.wk) * 9.0;
    if (audit.wk === 0) score -= 10.0;
    if (audit.wk > profile.maxWk) score -= (audit.wk - profile.maxWk) * 6.5;

    score += Math.min(audit.ar, profile.ar) * 6.5;
    if (audit.ar === 0) score -= 7.0;

    score += Math.min(audit.spin, profile.spin) * 7.5;
    if (audit.spin === 0) score -= 8.0;

    score += Math.min(audit.pace, profile.pace) * 5.8;
    if (audit.pace < 2) score -= 6.5;

    score += Math.min(audit.bat, profile.bat) * 5.0;
    if (audit.captains > 0) score += 5.0;

    // Overseas balance penalty if exceeding starting XI overseas slots unnecessarily
    if (audit.os > profile.maxOs) score -= 999;
    if (audit.total > profile.maxTotal) score -= 999;
    if (audit.eliteOs > profile.idealPlayingOs) {
        score -= (audit.eliteOs - profile.idealPlayingOs) * 3.5;
    }

    // 3. Purse value (cash matters more when purse is low!)
    const cashWeight = purse < 15 ? 1.85 : purse < 35 ? 1.35 : 0.95;
    const roomBias = 0.96 + seededUnit(`${roomCode}:tr_w:${team}`) * 0.08;
    score += purse * cashWeight * roomBias;

    return Number(score.toFixed(2));
}

export function evaluateAiTradeProposal(params: {
    aiTeam: TeamCode;
    giveIds: string[]; // Players the AI team would SEND away
    getIds: string[];  // Players the AI team would RECEIVE
    aiCashChange: number; // +ve = AI receives cash, -ve = AI pays cash
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
    totalPoolSize?: number;
    roomCode?: string;
}): AiTradeEvaluation {
    const {
        aiTeam,
        giveIds,
        getIds,
        aiCashChange,
        roomPlayers,
        roomTeams,
        playersMap,
        retention,
        totalPoolSize = 250,
        roomCode = '',
    } = params;

    const profile = getPoolSizingProfile(totalPoolSize);
    const rt = roomTeams.find((x) => x.team === aiTeam);
    const curPurse = Number(rt?.purse ?? 120);
    const newPurse = Number((curPurse + aiCashChange).toFixed(2));

    if (newPurse < 0) {
        return {
            accept: false,
            scoreDelta: -100,
            reason: `${aiTeam} (AI) cannot afford the ₹${Math.abs(aiCashChange).toFixed(2)} Cr cash demand.`,
        };
    }

    const curRoster = getTeamRosterPlayers(aiTeam, roomPlayers, playersMap, retention);
    const giveSet = new Set(giveIds.map(String));
    const afterRoster = [
        ...curRoster.filter((p) => !giveSet.has(String(p.id))),
        ...getIds.map((id) => playersMap[String(id)]).filter((p): p is Player => Boolean(p)),
    ];

    const afterAudit = auditSquad(afterRoster);
    if (afterAudit.total > profile.maxTotal) {
        return {
            accept: false,
            scoreDelta: -100,
            reason: `${aiTeam} (AI) declined — would exceed squad limit (${profile.maxTotal}).`,
        };
    }
    if (afterAudit.os > profile.maxOs) {
        return {
            accept: false,
            scoreDelta: -100,
            reason: `${aiTeam} (AI) declined — would exceed overseas limit (${profile.maxOs}).`,
        };
    }

    // Protect franchise icon / 93+ superstar unless getting a massive return
    const givingIcon = curRoster.find(
        (p) => giveSet.has(String(p.id)) && (Number(p.rating ?? 0) >= 93 || getCoreStarRank(aiTeam, p) === 0)
    );

    const beforeScore = computeSquadStrengthScore(aiTeam, curRoster, curPurse, profile, roomCode);
    const afterScore = computeSquadStrengthScore(aiTeam, afterRoster, newPurse, profile, roomCode);
    const delta = Number((afterScore - beforeScore).toFixed(2));

    const minDeltaToAccept = givingIcon ? 5.5 : -0.8;
    if (delta >= minDeltaToAccept) {
        const gainNames = getIds.map((id) => playersMap[id]?.name).filter(Boolean);
        const detail =
            gainNames.length > 0
                ? `strengthens squad with ${gainNames.join(', ')}`
                : `adds ₹${aiCashChange.toFixed(2)} Cr purse flexibility`;
        return {
            accept: true,
            scoreDelta: delta,
            reason: `${aiTeam} (AI) accepted the deal — ${detail}.`,
        };
    }

    const rejectWhy = givingIcon
        ? `${givingIcon.name} is a core franchise pillar — offer needs stronger return or extra cash.`
        : `the swap weakens ${aiTeam}'s Playing XI balance (value gap).`;

    return {
        accept: false,
        scoreDelta: delta,
        reason: `${aiTeam} (AI) rejected the trade — ${rejectWhy}`,
    };
}

/**
 * Scans AI franchises to autonomously generate a realistic, mutually beneficial
 * trade offer (AI-to-Human or AI-to-AI) based on live squad gaps & surplus roles.
 */
export function generateSmartAiTradeOffer(params: {
    aiTeams: TeamCode[];
    allTeams: TeamCode[];
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
    totalPoolSize?: number;
    roomCode?: string;
    preferTargetTeam?: TeamCode | null;
}): AiGeneratedTrade | null {
    const {
        aiTeams,
        allTeams,
        roomPlayers,
        roomTeams,
        playersMap,
        retention,
        totalPoolSize = 250,
        roomCode = '',
        preferTargetTeam = null,
    } = params;

    if (!aiTeams.length) return null;
    const profile = getPoolSizingProfile(totalPoolSize);

    const shuffledAi = [...aiTeams].sort(() => Math.random() - 0.5);
    const targetPool = preferTargetTeam
        ? [preferTargetTeam, ...allTeams.filter((t) => t !== preferTargetTeam)]
        : [...allTeams].sort(() => Math.random() - 0.5);

    const getMissingRole = (audit: SquadAudit): ('wk' | 'spin' | 'ar' | 'pace' | 'bat') | null => {
        if (audit.wk === 0) return 'wk';
        if (audit.spin === 0) return 'spin';
        if (audit.ar === 0) return 'ar';
        if (audit.pace < 2) return 'pace';
        if (audit.bat < 2) return 'bat';
        return null;
    };

    const getSurplusPlayers = (team: TeamCode, roster: Player[], audit: SquadAudit): Player[] => {
        return roster
            .filter((p) => {
                // Never randomly give away the team's #1 franchise icon
                if (getCoreStarRank(team, p) === 0 && Number(p.rating ?? 0) >= 92) return false;
                const b = getRoleBucket(p);
                if (b === 'wk' && audit.wk >= 2) return true;
                if (b === 'spin' && audit.spin >= 2) return true;
                if (b === 'pace' && audit.pace >= 3) return true;
                if (b === 'bat' && audit.bat >= 3) return true;
                if (b === 'ar' && audit.ar >= 3) return true;
                return Number(p.rating ?? 80) < 88 && roster.length >= 5;
            })
            .sort((a, b) => Number(b.rating ?? 78) - Number(a.rating ?? 78));
    };

    for (const aiTeam of shuffledAi) {
        const aiRoster = getTeamRosterPlayers(aiTeam, roomPlayers, playersMap, retention);
        if (aiRoster.length < 3) continue;

        const aiAudit = auditSquad(aiRoster);
        const aiNeed = getMissingRole(aiAudit);
        const aiPurse = Number(roomTeams.find((x) => x.team === aiTeam)?.purse ?? 120);
        const aiSurplus = getSurplusPlayers(aiTeam, aiRoster, aiAudit);

        for (const partner of targetPool) {
            if (partner === aiTeam) continue;
            const partnerRoster = getTeamRosterPlayers(partner, roomPlayers, playersMap, retention);
            if (partnerRoster.length < 3) continue;

            const partnerAudit = auditSquad(partnerRoster);
            const partnerIsAi = aiTeams.includes(partner);

            // Find a player on partner's roster that fills AI's gap (or upgrades AI's weakest spot)
            const desiredFromPartner = partnerRoster
                .filter((p) => {
                    if (getCoreStarRank(partner, p) === 0 && Number(p.rating ?? 0) >= 93) return false;
                    const b = getRoleBucket(p);
                    if (aiNeed) return b === aiNeed;
                    return Number(p.rating ?? 78) >= 82;
                })
                .sort((a, b) => Number(b.rating ?? 78) - Number(a.rating ?? 78));

            if (!desiredFromPartner.length) continue;

            const targetPlayer = desiredFromPartner[0];
            const targetVal = Number(targetPlayer.rating ?? 80);

            // Pick a fair player from AI's surplus (preferably filling partner's gap!)
            const partnerNeed = getMissingRole(partnerAudit);
            const offerCand =
                aiSurplus.find((p) => partnerNeed && getRoleBucket(p) === partnerNeed) ??
                aiSurplus.find((p) => Math.abs(Number(p.rating ?? 78) - targetVal) <= 6) ??
                aiSurplus[0];

            // Option A: Player-for-Player (+ optional cash sweetener to balance ratings)
            if (offerCand) {
                const diff = targetVal - Number(offerCand.rating ?? 78);
                let giveCash = 0;
                let getCash = 0;
                if (diff > 2 && aiPurse >= 2) {
                    giveCash = Math.min(Number((aiPurse * 0.25).toFixed(1)), Math.max(1, Math.round(diff * 0.75)));
                } else if (diff < -3) {
                    const pPurse = Number(roomTeams.find((x) => x.team === partner)?.purse ?? 120);
                    if (pPurse >= 2) {
                        getCash = Math.min(Number((pPurse * 0.2).toFixed(1)), Math.max(1, Math.round(Math.abs(diff) * 0.6)));
                    }
                }

                const aiCheck = evaluateAiTradeProposal({
                    aiTeam,
                    giveIds: [String(offerCand.id)],
                    getIds: [String(targetPlayer.id)],
                    aiCashChange: getCash - giveCash,
                    roomPlayers,
                    roomTeams,
                    playersMap,
                    retention,
                    totalPoolSize,
                    roomCode,
                });

                if (!aiCheck.accept) continue;

                let bothAiApproved = false;
                if (partnerIsAi) {
                    const partnerCheck = evaluateAiTradeProposal({
                        aiTeam: partner,
                        giveIds: [String(targetPlayer.id)],
                        getIds: [String(offerCand.id)],
                        aiCashChange: giveCash - getCash,
                        roomPlayers,
                        roomTeams,
                        playersMap,
                        retention,
                        totalPoolSize,
                        roomCode,
                    });
                    if (!partnerCheck.accept) continue;
                    bothAiApproved = true;
                }

                return {
                    fromTeam: aiTeam,
                    toTeam: partner,
                    givePids: [String(offerCand.id)],
                    getPids: [String(targetPlayer.id)],
                    giveCash: Number(giveCash.toFixed(2)),
                    getCash: Number(getCash.toFixed(2)),
                    reason: aiNeed
                        ? `${aiTeam} needs ${aiNeed.toUpperCase()} depth and offers ${offerCand.name}${giveCash > 0 ? ` + ₹${giveCash}Cr` : ''} for ${targetPlayer.name}`
                        : `${aiTeam} proposes balanced squad swap: ${offerCand.name} for ${targetPlayer.name}`,
                    bothAiApproved,
                };
            }

            // Option B: All-Cash buyout if AI is flush with purse and desperate for a role
            if (aiNeed && aiPurse >= 12) {
                const cashOffer = Math.min(
                    Number((aiPurse * 0.35).toFixed(1)),
                    Number(Math.max(3, (targetVal - 74) * 0.9).toFixed(1))
                );
                const aiCheck = evaluateAiTradeProposal({
                    aiTeam,
                    giveIds: [],
                    getIds: [String(targetPlayer.id)],
                    aiCashChange: -cashOffer,
                    roomPlayers,
                    roomTeams,
                    playersMap,
                    retention,
                    totalPoolSize,
                    roomCode,
                });
                if (!aiCheck.accept) continue;

                let bothAiApproved = false;
                if (partnerIsAi) {
                    const partnerCheck = evaluateAiTradeProposal({
                        aiTeam: partner,
                        giveIds: [String(targetPlayer.id)],
                        getIds: [],
                        aiCashChange: cashOffer,
                        roomPlayers,
                        roomTeams,
                        playersMap,
                        retention,
                        totalPoolSize,
                        roomCode,
                    });
                    if (!partnerCheck.accept) continue;
                    bothAiApproved = true;
                }

                return {
                    fromTeam: aiTeam,
                    toTeam: partner,
                    givePids: [],
                    getPids: [String(targetPlayer.id)],
                    giveCash: cashOffer,
                    getCash: 0,
                    reason: `${aiTeam} offers ₹${cashOffer}Cr cash to sign ${targetPlayer.name} (${aiNeed.toUpperCase()} need)`,
                    bothAiApproved,
                };
            }
        }
    }

    return null;
}

export function pickBestAiDecision(params: {
    aiTeams: TeamCode[];
    player: Player;
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
    currentBid: number;
    currentBidder: TeamCode | null;
    totalPoolSize?: number;
    roomCode?: string;
}): { team: TeamCode; nextBid: number; reason: string } | null {
    const {
        aiTeams,
        player,
        roomPlayers,
        roomTeams,
        playersMap,
        retention,
        currentBid,
        currentBidder,
        totalPoolSize,
        roomCode = '',
    } = params;

    const effectivePoolSize = totalPoolSize ?? Math.max(roomPlayers.length, 40);
    const remainingPlayersCount = roomPlayers.filter(
        (rp) =>
            !rp.is_retained &&
            !rp.team &&
            rp.status !== 'retained' &&
            (rp.status === 'pending' || rp.status === 'upcoming')
    ).length;

    const marketAvgPurse =
        roomTeams.length > 0
            ? roomTeams.reduce((sum, rt) => sum + Number(rt.purse ?? 120), 0) / roomTeams.length
            : 100;

    const candidates = aiTeams
        .filter((t) => t !== currentBidder)
        .map((team) => {
            const rt = roomTeams.find((x) => x.team === team);
            const purse = Number(rt?.purse ?? 120);
            const rosterPlayers = getTeamRosterPlayers(team, roomPlayers, playersMap, retention);

            const decision = evaluateFranchiseBid({
                team,
                player,
                purse,
                rosterPlayers,
                currentBid,
                currentBidder,
                remainingPlayersCount,
                totalPoolSize: effectivePoolSize,
                roomCode,
                marketAvgPurse,
            });

            return { team, purse, ...decision };
        })
        .filter((c) => c.shouldBid)
        .sort((a, b) => b.maxValuation - a.maxValuation);

    // Unpredictable tactical rival-draining spoiler bid:
    // If no AI strictly wants the player at nextBid, a rich spoiler team may occasionally
    // push the price up by 1 increment on a rival's star if it's still safely affordable.
    if (!candidates.length && currentBidder && Number(player.rating ?? 78) >= 84) {
        const base = resolveBasePriceCr(player);
        const curAmt = Math.max(base, Number(currentBid || base));
        const nextAmt = Number((curAmt + nextBidIncrement(curAmt)).toFixed(2));

        const spoilers = aiTeams
            .filter((t) => t !== currentBidder)
            .map((team) => {
                const rt = roomTeams.find((x) => x.team === team);
                const purse = Number(rt?.purse ?? 120);
                const session = getRoomPersona(roomCode, team);
                return { team, purse, spoilerChance: session.spoilerChance };
            })
            .filter((s) => s.purse >= marketAvgPurse * 1.1 && s.purse >= nextAmt + 18 && curAmt <= 14);

        if (spoilers.length > 0) {
            const pick = spoilers[Math.floor(Math.random() * spoilers.length)];
            if (Math.random() < pick.spoilerChance * 0.25) {
                return {
                    team: pick.team,
                    nextBid: nextAmt,
                    reason: `${pick.team} tactical spoiler raise to drain rival purse`,
                };
            }
        }
        return null;
    }

    if (!candidates.length) return null;

    // Weighted unpredictable selection among top 3 interested war rooms (never robotic!)
    const topPool = candidates.slice(0, 3);
    const r = Math.random();
    const chosen =
        topPool.length === 3 && r < 0.16
            ? topPool[2]
            : topPool.length >= 2 && r < 0.48
                ? topPool[1]
                : topPool[0];

    return { team: chosen.team, nextBid: chosen.nextBid, reason: chosen.reason };
}

// Instant fair-market resolution combining Human Shortlist Auto-Bids + Smart AI + Tactical RTM
export function simulateAiInstantResolution(params: {
    aiTeams: TeamCode[];
    player: Player;
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
    currentBid: number;
    currentBidder: TeamCode | null;
    remainingPlayersCount?: number;
    shortlistBids?: ShortlistBidEntry[];
    enableRtm?: boolean;
    rtmByTeam?: Partial<Record<TeamCode, number>>;
    totalPoolSize?: number;
    roomCode?: string;
}): { winner: TeamCode | null; finalPrice: number; reason: string; usedRtm?: boolean } {
    const {
        aiTeams,
        player,
        roomPlayers,
        roomTeams,
        playersMap,
        retention,
        currentBid,
        currentBidder,
        shortlistBids = [],
        enableRtm = false,
        rtmByTeam = {},
        totalPoolSize,
        roomCode = '',
    } = params;

    const effectivePoolSize = totalPoolSize ?? Math.max(roomPlayers.length, 40);
    const profile = getPoolSizingProfile(effectivePoolSize);
    const base = resolveBasePriceCr(player);
    const isOs = Boolean(player.is_overseas) || (player.country || '').toLowerCase() !== 'india';
    const remainingCount =
        typeof params.remainingPlayersCount === 'number'
            ? params.remainingPlayersCount
            : roomPlayers.filter(
                (rp) =>
                    !rp.is_retained &&
                    !rp.team &&
                    rp.status !== 'retained' &&
                    (rp.status === 'pending' || rp.status === 'upcoming')
            ).length;

    const marketAvgPurse =
        roomTeams.length > 0
            ? roomTeams.reduce((sum, rt) => sum + Number(rt.purse ?? 120), 0) / roomTeams.length
            : 100;

    const valByTeam = new Map<TeamCode, { team: TeamCode; maxVal: number; reason: string }>();

    for (const sl of shortlistBids) {
        const rt = roomTeams.find((x) => x.team === sl.team);
        const purse = Number(rt?.purse ?? 120);
        const roster = getTeamRosterPlayers(sl.team, roomPlayers, playersMap, retention);
        const audit = auditSquad(roster);
        if (audit.total >= profile.maxTotal) continue;
        if (isOs && audit.os >= profile.maxOs) continue;
        const reserve = Math.max(0, profile.minTotal - audit.total - 1) * 0.25;
        const spendable = Math.max(0, Number((purse - reserve).toFixed(2)));
        const cap = Number(Math.min(sl.maxBid, spendable).toFixed(2));
        if (cap >= base) {
            const existing = valByTeam.get(sl.team);
            if (!existing || cap > existing.maxVal) {
                valByTeam.set(sl.team, {
                    team: sl.team,
                    maxVal: cap,
                    reason: `${sl.team} Shortlist Auto-Bid (max ₹${cap.toFixed(2)}Cr)`,
                });
            }
        }
    }

    for (const team of aiTeams) {
        const rt = roomTeams.find((x) => x.team === team);
        const purse = Number(rt?.purse ?? 120);
        const rosterPlayers = getTeamRosterPlayers(team, roomPlayers, playersMap, retention);
        const ev = evaluateFranchiseBid({
            team,
            player,
            purse,
            rosterPlayers,
            currentBid: base,
            currentBidder: null,
            remainingPlayersCount: remainingCount,
            totalPoolSize: effectivePoolSize,
            roomCode,
            marketAvgPurse,
        });
        if (ev.maxValuation >= base) {
            const existing = valByTeam.get(team);
            if (!existing || ev.maxValuation > existing.maxVal) {
                valByTeam.set(team, { team, maxVal: ev.maxValuation, reason: ev.reason });
            }
        }
    }

    const valuations = Array.from(valByTeam.values()).sort((a, b) => b.maxVal - a.maxVal);
    const startPrice = currentBidder ? Math.max(base, Number(currentBid || base)) : base;

    const resolveBattlePrice = (
        floorPrice: number,
        runnerUpCap: number,
        winnerCap: number
    ): number => {
        let price = Number(floorPrice.toFixed(2));
        let safety = 0;
        while (price <= runnerUpCap && safety < 250) {
            const next = Number((price + nextBidIncrement(price)).toFixed(2));
            if (next > winnerCap) break;
            price = next;
            safety++;
        }
        return Number(Math.min(winnerCap, price).toFixed(2));
    };

    const maybeApplyAiRtm = (
        winner: TeamCode,
        price: number,
        reason: string
    ): { winner: TeamCode; finalPrice: number; reason: string; usedRtm?: boolean } => {
        if (!enableRtm) return { winner, finalPrice: price, reason, usedRtm: false };
        const prevTeam = (player.prev_team || player.team26 || player.cur_team || '')
            .trim()
            .toUpperCase() as TeamCode;
        if (!prevTeam || prevTeam === winner || !aiTeams.includes(prevTeam)) {
            return { winner, finalPrice: price, reason, usedRtm: false };
        }
        const rt = roomTeams.find((x) => x.team === prevTeam);
        const purse = Number(rt?.purse ?? 120);
        const rtmLeft =
            typeof rtmByTeam[prevTeam] === 'number'
                ? Number(rtmByTeam[prevTeam])
                : Number(rt?.rtm ?? rt?.rtm_left ?? 0);
        const roster = getTeamRosterPlayers(prevTeam, roomPlayers, playersMap, retention);

        const stage1 = evaluateAiRtmStage1({
            team: prevTeam,
            player,
            purse,
            rtmLeft,
            rosterPlayers: roster,
            currentBid: price,
            remainingPlayersCount: remainingCount,
            totalPoolSize: effectivePoolSize,
            roomCode,
        });

        if (!stage1.useRtm) {
            return { winner, finalPrice: price, reason, usedRtm: false };
        }

        const winnerRt = roomTeams.find((x) => x.team === winner);
        const winnerPurse = Number(winnerRt?.purse ?? 120);
        const winnerCap = valByTeam.get(winner)?.maxVal ?? price;

        if (stage1.raiseTo <= winnerCap && stage1.raiseTo <= winnerPurse) {
            return {
                winner,
                finalPrice: stage1.raiseTo,
                reason: `${winner} matched ${prevTeam}'s RTM hike`,
                usedRtm: false,
            };
        }

        return {
            winner: prevTeam,
            finalPrice: stage1.raiseTo,
            reason: `${prevTeam} won via tactical RTM`,
            usedRtm: true,
        };
    };

    if (!currentBidder) {
        if (valuations.length === 0) {
            return { winner: null, finalPrice: 0, reason: 'No bids placed' };
        }
        if (valuations.length === 1) {
            return maybeApplyAiRtm(
                valuations[0].team,
                base,
                `${valuations[0].team} acquired at base price`
            );
        }
        const top1 = valuations[0];
        const top2 = valuations[1];
        const battlePrice = resolveBattlePrice(base, top2.maxVal, top1.maxVal);
        return maybeApplyAiRtm(
            top1.team,
            battlePrice,
            `${top1.team} won bidding war over ${top2.team}`
        );
    }

    const nextOverLeader = Number((startPrice + nextBidIncrement(startPrice)).toFixed(2));
    const challengers = valuations.filter(
        (v) => v.team !== currentBidder && v.maxVal >= nextOverLeader
    );

    if (challengers.length === 0) {
        return maybeApplyAiRtm(currentBidder, startPrice, `${currentBidder} won unchallenged`);
    }

    const leaderEntry = valuations.find((v) => v.team === currentBidder);
    const contenders = leaderEntry ? [leaderEntry, ...challengers] : challengers;
    contenders.sort((a, b) => b.maxVal - a.maxVal);

    const top1 = contenders[0];
    const top2 = contenders[1];

    if (!top2) {
        const finalPrice = top1.team === currentBidder ? startPrice : nextOverLeader;
        return maybeApplyAiRtm(top1.team, finalPrice, `${top1.team} won at market bid`);
    }

    const battleFloor = top1.team === currentBidder ? startPrice : nextOverLeader;
    const battlePrice = resolveBattlePrice(battleFloor, top2.maxVal, top1.maxVal);
    return maybeApplyAiRtm(
        top1.team,
        battlePrice,
        `${top1.team} won bidding war over ${top2.team}`
    );
}

// Simulate an entire skipped set dynamically using Human Shortlists + Smart AI + Tactical RTM
export function simulateAiSetResolution(params: {
    aiTeams: TeamCode[];
    setPlayers: Player[];
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
    currentLotPid?: string | null;
    currentBid?: number;
    currentBidder?: TeamCode | null;
    remainingPoolAfterSet?: number;
    shortlistByPid?: Record<string, ShortlistBidEntry[]>;
    enableRtm?: boolean;
    totalPoolSize?: number;
    roomCode?: string;
}): {
    sales: AiSetSale[];
    unsoldPids: string[];
    updatedPurses: Partial<Record<TeamCode, number>>;
    updatedRtms: Partial<Record<TeamCode, number>>;
} {
    const {
        aiTeams,
        setPlayers,
        roomPlayers,
        roomTeams,
        playersMap,
        retention,
        currentLotPid,
        currentBid = 0,
        currentBidder = null,
        remainingPoolAfterSet = 40,
        shortlistByPid = {},
        enableRtm = false,
        totalPoolSize,
        roomCode = '',
    } = params;

    const effectivePoolSize = totalPoolSize ?? Math.max(roomPlayers.length, 40);
    const workingPlayers: RoomPlayer[] = [...roomPlayers];
    const workingTeams: RoomTeam[] = roomTeams.map((rt) => ({ ...rt }));
    const workingMap: Record<string, Player> = { ...playersMap };
    for (const p of setPlayers) {
        workingMap[String(p.id)] = p;
    }

    const workingRtm: Partial<Record<TeamCode, number>> = {};
    for (const rt of workingTeams) {
        workingRtm[rt.team] = Number(rt.rtm ?? rt.rtm_left ?? 0);
    }

    const ordered = [...setPlayers].sort((a, b) => {
        if (currentLotPid && String(a.id) === String(currentLotPid)) return -1;
        if (currentLotPid && String(b.id) === String(currentLotPid)) return 1;
        return Number(b.rating ?? 78) - Number(a.rating ?? 78);
    });

    const sales: AiSetSale[] = [];
    const unsoldPids: string[] = [];
    const touchedTeams = new Set<TeamCode>();
    const touchedRtmTeams = new Set<TeamCode>();

    for (let i = 0; i < ordered.length; i++) {
        const pl = ordered[i];
        const pidStr = String(pl.id);
        const isLiveLot = Boolean(currentLotPid && pidStr === String(currentLotPid));
        const remCount = remainingPoolAfterSet + (ordered.length - i - 1);

        const res = simulateAiInstantResolution({
            aiTeams,
            player: pl,
            roomPlayers: workingPlayers,
            roomTeams: workingTeams,
            playersMap: workingMap,
            retention,
            currentBid: isLiveLot ? currentBid : resolveBasePriceCr(pl),
            currentBidder: isLiveLot ? currentBidder : null,
            remainingPlayersCount: remCount,
            shortlistBids: shortlistByPid[pidStr] ?? [],
            enableRtm,
            rtmByTeam: workingRtm,
            totalPoolSize: effectivePoolSize,
            roomCode,
        });

        if (res.winner && res.finalPrice > 0) {
            sales.push({
                pid: pidStr,
                player: pl,
                team: res.winner,
                price: res.finalPrice,
                reason: res.reason,
                usedRtm: Boolean(res.usedRtm),
            });
            touchedTeams.add(res.winner);

            workingPlayers.push({
                room_code: 'sim',
                pid: pl.id,
                player_id: pidStr,
                team: res.winner,
                price: res.finalPrice,
                sold_price: res.finalPrice,
                status: 'sold',
                is_retained: false,
                is_rtm: Boolean(res.usedRtm),
            } as RoomPlayer);

            const wt = workingTeams.find((t) => t.team === res.winner);
            if (wt) {
                wt.purse = Math.max(0, Number((Number(wt.purse) - res.finalPrice).toFixed(2)));
                if (res.usedRtm) {
                    const nextRtm = Math.max(0, Number(workingRtm[res.winner] ?? 0) - 1);
                    workingRtm[res.winner] = nextRtm;
                    wt.rtm = nextRtm;
                    wt.rtm_left = nextRtm;
                    touchedRtmTeams.add(res.winner);
                }
            }
        } else {
            unsoldPids.push(pidStr);
        }
    }

    const updatedPurses: Partial<Record<TeamCode, number>> = {};
    touchedTeams.forEach((team) => {
        const wt = workingTeams.find((t) => t.team === team);
        if (wt) updatedPurses[team] = Number(wt.purse);
    });

    const updatedRtms: Partial<Record<TeamCode, number>> = {};
    touchedRtmTeams.forEach((team) => {
        if (typeof workingRtm[team] === 'number') {
            updatedRtms[team] = workingRtm[team];
        }
    });

    return { sales, unsoldPids, updatedPurses, updatedRtms };
}