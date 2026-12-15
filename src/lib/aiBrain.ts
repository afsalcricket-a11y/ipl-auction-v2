import {
    nextBidIncrement,
    type Player,
    type RetentionRow,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
} from '../types/auction';

// Franchise strategic preferences (realistic IPL auction tendencies)
const FRANCHISE_PREFS: Record<
    TeamCode,
    { spinBias: number; paceBias: number; arBias: number; starAggression: number }
> = {
    CSK: { spinBias: 1.25, paceBias: 0.95, arBias: 1.2, starAggression: 1.05 },
    MI: { spinBias: 0.95, paceBias: 1.25, arBias: 1.15, starAggression: 1.2 },
    RCB: { spinBias: 0.95, paceBias: 1.15, arBias: 1.05, starAggression: 1.25 },
    KKR: { spinBias: 1.2, paceBias: 1.0, arBias: 1.25, starAggression: 1.1 },
    SRH: { spinBias: 0.95, paceBias: 1.2, arBias: 1.1, starAggression: 1.2 },
    RR: { spinBias: 1.15, paceBias: 1.1, arBias: 1.0, starAggression: 1.05 },
    DC: { spinBias: 1.1, paceBias: 1.1, arBias: 1.1, starAggression: 1.1 },
    PBKS: { spinBias: 0.95, paceBias: 1.15, arBias: 1.15, starAggression: 1.22 },
    GT: { spinBias: 1.15, paceBias: 1.15, arBias: 1.1, starAggression: 1.05 },
    LSG: { spinBias: 1.05, paceBias: 1.15, arBias: 1.15, starAggression: 1.1 },
};

// Ideal 23-player IPL squad blueprint
const TARGET_BLUEPRINT = {
    bat: 6, // Top & middle-order batters
    wk: 3,  // 2 main WKs + 1 backup
    ar: 5,  // Pace + spin all-rounders
    pace: 6, // New-ball & death pacers
    spin: 3, // Wrist + finger spinners
    minTotal: 19,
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
    topOrderCore: number;
    bowlingCore: number;
}

export function auditSquad(
    rosterPlayers: Player[]
): SquadAudit {
    let os = 0;
    let bat = 0;
    let wk = 0;
    let ar = 0;
    let pace = 0;
    let spin = 0;
    let ratingSum = 0;
    let topOrderCore = 0;
    let bowlingCore = 0;

    for (const p of rosterPlayers) {
        const isOs = Boolean(p.is_overseas) || p.country.toLowerCase() !== 'india';
        if (isOs) os++;
        const r = Number(p.rating ?? 78);
        ratingSum += r;

        const role = (p.role || '').toLowerCase();
        if (role.includes('wk')) {
            wk++;
            if (r >= 84) topOrderCore++;
        } else if (role.includes('all')) {
            ar++;
            if (r >= 84) {
                topOrderCore++;
                bowlingCore++;
            }
        } else if (role.includes('spin')) {
            spin++;
            if (r >= 84) bowlingCore++;
        } else if (role.includes('bowler') || role.includes('pace')) {
            pace++;
            if (r >= 84) bowlingCore++;
        } else {
            bat++;
            if (r >= 84) topOrderCore++;
        }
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
        topOrderCore,
        bowlingCore,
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

    const base = Number(player.base ?? player.base_price ?? 0.5);
    const nextBid = currentBidder
        ? Number((currentBid + nextBidIncrement(currentBid)).toFixed(2))
        : base;

    if (currentBidder === team) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Already leading' };
    }

    const audit = auditSquad(rosterPlayers);
    const isOs = Boolean(player.is_overseas) || player.country.toLowerCase() !== 'india';

    // 1. Hard IPL squad limits
    if (audit.total >= TARGET_BLUEPRINT.maxTotal) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Squad full (25)' };
    }
    if (isOs && audit.os >= TARGET_BLUEPRINT.maxOs) {
        return { shouldBid: false, maxValuation: 0, nextBid, reason: 'Overseas quota full (8)' };
    }

    // 2. Purse reserve discipline: keep at least 0.35 Cr per remaining slot to reach 19 players
    const slotsToMin = Math.max(0, TARGET_BLUEPRINT.minTotal - audit.total - 1);
    const reserveNeeded = slotsToMin * 0.35;
    const spendablePurse = Number((purse - reserveNeeded).toFixed(2));
    if (spendablePurse < nextBid) {
        return { shouldBid: false, maxValuation: spendablePurse, nextBid, reason: 'Preserving purse for squad depth' };
    }

    // 3. Self-analysis of role scarcity & combination gaps
    const role = (player.role || '').toLowerCase();
    const prefs = FRANCHISE_PREFS[team];
    let roleGapFactor = 1.0;
    let roleTag = 'BAT';

    if (role.includes('wk')) {
        roleTag = 'WK';
        if (audit.wk === 0) roleGapFactor = 1.55; // Urgent primary keeper
        else if (audit.wk === 1) roleGapFactor = 1.25; // Backup keeper
        else if (audit.wk >= TARGET_BLUEPRINT.wk) roleGapFactor = 0.42;
    } else if (role.includes('all')) {
        roleTag = 'AR';
        if (audit.ar < 2) roleGapFactor = 1.42 * prefs.arBias;
        else if (audit.ar < 4) roleGapFactor = 1.15 * prefs.arBias;
        else if (audit.ar >= TARGET_BLUEPRINT.ar) roleGapFactor = 0.48;
    } else if (role.includes('spin')) {
        roleTag = 'SPIN';
        if (audit.spin === 0) roleGapFactor = 1.48 * prefs.spinBias;
        else if (audit.spin < 2) roleGapFactor = 1.22 * prefs.spinBias;
        else if (audit.spin >= TARGET_BLUEPRINT.spin) roleGapFactor = 0.45;
    } else if (role.includes('bowler') || role.includes('pace')) {
        roleTag = 'PACE';
        if (audit.pace < 2) roleGapFactor = 1.5 * prefs.paceBias;
        else if (audit.pace < 4) roleGapFactor = 1.25 * prefs.paceBias;
        else if (audit.pace >= TARGET_BLUEPRINT.pace) roleGapFactor = 0.48;
    } else {
        roleTag = 'BAT';
        if (audit.bat < 3) roleGapFactor = 1.38;
        else if (audit.bat < 5) roleGapFactor = 1.12;
        else if (audit.bat >= TARGET_BLUEPRINT.bat) roleGapFactor = 0.46;
    }

    // 4. Overseas slot pacing (don't burn all 8 OS slots on average players early)
    const rating = Number(player.rating ?? 78);
    let osPacingFactor = 1.0;
    if (isOs) {
        if (audit.os >= 6 && rating < 86) osPacingFactor = 0.55;
        else if (audit.os >= 4 && rating < 82) osPacingFactor = 0.72;
    } else if (audit.indian < 11 && audit.total >= 12) {
        // Need Indian core to satisfy 7-Indian Playing XI rule
        osPacingFactor = 1.22;
    }

    // 5. Player intrinsic tier value + purse-to-pool inflation awareness
    const setOrd = Number(player.set_order ?? player.set_no ?? 6);
    let intrinsicCr = base * 2.4;
    if (rating >= 93 || setOrd === 1) intrinsicCr = 16.5 + (rating - 91) * 1.6;
    else if (rating >= 88 || setOrd <= 2) intrinsicCr = 11.0 + (rating - 87) * 1.25;
    else if (rating >= 83 || setOrd <= 4) intrinsicCr = 5.5 + (rating - 82) * 0.9;
    else if (rating >= 78 || setOrd <= 7) intrinsicCr = 2.2 + (rating - 77) * 0.45;
    else intrinsicCr = Math.max(base, 0.4 + (rating - 70) * 0.15);

    // Late-auction surplus purse boost if pool is shrinking and team still has big purse
    const latePoolBoost =
        remainingPlayersCount < 45 && purse > 35 && audit.total < 20 ? 1.28 : 1.0;

    // Slight natural randomness per bid cycle so bidding wars feel organic
    const organicNoise = 0.92 + Math.random() * 0.18;

    const rawValuation =
        intrinsicCr *
        roleGapFactor *
        osPacingFactor *
        prefs.starAggression *
        latePoolBoost *
        organicNoise;

    const maxValuation = Math.min(spendablePurse, Number(rawValuation.toFixed(2)));
    const shouldBid = maxValuation >= nextBid;

    return {
        shouldBid,
        maxValuation,
        nextBid,
        reason: `${team} needs ${roleTag} (gap x${roleGapFactor.toFixed(2)}, cap ₹${maxValuation}Cr)`,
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
}): { team: TeamCode; nextBid: number } | null {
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
        (rp) => rp.status === 'pending' || rp.status === 'upcoming'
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

    // Pick between top 2 most interested franchises for realistic 2-team bidding wars
    const pool = candidates.slice(0, 2);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return { team: chosen.team, nextBid: chosen.nextBid };
}