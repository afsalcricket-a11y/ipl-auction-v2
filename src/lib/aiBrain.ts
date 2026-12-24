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

// Priority core pillars each franchise tries to protect in retentions & RTMs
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

const FRANCHISE_DNA: Record<
    TeamCode,
    {
        spinBias: number;
        paceBias: number;
        arBias: number;
        wkBias: number;
        starAggression: number;
        retentionStyle: 'core_lock' | 'balanced' | 'purse_rebuild';
        idealRetentions: number;
    }
> = {
    CSK: { spinBias: 1.2, paceBias: 1.02, arBias: 1.18, wkBias: 1.06, starAggression: 1.04, retentionStyle: 'core_lock', idealRetentions: 5 },
    MI: { spinBias: 1.0, paceBias: 1.2, arBias: 1.14, wkBias: 1.04, starAggression: 1.09, retentionStyle: 'core_lock', idealRetentions: 5 },
    RCB: { spinBias: 1.03, paceBias: 1.15, arBias: 1.08, wkBias: 1.08, starAggression: 1.12, retentionStyle: 'balanced', idealRetentions: 3 },
    KKR: { spinBias: 1.18, paceBias: 1.06, arBias: 1.2, wkBias: 1.05, starAggression: 1.07, retentionStyle: 'core_lock', idealRetentions: 5 },
    SRH: { spinBias: 1.02, paceBias: 1.16, arBias: 1.1, wkBias: 1.1, starAggression: 1.1, retentionStyle: 'core_lock', idealRetentions: 5 },
    RR: { spinBias: 1.14, paceBias: 1.1, arBias: 1.06, wkBias: 1.1, starAggression: 1.04, retentionStyle: 'core_lock', idealRetentions: 4 },
    DC: { spinBias: 1.14, paceBias: 1.12, arBias: 1.1, wkBias: 1.08, starAggression: 1.06, retentionStyle: 'balanced', idealRetentions: 4 },
    PBKS: { spinBias: 1.05, paceBias: 1.15, arBias: 1.14, wkBias: 1.05, starAggression: 1.12, retentionStyle: 'purse_rebuild', idealRetentions: 2 },
    GT: { spinBias: 1.14, paceBias: 1.16, arBias: 1.1, wkBias: 1.04, starAggression: 1.05, retentionStyle: 'core_lock', idealRetentions: 4 },
    LSG: { spinBias: 1.08, paceBias: 1.14, arBias: 1.12, wkBias: 1.08, starAggression: 1.08, retentionStyle: 'balanced', idealRetentions: 4 },
};

const SQUAD_TARGET = {
    bat: 6,
    wk: 2,
    maxWk: 3,
    ar: 4,
    pace: 5,
    spin: 3,
    minTotal: 18,
    idealTotal: 21,
    maxTotal: 25,
    maxOs: 8,
    idealPlayingOs: 4,
};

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
    if (role.includes('bowler') || role.includes('bowl') || role.includes('pace') || role.includes('fast')) {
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
    // Partial last-name match fallback (e.g. "S. Yadav" or "J. Bumrah")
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

function stableAffinity(team: TeamCode, playerId: number | string): number {
    const key = `${team}:${String(playerId)}`;
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
        hash ^= key.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    const norm = ((hash >>> 0) % 1000) / 1000;
    return 0.91 + norm * 0.2;
}

function getTierEconomics(
    rating: number,
    base: number,
    setOrd: number
): {
    fairValue: number;
    hardCap: number;
    tier: 'marquee' | 'starter' | 'regular' | 'depth';
} {
    if (rating >= 94 || (setOrd === 1 && rating >= 91)) {
        return {
            fairValue: 17.0 + Math.max(0, rating - 93) * 1.4,
            hardCap: 26.5,
            tier: 'marquee',
        };
    }
    if (rating >= 90 || setOrd === 1) {
        return {
            fairValue: 13.0 + Math.max(0, rating - 89) * 1.2,
            hardCap: 21.5,
            tier: 'marquee',
        };
    }
    if (rating >= 86 || setOrd === 2) {
        return {
            fairValue: 8.75 + Math.max(0, rating - 85) * 1.05,
            hardCap: 16.0,
            tier: 'starter',
        };
    }
    if (rating >= 82 || setOrd <= 4) {
        return {
            fairValue: 4.8 + Math.max(0, rating - 81) * 0.9,
            hardCap: 11.25,
            tier: 'starter',
        };
    }
    if (rating >= 78 || setOrd <= 7) {
        return {
            fairValue: 2.15 + Math.max(0, rating - 77) * 0.58,
            hardCap: 6.5,
            tier: 'regular',
        };
    }
    if (rating >= 74) {
        return {
            fairValue: Math.max(base * 1.45, 0.95 + Math.max(0, rating - 73) * 0.28),
            hardCap: 3.5,
            tier: 'depth',
        };
    }
    return {
        fairValue: Math.max(base, 0.5 + Math.max(0, rating - 68) * 0.14),
        hardCap: Math.max(base * 2.2, 1.85),
        tier: 'depth',
    };
}

/**
 * Estimates open Mega Auction market price so AI owners decide smartly
 * whether locking a retention slab beats buying back / exercising RTM.
 */
function estimateMegaAuctionMarketPrice(team: TeamCode, p: Player): number {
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
    if (!isOs && rating >= 83) est *= 1.14; // Indian core scarcity premium
    if (isCaptainCandidate(p)) est *= 1.12; // Franchise leader premium
    if (bucket === 'ar') est *= 1.07 * (dna.arBias / 1.1);
    if (bucket === 'wk' && rating >= 84) est *= 1.08;
    if (bucket === 'pace' && !isOs && rating >= 84) est *= 1.12;
    if (bucket === 'spin') est *= dna.spinBias / 1.08;

    // Franchise icon / main core player bonus
    if (coreRank >= 0 && coreRank <= 2) est += 2.6;
    else if (coreRank >= 3 && coreRank <= 5) est += 1.6;
    else if (coreRank >= 6) est += 0.8;

    return Number((est * (0.95 + (stableAffinity(team, p.id) - 0.91) * 0.45)).toFixed(2));
}

export function evaluateFranchiseBid(params: {
    team: TeamCode;
    player: Player;
    purse: number;
    rosterPlayers: Player[];
    currentBid: number;
    currentBidder: TeamCode | null;
    remainingPlayersCount: number;
}): { shouldBid: boolean; maxValuation: number; nextBid: number; reason: string } {
    const {
        team,
        player,
        purse,
        rosterPlayers,
        currentBid,
        currentBidder,
        remainingPlayersCount,
    } = params;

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

    if (audit.total >= SQUAD_TARGET.maxTotal) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Squad full (25/25)' };
    }
    if (isOs && audit.os >= SQUAD_TARGET.maxOs) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Overseas full (8/8)' };
    }

    // Hard anti-hoarding guards (real owners never buy 4 WKs or 8 pacers)
    if (bucket === 'wk' && audit.wk >= SQUAD_TARGET.maxWk && rating < 90) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'WK room full' };
    }
    if (bucket === 'spin' && audit.spin >= 4 && rating < 88) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Spin room full' };
    }
    if (bucket === 'pace' && audit.pace >= 7 && rating < 88) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Pace room full' };
    }

    const slotsToMin = Math.max(0, SQUAD_TARGET.minTotal - audit.total - 1);
    const slotsToIdeal = Math.max(0, SQUAD_TARGET.idealTotal - audit.total - 1);
    const hardReserve = slotsToMin * 0.35;
    const spendablePurse = Math.max(0, Number((Number(purse) - hardReserve).toFixed(2)));
    if (spendablePurse < nextBid) {
        return { shouldBid: false, maxValuation: spendablePurse, nextBid, reason: 'Purse reserve' };
    }

    const dna = FRANCHISE_DNA[team];
    let roleNeed = 1.0;
    let roleLabel = 'BAT';

    if (bucket === 'wk') {
        roleLabel = 'WK';
        if (audit.wk === 0) roleNeed = 1.38 * dna.wkBias;
        else if (audit.eliteWk === 0 && rating >= 84) roleNeed = 1.24 * dna.wkBias;
        else if (audit.wk === 1) roleNeed = 0.92;
        else roleNeed = 0.42;
    } else if (bucket === 'ar') {
        roleLabel = 'AR';
        if (audit.ar === 0) roleNeed = 1.34 * dna.arBias;
        else if (audit.ar < 2 || (audit.eliteAr === 0 && rating >= 84)) roleNeed = 1.18 * dna.arBias;
        else if (audit.ar < SQUAD_TARGET.ar) roleNeed = 0.96;
        else if (audit.ar === SQUAD_TARGET.ar) roleNeed = 0.62;
        else roleNeed = 0.3;
    } else if (bucket === 'spin') {
        roleLabel = 'SPIN';
        if (audit.spin === 0) roleNeed = 1.34 * dna.spinBias;
        else if (audit.spin === 1) roleNeed = 1.14 * dna.spinBias;
        else if (audit.spin === 2) roleNeed = 0.78;
        else roleNeed = 0.3;
    } else if (bucket === 'pace') {
        roleLabel = 'PACE';
        if (audit.pace < 2) roleNeed = 1.32 * dna.paceBias;
        else if (audit.pace < 4) roleNeed = 1.14 * dna.paceBias;
        else if (audit.pace < SQUAD_TARGET.pace) roleNeed = 0.86;
        else roleNeed = 0.38;
    } else {
        roleLabel = 'BAT';
        if (audit.bat < 2) roleNeed = 1.28;
        else if (audit.bat < 4) roleNeed = 1.1;
        else if (audit.bat < SQUAD_TARGET.bat) roleNeed = 0.84;
        else roleNeed = 0.38;
    }

    // Leadership & marquee core pacing
    const isLeader = isCaptainCandidate(player);
    let leaderMult = 1.0;
    if (isLeader) {
        if (audit.captains === 0) {
            leaderMult = 1.24;
            roleLabel = `${roleLabel}·CAP`;
        } else if (audit.captains >= 2) {
            leaderMult = 0.84;
        }
    }
    if (rating >= 88 && audit.marqueeStars >= 4) {
        leaderMult *= 0.82;
    }

    // Playing-XI overseas saturation vs Indian core value
    let balanceMult = 1.0;
    const fillsZeroCoreRole =
        (bucket === 'wk' && audit.wk === 0) ||
        (bucket === 'spin' && audit.spin === 0) ||
        (bucket === 'ar' && audit.ar === 0);

    if (isOs) {
        if (audit.os >= 6 && rating < 86) {
            balanceMult = 0.42;
        } else if (audit.eliteOs >= SQUAD_TARGET.idealPlayingOs && !fillsZeroCoreRole) {
            // Already has 4 starting overseas — don't blow big money on bench overseas
            balanceMult = rating >= 91 ? 0.86 : 0.6;
        } else if (audit.os >= 4 && rating < 81) {
            balanceMult = 0.65;
        }
    } else {
        // Indian starters are gold once a franchise already has 3+ overseas stars
        if (audit.os >= 3 && rating >= 83) balanceMult = 1.18;
        else if (audit.indian < 12 && audit.total >= 8) balanceMult = 1.16;
    }

    const setOrd = resolveSetNumber(player);
    const econ = getTierEconomics(rating, base, setOrd);

    // Ex-franchise familiarity & core star loyalty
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

    const affinity = stableAffinity(team, player.id);

    const rawMult =
        roleNeed * leaderMult * balanceMult * dna.starAggression * loyaltyBoost * affinity;
    const clampedMult = Math.min(1.48, Math.max(0.28, rawMult));

    // Dynamic purse pacing: protect money early, spend flush cash smartly mid/late
    const avgBudgetPerSlot = spendablePurse / Math.max(1, slotsToIdeal + 1);
    const flushBoost =
        remainingPlayersCount <= 85 && avgBudgetPerSlot >= 5.5
            ? Math.min(1.26, 1 + (avgBudgetPerSlot - 5.0) * 0.04)
            : 1.0;

    let pursePacingCap = spendablePurse;
    if (econ.tier === 'marquee') {
        pursePacingCap = Math.min(
            econ.hardCap * flushBoost,
            avgBudgetPerSlot * 4.6,
            spendablePurse * 0.36
        );
    } else if (econ.tier === 'starter') {
        pursePacingCap = Math.min(
            econ.hardCap * flushBoost,
            avgBudgetPerSlot * 3.0,
            spendablePurse * 0.27
        );
    } else if (econ.tier === 'regular') {
        pursePacingCap = Math.min(
            econ.hardCap * flushBoost,
            avgBudgetPerSlot * 1.95,
            spendablePurse * 0.17
        );
    } else {
        pursePacingCap = Math.min(
            econ.hardCap,
            avgBudgetPerSlot * 1.2,
            spendablePurse * 0.11
        );
    }

    // Protect minimum bowling & WK skeleton before overspending on luxury batters
    if (
        bucket === 'bat' &&
        audit.bat >= 3 &&
        audit.pace + audit.spin < 3 &&
        spendablePurse < 32
    ) {
        pursePacingCap = Math.min(pursePacingCap, spendablePurse * 0.25);
    }

    const urgentSquadFill = audit.total < SQUAD_TARGET.minTotal && remainingPlayersCount <= 48;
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
        reason: `${team} targets ${roleLabel} (cap ₹${maxValuation.toFixed(2)}Cr)`,
    };
}

// ==================== REAL-OWNER AI CORE RETENTION ENGINE ====================
export function chooseAiRetentions(params: {
    team: TeamCode;
    catalog: Player[];
    plan: RetentionPlan;
    takenPids: Set<string>;
    takenNames: Set<string>;
    preferredPoolIds?: Set<string>;
}): {
    entries: AiRetentionPick[];
    totalCost: number;
    remainingPurse: number;
    rtmLeft: number;
    strategy: string;
} {
    const { team, catalog, plan, takenPids, takenNames, preferredPoolIds } = params;
    const slabs =
        plan.key === '18_14_8' ? [18, 14, 8, 18, 14, 8] : [18, 14, 11, 18, 14, 8];
    const dna = FRANCHISE_DNA[team];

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
            marketVal: estimateMegaAuctionMarketPrice(team, p),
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

    const maxSlotsToConsider =
        dna.retentionStyle === 'purse_rebuild'
            ? 3
            : dna.retentionStyle === 'balanced'
                ? 4
                : 5;

    const entries: AiRetentionPick[] = [];
    let purse = 120;
    let osCount = 0;
    let captainCount = 0;
    let bowlerOrArCount = 0;
    const roleCount: Record<string, number> = { wk: 0, bat: 0, ar: 0, pace: 0, spin: 0 };
    const pickedIds = new Set<string>();

    for (let slot = 0; slot < Math.min(slabs.length, maxSlotsToConsider); slot++) {
        const cost = slabs[slot];
        // Leave enough auction purse to build a championship-caliber 20-player squad
        const minPurseAfter =
            dna.retentionStyle === 'purse_rebuild'
                ? 76
                : slot >= 4
                    ? 42
                    : slot === 3
                        ? 54
                        : 66;
        if (purse - cost < minPurseAfter) break;

        // Real-owner value thresholds:
        // Slots 1-2: Lock flagship stars & captains
        // Slot 3 (₹11/8Cr): Great value slot for 3rd core pillar
        // Slot 4 (₹18Cr): Expensive jump — only pay for a genuine star, else save ₹18Cr + keep 3 RTMs!
        // Slot 5 (₹14Cr): Only for stacked core-lock franchises with elite depth
        const minMarketReq =
            slot === 0
                ? 11.0
                : slot === 1
                    ? 9.8
                    : slot === 2
                        ? Math.max(8.2, cost * 0.82)
                        : slot === 3
                            ? dna.retentionStyle === 'core_lock'
                                ? 13.8
                                : 15.5
                            : 12.0;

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
            // Prioritize franchise captain / face of the franchise early
            if (c.isCap && captainCount === 0) effVal += 1.8;
            // Prioritize balanced spine: if first 2 picks were batters, boost top bowler/AR for slot 3
            if (
                slot >= 1 &&
                bowlerOrArCount === 0 &&
                (c.bucket === 'pace' || c.bucket === 'spin' || c.bucket === 'ar')
            ) {
                effVal += 1.4;
            }
            if (curRoleCnt === 0 && slot >= 1) effVal += 0.8;
            // Keep Indian core strong early
            if (!c.isOs && slot <= 2) effVal += 0.7;
            if (c.isOs && osCount >= 1 && slot < 2) effVal -= 1.0;

            if (effVal >= minMarketReq && effVal > bestScore) {
                bestScore = effVal;
                bestCand = c;
            }
        }

        // Guarantee every franchise retains at least its #1 flagship star if one exists (rating >= 83)
        if (!bestCand && slot === 0 && scored.length > 0 && scored[0].rating >= 83) {
            bestCand = scored[0];
        }

        if (!bestCand) {
            // Stop retaining like a smart owner — convert remaining slots into RTM cards & purse
            break;
        }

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
            ? 'Core Lock'
            : entries.length === 3
                ? 'Balanced Core'
                : entries.length >= 1
                    ? 'Purse-Heavy Rebuild'
                    : 'Full Reset (6 RTM)';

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
}): { useRtm: boolean; raiseTo: number } {
    const { team, player, purse, rtmLeft, rosterPlayers, currentBid, remainingPlayersCount } =
        params;

    if (rtmLeft <= 0 || purse < currentBid) {
        return { useRtm: false, raiseTo: currentBid };
    }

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
    });

    const fillsCriticalGap =
        (bucket === 'wk' && audit.wk === 0) ||
        (bucket === 'spin' && audit.spin === 0) ||
        (bucket === 'ar' && audit.ar === 0) ||
        (bucket === 'pace' && audit.pace < 2) ||
        (isCaptainCandidate(player) && audit.captains === 0);

    // Tactical RTM Conservation: never burn your final RTM card on a low-impact depth player
    if (rtmLeft === 1 && !isCoreStar && !fillsCriticalGap && currentBid > ev.maxValuation * 0.8) {
        return { useRtm: false, raiseTo: currentBid };
    }
    if (rtmLeft <= 2 && rating < 79 && !fillsCriticalGap) {
        return { useRtm: false, raiseTo: currentBid };
    }

    // Rebuilding franchises with 3-5 RTMs attack ex-core stars decisively
    const loyaltyMult =
        isCoreStar && rtmLeft >= 3
            ? 1.2
            : isCoreStar
                ? 1.15
                : rtmLeft >= 3
                    ? 1.12
                    : 1.07;

    const slotsAfter = Math.max(0, SQUAD_TARGET.minTotal - audit.total - 1);
    const safePurse = Math.max(0, Number((purse - slotsAfter * 0.35).toFixed(2)));
    const rtmCap = Number(Math.min(safePurse, ev.maxValuation * loyaltyMult).toFixed(2));

    if (ev.maxValuation <= 0 || currentBid > rtmCap) {
        return { useRtm: false, raiseTo: currentBid };
    }

    // Tactical Stage 1 Counter-Offer:
    // Because the rival gets the final accept/yield verdict in Stage 2,
    // if currentBid is way below true value, push 1-3 increments inside rtmCap
    // so the rival either yields the star back OR overpays and bleeds purse.
    let offer = Number(currentBid.toFixed(2));
    const headroom = rtmCap - offer;

    const desiredSteps =
        isCoreStar && headroom >= 3.0
            ? 3
            : headroom >= 1.75
                ? 2
                : headroom >= 0.75
                    ? 1
                    : 0;

    for (let i = 0; i < desiredSteps; i++) {
        const nextOffer = Number((offer + nextBidIncrement(offer)).toFixed(2));
        // Never push past 92% of rtmCap so AI still wins at good value if rival yields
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
}): { accept: boolean } {
    const { team, player, purse, rosterPlayers, counterPrice, remainingPlayersCount } = params;
    const audit = auditSquad(rosterPlayers);
    const slotsAfter = Math.max(0, SQUAD_TARGET.minTotal - audit.total - 1);
    const safePurse = Math.max(0, Number((purse - slotsAfter * 0.35).toFixed(2)));

    if (safePurse < counterPrice) return { accept: false };

    const ev = evaluateFranchiseBid({
        team,
        player,
        purse,
        rosterPlayers,
        currentBid: counterPrice,
        currentBidder: null,
        remainingPlayersCount,
    });

    // Only accept a rival's RTM hike if it fits true valuation (tiny 4% grace for marquee targets)
    const maxAccept =
        Number(player.rating ?? 80) >= 88
            ? Number((ev.maxValuation * 1.04).toFixed(2))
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

export function pickBestAiDecision(params: {
    aiTeams: TeamCode[];
    player: Player;
    roomPlayers: RoomPlayer[];
    roomTeams: RoomTeam[];
    playersMap: Record<string, Player>;
    retention: RetentionRow[];
    currentBid: number;
    currentBidder: TeamCode | null;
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
    } = params;

    const remainingPlayersCount = roomPlayers.filter(
        (rp) =>
            !rp.is_retained &&
            !rp.team &&
            rp.status !== 'retained' &&
            (rp.status === 'pending' || rp.status === 'upcoming')
    ).length;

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
            });

            return { team, ...decision };
        })
        .filter((c) => c.shouldBid)
        .sort((a, b) => b.maxValuation - a.maxValuation);

    if (!candidates.length) return null;

    // Realistic 2-franchise bidding duel between top 2 interested war rooms
    const duelists = candidates.slice(0, 2);
    const chosen = duelists.length === 2 && Math.random() < 0.38 ? duelists[1] : duelists[0];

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
    } = params;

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

    const valByTeam = new Map<TeamCode, { team: TeamCode; maxVal: number; reason: string }>();

    for (const sl of shortlistBids) {
        const rt = roomTeams.find((x) => x.team === sl.team);
        const purse = Number(rt?.purse ?? 120);
        const roster = getTeamRosterPlayers(sl.team, roomPlayers, playersMap, retention);
        const audit = auditSquad(roster);
        if (audit.total >= SQUAD_TARGET.maxTotal) continue;
        if (isOs && audit.os >= SQUAD_TARGET.maxOs) continue;
        const reserve = Math.max(0, SQUAD_TARGET.minTotal - audit.total - 1) * 0.25;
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
        });

        if (!stage1.useRtm) {
            return { winner, finalPrice: price, reason, usedRtm: false };
        }

        // Simulate Stage 2 response from the winning bidder against the tactical RTM hike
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
    } = params;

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