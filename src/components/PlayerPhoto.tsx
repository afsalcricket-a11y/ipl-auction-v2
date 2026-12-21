import { useEffect, useState } from 'react';
import { TEAM_COLORS, type Player, type TeamCode } from '../types/auction';

const PHOTO_CACHE_PREFIX = 'ipl_pimg_v1:';
const memoryPhotoCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

function getDirectPlayerPhoto(player?: Player | null): string {
    if (!player) return '';
    const raw = player as Player & Record<string, any>;
    const candidates = [
        raw.photo_url,
        raw.photo,
        raw.image_url,
        raw.image,
        raw.img,
        raw.headshot,
        raw.avatar,
        raw.pic,
    ];
    for (const c of candidates) {
        if (typeof c === 'string' && c.trim().length > 4) {
            return c.trim();
        }
    }
    return '';
}

function readCachedPhoto(nameKey: string): string | null {
    if (memoryPhotoCache.has(nameKey)) return memoryPhotoCache.get(nameKey) ?? '';
    try {
        const stored = localStorage.getItem(PHOTO_CACHE_PREFIX + nameKey);
        if (stored !== null) {
            memoryPhotoCache.set(nameKey, stored);
            return stored;
        }
    } catch {
        // ignore storage errors
    }
    return null;
}

function writeCachedPhoto(nameKey: string, url: string) {
    memoryPhotoCache.set(nameKey, url);
    try {
        localStorage.setItem(PHOTO_CACHE_PREFIX + nameKey, url);
    } catch {
        // ignore quota errors
    }
}

async function fetchWikiSummaryThumb(title: string): Promise<string> {
    try {
        const res = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
                title.replace(/\s+/g, '_')
            )}`
        );
        if (!res.ok) return '';
        const data = await res.json();
        const desc = `${data?.description || ''} ${data?.extract || ''}`.toLowerCase();
        // Verify page is a cricketer/athlete before using thumbnail
        if (
            data?.type === 'disambiguation' ||
            (!desc.includes('cricket') && !desc.includes('ipl') && !desc.includes('bowler') && !desc.includes('batter') && !desc.includes('batsman') && !desc.includes('wicket'))
        ) {
            return '';
        }
        return data?.thumbnail?.source || data?.originalimage?.source || '';
    } catch {
        return '';
    }
}

async function resolvePlayerPhotoAsync(playerName: string): Promise<string> {
    const clean = playerName.trim();
    if (!clean) return '';
    const key = clean.toLowerCase();

    const cached = readCachedPhoto(key);
    if (cached !== null) return cached;

    const existing = inFlightRequests.get(key);
    if (existing) return existing;

    const task = (async () => {
        // Try "(cricketer)" disambiguation first for common names, then direct name
        let url = await fetchWikiSummaryThumb(clean);
        if (!url) {
            url = await fetchWikiSummaryThumb(`${clean} (cricketer)`);
        }
        if (!url) {
            // Final attempt via Wikipedia opensearch for exact spelling/nicknames (e.g. "Mitch Marsh" -> "Mitchell Marsh")
            try {
                const searchRes = await fetch(
                    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
                        `${clean} cricketer`
                    )}&srlimit=1&format=json&origin=*`
                );
                if (searchRes.ok) {
                    const searchJson = await searchRes.json();
                    const topTitle = searchJson?.query?.search?.[0]?.title;
                    if (typeof topTitle === 'string' && topTitle) {
                        url = await fetchWikiSummaryThumb(topTitle);
                    }
                }
            } catch {
                // ignore network error
            }
        }
        writeCachedPhoto(key, url);
        inFlightRequests.delete(key);
        return url;
    })();

    inFlightRequests.set(key, task);
    return task;
}

export function getPlayerInitials(name?: string): string {
    if (!name) return 'PL';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function getCountryCode(country?: string): string {
    const c = (country || 'India').trim().toLowerCase();
    if (c.includes('india')) return 'IND';
    if (c.includes('australia')) return 'AUS';
    if (c.includes('england')) return 'ENG';
    if (c.includes('south africa')) return 'SA';
    if (c.includes('new zealand')) return 'NZ';
    if (c.includes('west indies')) return 'WI';
    if (c.includes('afghanistan')) return 'AFG';
    if (c.includes('sri lanka')) return 'SL';
    if (c.includes('bangladesh')) return 'BAN';
    if (c.includes('ireland')) return 'IRE';
    if (c.includes('zimbabwe')) return 'ZIM';
    if (c.includes('singapore')) return 'SGP';
    if (c.includes('scotland')) return 'SCO';
    if (c.includes('netherlands')) return 'NED';
    return c.slice(0, 3).toUpperCase();
}

export function PlayerPhoto({
    player,
    teamAccent,
    className = 'h-44 w-44',
}: {
    player?: Player | null;
    teamAccent?: string;
    className?: string;
}) {
    const directUrl = getDirectPlayerPhoto(player);
    const [resolvedUrl, setResolvedUrl] = useState<string>(directUrl);
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setImgFailed(false);
        if (directUrl) {
            setResolvedUrl(directUrl);
            return;
        }
        if (!player?.name) {
            setResolvedUrl('');
            return;
        }

        const key = player.name.trim().toLowerCase();
        const cached = readCachedPhoto(key);
        if (cached !== null) {
            setResolvedUrl(cached);
            return;
        }

        let alive = true;
        setResolvedUrl('');
        void resolvePlayerPhotoAsync(player.name).then((url) => {
            if (alive && url) setResolvedUrl(url);
        });
        return () => {
            alive = false;
        };
    }, [player?.id, player?.name, directUrl]);

    const prevTeam = (player?.team26 || player?.prev_team || player?.cur_team) as
        | TeamCode
        | undefined;
    const accent =
        teamAccent ||
        (prevTeam && TEAM_COLORS[prevTeam] ? TEAM_COLORS[prevTeam] : '#00b8ff');
    const initials = getPlayerInitials(player?.name);
    const showPhoto = Boolean(resolvedUrl && !imgFailed);

    return (
        <div
            className={`portrait-grid relative shrink-0 overflow-hidden rounded-sm border border-[#3898ff]/45 ${className}`}
            style={{
                boxShadow: `inset 0 -24px 36px -14px ${accent}55`,
            }}
        >
            {/* Subtle diagonal broadcast beam inside frame */}
            <div
                className="pointer-events-none absolute inset-0 opacity-25"
                style={{
                    background: `linear-gradient(135deg, ${accent}66 0%, transparent 48%, ${accent}33 100%)`,
                }}
            />

            {showPhoto ? (
                <img
                    src={resolvedUrl}
                    alt={player?.name || 'Player'}
                    loading="eager"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="relative z-10 h-full w-full object-cover object-top"
                />
            ) : (
                /* Clean Studio Jersey Silhouette Fallback (never shows a broken image icon) */
                <div className="relative z-10 flex h-full w-full flex-col items-center justify-end pb-3">
                    <svg
                        viewBox="0 0 120 120"
                        className="h-[82%] w-[82%] drop-shadow-md"
                        aria-hidden="true"
                    >
                        <circle cx="60" cy="36" r="19" fill="#cbd5e1" fillOpacity="0.88" />
                        <path
                            d="M22 114 C24 78, 38 64, 60 64 C82 64, 96 78, 98 114 Z"
                            fill={accent}
                            fillOpacity="0.92"
                        />
                        <path
                            d="M47 65 L60 77 L73 65"
                            fill="none"
                            stroke="#041024"
                            strokeWidth="4"
                        />
                    </svg>
                    <span className="font-broadcast absolute bottom-2 rounded-sm bg-[#041024]/85 px-2 py-0.5 text-sm leading-none font-bold tracking-widest text-white">
                        {initials}
                    </span>
                </div>
            )}

            {/* Bottom-right franchise/country badge inside photo frame */}
            {prevTeam && (
                <span
                    className="absolute right-1.5 bottom-1.5 z-20 rounded-sm px-1.5 py-0.5 font-mono text-[9px] font-black text-white shadow"
                    style={{ backgroundColor: TEAM_COLORS[prevTeam] || '#0f172a' }}
                >
                    {prevTeam}
                </span>
            )}
        </div>
    );
}

// Crisp Franchise Shield Crest for Sidebar & Bid Podium
export function TeamShield({
    team,
    size = 'md',
}: {
    team: TeamCode;
    size?: 'sm' | 'md' | 'lg';
}) {
    const color = TEAM_COLORS[team] || '#00b8ff';
    const dim =
        size === 'lg'
            ? 'h-12 w-12 text-xs'
            : size === 'sm'
                ? 'h-6 w-6 text-[9px]'
                : 'h-8 w-8 text-[10px]';

    return (
        <span
            className={`relative inline-flex shrink-0 items-center justify-center font-mono font-black text-white shadow-md ${dim}`}
            style={{
                background: `linear-gradient(145deg, ${color} 0%, #06132b 135%)`,
                clipPath: 'polygon(50% 0%, 96% 18%, 88% 76%, 50% 100%, 12% 76%, 4% 18%)',
                boxShadow: `0 0 12px -3px ${color}`,
            }}
        >
            <span className="drop-shadow">{team}</span>
        </span>
    );
}