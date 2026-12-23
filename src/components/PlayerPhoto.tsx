import { useEffect, useState } from 'react';
import { TEAM_COLORS, type Player, type TeamCode } from '../types/auction';

const PHOTO_CACHE_PREFIX = 'ipl_pimg_v2:';
const memoryPhotoCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

const CRICKET_REGEX =
    /\b(cricket|cricketer|ipl|indian premier league|bowler|batsman|batter|wicket-?keeper|all-?rounder|t20|ranji)\b/i;

// Disambiguation map for players whose direct Wikipedia title is shared with non-cricketers
const WIKI_TITLE_OVERRIDES: Record<string, string> = {
    'virat kohli': 'Virat Kohli',
    'rohit sharma': 'Rohit Sharma',
    'ms dhoni': 'MS Dhoni',
    'kl rahul': 'KL Rahul',
    'suryakumar yadav': 'Suryakumar Yadav',
    'rinku singh': 'Rinku Singh (cricketer)',
    'abhishek sharma': 'Abhishek Sharma (cricketer)',
    'rashid khan': 'Rashid Khan (cricketer)',
    'david miller': 'David Miller (cricketer)',
    'cameron green': 'Cameron Green (cricketer)',
    'glenn phillips': 'Glenn Phillips (cricketer)',
    'ramandeep singh': 'Ramandeep Singh (cricketer)',
    'shashank singh': 'Shashank Singh (cricketer)',
    'akash deep': 'Akash Deep',
    'varun chakravarthy': 'Varun Chakravarthy',
    'varun chakaravarthy': 'Varun Chakravarthy',
    't natarajan': 'T. Natarajan',
    'r ashwin': 'Ravichandran Ashwin',
    'ravichandran ashwin': 'Ravichandran Ashwin',
    'yuzvendra chahal': 'Yuzvendra Chahal',
    'mohammed siraj': 'Mohammed Siraj',
    'mohammed shami': 'Mohammed Shami',
    'nitish kumar reddy': 'Nitish Kumar Reddy',
    'harshit rana': 'Harshit Rana',
    'mayank yadav': 'Mayank Yadav',
    'sai sudharsan': 'Sai Sudharsan',
    'tilak varma': 'Tilak Varma',
    'prabhsimran singh': 'Prabhsimran Singh',
    'jitesh sharma': 'Jitesh Sharma',
    'dhruv jurel': 'Dhruv Jurel',
    'riyan parag': 'Riyan Parag',
    'matheesha pathirana': 'Matheesha Pathirana',
    'noor ahmad': 'Noor Ahmad',
    'jake fraser-mcgurk': 'Jake Fraser-McGurk',
    'phil salt': 'Phil Salt',
    'will jacks': 'Will Jacks',
    'liam livingstone': 'Liam Livingstone',
    'mitchell starc': 'Mitchell Starc',
    'josh hazlewood': 'Josh Hazlewood',
    'trent boult': 'Trent Boult',
    'kagiso rabada': 'Kagiso Rabada',
    'anrich nortje': 'Anrich Nortje',
    'glenn maxwell': 'Glenn Maxwell',
    'marcus stoinis': 'Marcus Stoinis',
    'sam curran': 'Sam Curran',
    'tim david': 'Tim David',
    'rachin ravindra': 'Rachin Ravindra',
    'devon conway': 'Devon Conway',
    'travis head': 'Travis Head',
    'heinrich klaasen': 'Heinrich Klaasen',
    'nicholas pooran': 'Nicholas Pooran',
    'andre russell': 'Andre Russell',
    'sunil narine': 'Sunil Narine',
    'jos buttler': 'Jos Buttler',
    'quinton de kock': 'Quinton de Kock',
    'aiden markram': 'Aiden Markram',
    'wanindu hasaranga': 'Wanindu Hasaranga',
    'maheesh theekshana': 'Maheesh Theekshana',
    'jofra archer': 'Jofra Archer',
    'marco jansen': 'Marco Jansen',
    'gerald coetzee': 'Gerald Coetzee',
    'lockie ferguson': 'Lockie Ferguson',
    'mitchell santner': 'Mitchell Santner',
    'rahmanullah gurbaz': 'Rahmanullah Gurbaz',
    'azmatullah omarzai': 'Azmatullah Omarzai',
    'fazalhaq farooqi': 'Fazalhaq Farooqi',
};

function upgradeThumbResolution(url: string): string {
    if (!url) return '';
    return url.replace(/\/\d+px-/, '/400px-');
}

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
        const desc = `${data?.description || ''} ${data?.extract || ''}`;
        if (data?.type === 'disambiguation' || !CRICKET_REGEX.test(desc)) {
            return '';
        }
        const rawUrl = data?.thumbnail?.source || data?.originalimage?.source || '';
        return upgradeThumbResolution(rawUrl);
    } catch {
        return '';
    }
}

async function fetchWikiSearchImage(query: string): Promise<string> {
    try {
        const res = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
                query
            )}&gsrlimit=3&prop=pageimages|description&piprop=thumbnail&pithumbsize=400&format=json&origin=*`
        );
        if (!res.ok) return '';
        const json = await res.json();
        const pagesObj = json?.query?.pages as Record<string, any> | undefined;
        if (!pagesObj) return '';

        const pages = Object.values(pagesObj).sort(
            (a: any, b: any) => Number(a?.index ?? 99) - Number(b?.index ?? 99)
        );

        for (const page of pages) {
            const desc = `${page?.title || ''} ${page?.description || ''}`;
            const thumb = page?.thumbnail?.source;
            if (typeof thumb === 'string' && thumb && CRICKET_REGEX.test(desc)) {
                return upgradeThumbResolution(thumb);
            }
        }
    } catch {
        // ignore network errors
    }
    return '';
}

async function resolvePlayerPhotoAsync(playerName: string): Promise<string> {
    const clean = playerName.trim();
    if (!clean) return '';
    const key = clean.toLowerCase().replace(/\s+/g, ' ');

    const cached = readCachedPhoto(key);
    if (cached !== null) return cached;

    const existing = inFlightRequests.get(key);
    if (existing) return existing;

    const task = (async () => {
        const overrideTitle = WIKI_TITLE_OVERRIDES[key];
        let url = '';

        if (overrideTitle) {
            url = await fetchWikiSummaryThumb(overrideTitle);
        }
        if (!url) {
            url = await fetchWikiSummaryThumb(`${clean} (cricketer)`);
        }
        if (!url) {
            url = await fetchWikiSummaryThumb(clean);
        }
        if (!url) {
            url = await fetchWikiSearchImage(`${clean} cricketer`);
        }
        if (!url) {
            url = await fetchWikiSearchImage(`${clean} IPL`);
        }

        writeCachedPhoto(key, url);
        inFlightRequests.delete(key);
        return url;
    })();

    inFlightRequests.set(key, task);
    return task;
}

export function getPlayerInitials(name?: string | null): string {
    if (!name) return 'PL';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function getCountryCode(country?: string | null): string {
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
    if (c.includes('usa') || c.includes('united states')) return 'USA';
    return c.slice(0, 3).toUpperCase();
}

export function PlayerPhoto({
    player,
    teamAccent,
    className = 'h-44 w-44',
    showBadge,
}: {
    player?: Player | null;
    teamAccent?: string;
    className?: string;
    showBadge?: boolean;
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

        const key = player.name.trim().toLowerCase().replace(/\s+/g, ' ');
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
    const isTinyAvatar = /\b(h-7|h-8|h-9|h-10)\b/.test(className);
    const renderBadge = showBadge ?? !isTinyAvatar;
    const gradId = `jg_${String(player?.id ?? initials).replace(/[^a-zA-Z0-9]/g, '')}`;

    return (
        <div
            className={`portrait-grid relative shrink-0 overflow-hidden rounded-sm border bg-[#051029] ${className}`}
            style={{
                borderColor: `${accent}88`,
                boxShadow: `inset 0 -22px 32px -12px ${accent}55`,
            }}
        >
            {/* Subtle diagonal broadcast beam inside frame */}
            <div
                className="pointer-events-none absolute inset-0 opacity-30"
                style={{
                    background: `radial-gradient(circle at 50% 24%, ${accent}66 0%, transparent 72%)`,
                }}
            />

            {showPhoto ? (
                <img
                    src={resolvedUrl}
                    alt={player?.name || 'Player'}
                    loading={isTinyAvatar ? 'lazy' : 'eager'}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="relative z-10 h-full w-full object-cover object-top"
                />
            ) : (
                /* Clean Broadcast Jersey Silhouette Fallback (never shows broken image icons) */
                <div className="relative z-10 flex h-full w-full flex-col items-center justify-end overflow-hidden pt-1">
                    <svg
                        viewBox="0 0 120 120"
                        className="h-full w-full drop-shadow-md"
                        aria-hidden="true"
                    >
                        <defs>
                            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={accent} stopOpacity="0.95" />
                                <stop offset="100%" stopColor="#041024" stopOpacity="0.98" />
                            </linearGradient>
                        </defs>
                        <circle
                            cx="60"
                            cy="36"
                            r="18"
                            fill="#0f2552"
                            stroke={accent}
                            strokeWidth="2.5"
                        />
                        <path
                            d="M18 118 C20 80, 35 64, 60 64 C85 64, 100 80, 102 118 Z"
                            fill={`url(#${gradId})`}
                            stroke={accent}
                            strokeWidth="2"
                        />
                        <path
                            d="M47 65 L60 79 L73 65"
                            fill="none"
                            stroke="#f5c542"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                        <text
                            x="60"
                            y="41"
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={isTinyAvatar ? '20' : '14'}
                            fontWeight="900"
                            fontFamily="monospace"
                        >
                            {initials}
                        </text>
                        {!isTinyAvatar && (
                            <text
                                x="60"
                                y="102"
                                textAnchor="middle"
                                fill="#f5c542"
                                fontSize="11"
                                fontWeight="900"
                                fontFamily="monospace"
                            >
                                {getCountryCode(player?.country)}
                            </text>
                        )}
                    </svg>
                </div>
            )}

            {/* Bottom-right franchise badge on main cards */}
            {renderBadge && prevTeam && (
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

// Crisp Franchise Shield Crest for Sidebar, Inspector & Bid Podium
export function TeamShield({
    team,
    size = 'md',
    className = '',
}: {
    team: TeamCode;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    className?: string;
}) {
    const color = TEAM_COLORS[team] || '#00b8ff';
    const dim =
        size === 'lg'
            ? 'h-12 w-12 text-xs'
            : size === 'sm'
                ? 'h-6 w-6 text-[9px]'
                : size === 'xs'
                    ? 'h-5 w-5 text-[8px]'
                    : 'h-8 w-8 text-[10px]';

    return (
        <span
            className={`relative inline-flex shrink-0 items-center justify-center font-mono font-black text-white shadow-md ${dim} ${className}`}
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