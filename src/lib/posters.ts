import {
    formatCr,
    TEAM_CITIES,
    TEAM_COLORS,
    type Player,
    type RoomPlayer,
    type RoomTeam,
    type TeamCode,
    type TeamCounts,
    type TeamRating,
} from '../types/auction';

export function exportAuctionCsv(
    code: string | null,
    roomPlayers: RoomPlayer[],
    playersMap: Record<number, Player>
): void {
    const rows: string[][] = [
        ['Set', 'Set Name', 'Player', 'Role', 'Country', 'Base Cr', 'Status', 'Team', 'Sold Cr'],
    ];

    const sorted = roomPlayers
        .map((rp) => ({ rp, p: playersMap[rp.pid] }))
        .filter((x): x is { rp: RoomPlayer; p: Player } => Boolean(x.p))
        .sort(
            (a, b) =>
                (a.p.set_order || 99) - (b.p.set_order || 99) || a.p.id - b.p.id
        );

    const clean = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    for (const { rp, p } of sorted) {
        rows.push(
            [
                p.set_order || 1,
                p.set_name || '',
                p.name || '',
                p.role || '',
                p.country || 'India',
                p.base || 0.2,
                rp.status || '',
                rp.team || '',
                rp.status === 'sold' ? rp.price || 0 : '',
            ].map(clean)
        );
    }

    const csv = rows.map((r) => r.join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    link.download = `IPL-Auction-${code || 'results'}.csv`;
    link.click();
}

export function downloadSquadPosterPng(params: {
    code: string;
    team: TeamCode;
    squad: RoomPlayer[];
    roomTeam?: RoomTeam;
    counts: TeamCounts;
    rating: TeamRating;
    xi: number[];
    cap?: number;
    vc?: number;
    playersMap: Record<number, Player>;
}): void {
    const { code, team, squad, roomTeam, counts, rating, xi, cap, vc, playersMap } = params;
    const validXi = xi.filter((id) => squad.some((x) => x.pid === id));
    const list = validXi.length
        ? validXi
            .map((id) => squad.find((x) => x.pid === id))
            .filter((x): x is RoomPlayer => Boolean(x))
        : squad
            .slice()
            .sort((a, b) => Number(b.price) - Number(a.price))
            .slice(0, 12);

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const col = TEAM_COLORS[team] || '#f59e0b';
    ctx.fillStyle = '#0b0b0e';
    ctx.fillRect(0, 0, 720, 960);

    const grd = ctx.createLinearGradient(0, 0, 720, 240);
    grd.addColorStop(0, col);
    grd.addColorStop(1, '#141418');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 720, 220);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(`${team} — ${TEAM_CITIES[team].toUpperCase()}`, 36, 78);

    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(
        `IPL AUCTION ${code}  •  SQUAD: ${counts.n}/25  •  PURSE LEFT: ${formatCr(
            Number(roomTeam?.purse ?? 120)
        )}`,
        36,
        122
    );

    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(
        `RATING: ${rating.score}/100 (${rating.grade})  •  OS: ${counts.os}/8`,
        36,
        166
    );

    ctx.fillStyle = '#f59e0b';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(
        validXi.length ? `PLAYING XI (${validXi.length}/11)` : 'TOP AUCTION BUYS',
        36,
        265
    );

    list.forEach((row, i) => {
        const p = playersMap[row.pid];
        const y = 305 + i * 50;
        const tag =
            (row.pid === cap ? ' (C)' : row.pid === vc ? ' (VC)' : '') +
            (p && p.country !== 'India' ? ' [OS]' : '');
        ctx.fillStyle = '#141418';
        ctx.fillRect(32, y - 30, 656, 42);
        ctx.fillStyle = '#f59e0b';
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.fillText(`#${i + 1}`, 46, y - 3);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 20px system-ui, sans-serif';
        ctx.fillText(`${p?.name || 'Player'}${tag}`, 96, y - 3);
        ctx.fillStyle = '#10b981';
        ctx.textAlign = 'right';
        ctx.fillText(formatCr(row.price), 670, y - 3);
        ctx.textAlign = 'left';
    });

    ctx.fillStyle = '#8b8b99';
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText('Generated from IPL Mega Auction Game', 36, 932);

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${team}-${code}-poster.png`;
    link.click();
}

export function downloadPitchPosterPng(params: {
    code: string;
    team: TeamCode;
    squad: RoomPlayer[];
    rating: TeamRating;
    xi: number[];
    cap?: number;
    vc?: number;
    playersMap: Record<number, Player>;
}): boolean {
    const { code, team, squad, rating, xi, cap, vc, playersMap } = params;
    const validXi = xi.filter((id) => squad.some((x) => x.pid === id));
    if (!validXi.length) return false;

    const objs = validXi
        .map((id) => playersMap[id])
        .filter((p): p is Player => Boolean(p));

    const groups = [
        {
            lbl: 'BATTERS & WICKET-KEEPER',
            list: objs.filter((p) => p.role === 'Batter' || p.role === 'WK-Batter'),
        },
        {
            lbl: 'ALL-ROUNDERS',
            list: objs.filter((p) => p.role === 'All-rounder'),
        },
        {
            lbl: 'BOWLING ATTACK',
            list: objs.filter(
                (p) =>
                    /^Bowler/.test(p.role) ||
                    !['Batter', 'WK-Batter', 'All-rounder'].includes(p.role)
            ),
        },
    ].filter((g) => g.list.length > 0);

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const col = TEAM_COLORS[team] || '#f5b935';
    const bg = ctx.createRadialGradient(360, 520, 60, 360, 520, 540);
    bg.addColorStop(0, '#15803d');
    bg.addColorStop(0.6, '#14532d');
    bg.addColorStop(1, '#052e16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 720, 960);

    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(360, 540, 290, 340, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(217,183,128,.28)';
    ctx.fillRect(326, 380, 68, 310);

    const hd = ctx.createLinearGradient(0, 0, 720, 165);
    hd.addColorStop(0, col);
    hd.addColorStop(1, '#07112a');
    ctx.fillStyle = hd;
    ctx.fillRect(0, 0, 720, 160);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(`${team} PLAYING XI`, 34, 66);
    ctx.fillStyle = '#ffd700';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(
        `${TEAM_CITIES[team].toUpperCase()}  •  ROOM ${code}  •  SCORE ${rating.score}/100`,
        34,
        110
    );
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(`IPL MEGA AUCTION BROADCAST LINEUP (${validXi.length}/11)`, 34, 142);

    let y = 225;
    groups.forEach((group) => {
        ctx.fillStyle = '#bbf7d0';
        ctx.font = '800 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(group.lbl, 360, y);
        y += 24;

        const perRow = 3;
        for (let i = 0; i < group.list.length; i += perRow) {
            const slice = group.list.slice(i, i + perRow);
            const cardW = 205;
            const gap = 18;
            const totalW = slice.length * cardW + (slice.length - 1) * gap;
            const startX = (720 - totalW) / 2;

            slice.forEach((p, idx) => {
                const x = startX + idx * (cardW + gap);
                ctx.fillStyle = 'rgba(5,10,24,.9)';
                ctx.fillRect(x, y, cardW, 66);
                ctx.strokeStyle = '#f5b935';
                ctx.lineWidth = 2;
                ctx.strokeRect(x, y, cardW, 66);

                const tag = p.id === cap ? ' (C)' : p.id === vc ? ' (VC)' : '';
                ctx.fillStyle = '#ffffff';
                ctx.font = '700 16px system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText((p.name + tag).slice(0, 22), x + cardW / 2, y + 28);

                ctx.fillStyle = '#fbbf24';
                ctx.font = '600 13px system-ui, sans-serif';
                ctx.fillText(
                    `${p.role.replace('Bowler ', '')}${p.country !== 'India' ? ' • OS' : ''}`,
                    x + cardW / 2,
                    y + 50
                );
            });
            y += 84;
        }
        y += 14;
    });

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('IPL Mega Auction Game • Pitch XI Poster', 34, 936);

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${team}-${code}-pitch-xi.png`;
    link.click();
    return true;
}