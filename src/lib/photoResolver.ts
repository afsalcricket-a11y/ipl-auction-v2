export interface PhotoPlayerLike {
    id?: string | number | null;
    name?: string | null;
    photo_local?: string | null;
    photo_url?: string | null;
    avatar_url?: string | null;
    image_url?: string | null;
    [key: string]: unknown;
}

export type PhotoManifest = Record<string, string[]>;

let cachedManifest: PhotoManifest | null = null;
let inflightManifest: Promise<PhotoManifest> | null = null;

export function normalizePhotoKey(name?: string | null): string {
    return (name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

export async function loadPhotoManifest(baseUrl = './'): Promise<PhotoManifest> {
    if (cachedManifest) return cachedManifest;
    if (inflightManifest) return inflightManifest;

    const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const request: Promise<PhotoManifest> = fetch(`${base}player-photos.json`, { cache: 'force-cache' })
        .then((res): Promise<unknown> => (res.ok ? res.json() : Promise.resolve({})))
        .catch((): unknown => ({}))
        .then((data): PhotoManifest => {
            const normalized: PhotoManifest =
                data && typeof data === 'object' && !Array.isArray(data)
                    ? (data as PhotoManifest)
                    : {};
            cachedManifest = normalized;
            return normalized;
        })
        .finally(() => {
            inflightManifest = null;
        });

    inflightManifest = request;
    return request;
}

export function getPhotoCandidates(
    player: PhotoPlayerLike | null | undefined,
    manifest?: PhotoManifest | null,
    baseUrl = './'
): string[] {
    if (!player) return [];
    const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const urls: string[] = [];

    const pushUrl = (val: unknown) => {
        if (typeof val !== 'string') return;
        const trimmed = val.trim();
        if (!trimmed) return;
        const resolved = trimmed.startsWith('./') ? `${base}${trimmed.slice(2)}` : trimmed;
        if (!urls.includes(resolved)) urls.push(resolved);
    };

    // 1. Local bundled portrait from public/player-photos.json
    const map = manifest ?? cachedManifest;
    if (map) {
        if (player.id !== undefined && player.id !== null) {
            const byId = map[`id:${String(player.id)}`];
            if (Array.isArray(byId)) byId.forEach(pushUrl);
        }
        const byName = map[normalizePhotoKey(player.name)];
        if (Array.isArray(byName)) byName.forEach(pushUrl);
    }

    // 2. Database / direct photo fields as fallback
    pushUrl(player.photo_local);
    pushUrl(player.photo_url);
    pushUrl(player.avatar_url);
    pushUrl(player.image_url);

    return urls;
}