import {
    nextBidIncrement,
    type Player,
    type RetentionRow,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
} from '../types/auction';

const FRANCHISE_DNA: Record<
    TeamCode,
    { spinBias: number; paceBias: number; arBias: number; starAggression: number }
> = {
    CSK: { spinBias: 1.32, paceBias: 1.05, arBias: 1.28, starAggression: 1.18 },
    MI: { spinBias: 1.02, paceBias: 1.32, arBias: 1.24, starAggression: 1.32 },
    RCB: { spinBias: 1.05, paceBias: 1.24, arBias: 1.16, starAggression: 1.36 },
    KKR: { spinBias: 1.28, paceBias: 1.08, arBias: 1.34, starAggression: 1.28 },
    SRH: { spinBias: 1.02, paceBias: 1.3, arBias: 1.2, starAggression: 1.34 },
    RR: { spinBias: 1.24, paceBias: 1.18, arBias: 1.1, starAggression: 1.18 },
    DC: { spinBias: 1.18, paceBias: 1.18, arBias: 1.18, starAggression: 1.24 },
    PBKS: { spinBias: 1.05, paceBias: 1.25, arBias: 1.24, starAggression: 1.36 },
    GT: { spinBias: 1.24, paceBias: 1.24, arBias: 1.2, starAggression: 1.2 },
    LSG: { spinBias: 1.12, paceBias: 1.24, arBias: 1.24, starAggression: 1.28 },
};

const SQUAD_TARGET = {
    bat: 6,
    wk: 3,
    ar: 5,
    pace: 6,
    spin: 3,
    minTotal: 18,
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
    avgRating: number;
}

export function auditSquad(rosterPlayers: Player[]): SquadAudit {
    let os = 0;
    let bat = 0;
    let wk = 0;
    let ar = 0;
    let pace = 0;
    let spin = 0;
    let ratingSum = 0;

    for (const p of rosterPlayers) {
        const isOs = Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';
        if (isOs) os++;
        const parsedRating = Number(p.rating ?? 80);
        ratingSum += Number.isFinite(parsedRating) ? parsedRating : 80;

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
        avgRating: total > 0 ? ratingSum / total : 0,
    };
}

// Deterministic per-(team, player) affinity so AI bids continuously up to its real IPL valuation
function stableAffinity(team: TeamCode, playerId: number | string): number {
    const key = `${team}:${String(playerId)}`;
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
        hash ^= key.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    const norm = ((hash >>> 0) % 1000) / 1000;
    return 0.92 + norm * 0.28; // 0.92x .. 1.20x consistent across every bid round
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

    const rawBase = Number(String(player.base ?? player.base_price ?? '0.5').replace(/[^\d.]/g, ''));
    const base = Number.isFinite(rawBase) && rawBase > 0 ? rawBase : 0.5;
    const safeCurrentBid = Number.isFinite(Number(currentBid)) ? Number(currentBid) : base;
    const nextBid = currentBidder
        ? Number((safeCurrentBid + nextBidIncrement(safeCurrentBid)).toFixed(2))
        : base;

    if (currentBidder === team) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Leading' };
    }

    const audit = auditSquad(rosterPlayers);
    const isOs = Boolean(player.is_overseas) || (player.country || '').toLowerCase() !== 'india';

    if (audit.total >= SQUAD_TARGET.maxTotal) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Squad full (25)' };
    }
    if (isOs && audit.os >= SQUAD_TARGET.maxOs) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Overseas quota full (8)' };
    }

    // Reserve 0.30 Cr per remaining slot needed to reach the 18-player minimum
    const slotsToMin = Math.max(0, SQUAD_TARGET.minTotal - audit.total - 1);
    const spendablePurse = Number((Number(purse) - slotsToMin * 0.3).toFixed(2));
    if (spendablePurse < nextBid) {
        return { shouldBid: false, maxValuation: spendablePurse, nextBid, reason: 'Purse reserve' };
    }

    // Role combination & Playing XI gap analysis
    const role = (player.role || '').toLowerCase();
    const dna = FRANCHISE_DNA[team];
    let roleNeed = 1.0;
    let roleLabel = 'BAT';

    if (role.includes('wk')) {
        roleLabel = 'WK';
        if (audit.wk === 0) roleNeed = 1.65;
        else if (audit.wk === 1) roleNeed = 1.32;
        else if (audit.wk >= SQUAD_TARGET.wk) roleNeed = 0.48;
    } else if (role.includes('all')) {
        roleLabel = 'AR';
        if (audit.ar < 2) roleNeed = 1.55 * dna.arBias;
        else if (audit.ar < 4) roleNeed = 1.24 * dna.arBias;
        else if (audit.ar >= SQUAD_TARGET.ar) roleNeed = 0.52;
    } else if (role.includes('spin')) {
        roleLabel = 'SPIN';
        if (audit.spin === 0) roleNeed = 1.55 * dna.spinBias;
        else if (audit.spin < 2) roleNeed = 1.26 * dna.spinBias;
        else if (audit.spin >= SQUAD_TARGET.spin) roleNeed = 0.48;
    } else if (role.includes('bowler') || role.includes('pace')) {
        roleLabel = 'PACE';
        if (audit.pace < 2) roleNeed = 1.6 * dna.paceBias;
        else if (audit.pace < 4) roleNeed = 1.3 * dna.paceBias;
        else if (audit.pace >= SQUAD_TARGET.pace) roleNeed = 0.52;
    } else {
        roleLabel = 'BAT';
        if (audit.bat < 3) roleNeed = 1.5;
        else if (audit.bat < 5) roleNeed = 1.22;
        else if (audit.bat >= SQUAD_TARGET.bat) roleNeed = 0.48;
    }

    // Overseas vs Indian core balance
    const rawRating = Number(player.rating ?? 82);
    const rating = Number.isFinite(rawRating) ? rawRating : 82;
    let balanceMult = 1.0;
    if (isOs) {
        if (audit.os >= 6 && rating < 86) balanceMult = 0.58;
        else if (audit.os >= 4 && rating < 81) balanceMult = 0.78;
    } else if (audit.indian < 11 && audit.total >= 10) {
        balanceMult = 1.3;
    }

    // Current IPL Mega-Auction Market Ceilings (₹21.5–27.5 Cr marquee, ₹14.5–20 Cr starters)
    const setOrd = Number(player.set_order ?? player.set_no ?? 5);
    let iplMarketValue = base * 3.8;
    if (rating >= 92 || setOrd === 1) {
        iplMarketValue = 21.5 + Math.max(0, rating - 90) * 1.6;
    } else if (rating >= 87 || setOrd <= 2) {
        iplMarketValue = 14.5 + Math.max(0, rating - 86) * 1.4;
    } else if (rating >= 82 || setOrd <= 4) {
        iplMarketValue = 8.5 + Math.max(0, rating - 81) * 1.1;
    } else if (rating >= 77 || setOrd <= 8) {
        iplMarketValue = 3.5 + Math.max(0, rating - 76) * 0.75;
    } else {
        iplMarketValue = Math.max(base * 2.2, 1.0 + Math.max(0, rating - 68) * 0.25);
    }

    const prevTeam = (player.prev_team || player.team26 || '').toUpperCase();
    const loyaltyBoost = prevTeam === team ? 1.15 : 1.0;

    const latePoolBoost =
        remainingPlayersCount < 60 && purse > 30 && audit.total < 20 ? 1.35 : 1.0;

    const affinity = stableAffinity(team, player.id);

    const rawMax =
        iplMarketValue *
        roleNeed *
        balanceMult *
        dna.starAggression *
        loyaltyBoost *
        latePoolBoost *
        affinity;

    const maxValuation = Math.min(spendablePurse, Number(rawMax.toFixed(2)));
    return {
        shouldBid: maxValuation >= nextBid,
        maxValuation,
        nextBid,
        reason: `${team} targets ${roleLabel} (IPL val ₹${maxValuation.toFixed(2)}Cr)`,
    };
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
            rp.status !== 'retained' &&
            (rp.status === 'pending' || rp.status === 'upcoming')
    ).length;

    const candidates = aiTeams
        .filter((t) => t !== currentBidder)
        .map((team) => {
            const rt = roomTeams.find((x) => x.team === team);
            const purse = Number(rt?.purse ?? 120);

            const ids = new Set<string>();
            for (const rp of roomPlayers) {
                if (rp.team === team && (rp.status === 'sold' || rp.status === 'retained')) {
                    ids.add(String(rp.pid ?? rp.player_id ?? ''));
                }
            }
            for (const ret of retention) {
                if (ret.team === team) ids.add(String(ret.pid));
            }
            const rosterPlayers = Array.from(ids)
                .map((id) => playersMap[id])
                .filter((p): p is Player => Boolean(p));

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

    // Top 2 highest-valuing teams bid continuously back-and-forth up to their IPL ceiling
    const duelists = candidates.slice(0, 2);
    const chosen =
        duelists.length === 2 && Math.random() < 0.45 ? duelists[1] : duelists[0];

    return { team: chosen.team, nextBid: chosen.nextBid, reason: chosen.reason };
}