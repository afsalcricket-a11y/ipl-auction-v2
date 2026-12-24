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

const FRANCHISE_DNA: Record<
    TeamCode,
    { spinBias: number; paceBias: number; arBias: number; starAggression: number }
> = {
    CSK: { spinBias: 1.18, paceBias: 1.0, arBias: 1.15, starAggression: 1.04 },
    MI: { spinBias: 1.0, paceBias: 1.18, arBias: 1.12, starAggression: 1.08 },
    RCB: { spinBias: 1.02, paceBias: 1.12, arBias: 1.06, starAggression: 1.1 },
    KKR: { spinBias: 1.16, paceBias: 1.04, arBias: 1.18, starAggression: 1.06 },
    SRH: { spinBias: 1.0, paceBias: 1.16, arBias: 1.08, starAggression: 1.09 },
    RR: { spinBias: 1.14, paceBias: 1.08, arBias: 1.05, starAggression: 1.03 },
    DC: { spinBias: 1.1, paceBias: 1.1, arBias: 1.08, starAggression: 1.05 },
    PBKS: { spinBias: 1.02, paceBias: 1.14, arBias: 1.12, starAggression: 1.1 },
    GT: { spinBias: 1.12, paceBias: 1.14, arBias: 1.1, starAggression: 1.04 },
    LSG: { spinBias: 1.06, paceBias: 1.12, arBias: 1.12, starAggression: 1.07 },
};

const SQUAD_TARGET = {
    bat: 6,
    wk: 3,
    ar: 4,
    pace: 6,
    spin: 3,
    minTotal: 18,
    idealTotal: 22,
    maxTotal: 25,
    maxOs: 8,
};

export interface SquadAudit {
    total: number;
    os: number;
    indian: number;
    bat: number;
    wk: number;
    ar: number;
    pace: number;
    spin: number;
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
    if (role.includes('wk')) return 'wk';
    if (role.includes('all')) return 'ar';
    if (role.includes('spin')) return 'spin';
    if (role.includes('bowler') || role.includes('pace')) return 'pace';
    return 'bat';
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
    let bat = 0;
    let wk = 0;
    let ar = 0;
    let pace = 0;
    let spin = 0;
    let captains = 0;
    let marqueeStars = 0;
    let ratingSum = 0;

    for (const p of rosterPlayers) {
        const isOs = Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';
        if (isOs) os++;
        const parsedRating = Number(p.rating ?? 78);
        const safeRating = Number.isFinite(parsedRating) ? parsedRating : 78;
        ratingSum += safeRating;

        if (isCaptainCandidate(p)) captains++;
        if (safeRating >= 88) marqueeStars++;

        const bucket = getRoleBucket(p);
        if (bucket === 'wk') wk++;
        else if (bucket === 'ar') ar++;
        else if (bucket === 'spin') spin++;
        else if (bucket === 'pace') pace++;
        else bat++;
    }

    const total = rosterPlayers.length;
    return {
        total,
        os,
        indian: total - os,
        bat,
        wk,
        ar,
        pace,
        spin,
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
    return 0.9 + norm * 0.22;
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
            fairValue: 16.5 + Math.max(0, rating - 93) * 1.35,
            hardCap: 25.5,
            tier: 'marquee',
        };
    }
    if (rating >= 90 || setOrd === 1) {
        return {
            fairValue: 12.5 + Math.max(0, rating - 89) * 1.15,
            hardCap: 21.0,
            tier: 'marquee',
        };
    }
    if (rating >= 86 || setOrd === 2) {
        return {
            fairValue: 8.25 + Math.max(0, rating - 85) * 1.0,
            hardCap: 15.5,
            tier: 'starter',
        };
    }
    if (rating >= 82 || setOrd <= 4) {
        return {
            fairValue: 4.5 + Math.max(0, rating - 81) * 0.85,
            hardCap: 10.5,
            tier: 'starter',
        };
    }
    if (rating >= 78 || setOrd <= 7) {
        return {
            fairValue: 2.0 + Math.max(0, rating - 77) * 0.55,
            hardCap: 6.25,
            tier: 'regular',
        };
    }
    if (rating >= 74) {
        return {
            fairValue: Math.max(base * 1.4, 0.9 + Math.max(0, rating - 73) * 0.25),
            hardCap: 3.25,
            tier: 'depth',
        };
    }
    return {
        fairValue: Math.max(base, 0.5 + Math.max(0, rating - 68) * 0.12),
        hardCap: Math.max(base * 2.2, 1.75),
        tier: 'depth',
    };
}

/**
 * Estimates what a player would realistically fetch in an open IPL Mega Auction
 * so AI owners decide whether locking a retention slab beats buying back / RTM.
 */
function estimateMegaAuctionMarketPrice(team: TeamCode, p: Player): number {
    const rating = Number(p.rating ?? 78);
    const setOrd = resolveSetNumber(p);
    const base = resolveBasePriceCr(p);
    const isOs = Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';
    const bucket = getRoleBucket(p);
    const dna = FRANCHISE_DNA[team];

    let est: number;
    if (rating >= 95) est = 22.0;
    else if (rating >= 92) est = 18.0 + (rating - 92) * 1.2;
    else if (rating >= 89) est = 14.5 + (rating - 89) * 1.1;
    else if (rating >= 86) est = 11.2 + (rating - 86) * 1.05;
    else if (rating >= 83) est = 8.0 + (rating - 83) * 1.0;
    else if (rating >= 80) est = 5.2 + (rating - 80) * 0.9;
    else est = Math.max(base * 2, 2.5 + Math.max(0, rating - 75) * 0.5);

    if (setOrd === 1 && est < 15.0) est = 15.0;
    if (!isOs && rating >= 84) est *= 1.12; // Indian core scarcity premium
    if (isCaptainCandidate(p)) est *= 1.1;  // Franchise leader premium
    if (bucket === 'ar') est *= 1.06 * (dna.arBias / 1.1);
    if (bucket === 'wk' && rating >= 84) est *= 1.08;
    if (bucket === 'pace' && !isOs && rating >= 85) est *= 1.1;
    if (bucket === 'spin') est *= dna.spinBias / 1.08;

    return Number((est * (0.94 + (stableAffinity(team, p.id) - 0.9) * 0.55)).toFixed(2));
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

    if (audit.total >= SQUAD_TARGET.maxTotal) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Squad full (25/25)' };
    }
    if (isOs && audit.os >= SQUAD_TARGET.maxOs) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Overseas full (8/8)' };
    }

    const slotsToMin = Math.max(0, SQUAD_TARGET.minTotal - audit.total - 1);
    const slotsToIdeal = Math.max(0, SQUAD_TARGET.idealTotal - audit.total - 1);
    const hardReserve = slotsToMin * 0.35;
    const spendablePurse = Math.max(0, Number((Number(purse) - hardReserve).toFixed(2)));
    if (spendablePurse < nextBid) {
        return { shouldBid: false, maxValuation: spendablePurse, nextBid, reason: 'Purse reserve' };
    }

    const role = (player.role || '').toLowerCase();
    const dna = FRANCHISE_DNA[team];
    let roleNeed = 1.0;
    let roleLabel = 'BAT';

    if (role.includes('wk')) {
        roleLabel = 'WK';
        if (audit.wk === 0) roleNeed = 1.32;
        else if (audit.wk === 1) roleNeed = 1.08;
        else if (audit.wk === 2) roleNeed = 0.62;
        else roleNeed = 0.25;
    } else if (role.includes('all')) {
        roleLabel = 'AR';
        if (audit.ar === 0) roleNeed = 1.28 * dna.arBias;
        else if (audit.ar < 3) roleNeed = 1.12 * dna.arBias;
        else if (audit.ar < SQUAD_TARGET.ar) roleNeed = 0.92;
        else if (audit.ar === SQUAD_TARGET.ar) roleNeed = 0.65;
        else roleNeed = 0.35;
    } else if (role.includes('spin')) {
        roleLabel = 'SPIN';
        if (audit.spin === 0) roleNeed = 1.28 * dna.spinBias;
        else if (audit.spin === 1) roleNeed = 1.1 * dna.spinBias;
        else if (audit.spin === 2) roleNeed = 0.78;
        else roleNeed = 0.32;
    } else if (role.includes('bowler') || role.includes('pace')) {
        roleLabel = 'PACE';
        if (audit.pace < 2) roleNeed = 1.28 * dna.paceBias;
        else if (audit.pace < 4) roleNeed = 1.12 * dna.paceBias;
        else if (audit.pace < SQUAD_TARGET.pace) roleNeed = 0.85;
        else roleNeed = 0.38;
    } else {
        roleLabel = 'BAT';
        if (audit.bat < 3) roleNeed = 1.22;
        else if (audit.bat < 5) roleNeed = 1.05;
        else if (audit.bat < SQUAD_TARGET.bat) roleNeed = 0.8;
        else roleNeed = 0.38;
    }

    const rawRating = Number(player.rating ?? 80);
    const rating = Number.isFinite(rawRating) ? rawRating : 80;
    const isLeader = isCaptainCandidate(player);
    let leaderMult = 1.0;

    if (isLeader) {
        if (audit.captains === 0) {
            leaderMult = 1.2;
            roleLabel = `${roleLabel}·CAP`;
        } else if (audit.captains >= 2) {
            leaderMult = 0.82;
        }
    }
    if (rating >= 88 && audit.marqueeStars >= 3) {
        leaderMult *= 0.8;
    }

    let balanceMult = 1.0;
    if (isOs) {
        if (audit.os >= 6 && rating < 85) balanceMult = 0.45;
        else if (audit.os >= 4 && rating < 80) balanceMult = 0.68;
    } else if (audit.indian < 12 && audit.total >= 9) {
        balanceMult = 1.18;
    }

    const setOrd = resolveSetNumber(player);
    const econ = getTierEconomics(rating, base, setOrd);

    const prevTeam = (player.prev_team || player.team26 || player.cur_team || '').trim().toUpperCase();
    const loyaltyBoost = prevTeam === team ? 1.08 : 1.0;
    const affinity = stableAffinity(team, player.id);

    const rawMult =
        roleNeed * leaderMult * balanceMult * dna.starAggression * loyaltyBoost * affinity;
    const clampedMult = Math.min(1.38, Math.max(0.32, rawMult));

    const avgBudgetPerRemainingSlot = spendablePurse / Math.max(1, slotsToIdeal + 1);
    let pursePacingCap = spendablePurse;

    if (econ.tier === 'marquee') {
        pursePacingCap = Math.min(
            econ.hardCap,
            avgBudgetPerRemainingSlot * 4.4,
            spendablePurse * 0.34
        );
    } else if (econ.tier === 'starter') {
        pursePacingCap = Math.min(
            econ.hardCap,
            avgBudgetPerRemainingSlot * 2.8,
            spendablePurse * 0.25
        );
    } else if (econ.tier === 'regular') {
        pursePacingCap = Math.min(
            econ.hardCap,
            avgBudgetPerRemainingSlot * 1.85,
            spendablePurse * 0.16
        );
    } else {
        pursePacingCap = Math.min(
            econ.hardCap,
            avgBudgetPerRemainingSlot * 1.15,
            spendablePurse * 0.1
        );
    }

    const urgentSquadFill = audit.total < SQUAD_TARGET.minTotal && remainingPlayersCount <= 45;
    let computedMax = Math.min(econ.fairValue * clampedMult, pursePacingCap, spendablePurse);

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

// ==================== REAL-OWNER AI AUTO-RETENTION ====================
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
    if (candidates.length < 3) {
        candidates = filterEligible(false);
    }

    // Score each candidate by true Mega Auction market value + leadership + Indian core value
    const scored = candidates
        .map((p) => ({
            player: p,
            marketVal: estimateMegaAuctionMarketPrice(team, p),
            rating: Number(p.rating ?? 78),
            isOs: Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india',
            bucket: getRoleBucket(p),
            isCap: isCaptainCandidate(p),
        }))
        .sort((a, b) => b.marketVal - a.marketVal || b.rating - a.rating);

    const entries: AiRetentionPick[] = [];
    let purse = 120;
    let osCount = 0;
    let captainCount = 0;
    const roleCount: Record<string, number> = { wk: 0, bat: 0, ar: 0, pace: 0, spin: 0 };

    // Real-owner slot-by-slot evaluation:
    // Slot 1-3: Lock franchise pillars + balanced Indian/match-winner core
    // Slot 4 (18 Cr): Only pay the heavy 4th slab for a genuine superstar, else save 18Cr + keep 3 RTMs
    // Slot 5-6: Only lock elite depth if purse stays healthy for a full 20-player squad
    const pickedIds = new Set<string>();

    for (let slot = 0; slot < slabs.length; slot++) {
        const cost = slabs[slot];
        const minPurseAfter = slot >= 4 ? 40 : slot === 3 ? 52 : 65;
        if (purse - cost < minPurseAfter) break;

        // Minimum market value required to justify paying this slab instead of buying back / using RTM
        const minMarketReq =
            slot === 0
                ? 12.0
                : slot === 1
                    ? 10.5
                    : slot === 2
                        ? cost * 0.85
                        : slot === 3
                            ? 15.2
                            : slot === 4
                                ? 12.2
                                : 8.5;

        let bestCand: (typeof scored)[number] | null = null;
        let bestEffectiveVal = -1;

        for (const c of scored) {
            const pidStr = String(c.player.id);
            if (pickedIds.has(pidStr)) continue;
            if (c.isOs && osCount >= 2) continue;

            // Keep core balanced: avoid retaining 3 of the same specialty unless extraordinary
            const curRoleCnt = roleCount[c.bucket] ?? 0;
            if (curRoleCnt >= 2 && c.rating < 92) continue;
            if (c.bucket === 'wk' && curRoleCnt >= 1 && c.rating < 90) continue;

            let effVal = c.marketVal;
            // Bonus for locking a franchise captain if none retained yet
            if (c.isCap && captainCount === 0) effVal += 1.4;
            // Bonus for role diversity (e.g., adding a bowler/AR after retaining batters)
            if (curRoleCnt === 0 && slot >= 1) effVal += 0.9;
            // Slight penalty for taking 2nd overseas too early in slots 1-2
            if (c.isOs && osCount >= 1 && slot < 2) effVal -= 1.0;

            if (effVal >= minMarketReq && effVal > bestEffectiveVal) {
                bestEffectiveVal = effVal;
                bestCand = c;
            }
        }

        if (!bestCand) {
            // Stop here like a real owner: keep remaining purse & convert remaining slots to RTM cards
            break;
        }

        const pidStr = String(bestCand.player.id);
        pickedIds.add(pidStr);
        entries.push({ pid: pidStr, player: bestCand.player, cost });
        purse = Number((purse - cost).toFixed(2));
        if (bestCand.isOs) osCount++;
        if (bestCand.isCap) captainCount++;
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

// ==================== SMART AI RTM STAGE 1 & STAGE 2 ====================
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

    const ev = evaluateFranchiseBid({
        team,
        player,
        purse,
        rosterPlayers,
        currentBid,
        currentBidder: null,
        remainingPlayersCount,
    });

    // Save the final RTM card for genuine starters, urgent missing roles, or clear bargains
    const urgentNeed =
        (bucket === 'wk' && audit.wk === 0) ||
        (bucket === 'ar' && audit.ar === 0) ||
        (isCaptainCandidate(player) && audit.captains === 0);

    if (rtmLeft === 1 && rating < 83 && !urgentNeed && currentBid > ev.maxValuation * 0.85) {
        return { useRtm: false, raiseTo: currentBid };
    }

    // Rebuilding teams with 3+ RTM cards use them more proactively on ex-core stars
    const loyaltyMult = rtmLeft >= 3 ? 1.16 : 1.1;
    const rtmCap = Number((ev.maxValuation * loyaltyMult).toFixed(2));
    if (ev.maxValuation <= 0 || currentBid > rtmCap) {
        return { useRtm: false, raiseTo: currentBid };
    }

    // Tactical counter-offer: push 1-2 increments if comfortably inside valuation
    const step1 = nextBidIncrement(currentBid);
    const hiked1 = Number((currentBid + step1).toFixed(2));
    const step2 = nextBidIncrement(hiked1);
    const hiked2 = Number((hiked1 + step2).toFixed(2));

    let raiseTo = Number(currentBid.toFixed(2));
    if (rating >= 88 && hiked2 <= rtmCap && purse >= hiked2) {
        raiseTo = hiked2;
    } else if (hiked1 <= rtmCap && purse >= hiked1) {
        raiseTo = hiked1;
    }

    return { useRtm: true, raiseTo };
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
    if (purse < counterPrice) return { accept: false };

    const ev = evaluateFranchiseBid({
        team,
        player,
        purse,
        rosterPlayers,
        currentBid: counterPrice,
        currentBidder: null,
        remainingPlayersCount,
    });
    return { accept: ev.maxValuation >= counterPrice };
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

    const duelists = candidates.slice(0, 2);
    const chosen = duelists.length === 2 && Math.random() < 0.4 ? duelists[1] : duelists[0];

    return { team: chosen.team, nextBid: chosen.nextBid, reason: chosen.reason };
}

// Instant fair-market resolution combining Human Shortlist Auto-Bids + AI Valuations + Smart AI RTM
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
        const dec = evaluateAiRtmStage1({
            team: prevTeam,
            player,
            purse,
            rtmLeft,
            rosterPlayers: roster,
            currentBid: price,
            remainingPlayersCount: remainingCount,
        });
        if (dec.useRtm) {
            return {
                winner: prevTeam,
                finalPrice: price,
                reason: `${prevTeam} exercised Smart RTM`,
                usedRtm: true,
            };
        }
        return { winner, finalPrice: price, reason, usedRtm: false };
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

// Simulate an entire skipped set dynamically using Human Shortlists + AI Valuations + Smart AI RTM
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