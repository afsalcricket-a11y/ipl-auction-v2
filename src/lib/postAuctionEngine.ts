import { auditSquad } from './aiBrain';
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

export interface SeasonSimOutput {
    standings: LeagueStanding[];
    matches: PlayoffMatch[];
    champion: TeamCode;
    runnerUp: TeamCode;
}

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

// Compute balanced Playing XI (max 4 OS, WK priority, bowling depth) + 4 Impact Subs
export function buildBestPlayingXI(
    squad: SquadEntry[],
    customXiPids?: string[]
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

        // 1. At least 1 WK
        for (const s of ranked) {
            if (classifyPitchRole(s.player?.role) === 'WK' && tryPick(s)) break;
        }
        // 2. Top 3 Batters
        let batPicked = 0;
        for (const s of ranked) {
            if (batPicked >= 3) break;
            if (classifyPitchRole(s.player?.role) === 'BAT' && tryPick(s)) batPicked++;
        }
        // 3. Top 2 All-rounders
        let arPicked = 0;
        for (const s of ranked) {
            if (arPicked >= 2) break;
            if (classifyPitchRole(s.player?.role) === 'AR' && tryPick(s)) arPicked++;
        }
        // 4. Top 4 Bowlers
        let bowlPicked = 0;
        for (const s of ranked) {
            if (bowlPicked >= 4) break;
            if (classifyPitchRole(s.player?.role) === 'BOWL' && tryPick(s)) bowlPicked++;
        }
        // 5. Fill remaining slots with best available (respecting 4 OS cap)
        for (const s of ranked) {
            if (xi.length >= 11) break;
            tryPick(s);
        }
    }

    // Order XI naturally for batting/pitch display: WK/BAT -> AR -> BOWL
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

    const audit = auditSquad(xiPlayers);
    const balanceBonus =
        (audit.wk >= 1 ? 2 : -4) +
        (audit.pace + audit.spin + audit.ar >= 5 ? 2 : -4) +
        (xi.length === 11 ? 2 : -6);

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
        grade: gradeFromScore(ovr),
    };
}

// Automated Post-Auction Awards Ceremony
export function computeAuctionAwards(franchises: FranchiseOverviewData[]): AuctionAward[] {
    const awards: AuctionAward[] = [];
    const allSignings: { team: TeamCode; entry: SquadEntry }[] = [];

    for (const f of franchises) {
        for (const s of f.squad) {
            if (s.player) allSignings.push({ team: f.team, entry: s });
        }
    }

    if (allSignings.length === 0) return awards;

    // 1. Most Expensive Signing (MVP Hammer)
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

    // 2. Steal of the Auction (Highest OVR per Crore among auction buys)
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

    // 3. Best Batting Unit & Best Bowling Unit
    const teamEvals = franchises.map((f) => ({
        franchise: f,
        xi: buildBestPlayingXI(f.squad),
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
            subtitle: `Strongest pace & spin combination`,
        });
    }

    // 4. Smartest Purse Manager (Highest OVR with remaining purse efficiency)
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

    return awards;
}

// Simulate a single T20 Playoff Match with realistic scorecards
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

// Full IPL League + Playoff Bracket Simulator
export function simulateIplSeason(franchises: FranchiseOverviewData[]): SeasonSimOutput {
    const powerMap = {} as Record<TeamCode, number>;
    const starMap = {} as Record<TeamCode, string>;
    const gradeMap = {} as Record<TeamCode, PitchXIResult['grade']>;

    for (const f of franchises) {
        const xi = buildBestPlayingXI(f.squad);
        powerMap[f.team] = xi.ovr || 72;
        gradeMap[f.team] = xi.grade;
        starMap[f.team] = xi.xi[0]?.player?.name || `${f.team} Star`;
    }

    const gamesPerTeam = franchises.length >= 6 ? 14 : 6;
    const standings: LeagueStanding[] = franchises.map((f) => {
        const pwr = powerMap[f.team];
        const expectedWinRate = Math.max(0.24, Math.min(0.78, 0.5 + (pwr - 80) * 0.022));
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
            grade: gradeMap[f.team],
        };
    });

    standings.sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.power - a.power);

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
        };
    }

    // 3-Team Fast Duel Fallback: Top 2 play Grand Final directly
    const tA = standings[0]?.team || 'CSK';
    const tB = standings[1]?.team || 'MI';
    const finalMatch = simulateMatch('GRAND FINAL', tA, tB, powerMap, starMap);
    matches.push(finalMatch);

    return {
        standings,
        matches,
        champion: finalMatch.winner,
        runnerUp: finalMatch.loser,
    };
}

// Render & Download a 1080x1350 Broadcast PNG Squad Poster (Zero CORS issues)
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

    // 1. Stadium Deep Navy Gradient Background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#071a42');
    bg.addColorStop(0.5, '#040d21');
    bg.addColorStop(1, '#020612');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Accent diagonal broadcast glow
    const glow = ctx.createRadialGradient(W * 0.5, 180, 40, W * 0.5, 180, 580);
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 700);

    // Outer Gold Frame
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // 2. Top Header Banner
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

    // Grade Badge (Top Right)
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

    // 3. Stats Strip
    ctx.fillStyle = 'rgba(8, 25, 60, 0.92)';
    ctx.fillRect(48, 190, W - 96, 74);
    ctx.strokeStyle = 'rgba(56, 152, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 190, W - 96, 74);

    const stats = [
        { k: 'XI RATING', v: `${xiResult.ovr} OVR` },
        { k: 'BAT / BOWL', v: `${xiResult.batRating} / ${xiResult.bowlRating}` },
        { k: 'SQUAD', v: `${squadCount} PLAYERS` },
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

    // 4. Stadium Cricket Pitch Card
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

    // Center 22-yard pitch strip
    ctx.fillStyle = 'rgba(245, 197, 66, 0.14)';
    ctx.fillRect(W / 2 - 48, pitchY + 250, 96, 260);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 48, pitchY + 250, 96, 260);

    // Draw 11 Players in 2 Clean Columns on Pitch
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

        // Number Pill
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

    // 5. Impact Subs Footer Box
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

    // Watermark Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '700 18px monospace';
    ctx.fillText('GENERATED BY IPL MEGA AUCTION 2027 · BROADCAST ENGINE v3.0', W / 2, H - 56);

    const link = document.createElement('a');
    link.download = `IPL-2027-${team}-Playing-XI.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}