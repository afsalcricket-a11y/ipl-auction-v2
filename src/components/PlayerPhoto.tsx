import { useEffect, useMemo, useState } from 'react';
import {
    getPhotoCandidates,
    loadPhotoManifest,
    type PhotoManifest,
} from '../lib/photoResolver';
import { supabase } from '../store/useAuctionStore';
import { TEAM_COLORS, type Player, type TeamCode } from '../types/auction';

const PHOTO_CACHE_PREFIX = 'ipl_pimg_v2:';
const CUSTOM_PHOTO_PREFIX = 'ipl_pimg_custom_v1:';
const PHOTO_EVENT = 'ipl-player-photo-updated';
const STORAGE_BUCKET = 'player-photos';
const BASE_URL = import.meta.env.BASE_URL || './';

const memoryPhotoCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

const CRICKET_REGEX =
    /\b(cricket|cricketer|ipl|indian premier league|bowler|batsman|batter|wicket-?keeper|all-?rounder|t20|ranji)\b/i;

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

function normPhotoKey(name?: string | null): string {
    return String(name ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

function slugifyName(name: string): string {
    return name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function upgradeThumbResolution(url: string): string {
    if (!url) return '';
    return url.replace(/\/\d+px-/, '/330px-');
}

function getDirectPlayerPhoto(player?: Player | null): string {
    if (!player) return '';
    const raw = player as Player & Record<string, unknown>;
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

export function readCustomPlayerPhoto(playerName?: string | null): string {
    const key = normPhotoKey(playerName);
    if (!key) return '';
    const mem = memoryPhotoCache.get(`custom:${key}`);
    if (mem) return mem;
    try {
        const stored = localStorage.getItem(CUSTOM_PHOTO_PREFIX + key) || '';
        if (stored) memoryPhotoCache.set(`custom:${key}`, stored);
        return stored;
    } catch {
        return '';
    }
}

export function setCustomPlayerPhoto(playerName: string, url: string): void {
    const key = normPhotoKey(playerName);
    if (!key) return;
    memoryPhotoCache.set(`custom:${key}`, url);
    memoryPhotoCache.set(key, url);
    try {
        if (url) {
            localStorage.setItem(CUSTOM_PHOTO_PREFIX + key, url);
        } else {
            localStorage.removeItem(CUSTOM_PHOTO_PREFIX + key);
        }
    } catch {
        // ignore storage quota errors
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent(PHOTO_EVENT, { detail: { key, url } })
        );
    }
}

function readCachedPhoto(nameKey: string): string | null {
    const custom = readCustomPlayerPhoto(nameKey);
    if (custom) return custom;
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

async function compressImageFile(file: File): Promise<{ blob: Blob; dataUrl: string }> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image file'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Invalid image file'));
            img.onload = () => {
                const maxSide = 360;
                const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                const w = Math.max(1, Math.round(img.width * scale));
                const h = Math.max(1, Math.round(img.height * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Canvas unavailable'));
                    return;
                }
                ctx.drawImage(img, 0, 0, w, h);
                const dataUrl = canvas.toDataURL('image/webp', 0.84);
                canvas.toBlob(
                    (blob) => {
                        resolve({ blob: blob || file, dataUrl });
                    },
                    'image/webp',
                    0.84
                );
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    });
}

export async function uploadPlayerPhotoFile(
    player: Player,
    file: File
): Promise<{ url: string; syncedCloud: boolean }> {
    const { blob, dataUrl } = await compressImageFile(file);
    const slug = slugifyName(player.name) || String(player.id);
    const filePath = `${slug}-${player.id}.webp`;

    let finalUrl = dataUrl;
    let syncedCloud = false;

    try {
        const { error: uploadErr } = await supabase.storage
            .from(STORAGE_BUCKET)
            .upload(filePath, blob, {
                contentType: 'image/webp',
                cacheControl: '3600',
                upsert: true,
            });

        if (!uploadErr) {
            const { data: pubData } = supabase.storage
                .from(STORAGE_BUCKET)
                .getPublicUrl(filePath);
            if (pubData?.publicUrl) {
                finalUrl = `${pubData.publicUrl}?t=${Date.now()}`;
                syncedCloud = true;
                await supabase
                    .from('players')
                    .update({ photo_url: finalUrl })
                    .eq('id', player.id);
            }
        }
    } catch {
        // keep local compressed dataUrl fallback
    }

    setCustomPlayerPhoto(player.name, finalUrl);
    return { url: finalUrl, syncedCloud };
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
            )}&gsrlimit=3&prop=pageimages|description&piprop=thumbnail&pithumbsize=330&format=json&origin=*`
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

export async function resolvePlayerPhotoAsync(playerName: string): Promise<string> {
    const clean = playerName.trim();
    if (!clean) return '';
    const key = normPhotoKey(clean);

    const cached = readCachedPhoto(key);
    if (cached !== null && cached !== '') return cached;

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
        if (url && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(PHOTO_EVENT, { detail: { key, url } }));
        }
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
    const [manifest, setManifest] = useState<PhotoManifest | null>(null);
    const [manifestLoaded, setManifestLoaded] = useState(false);
    const [customBump, setCustomBump] = useState(0);
    const [wikiUrl, setWikiUrl] = useState<string>('');
    const [candidateIndex, setCandidateIndex] = useState(0);

    // Load local public/player-photos.json manifest once
    useEffect(() => {
        let active = true;
        void loadPhotoManifest(BASE_URL).then((loaded) => {
            if (!active) return;
            setManifest(loaded);
            setManifestLoaded(true);
        });
        return () => {
            active = false;
        };
    }, []);

    // Listen for Photo Studio uploads or runtime resolution updates
    useEffect(() => {
        const key = normPhotoKey(player?.name);
        if (!key) return;
        const onPhotoUpdate = (ev: Event) => {
            const detail = (ev as CustomEvent<{ key: string; url: string }>).detail;
            if (detail?.key === key) {
                setCustomBump((n) => n + 1);
                setCandidateIndex(0);
            }
        };
        window.addEventListener(PHOTO_EVENT, onPhotoUpdate);
        return () => window.removeEventListener(PHOTO_EVENT, onPhotoUpdate);
    }, [player?.name]);

    const rawPlayer = player as (Player & Record<string, unknown>) | null | undefined;
    const customUrl = useMemo(
        () => readCustomPlayerPhoto(player?.name),
        [player?.name, customBump]
    );
    const directUrl = getDirectPlayerPhoto(player);

    // Pull bundled portrait URLs from public/player-photos.json
    const manifestUrls = useMemo(() => {
        if (!player || !manifest) return [];
        return getPhotoCandidates(
            {
                id: player.id,
                name: player.name,
                photo_local:
                    typeof rawPlayer?.photo_local === 'string'
                        ? rawPlayer.photo_local
                        : null,
            },
            manifest,
            BASE_URL
        );
    }, [player, rawPlayer?.photo_local, manifest]);

    const localRealPhotos = useMemo(
        () => manifestUrls.filter((u) => !u.toLowerCase().endsWith('.svg')),
        [manifestUrls]
    );
    const localSvgPhotos = useMemo(
        () => manifestUrls.filter((u) => u.toLowerCase().endsWith('.svg')),
        [manifestUrls]
    );

    // Only hit live Wikipedia API if no custom upload, no DB photo, and no bundled real photo exist
    useEffect(() => {
        const key = normPhotoKey(player?.name);
        if (!key || customUrl || directUrl || localRealPhotos.length > 0) {
            setWikiUrl('');
            return;
        }
        if (!manifestLoaded) return;

        const cached = readCachedPhoto(key);
        if (cached !== null) {
            setWikiUrl(cached);
            return;
        }

        let alive = true;
        setWikiUrl('');
        void resolvePlayerPhotoAsync(player!.name).then((url) => {
            if (alive && url) setWikiUrl(url);
        });
        return () => {
            alive = false;
        };
    }, [player?.id, player?.name, customUrl, directUrl, localRealPhotos.length, manifestLoaded]);

    // Priority chain: Custom upload -> DB URL -> Bundled real photo -> Cached/Wiki -> Bundled jersey SVG
    const candidates = useMemo(() => {
        const list: string[] = [];
        const add = (u?: string) => {
            if (u && !list.includes(u)) list.push(u);
        };
        add(customUrl);
        add(directUrl);
        localRealPhotos.forEach(add);
        add(wikiUrl);
        localSvgPhotos.forEach(add);
        return list;
    }, [customUrl, directUrl, localRealPhotos, wikiUrl, localSvgPhotos]);

    useEffect(() => {
        setCandidateIndex(0);
    }, [player?.id, player?.name, candidates.length]);

    const activeSrc = candidates[candidateIndex] || '';

    const team27 =
        typeof rawPlayer?.team27 === 'string' && rawPlayer.team27
            ? (rawPlayer.team27 as TeamCode)
            : undefined;
    const poolTag =
        typeof rawPlayer?.pool_tag === 'string' ? rawPlayer.pool_tag : '';

    const displayTeam = (team27 ||
        player?.team26 ||
        player?.prev_team ||
        player?.cur_team) as TeamCode | undefined;

    const accent =
        teamAccent ||
        (displayTeam && TEAM_COLORS[displayTeam] ? TEAM_COLORS[displayTeam] : '#00b8ff');
    const initials = getPlayerInitials(player?.name);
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
            <div
                className="pointer-events-none absolute inset-0 opacity-30"
                style={{
                    background: `radial-gradient(circle at 50% 24%, ${accent}66 0%, transparent 72%)`,
                }}
            />

            {activeSrc ? (
                <img
                    src={activeSrc}
                    alt={player?.name || 'Player'}
                    loading={isTinyAvatar ? 'lazy' : 'eager'}
                    referrerPolicy="no-referrer"
                    onError={() => setCandidateIndex((i) => i + 1)}
                    className="relative z-10 h-full w-full object-cover object-top"
                />
            ) : (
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

            {renderBadge && poolTag === 'withdrawn_2027' && (
                <span className="absolute top-1.5 left-1.5 z-20 rounded-sm bg-rose-600/95 px-1.5 py-0.5 font-mono text-[8px] font-black tracking-wide text-white shadow">
                    WITHDRAWN
                </span>
            )}

            {renderBadge && poolTag === 'retained_2027' && (
                <span className="absolute top-1.5 left-1.5 z-20 rounded-sm bg-emerald-600/95 px-1.5 py-0.5 font-mono text-[8px] font-black tracking-wide text-white shadow">
                    RET 27
                </span>
            )}

            {renderBadge && displayTeam && (
                <span
                    className="absolute right-1.5 bottom-1.5 z-20 rounded-sm px-1.5 py-0.5 font-mono text-[9px] font-black text-white shadow"
                    style={{ backgroundColor: TEAM_COLORS[displayTeam] || '#0f172a' }}
                >
                    {displayTeam}
                </span>
            )}
        </div>
    );
}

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