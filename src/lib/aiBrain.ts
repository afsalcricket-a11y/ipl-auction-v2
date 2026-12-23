import {
    nextBidIncrement,
    type Player,
    type RetentionRow,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
} from '../types/auction';

const OFFICIAL_BASE_SLABS = [0.3, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

// Known IPL franchise captains / marquee leaders used for AI leadership analysis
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

export interface AiSetSale {
    pid: string;
    player: Player;
    team: TeamCode;
    price: number;
    reason: string;
}

function normName(name?: string | null): string {
    return String(name ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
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

// Single source of truth for player base prices across the entire app (fixes ₹30L marquee bugs)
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

        const role = (p.role || '').toLowerCase();
        if (role.includes('wk')) wk++;
        else if (role.includes('all')) ar++;
        else if (role.includes('spin')) spin++;
        else if (role.includes('bowler') || role.includes('pace')) pace++;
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

    const prevTeam = (player.prev_team || player.team26 || player.cur_team || '').toUpperCase();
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

// Instant fair-market AI resolution when the host/user skips a single player in AI mode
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
}): { winner: TeamCode | null; finalPrice: number; reason: string } {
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

    const base = resolveBasePriceCr(player);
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

    const valuations = aiTeams
        .map((team) => {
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
            return { team, maxVal: ev.maxValuation, reason: ev.reason };
        })
        .filter((x) => x.maxVal >= base)
        .sort((a, b) => b.maxVal - a.maxVal);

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

    if (!currentBidder) {
        if (valuations.length === 0) {
            return { winner: null, finalPrice: 0, reason: 'No AI franchise interested' };
        }
        if (valuations.length === 1) {
            return {
                winner: valuations[0].team,
                finalPrice: base,
                reason: `${valuations[0].team} picked at base price`,
            };
        }
        const top1 = valuations[0];
        const top2 = valuations[1];
        const battlePrice = resolveBattlePrice(base, top2.maxVal, top1.maxVal);
        return {
            winner: top1.team,
            finalPrice: battlePrice,
            reason: `${top1.team} won AI bidding war over ${top2.team}`,
        };
    }

    const nextOverLeader = Number((startPrice + nextBidIncrement(startPrice)).toFixed(2));
    const challengers = valuations.filter(
        (v) => v.team !== currentBidder && v.maxVal >= nextOverLeader
    );

    if (challengers.length === 0) {
        return {
            winner: currentBidder,
            finalPrice: startPrice,
            reason: `${currentBidder} won unchallenged`,
        };
    }

    const leaderAi = valuations.find((v) => v.team === currentBidder);
    const contenders = leaderAi ? [leaderAi, ...challengers] : challengers;
    contenders.sort((a, b) => b.maxVal - a.maxVal);

    const top1 = contenders[0];
    const top2 = contenders[1];

    if (!top2) {
        return {
            winner: top1.team,
            finalPrice: top1.team === currentBidder ? startPrice : nextOverLeader,
            reason: `${top1.team} won at market bid`,
        };
    }

    const battleFloor = top1.team === currentBidder ? startPrice : nextOverLeader;
    const battlePrice = resolveBattlePrice(battleFloor, top2.maxVal, top1.maxVal);
    return {
        winner: top1.team,
        finalPrice: battlePrice,
        reason: `${top1.team} won AI bidding war over ${top2.team}`,
    };
}

// Simulate AI teams drafting an entire skipped set dynamically by need, role gaps & ₹120 Cr budget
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
}): {
    sales: AiSetSale[];
    unsoldPids: string[];
    updatedPurses: Partial<Record<TeamCode, number>>;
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
    } = params;

    const workingPlayers: RoomPlayer[] = [...roomPlayers];
    const workingTeams: RoomTeam[] = roomTeams.map((rt) => ({ ...rt }));
    const workingMap: Record<string, Player> = { ...playersMap };
    for (const p of setPlayers) {
        workingMap[String(p.id)] = p;
    }

    const ordered = [...setPlayers].sort((a, b) => {
        if (currentLotPid && String(a.id) === String(currentLotPid)) return -1;
        if (currentLotPid && String(b.id) === String(currentLotPid)) return 1;
        return Number(b.rating ?? 78) - Number(a.rating ?? 78);
    });

    const sales: AiSetSale[] = [];
    const unsoldPids: string[] = [];
    const touchedTeams = new Set<TeamCode>();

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
        });

        if (res.winner && res.finalPrice > 0) {
            sales.push({
                pid: pidStr,
                player: pl,
                team: res.winner,
                price: res.finalPrice,
                reason: res.reason,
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
            } as RoomPlayer);

            const wt = workingTeams.find((t) => t.team === res.winner);
            if (wt) {
                wt.purse = Math.max(0, Number((Number(wt.purse) - res.finalPrice).toFixed(2)));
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

    return { sales, unsoldPids, updatedPurses };
}