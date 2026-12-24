// @ts-nocheck
import fs from 'node:fs';
import path from 'node:path';

const PLAYERS_INPUT = path.resolve('scripts/players-2027.json');
const MANUAL_OVERRIDES = path.resolve('scripts/manual-photos.json');
const OUT_DIR = path.resolve('public/players');
const MANIFEST_OUT = path.resolve('public/player-photos.json');
const MISSING_REPORT = path.resolve('scripts/missing-real-photos.txt');

const UA = 'IPLAuction2027AssetBuilder/2.0 (https://github.com/afsalcricket-a11y/ipl-auction-v2)';

const TEAM_HEX = {
    CSK: '#F5C542', MI: '#005FA2', RCB: '#D71920', KKR: '#5B2C83',
    DC: '#1C5BD5', SRH: '#F26522', RR: '#EA1A85', PBKS: '#D71920',
    GT: '#1C2C5B', LSG: '#00AEEF', OPEN: '#00B8FF',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const normalizeKey = (name = '') => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (name = '') => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'player';

async function fetchWithRetry(url, retries = 2) {
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA } });
            if (res.status === 429 && attempt < retries) {
                const retryAfter = Number(res.headers.get('retry-after')) || 6;
                await sleep(Math.max(retryAfter, 5) * 1000);
                continue;
            }
            return res;
        } catch {
            if (attempt === retries) return null;
            await sleep(1000);
        }
    }
    return null;
}

// Batch-fetch Wikipedia lead photos (330px standard Wikimedia step)
async function batchFetchWikipediaThumbs(players) {
    const results = new Map(); // normalizedName -> imageUrl

    const runBatch = async (titlePairs, requireCricketDesc) => {
        for (let i = 0; i < titlePairs.length; i += 40) {
            const chunk = titlePairs.slice(i, i + 40);
            const titlesParam = chunk.map((x) => x.title).join('|');
            const url =
                `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
                `&prop=pageimages|description&piprop=thumbnail&pithumbsize=330` +
                `&titles=${encodeURIComponent(titlesParam)}`;

            const res = await fetchWithRetry(url);
            if (!res || !res.ok) continue;
            const data = await res.json();

            const normMap = new Map((data?.query?.normalized || []).map((n) => [n.from, n.to]));
            const redirMap = new Map((data?.query?.redirects || []).map((r) => [r.from, r.to]));
            const pagesByTitle = new Map(
                Object.values(data?.query?.pages || {}).map((pg) => [pg.title, pg])
            );

            for (const { key, title } of chunk) {
                if (results.has(key)) continue;
                let resolved = normMap.get(title) || title;
                resolved = redirMap.get(resolved) || resolved;
                const page = pagesByTitle.get(resolved);
                const thumb = page?.thumbnail?.source;
                if (!thumb) continue;

                const desc = (page?.description || '').toLowerCase();
                if (requireCricketDesc && desc && !/cricket|ipl|bowler|batter|batsman|wicket|all-rounder|sport/.test(desc)) {
                    continue;
                }
                results.set(key, thumb);
            }
            await sleep(250);
        }
    };

    // Pass 1: "<Name> (cricketer)" (avoids actors/politicians with same name)
    await runBatch(
        players.map((p) => ({ key: normalizeKey(p.name), title: `${p.name} (cricketer)` })),
        false
    );

    // Pass 2: Exact "<Name>" for players not matched in Pass 1
    const remaining = players.filter((p) => !results.has(normalizeKey(p.name)));
    await runBatch(
        remaining.map((p) => ({ key: normalizeKey(p.name), title: p.name })),
        true
    );

    return results;
}

async function searchWikipediaThumb(name) {
    const url =
        `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
        `&gsrsearch=${encodeURIComponent(`${name} cricketer`)}&gsrlimit=2` +
        `&prop=pageimages|description&piprop=thumbnail&pithumbsize=330&format=json`;
    const res = await fetchWithRetry(url);
    if (!res || !res.ok) return null;
    const data = await res.json();
    const lastWord = name.trim().toLowerCase().split(/\s+/).pop() || '';
    for (const page of Object.values(data?.query?.pages || {})) {
        const title = (page?.title || '').toLowerCase();
        const desc = (page?.description || '').toLowerCase();
        if (
            page?.thumbnail?.source &&
            title.includes(lastWord) &&
            (!desc || /cricket|ipl|bowler|batter|batsman|wicket|sport/.test(desc))
        ) {
            return page.thumbnail.source;
        }
    }
    return null;
}

async function searchCommonsThumb(name) {
    const url =
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
        `&gsrsearch=${encodeURIComponent(`"${name}"`)}&gsrlimit=3` +
        `&prop=imageinfo&iiprop=url|mime&iiurlwidth=330&format=json`;
    const res = await fetchWithRetry(url);
    if (!res || !res.ok) return null;
    const data = await res.json();
    const lastWord = name.trim().toLowerCase().split(/\s+/).pop() || '';
    for (const page of Object.values(data?.query?.pages || {})) {
        const title = (page?.title || '').toLowerCase();
        const info = page?.imageinfo?.[0];
        if (
            info?.thumburl &&
            /^image\/(jpeg|png|webp)$/.test(info.mime || '') &&
            title.includes(lastWord) &&
            !/signature|logo|flag|kit|jersey|bat\b|stadium/.test(title)
        ) {
            return info.thumburl;
        }
    }
    return null;
}

async function fetchSportsDbThumb(name) {
    const res = await fetchWithRetry(
        `https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=${encodeURIComponent(name)}`,
        1
    );
    if (!res || !res.ok) return null;
    try {
        const data = await res.json();
        const match = (data?.player || []).find(
            (p) => (p.strSport || '').toLowerCase() === 'cricket' && (p.strCutout || p.strThumb)
        );
        return match ? (match.strCutout || match.strThumb) : null;
    } catch {
        return null;
    }
}

async function downloadImage(url, destBasePath) {
    const res = await fetchWithRetry(url, 2);
    if (!res || !res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;

    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1500) return null;

    const filePath = `${destBasePath}.${ext}`;
    fs.writeFileSync(filePath, buf);

    // Remove old jersey SVG placeholder once a real portrait is saved
    if (fs.existsSync(`${destBasePath}.svg`)) {
        fs.unlinkSync(`${destBasePath}.svg`);
    }
    return `./players/${path.basename(filePath)}`;
}

function writeBroadcastFallbackSvg(player, destBasePath) {
    const team = (player.team27 || player.team26 || 'OPEN').toUpperCase();
    const accent = TEAM_HEX[team] || '#00B8FF';
    const initials = (player.name || 'PL')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b2357"/>
      <stop offset="100%" stop-color="#040d21"/>
    </linearGradient>
  </defs>
  <rect width="320" height="360" fill="url(#bg)"/>
  <circle cx="160" cy="126" r="54" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="4"/>
  <path d="M56 360 C62 248 258 248 264 360 Z" fill="${accent}" fill-opacity="0.24" stroke="${accent}" stroke-width="4"/>
  <text x="160" y="142" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="44" font-weight="900">${initials}</text>
  <rect x="20" y="294" width="280" height="44" rx="6" fill="#040d21" fill-opacity="0.88" stroke="${accent}" stroke-width="2"/>
  <text x="160" y="322" text-anchor="middle" fill="${accent}" font-family="monospace" font-size="16" font-weight="900">${team} · ${(player.role || 'PLAYER').toUpperCase().slice(0, 14)}</text>
</svg>`;
    const filePath = `${destBasePath}.svg`;
    fs.writeFileSync(filePath, svg, 'utf8');
    return `./players/${path.basename(filePath)}`;
}

async function run() {
    if (!fs.existsSync(PLAYERS_INPUT)) {
        console.error(`Missing ${PLAYERS_INPUT}`);
        process.exit(1);
    }
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const players = JSON.parse(fs.readFileSync(PLAYERS_INPUT, 'utf8'));
    const manual = fs.existsSync(MANUAL_OVERRIDES)
        ? JSON.parse(fs.readFileSync(MANUAL_OVERRIDES, 'utf8'))
        : {};

    console.log(`Batch-fetching Wikipedia portraits for ${players.length} players...`);
    const wikiMap = await batchFetchWikipediaThumbs(players);
    console.log(`Wikipedia batch matched ${wikiMap.size} portraits. Downloading...\n`);

    const manifest = {};
    const missingReal = [];
    let realCount = 0;

    for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const key = normalizeKey(p.name);
        const slug = `${slugify(p.name)}-${String(p.id)}`;
        const destBase = path.join(OUT_DIR, slug);

        const existing = ['webp', 'png', 'jpg'].find((ext) => fs.existsSync(`${destBase}.${ext}`));
        if (existing) {
            const existingPath = `./players/${slug}.${existing}`;
            manifest[key] = [existingPath];
            manifest[`id:${p.id}`] = [existingPath];
            realCount++;
            continue;
        }

        let localPath = null;
        let source = 'svg';

        for (const url of [manual[key], p.photo_url].filter(Boolean)) {
            localPath = await downloadImage(url, destBase);
            if (localPath) { source = 'manual'; break; }
        }

        if (!localPath && wikiMap.has(key)) {
            localPath = await downloadImage(wikiMap.get(key), destBase);
            if (localPath) source = 'wiki';
        }

        if (!localPath) {
            const searchUrl = await searchWikipediaThumb(p.name);
            if (searchUrl) {
                localPath = await downloadImage(searchUrl, destBase);
                if (localPath) source = 'wiki-search';
            }
        }

        if (!localPath) {
            const commonsUrl = await searchCommonsThumb(p.name);
            if (commonsUrl) {
                localPath = await downloadImage(commonsUrl, destBase);
                if (localPath) source = 'commons';
            }
        }

        if (!localPath) {
            const tsdbUrl = await fetchSportsDbThumb(p.name);
            if (tsdbUrl) {
                localPath = await downloadImage(tsdbUrl, destBase);
                if (localPath) source = 'sportsdb';
            }
        }

        if (localPath) {
            realCount++;
        } else {
            localPath = writeBroadcastFallbackSvg(p, destBase);
            missingReal.push(`${p.id}\t${p.name}\t${p.team27 || p.team26 || 'OPEN'}`);
        }

        manifest[key] = [localPath];
        manifest[`id:${p.id}`] = [localPath];
        console.log(`[${i + 1}/${players.length}] ${p.name} -> ${localPath} (${source})`);
        await sleep(300);
    }

    fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2));
    fs.writeFileSync(MISSING_REPORT, missingReal.join('\n'), 'utf8');
    console.log(`\nFinished! Real photos: ${realCount}/${players.length} | Jersey SVGs: ${missingReal.length}`);
}

run();