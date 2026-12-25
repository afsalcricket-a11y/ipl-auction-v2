import { auditSquad } from './aiBrain';
import {
    computeHomeGroundFit,
    HOME_GROUNDS,
    type HomeGroundFit,
    type ScoutPredictionScore,
} from './squadAdvisor';
import {
    formatCr,
    TEAM_COLORS,
    TEAM_NAMES,
    type Player,
    type TeamCode,
} from '../types/auction';
import type { FranchiseOverviewData } from '../components/FranchiseViews';

export interface SquadEntry {
    pid: number | string;
    price: number;
    isRetained?: boolean;
    player?: Player;
}

export interface PitchXIResult {
    xi: SquadEntry[];
    impactSubs: SquadEntry[];
    captainPid: string | null;
    viceCaptainPid: string | null;
    osCount: number;
    ovr: number;
    batRating: number;
    bowlRating: number;
    homeBonus: number;
    homeFit: HomeGroundFit | null;
    grade: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
}

export interface AuctionAward {
    id: string;
    title: string;
    winner: string;
    team: TeamCode;
    stat: string;
    subtitle: string;
}

export interface LeagueStanding {
    team: TeamCode;
    played: number;
    won: number;
    lost: number;
    points: number;
    nrr: number;
    power: number;
    homeBonus: number;
    grade: PitchXIResult['grade'];
}

export interface PlayoffMatch {
    stage: 'QUALIFIER 1' | 'ELIMINATOR' | 'QUALIFIER 2' | 'GRAND FINAL';
    teamA: TeamCode;
    teamB: TeamCode;
    scoreA: string;
    scoreB: string;
    winner: TeamCode;
    loser: TeamCode;
    margin: string;
    potm: string;
}

export interface CapLeader {
    playerName: string;
    team: TeamCode;
    primaryStat: number;
    secondaryLabel: string;
}

export interface SeasonSimOutput {
    standings: LeagueStanding[];
    matches: PlayoffMatch[];
    champion: TeamCode;
    runnerUp: TeamCode;
    orangeCap: CapLeader[];
    purpleCap: CapLeader[];
}

// ==================== BALL-BY-BALL MATCH THRILLER TYPES ====================
export interface ThrillerBeat {
    id: string;
    phase: string;
    scoreLine: string;
    overs: string;
    headline: string;
    commentary: string;
    highlight?: 'six' | 'four' | 'wicket' | 'impact' | 'climax';
}

export interface ThrillerMatchScript {
    teamA: TeamCode;
    teamB: TeamCode;
    venueName: string;
    pitchTag: string;
    firstInningsTotal: string;
    firstInningsStar: string;
    target: number;
    impactSubA: string;
    impactSubB: string;
    beats: ThrillerBeat[];
    winner: TeamCode;
    margin: string;
    potm: string;
    potmStat: string;
}

// ==================== 2027 -> 2028 MINI-AUCTION CARRYOVER ====================
export interface CarryoverPlayerItem {
    pid: string;
    price: number;
}

export interface CarryoverSeasonPayload {
    version: 1;
    fromYear: number;
    toYear: number;
    roomName: string;
    createdAt: string;
    squads: Partial<Record<TeamCode, CarryoverPlayerItem[]>>;
}

const CARRYOVER_STORAGE_KEY = 'ipl_2028_carryover_v1';

export function isPlayerOverseas(p?: Player | null): boolean {
    if (!p) return false;
    return Boolean(p.is_overseas) || (p.country || '').toLowerCase() !== 'india';
}

export function classifyPitchRole(roleRaw?: string): 'WK' | 'BAT' | 'AR' | 'BOWL' {
    const r = (roleRaw || '').toUpperCase();
    if (r.includes('WK')) return 'WK';
    if (r === 'AR' || r.includes('ALL')) return 'AR';
    if (r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN')) return 'BOWL';
    return 'BAT';
}

export function gradeFromScore(score: number): PitchXIResult['grade'] {
    if (score >= 88) return 'S';
    if (score >= 83) return 'A+';
    if (score >= 78) return 'A';
    if (score >= 72) return 'B+';
    if (score >= 65) return 'B';
    return 'C';
}

export function buildBestPlayingXI(
    squad: SquadEntry[],
    customXiPids?: string[],
    team?: TeamCode
): PitchXIResult {
    const valid = squad.filter((s) => Boolean(s.player));
    let xi: SquadEntry[] = [];

    if (customXiPids && customXiPids.length > 0) {
        const byPid = new Map(valid.map((s) => [String(s.pid), s]));
        for (const pid of customXiPids) {
            const item = byPid.get(String(pid));
            if (item && xi.length < 11) xi.push(item);
        }
    } else {
        const ranked = [...valid].sort(
            (a, b) =>
                Number(b.player?.rating ?? 78) - Number(a.player?.rating ?? 78) ||
                b.price - a.price
        );

        const pickedIds = new Set<string>();
        let osCount = 0;

        const tryPick = (entry: SquadEntry): boolean => {
            const k = String(entry.pid);
            if (pickedIds.has(k) || xi.length >= 11) return false;
            const os = isPlayerOverseas(entry.player);
            if (os && osCount >= 4) return false;
            pickedIds.add(k);
            if (os) osCount++;
            xi.push(entry);
            return true;
        };

        for (const s of ranked) {
            if (classifyPitchRole(s.player?.role) === 'WK' && tryPick(s)) break;
        }
        let batPicked = 0;
        for (const s of ranked) {
            if (batPicked >= 3) break;
            if (classifyPitchRole(s.player?.role) === 'BAT' && tryPick(s)) batPicked++;
        }
        let arPicked = 0;
        for (const s of ranked) {
            if (arPicked >= 2) break;
            if (classifyPitchRole(s.player?.role) === 'AR' && tryPick(s)) arPicked++;
        }
        let bowlPicked = 0;
        for (const s of ranked) {
            if (bowlPicked >= 4) break;
            if (classifyPitchRole(s.player?.role) === 'BOWL' && tryPick(s)) bowlPicked++;
        }
        for (const s of ranked) {
            if (xi.length >= 11) break;
            tryPick(s);
        }
    }

    const roleOrder: Record<'WK' | 'BAT' | 'AR' | 'BOWL', number> = {
        BAT: 1,
        WK: 2,
        AR: 3,
        BOWL: 4,
    };
    xi = [...xi].sort(
        (a, b) =>
            roleOrder[classifyPitchRole(a.player?.role)] -
            roleOrder[classifyPitchRole(b.player?.role)] ||
            Number(b.player?.rating ?? 78) - Number(a.player?.rating ?? 78)
    );

    const xiSet = new Set(xi.map((s) => String(s.pid)));
    const impactSubs = valid
        .filter((s) => !xiSet.has(String(s.pid)))
        .sort((a, b) => Number(b.player?.rating ?? 75) - Number(a.player?.rating ?? 75))
        .slice(0, 4);

    const xiPlayers = xi.map((s) => s.player!).filter(Boolean);
    const osCount = xiPlayers.filter((p) => isPlayerOverseas(p)).length;

    const avgOvr =
        xiPlayers.length > 0
            ? xiPlayers.reduce((sum, p) => sum + Number(p.rating ?? 78), 0) / xiPlayers.length
            : 0;

    const batters = xiPlayers.filter((p) => {
        const r = classifyPitchRole(p.role);
        return r === 'BAT' || r === 'WK' || r === 'AR';
    });
    const bowlers = xiPlayers.filter((p) => {
        const r = classifyPitchRole(p.role);
        return r === 'BOWL' || r === 'AR';
    });

    const batRating =
        batters.length > 0
            ? Math.round(
                batters.reduce((s, p) => s + Number(p.rating ?? 78), 0) / batters.length
            )
            : 0;
    const bowlRating =
        bowlers.length > 0
            ? Math.round(
                bowlers.reduce((s, p) => s + Number(p.rating ?? 78), 0) / bowlers.length
            )
            : 0;

    const homeFit = team && xiPlayers.length > 0 ? computeHomeGroundFit(team, xiPlayers) : null;
    const homeBonus = homeFit ? homeFit.bonusOvr : 0;

    const audit = auditSquad(xiPlayers);
    const balanceBonus =
        (audit.wk >= 1 ? 2 : -4) +
        (audit.pace + audit.spin + audit.ar >= 5 ? 2 : -4) +
        (xi.length === 11 ? 2 : -6) +
        Math.round(homeBonus * 0.6);

    const ovr = xi.length === 0 ? 0 : Math.max(45, Math.min(99, Math.round(avgOvr + balanceBonus)));

    const leaders = [...xi].sort(
        (a, b) => Number(b.player?.rating ?? 78) - Number(a.player?.rating ?? 78)
    );

    return {
        xi,
        impactSubs,
        captainPid: leaders[0] ? String(leaders[0].pid) : null,
        viceCaptainPid: leaders[1] ? String(leaders[1].pid) : null,
        osCount,
        ovr,
        batRating,
        bowlRating,
        homeBonus,
        homeFit,
        grade: gradeFromScore(ovr),
    };
}

export function computeAuctionAwards(
    franchises: FranchiseOverviewData[],
    scoutInfo?: { team: TeamCode | null; score: ScoutPredictionScore }
): AuctionAward[] {
    const awards: AuctionAward[] = [];
    const allSignings: { team: TeamCode; entry: SquadEntry }[] = [];

    for (const f of franchises) {
        for (const s of f.squad) {
            if (s.player) allSignings.push({ team: f.team, entry: s });
        }
    }

    if (allSignings.length === 0) return awards;

    const mostExpensive = [...allSignings].sort((a, b) => b.entry.price - a.entry.price)[0];
    if (mostExpensive?.entry.player) {
        awards.push({
            id: 'mvp',
            title: 'MOST EXPENSIVE BUY',
            winner: mostExpensive.entry.player.name,
            team: mostExpensive.team,
            stat: formatCr(mostExpensive.entry.price),
            subtitle: `${mostExpensive.entry.player.role} · OVR ${mostExpensive.entry.player.rating ?? 85}`,
        });
    }

    const steals = allSignings
        .filter((x) => !x.entry.isRetained && x.entry.price > 0)
        .sort((a, b) => {
            const valA = Number(a.entry.player?.rating ?? 78) / Math.max(0.5, a.entry.price);
            const valB = Number(b.entry.player?.rating ?? 78) / Math.max(0.5, b.entry.price);
            return valB - valA;
        });
    const topSteal = steals[0];
    if (topSteal?.entry.player) {
        awards.push({
            id: 'steal',
            title: 'STEAL OF THE AUCTION',
            winner: topSteal.entry.player.name,
            team: topSteal.team,
            stat: `${formatCr(topSteal.entry.price)} (OVR ${topSteal.entry.player.rating ?? 82})`,
            subtitle: `Incredible value signing for ${topSteal.team}`,
        });
    }

    const teamEvals = franchises.map((f) => ({
        franchise: f,
        xi: buildBestPlayingXI(f.squad, undefined, f.team),
    }));

    const bestBat = [...teamEvals].sort((a, b) => b.xi.batRating - a.xi.batRating)[0];
    if (bestBat && bestBat.xi.batRating > 0) {
        awards.push({
            id: 'bat',
            title: 'POWERHOUSE BATTING XI',
            winner: TEAM_NAMES[bestBat.franchise.team],
            team: bestBat.franchise.team,
            stat: `BAT ${bestBat.xi.batRating} OVR`,
            subtitle: `Led by ${bestBat.xi.xi[0]?.player?.name || bestBat.franchise.team}`,
        });
    }

    const bestBowl = [...teamEvals].sort((a, b) => b.xi.bowlRating - a.xi.bowlRating)[0];
    if (bestBowl && bestBowl.xi.bowlRating > 0) {
        awards.push({
            id: 'bowl',
            title: 'LETHAL BOWLING ATTACK',
            winner: TEAM_NAMES[bestBowl.franchise.team],
            team: bestBowl.franchise.team,
            stat: `BOWL ${bestBowl.xi.bowlRating} OVR`,
            subtitle: 'Strongest pace & spin combination',
        });
    }

    const bestHome = [...teamEvals]
        .filter((x) => Boolean(x.xi.homeFit))
        .sort((a, b) => (b.xi.homeFit?.fitPct ?? 0) - (a.xi.homeFit?.fitPct ?? 0))[0];
    if (bestHome?.xi.homeFit) {
        awards.push({
            id: 'fortress',
            title: 'HOME FORTRESS BUILDER',
            winner: TEAM_NAMES[bestHome.franchise.team],
            team: bestHome.franchise.team,
            stat: `${bestHome.xi.homeFit.fitPct}% FIT (+${bestHome.xi.homeBonus} OVR)`,
            subtitle: `${bestHome.xi.homeFit.stadium} · ${bestHome.xi.homeFit.pitchTag}`,
        });
    }

    if (scoutInfo && scoutInfo.score.total > 0) {
        const acc = Math.round((scoutInfo.score.hits / scoutInfo.score.total) * 100);
        awards.push({
            id: 'scout',
            title: 'BEST AUCTION SCOUT',
            winner: scoutInfo.team ? `${scoutInfo.team} Manager` : 'Room Scout',
            team: scoutInfo.team || franchises[0].team,
            stat: `${scoutInfo.score.points} PTS · ${acc}% ACCURACY`,
            subtitle: `${scoutInfo.score.hits}/${scoutInfo.score.total} price bands nailed (Best streak: ${scoutInfo.score.bestStreak})`,
        });
    } else {
        const smartest = [...teamEvals]
            .filter((x) => x.franchise.squad.length >= 5)
            .sort(
                (a, b) =>
                    b.xi.ovr + b.franchise.purse * 0.18 - (a.xi.ovr + a.franchise.purse * 0.18)
            )[0];
        if (smartest) {
            awards.push({
                id: 'gm',
                title: 'SMARTEST FRANCHISE GM',
                winner: TEAM_NAMES[smartest.franchise.team],
                team: smartest.franchise.team,
                stat: `GRADE ${smartest.xi.grade} · ${formatCr(smartest.franchise.purse)} LEFT`,
                subtitle: `${smartest.franchise.squad.length} players signed on disciplined budget`,
            });
        }
    }

    return awards;
}

function simulateMatch(
    stage: PlayoffMatch['stage'],
    teamA: TeamCode,
    teamB: TeamCode,
    powerMap: Record<TeamCode, number>,
    starMap: Record<TeamCode, string>
): PlayoffMatch {
    const pA = powerMap[teamA] ?? 78;
    const pB = powerMap[teamB] ?? 78;

    const scoreFirst = Math.round(155 + (pA - 72) * 1.45 + (Math.random() * 44 - 16));
    const wicketsA = Math.min(10, Math.max(2, Math.round(5 + Math.random() * 4 - (pA - 80) * 0.1)));

    const chaseTarget = scoreFirst + 1;
    const chaseEdge = (pB - pA) * 0.018;
    const teamBWins = Math.random() < Math.max(0.22, Math.min(0.78, 0.48 + chaseEdge));

    let scoreB = 0;
    let wicketsB = 0;
    let margin = '';

    if (teamBWins) {
        scoreB = chaseTarget + Math.floor(Math.random() * 5);
        wicketsB = Math.min(8, Math.max(2, Math.floor(3 + Math.random() * 5)));
        const ballsLeft = 2 + Math.floor(Math.random() * 14);
        margin = `${teamB} won by ${10 - wicketsB} wickets (${ballsLeft} balls left)`;
    } else {
        const diff = 3 + Math.floor(Math.random() * 28);
        scoreB = Math.max(118, scoreFirst - diff);
        wicketsB = Math.min(10, Math.max(6, Math.floor(6 + Math.random() * 5)));
        margin = `${teamA} won by ${scoreFirst - scoreB} runs`;
    }

    const winner = teamBWins ? teamB : teamA;
    const loser = teamBWins ? teamA : teamB;

    return {
        stage,
        teamA,
        teamB,
        scoreA: `${scoreFirst}/${wicketsA} (20.0)`,
        scoreB: `${scoreB}/${wicketsB} (${teamBWins ? '19.1' : '20.0'})`,
        winner,
        loser,
        margin,
        potm: starMap[winner] || `${winner} Captain`,
    };
}

export function simulateIplSeason(franchises: FranchiseOverviewData[]): SeasonSimOutput {
    const powerMap = {} as Record<TeamCode, number>;
    const starMap = {} as Record<TeamCode, string>;
    const homeBonusMap = {} as Record<TeamCode, number>;
    const gradeMap = {} as Record<TeamCode, PitchXIResult['grade']>;
    const xiByTeam = {} as Record<TeamCode, PitchXIResult>;

    for (const f of franchises) {
        const xi = buildBestPlayingXI(f.squad, undefined, f.team);
        xiByTeam[f.team] = xi;
        powerMap[f.team] = xi.ovr || 72;
        homeBonusMap[f.team] = xi.homeBonus;
        gradeMap[f.team] = xi.grade;
        starMap[f.team] = xi.xi[0]?.player?.name || `${f.team} Star`;
    }

    const gamesPerTeam = franchises.length >= 6 ? 14 : 6;
    const standings: LeagueStanding[] = franchises.map((f) => {
        const pwr = powerMap[f.team];
        const homeLift = (homeBonusMap[f.team] || 0) * 0.012;
        const expectedWinRate = Math.max(0.24, Math.min(0.82, 0.49 + (pwr - 80) * 0.022 + homeLift));
        let won = 0;
        for (let g = 0; g < gamesPerTeam; g++) {
            if (Math.random() < expectedWinRate) won++;
        }
        const lost = gamesPerTeam - won;
        const nrr = Number(
            ((won - lost) * 0.14 + (Math.random() * 0.45 - 0.22)).toFixed(3)
        );
        return {
            team: f.team,
            played: gamesPerTeam,
            won,
            lost,
            points: won * 2,
            nrr,
            power: pwr,
            homeBonus: homeBonusMap[f.team] || 0,
            grade: gradeMap[f.team],
        };
    });

    standings.sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.power - a.power);

    // Orange Cap & Purple Cap Leaderboards from drafted XIs
    const orangeCandidates: CapLeader[] = [];
    const purpleCandidates: CapLeader[] = [];

    for (const f of franchises) {
        const xi = xiByTeam[f.team];
        for (const entry of xi.xi) {
            const p = entry.player;
            if (!p) continue;
            const role = classifyPitchRole(p.role);
            const ovr = Number(p.rating ?? 80);

            if (role === 'BAT' || role === 'WK' || role === 'AR') {
                const runs = Math.round(
                    290 + (ovr - 75) * 21 + (role === 'AR' ? -45 : 35) + (Math.random() * 165 - 55)
                );
                const sr = Math.round(134 + (ovr - 78) * 1.4 + Math.random() * 24);
                orangeCandidates.push({
                    playerName: p.name,
                    team: f.team,
                    primaryStat: Math.max(180, runs),
                    secondaryLabel: `SR ${sr}`,
                });
            }

            if (role === 'BOWL' || role === 'AR') {
                const wkts = Math.round(
                    10 + (ovr - 76) * 0.85 + (role === 'AR' ? -3 : 2) + (Math.random() * 9 - 2)
                );
                const econ = (7.1 + (92 - Math.min(95, ovr)) * 0.08 + Math.random() * 1.1).toFixed(2);
                purpleCandidates.push({
                    playerName: p.name,
                    team: f.team,
                    primaryStat: Math.max(6, wkts),
                    secondaryLabel: `ECON ${econ}`,
                });
            }
        }
    }

    const orangeCap = orangeCandidates
        .sort((a, b) => b.primaryStat - a.primaryStat)
        .slice(0, 5);
    const purpleCap = purpleCandidates
        .sort((a, b) => b.primaryStat - a.primaryStat)
        .slice(0, 5);

    const matches: PlayoffMatch[] = [];

    if (standings.length >= 4) {
        const q1 = simulateMatch('QUALIFIER 1', standings[0].team, standings[1].team, powerMap, starMap);
        const elim = simulateMatch('ELIMINATOR', standings[2].team, standings[3].team, powerMap, starMap);
        const q2 = simulateMatch('QUALIFIER 2', q1.loser, elim.winner, powerMap, starMap);
        const finalMatch = simulateMatch('GRAND FINAL', q1.winner, q2.winner, powerMap, starMap);
        matches.push(q1, elim, q2, finalMatch);

        return {
            standings,
            matches,
            champion: finalMatch.winner,
            runnerUp: finalMatch.loser,
            orangeCap,
            purpleCap,
        };
    }

    const tA = standings[0]?.team || 'CSK';
    const tB = standings[1]?.team || 'MI';
    const finalMatch = simulateMatch('GRAND FINAL', tA, tB, powerMap, starMap);
    matches.push(finalMatch);

    return {
        standings,
        matches,
        champion: finalMatch.winner,
        runnerUp: finalMatch.loser,
        orangeCap,
        purpleCap,
    };
}

// ==================== 20-SECOND BALL-BY-BALL MATCH THRILLER ENGINE ====================
export function buildThrillerMatchScript(
    franchiseA: FranchiseOverviewData,
    franchiseB: FranchiseOverviewData,
    venueTeam?: TeamCode
): ThrillerMatchScript {
    const teamA = franchiseA.team;
    const teamB = franchiseB.team;
    const xiA = buildBestPlayingXI(franchiseA.squad, undefined, teamA);
    const xiB = buildBestPlayingXI(franchiseB.squad, undefined, teamB);
    const venue = HOME_GROUNDS[venueTeam || teamA];

    const batStarA =
        xiA.xi.find((e) => classifyPitchRole(e.player?.role) !== 'BOWL')?.player?.name ||
        `${teamA} Opener`;
    const bowlStarA =
        xiA.xi.find((e) => classifyPitchRole(e.player?.role) === 'BOWL')?.player?.name ||
        `${teamA} Pacer`;
    const batStarB =
        xiB.xi.find((e) => classifyPitchRole(e.player?.role) !== 'BOWL')?.player?.name ||
        `${teamB} Opener`;
    const finisherB =
        [...xiB.xi]
            .reverse()
            .find((e) => classifyPitchRole(e.player?.role) !== 'BOWL')?.player?.name ||
        `${teamB} Finisher`;
    const impactSubA = xiA.impactSubs[0]?.player?.name || `${teamA} Impact Sub`;
    const impactSubB = xiB.impactSubs[0]?.player?.name || `${teamB} Impact Sub`;

    const homeBoostA = venueTeam === teamA ? xiA.homeBonus * 0.7 : 0;
    const homeBoostB = venueTeam === teamB ? xiB.homeBonus * 0.7 : 0;
    const pwrA = (xiA.ovr || 78) + homeBoostA;
    const pwrB = (xiB.ovr || 78) + homeBoostB;

    const firstTotal = Math.round(168 + (pwrA - 78) * 1.6 + (Math.random() * 28 - 10));
    const firstWkts = Math.min(9, Math.max(3, Math.round(5 + Math.random() * 3)));
    const target = firstTotal + 1;
    const starARuns = Math.round(firstTotal * (0.34 + Math.random() * 0.14));

    // Decide drama climax weighted by team strength
    const bWinProb = Math.max(0.28, Math.min(0.72, 0.5 + (pwrB - pwrA) * 0.02));
    const bWins = Math.random() < bWinProb;

    // Build realistic chase checkpoints leading to a thrilling 12–21 run final over
    const neededFinalOver = 12 + Math.floor(Math.random() * 9);
    const scoreAt19 = Math.max(120, target - neededFinalOver);
    const ppScore = Math.round(scoreAt19 * (0.3 + Math.random() * 0.06));
    const ppWkts = 1 + Math.floor(Math.random() * 2);
    const midScore = Math.round(scoreAt19 * (0.72 + Math.random() * 0.05));
    const midWkts = Math.min(5, ppWkts + 1 + Math.floor(Math.random() * 2));
    const wktsAt19 = Math.min(7, midWkts + 1 + Math.floor(Math.random() * 2));

    const beats: ThrillerBeat[] = [
        {
            id: 'inn1',
            phase: 'INNINGS BREAK',
            scoreLine: `${teamA} ${firstTotal}/${firstWkts}`,
            overs: '20.0 ov',
            headline: `${batStarA} blasts ${starARuns}* as ${teamA} post ${firstTotal}/${firstWkts}`,
            commentary: `At ${venue.stadium} (${venue.pitchTag}), ${teamA} bring in ${impactSubA} as Impact Sub. ${teamB} need ${target} to win.`,
        },
        {
            id: 'pp',
            phase: 'POWERPLAY (1–6)',
            scoreLine: `${teamB} ${ppScore}/${ppWkts}`,
            overs: '6.0 ov',
            headline: `${batStarB} sets the tone early in the Powerplay`,
            commentary: `${teamB} race to ${ppScore}/${ppWkts} inside 6 overs. ${target - ppScore} needed from 84 balls.`,
            highlight: 'four',
        },
        {
            id: 'mid',
            phase: 'MIDDLE OVERS (7–15)',
            scoreLine: `${teamB} ${midScore}/${midWkts}`,
            overs: '15.0 ov',
            headline: `${teamA} tighten the screws through the middle phase`,
            commentary: `${teamB} reach ${midScore}/${midWkts}. Required rate climbs to ${(((target - midScore) / 5)).toFixed(2)} RPO.`,
            highlight: 'wicket',
        },
        {
            id: 'impact',
            phase: 'IMPACT SUB DEPLOYED',
            scoreLine: `${teamB} ${scoreAt19}/${wktsAt19}`,
            overs: '19.0 ov',
            headline: `IMPACT SUB: ${impactSubB} & ${finisherB} take it to the final over!`,
            commentary: `Drama at ${venue.stadium}! ${teamB} need ${neededFinalOver} runs off the last 6 balls — ${bowlStarA} takes the ball.`,
            highlight: 'impact',
        },
    ];

    // Generate 6 ball-by-ball deliveries for Over 20
    let curRuns = scoreAt19;
    let curWkts = wktsAt19;
    const totalWanted = bWins
        ? neededFinalOver + Math.floor(Math.random() * 3)
        : Math.max(4, neededFinalOver - (1 + Math.floor(Math.random() * 4)));

    const balls: Array<{ runs: number; wicket: boolean }> = [];
    let rem = totalWanted;
    for (let b = 0; b < 6; b++) {
        const ballsLeftAfter = 5 - b;
        if (b === 5) {
            const finalR = Math.max(0, Math.min(6, rem));
            const isWkt = !bWins && finalR === 0 && curWkts < 9;
            balls.push({ runs: isWkt ? 0 : finalR, wicket: isWkt });
        } else {
            const avg = rem / (ballsLeftAfter + 1);
            let r = 1;
            let wkt = false;
            if (b === 2 && !bWins && curWkts < 8 && Math.random() < 0.65) {
                r = 0;
                wkt = true;
            } else if (avg >= 3.4) {
                r = Math.random() < 0.5 ? 6 : 4;
            } else if (avg >= 2.2) {
                r = Math.random() < 0.45 ? 4 : 2;
            } else if (avg >= 1.1) {
                r = Math.random() < 0.4 ? 2 : 1;
            } else {
                r = Math.random() < 0.5 ? 1 : 0;
            }
            if (r > rem) r = Math.min(rem, 4);
            rem -= r;
            balls.push({ runs: r, wicket: wkt });
        }
    }

    balls.forEach((ball, idx) => {
        if (curRuns >= target) return;
        curRuns += ball.runs;
        if (ball.wicket) curWkts++;
        const ballNo = `19.${idx + 1}`;
        const leftRuns = Math.max(0, target - curRuns);
        const leftBalls = 5 - idx;

        let headline = '';
        let hl: ThrillerBeat['highlight'];
        if (ball.wicket) {
            headline = `WICKET! ${bowlStarA} strikes in the final over!`;
            hl = 'wicket';
        } else if (ball.runs === 6) {
            headline = `MASSIVE SIX! ${finisherB} launches it into the stands!`;
            hl = 'six';
        } else if (ball.runs === 4) {
            headline = `CRUNCHING FOUR! Pierces the gap at ${ballNo}!`;
            hl = 'four';
        } else {
            headline = `${ball.runs === 0 ? 'DOT BALL! Pressure mounts!' : `${ball.runs} run${ball.runs > 1 ? 's' : ''} scampered`}`;
        }

        const commentary =
            curRuns >= target
                ? `SCENES AT ${venue.city.toUpperCase()}! ${teamB} chase down ${target} with ${leftBalls} ball${leftBalls === 1 ? '' : 's'} to spare!`
                : leftBalls === 0
                    ? `IT'S ALL OVER! ${bowlStarA} defends the final over — ${teamA} win a thriller by ${leftRuns} run${leftRuns === 1 ? '' : 's'}!`
                    : `${leftRuns} needed off ${leftBalls} ball${leftBalls === 1 ? '' : 's'}.`;

        beats.push({
            id: `b_${idx}`,
            phase: `FINAL OVER · ${ballNo}`,
            scoreLine: `${teamB} ${curRuns}/${curWkts}`,
            overs: `${ballNo} ov`,
            headline,
            commentary,
            highlight: curRuns >= target || leftBalls === 0 ? 'climax' : hl,
        });
    });

    const actualWinner = curRuns >= target ? teamB : teamA;
    const margin =
        actualWinner === teamB
            ? `${teamB} won by ${10 - curWkts} wickets`
            : `${teamA} won by ${Math.max(1, target - 1 - curRuns)} runs`;

    const potm = actualWinner === teamB ? finisherB : batStarA;
    const potmStat =
        actualWinner === teamB
            ? `${Math.round(42 + Math.random() * 28)}* (${18 + Math.floor(Math.random() * 14)}b) · Match-Winning Finish`
            : `${starARuns}* (${34 + Math.floor(Math.random() * 18)}b) · Match-Defining Knock`;

    return {
        teamA,
        teamB,
        venueName: venue.stadium,
        pitchTag: venue.pitchTag,
        firstInningsTotal: `${firstTotal}/${firstWkts}`,
        firstInningsStar: `${batStarA} (${starARuns}*)`,
        target,
        impactSubA,
        impactSubB,
        beats,
        winner: actualWinner,
        margin,
        potm,
        potmStat,
    };
}

// ==================== 2027 -> 2028 CARRYOVER CODEC ====================
export function buildCarryoverPayload(
    franchises: FranchiseOverviewData[],
    roomName = 'IPL 2027 Season'
): CarryoverSeasonPayload {
    const squads: Partial<Record<TeamCode, CarryoverPlayerItem[]>> = {};
    for (const f of franchises) {
        squads[f.team] = f.squad
            .filter((s) => Boolean(s.pid))
            .map((s) => ({
                pid: String(s.pid),
                price: Number(Number(s.price || 0.5).toFixed(2)),
            }));
    }
    return {
        version: 1,
        fromYear: 2027,
        toYear: 2028,
        roomName,
        createdAt: new Date().toISOString(),
        squads,
    };
}

export function encodeCarryoverCode(payload: CarryoverSeasonPayload): string {
    const compact: Record<string, Array<[string, number]>> = {};
    for (const [team, list] of Object.entries(payload.squads)) {
        if (!Array.isArray(list)) continue;
        compact[team] = list.map((x) => [String(x.pid), Number(x.price)]);
    }
    const json = JSON.stringify({ v: 1, n: payload.roomName.slice(0, 40), s: compact });
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    bytes.forEach((b) => {
        binary += String.fromCharCode(b);
    });
    return `IPL28-${btoa(binary)}`;
}

export function decodeCarryoverCode(rawCode: string): CarryoverSeasonPayload | null {
    try {
        const clean = rawCode.trim();
        const b64 = clean.startsWith('IPL28-') ? clean.slice(6) : clean;
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const parsed = JSON.parse(new TextDecoder().decode(bytes));
        if (!parsed || typeof parsed.s !== 'object') return null;

        const squads: Partial<Record<TeamCode, CarryoverPlayerItem[]>> = {};
        for (const [team, arr] of Object.entries(parsed.s)) {
            if (!Array.isArray(arr)) continue;
            squads[team as TeamCode] = arr
                .filter((pair) => Array.isArray(pair) && pair.length >= 2)
                .map((pair) => ({
                    pid: String(pair[0]),
                    price: Number(Number(pair[1] || 0.5).toFixed(2)),
                }));
        }

        return {
            version: 1,
            fromYear: 2027,
            toYear: 2028,
            roomName: String(parsed.n || 'IPL 2028 Mini-Auction'),
            createdAt: new Date().toISOString(),
            squads,
        };
    } catch {
        return null;
    }
}

export function saveCarryoverSnapshot(payload: CarryoverSeasonPayload): void {
    try {
        localStorage.setItem(CARRYOVER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // ignore storage limits
    }
}

export function loadCarryoverSnapshot(): CarryoverSeasonPayload | null {
    try {
        const raw = localStorage.getItem(CARRYOVER_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.squads !== 'object') return null;
        return parsed as CarryoverSeasonPayload;
    } catch {
        return null;
    }
}

export function clearCarryoverSnapshot(): void {
    try {
        localStorage.removeItem(CARRYOVER_STORAGE_KEY);
    } catch {
        // ignore
    }
}

// ==================== 1080x1350 PNG SQUAD POSTER ====================
export function downloadSquadPosterPng(params: {
    team: TeamCode;
    purseLeft: number;
    xiResult: PitchXIResult;
    captainPid: string | null;
    viceCaptainPid: string | null;
    squadCount: number;
}): void {
    const { team, purseLeft, xiResult, captainPid, viceCaptainPid, squadCount } = params;
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accent = TEAM_COLORS[team] || '#00b8ff';

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#071a42');
    bg.addColorStop(0.5, '#040d21');
    bg.addColorStop(1, '#020612');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, 180, 40, W * 0.5, 180, 580);
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 700);

    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.fillStyle = accent;
    ctx.fillRect(48, 54, 150, 110);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(team, 123, 128);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f5c542';
    ctx.font = '900 22px monospace';
    ctx.fillText('IPL MEGA AUCTION 2027 · OFFICIAL PLAYING XI', 224, 90);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px sans-serif';
    ctx.fillText(TEAM_NAMES[team].toUpperCase(), 224, 148);

    ctx.fillStyle = '#081d45';
    ctx.fillRect(W - 190, 54, 142, 110);
    ctx.strokeStyle = '#00b8ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(W - 190, 54, 142, 110);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00b8ff';
    ctx.font = '900 18px monospace';
    ctx.fillText('GRADE', W - 119, 86);
    ctx.fillStyle = '#f5c542';
    ctx.font = '900 56px monospace';
    ctx.fillText(xiResult.grade, W - 119, 146);

    ctx.fillStyle = 'rgba(8, 25, 60, 0.92)';
    ctx.fillRect(48, 190, W - 96, 74);
    ctx.strokeStyle = 'rgba(56, 152, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 190, W - 96, 74);

    const stats = [
        { k: 'XI RATING', v: `${xiResult.ovr} OVR` },
        { k: 'BAT / BOWL', v: `${xiResult.batRating} / ${xiResult.bowlRating}` },
        { k: 'HOME FIT', v: xiResult.homeFit ? `${xiResult.homeFit.fitPct}%` : `${squadCount}P` },
        { k: 'PURSE LEFT', v: formatCr(purseLeft) },
    ];
    stats.forEach((st, idx) => {
        const x = 165 + idx * 248;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '800 16px monospace';
        ctx.fillText(st.k, x, 218);
        ctx.fillStyle = idx === 3 ? '#f5c542' : '#ffffff';
        ctx.font = '900 24px monospace';
        ctx.fillText(st.v, x, 248);
    });

    const pitchX = 48;
    const pitchY = 290;
    const pitchW = W - 96;
    const pitchH = 770;
    const pitchGrad = ctx.createLinearGradient(0, pitchY, 0, pitchY + pitchH);
    pitchGrad.addColorStop(0, '#0a3d2a');
    pitchGrad.addColorStop(0.5, '#0c4f35');
    pitchGrad.addColorStop(1, '#083021');
    ctx.fillStyle = pitchGrad;
    ctx.fillRect(pitchX, pitchY, pitchW, pitchH);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(pitchX, pitchY, pitchW, pitchH);

    ctx.fillStyle = 'rgba(245, 197, 66, 0.14)';
    ctx.fillRect(W / 2 - 48, pitchY + 250, 96, 260);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 48, pitchY + 250, 96, 260);

    xiResult.xi.forEach((item, idx) => {
        const col = idx < 6 ? 0 : 1;
        const row = idx < 6 ? idx : idx - 6;
        const cardW = 452;
        const cardH = 104;
        const cx = pitchX + 30 + col * (cardW + 20);
        const cy = pitchY + 34 + row * (cardH + 18);

        ctx.fillStyle = 'rgba(4, 13, 33, 0.9)';
        ctx.fillRect(cx, cy, cardW, cardH);
        ctx.strokeStyle = `${accent}cc`;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, cy, cardW, cardH);

        ctx.fillStyle = accent;
        ctx.fillRect(cx + 14, cy + 20, 44, 64);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 26px monospace';
        ctx.fillText(String(idx + 1), cx + 36, cy + 62);

        const p = item.player;
        const pidStr = String(item.pid);
        const isC = pidStr === captainPid;
        const isVC = pidStr === viceCaptainPid;
        const tag = isC ? ' (C)' : isVC ? ' (VC)' : '';
        const osTag = isPlayerOverseas(p) ? ' ✈' : '';

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 24px sans-serif';
        ctx.fillText(`${(p?.name || 'Player').slice(0, 22)}${tag}${osTag}`, cx + 74, cy + 48);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '700 17px monospace';
        ctx.fillText(
            `${(p?.role || 'PLAYER').toUpperCase()} · OVR ${p?.rating ?? 80}`,
            cx + 74,
            cy + 80
        );

        ctx.textAlign = 'right';
        ctx.fillStyle = '#f5c542';
        ctx.font = '900 22px monospace';
        ctx.fillText(formatCr(item.price), cx + cardW - 18, cy + 60);
    });

    ctx.fillStyle = 'rgba(7, 25, 60, 0.95)';
    ctx.fillRect(48, 1086, W - 96, 130);
    ctx.strokeStyle = 'rgba(0, 184, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 1086, W - 96, 130);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#00b8ff';
    ctx.font = '900 20px monospace';
    ctx.fillText('IMPACT SUBSTITUTES', 72, 1122);

    const subsText =
        xiResult.impactSubs.length > 0
            ? xiResult.impactSubs
                .map((s) => `${s.player?.name || 'Sub'} (${formatCr(s.price)})`)
                .join('   •   ')
            : 'Draft more players to unlock Impact Subs';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(subsText.slice(0, 82), 72, 1172);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '700 18px monospace';
    ctx.fillText('GENERATED BY IPL MEGA AUCTION 2027 · BROADCAST ENGINE v3.0', W / 2, H - 56);

    const link = document.createElement('a');
    link.download = `IPL-2027-${team}-Playing-XI.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}