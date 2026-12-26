import { useId } from 'react';
import { TEAM_COLORS, type Player, type TeamCode } from '../types/auction';

// Keep all legacy helper exports as safe no-ops so existing imports never break the build
export function readCustomPlayerPhoto(_playerName?: string | null): string {
    return '';
}

export function setCustomPlayerPhoto(_playerName: string, _url: string): void {
    // Disabled in copyright-safe jersey avatar mode
}

export async function uploadPlayerPhotoFile(
    _player: Player,
    _file: File
): Promise<{ url: string; syncedCloud: boolean }> {
    return { url: '', syncedCloud: false };
}

export async function resolvePlayerPhotoAsync(_playerName: string): Promise<string> {
    return '';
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

function getRoleShort(role?: string | null): string {
    const r = (role || '').toUpperCase();
    if (r.includes('WK')) return 'WK';
    if (r === 'AR' || r.includes('ALL')) return 'AR';
    if (r.includes('SPIN')) return 'SPIN';
    if (r.includes('PACE')) return 'PACE';
    if (r.includes('BOWL')) return 'BOWL';
    return 'BAT';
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
    const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
    const rawPlayer = player as (Player & Record<string, unknown>) | null | undefined;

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
    const countryCode = getCountryCode(player?.country);
    const roleTag = getRoleShort(player?.role);
    const isTinyAvatar = /\b(h-7|h-8|h-9|h-10)\b/.test(className);
    const renderBadge = showBadge ?? !isTinyAvatar;
    const gradId = `jg_${uid}`;
    const sheenId = `js_${uid}`;

    return (
        <div
            className={`portrait-grid relative shrink-0 overflow-hidden rounded-sm border bg-[#051029] ${className}`}
            style={{
                borderColor: `${accent}88`,
                boxShadow: `inset 0 -22px 32px -12px ${accent}55`,
            }}
            aria-label={player?.name || 'Player'}
        >
            <div
                className="pointer-events-none absolute inset-0 opacity-35"
                style={{
                    background: `radial-gradient(circle at 50% 24%, ${accent}77 0%, transparent 72%)`,
                }}
            />

            <div className="relative z-10 flex h-full w-full flex-col items-center justify-end overflow-hidden pt-1">
                <svg
                    viewBox="0 0 120 120"
                    className="h-full w-full drop-shadow-md"
                    aria-hidden="true"
                >
                    <defs>
                        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={accent} stopOpacity="0.96" />
                            <stop offset="100%" stopColor="#041024" stopOpacity="0.98" />
                        </linearGradient>
                        <linearGradient id={sheenId} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
                            <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
                        </linearGradient>
                    </defs>

                    {/* Player crest / head silhouette */}
                    <circle
                        cx="60"
                        cy="34"
                        r="19"
                        fill="#0b1d45"
                        stroke={accent}
                        strokeWidth="2.5"
                    />
                    <circle
                        cx="60"
                        cy="34"
                        r="15.5"
                        fill="none"
                        stroke="#f5c542"
                        strokeOpacity="0.35"
                        strokeWidth="1"
                    />

                    {/* Broadcast jersey torso */}
                    <path
                        d="M16 118 C18 79, 34 62, 60 62 C86 62, 102 79, 104 118 Z"
                        fill={`url(#${gradId})`}
                        stroke={accent}
                        strokeWidth="2"
                    />
                    <path
                        d="M16 118 C18 79, 34 62, 60 62 C86 62, 102 79, 104 118 Z"
                        fill={`url(#${sheenId})`}
                    />

                    {/* Shoulder & V-neck gold trim */}
                    <path
                        d="M31 74 L42 66 M89 74 L78 66"
                        stroke="#f5c542"
                        strokeOpacity="0.7"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                    <path
                        d="M46 63 L60 78 L74 63"
                        fill="none"
                        stroke="#f5c542"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />

                    {/* Player initials */}
                    <text
                        x="60"
                        y={isTinyAvatar ? '41' : '39'}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={isTinyAvatar ? '19' : '15'}
                        fontWeight="900"
                        fontFamily="monospace"
                    >
                        {initials}
                    </text>

                    {/* Country & Role tag on medium/large portraits */}
                    {!isTinyAvatar && (
                        <>
                            <text
                                x="60"
                                y="97"
                                textAnchor="middle"
                                fill="#f5c542"
                                fontSize="11"
                                fontWeight="900"
                                fontFamily="monospace"
                            >
                                {countryCode}
                            </text>
                            <text
                                x="60"
                                y="110"
                                textAnchor="middle"
                                fill="#cbd5e1"
                                fontSize="8.5"
                                fontWeight="800"
                                fontFamily="monospace"
                            >
                                {roleTag}
                            </text>
                        </>
                    )}
                </svg>
            </div>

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