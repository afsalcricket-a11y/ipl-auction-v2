import { useMemo, useRef, useState } from 'react';
import {
    Camera,
    CheckCircle2,
    DownloadCloud,
    List,
    Search,
    Upload,
    X,
    XCircle,
} from 'lucide-react';
import { audio } from '../lib/audio';
import {
    normalizePlayerName,
    resolveBasePriceCr,
    resolveSetNumber,
} from '../store/useAuctionStore';
import {
    formatCr,
    TEAM_COLORS,
    type Player,
    type TeamCode,
} from '../types/auction';
import {
    getCountryCode,
    PlayerPhoto,
    resolvePlayerPhotoAsync,
    TeamShield,
    uploadPlayerPhotoFile,
} from './PlayerPhoto';

export type PoolTrackerTab = 'upcoming' | 'sold' | 'unsold';

export interface PoolTrackerEntry {
    player: Player;
    status: 'upcoming' | 'sold' | 'unsold';
    team?: TeamCode | null;
    price?: number;
    isRetained?: boolean;
}

interface AuctionPoolDrawerProps {
    open: boolean;
    initialTab?: PoolTrackerTab;
    entries: PoolTrackerEntry[];
    onClose: () => void;
}

type RoleFilter = 'ALL' | 'BAT' | 'WK' | 'AR' | 'BOWL';

function matchesRole(roleRaw: string | undefined, filter: RoleFilter): boolean {
    if (filter === 'ALL') return true;
    const r = (roleRaw || '').toUpperCase();
    if (filter === 'WK') return r.includes('WK');
    if (filter === 'AR') return r === 'AR' || r.includes('ALL');
    if (filter === 'BOWL') return r.includes('BOWL') || r.includes('PACE') || r.includes('SPIN');
    return r === 'BAT' || (r.includes('BAT') && !r.includes('WK'));
}

function cleanFileStem(filename: string): string {
    return filename
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

export function AuctionPoolDrawer({
    open,
    initialTab = 'upcoming',
    entries,
    onClose,
}: AuctionPoolDrawerProps) {
    const [tab, setTab] = useState<PoolTrackerTab>(initialTab);
    const [query, setQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
    const [setFilter, setSetFilter] = useState<number | 'ALL'>('ALL');
    const [soldSort, setSoldSort] = useState<'price' | 'name'>('price');
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [uploadingPid, setUploadingPid] = useState<string | null>(null);
    const [batchBusy, setBatchBusy] = useState(false);

    const singleFileRef = useRef<HTMLInputElement>(null);
    const bulkFileRef = useRef<HTMLInputElement>(null);
    const targetPlayerRef = useRef<Player | null>(null);

    const counts = useMemo(() => {
        let upcoming = 0;
        let sold = 0;
        let unsold = 0;
        for (const e of entries) {
            if (e.status === 'upcoming') upcoming++;
            else if (e.status === 'sold') sold++;
            else unsold++;
        }
        return { upcoming, sold, unsold };
    }, [entries]);

    const availableSets = useMemo(() => {
        const s = new Set<number>();
        for (const e of entries) {
            s.add(resolveSetNumber(e.player));
        }
        return Array.from(s).sort((a, b) => a - b);
    }, [entries]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = entries.filter((e) => {
            if (e.status !== tab) return false;
            if (!matchesRole(e.player.role, roleFilter)) return false;
            if (setFilter !== 'ALL' && resolveSetNumber(e.player) !== setFilter) return false;
            if (q) {
                const hay = `${e.player.name} ${e.player.country} ${e.team || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (tab === 'sold') {
            return list.sort((a, b) =>
                soldSort === 'price'
                    ? Number(b.price ?? 0) - Number(a.price ?? 0)
                    : a.player.name.localeCompare(b.player.name)
            );
        }
        return list.sort(
            (a, b) =>
                resolveSetNumber(a.player) - resolveSetNumber(b.player) ||
                Number(b.player.rating ?? 80) - Number(a.player.rating ?? 80)
        );
    }, [entries, tab, query, roleFilter, setFilter, soldSort]);

    if (!open) return null;

    const triggerSingleUpload = (player: Player) => {
        targetPlayerRef.current = player;
        singleFileRef.current?.click();
    };

    const handleSingleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const pl = targetPlayerRef.current;
        e.target.value = '';
        if (!file || !pl) return;

        setUploadingPid(String(pl.id));
        setStatusMsg(`Uploading photo for ${pl.name}...`);
        try {
            const { syncedCloud } = await uploadPlayerPhotoFile(pl, file);
            setStatusMsg(
                syncedCloud
                    ? `Uploaded ${pl.name} to Supabase (visible to all friends)`
                    : `Saved ${pl.name} photo locally`
            );
        } catch (err: any) {
            setStatusMsg(err?.message || `Failed to upload photo for ${pl.name}`);
        } finally {
            setUploadingPid(null);
        }
    };

    // Match multiple files like "Virat Kohli.jpg", "ms_dhoni.png" automatically to players
    const handleBulkFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (!files.length) return;

        setBatchBusy(true);
        let matched = 0;
        let cloudCount = 0;

        try {
            const byNormName = new Map<string, Player>();
            for (const entry of entries) {
                byNormName.set(normalizePlayerName(entry.player.name), entry.player);
            }

            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const stem = cleanFileStem(file.name);
                let player = byNormName.get(stem);
                if (!player) {
                    for (const [norm, pl] of byNormName.entries()) {
                        if (norm.includes(stem) || stem.includes(norm)) {
                            player = pl;
                            break;
                        }
                    }
                }
                if (!player) continue;

                setStatusMsg(`Uploading ${i + 1}/${files.length}: ${player.name}...`);
                const res = await uploadPlayerPhotoFile(player, file);
                matched++;
                if (res.syncedCloud) cloudCount++;
            }

            setStatusMsg(
                matched > 0
                    ? `Uploaded ${matched}/${files.length} matched player photo(s)${cloudCount > 0 ? ` (${cloudCount} synced to Supabase)` : ''
                    }.`
                    : 'No filenames matched player names. Name files like "Virat Kohli.png".'
            );
        } finally {
            setBatchBusy(false);
        }
    };

    const handleAutoFetchAllPhotos = async () => {
        if (batchBusy) return;
        setBatchBusy(true);
        let found = 0;
        const uniquePlayers: Player[] = [];
        const seen = new Set<string>();
        for (const e of entries) {
            const k = normalizePlayerName(e.player.name);
            if (!seen.has(k)) {
                seen.add(k);
                uniquePlayers.push(e.player);
            }
        }

        try {
            const batchSize = 5;
            for (let i = 0; i < uniquePlayers.length; i += batchSize) {
                const slice = uniquePlayers.slice(i, i + batchSize);
                const results = await Promise.all(
                    slice.map((p) => resolvePlayerPhotoAsync(p.name))
                );
                found += results.filter(Boolean).length;
                setStatusMsg(
                    `Fetching player portraits: ${Math.min(i + batchSize, uniquePlayers.length)}/${uniquePlayers.length
                    } checked (${found} loaded)...`
                );
            }
            setStatusMsg(
                `Done! Loaded ${found}/${uniquePlayers.length} portraits. Click the camera icon on any player to upload custom photos.`
            );
        } finally {
            setBatchBusy(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                className="ipl-panel-accent flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* HIDDEN FILE INPUTS FOR SINGLE & BULK UPLOAD */}
                <input
                    ref={singleFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleSingleFileChange}
                />
                <input
                    ref={bulkFileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleBulkFilesChange}
                />

                {/* MODAL HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3898ff]/35 bg-[#07193c] px-4 py-3">
                    <div>
                        <div className="font-mono text-[10px] font-black tracking-widest text-[#00b8ff] uppercase">
                            LIVE AUCTION POOL TRACKER &amp; PHOTO STUDIO
                        </div>
                        <h3 className="font-broadcast text-3xl leading-none font-bold text-white">
                            UPCOMING · SOLD · UNSOLD
                        </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            disabled={batchBusy}
                            onClick={() => {
                                audio.click();
                                bulkFileRef.current?.click();
                            }}
                            title='Select multiple image files named after players (e.g. "Virat Kohli.jpg")'
                            className="hud-btn-secondary inline-flex items-center gap-1.5 border-[#f5c542]/55 px-3 py-1.5 font-mono text-[10px] text-[#f5c542]"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            BULK UPLOAD PHOTOS
                        </button>
                        <button
                            type="button"
                            disabled={batchBusy}
                            onClick={() => {
                                audio.click();
                                void handleAutoFetchAllPhotos();
                            }}
                            className="hud-btn-secondary inline-flex items-center gap-1.5 border-[#00b8ff]/55 px-3 py-1.5 font-mono text-[10px] text-[#00b8ff]"
                        >
                            <DownloadCloud className="h-3.5 w-3.5" />
                            {batchBusy ? 'SYNCING...' : 'AUTO-FETCH ALL'}
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="hud-btn-secondary p-1.5 text-slate-300 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* PRIMARY TABS: UPCOMING / SOLD / UNSOLD */}
                <div className="grid grid-cols-3 border-b border-[#3898ff]/25 bg-[#051230] font-mono text-xs font-black">
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setTab('upcoming');
                        }}
                        className={`flex items-center justify-center gap-2 py-2.5 uppercase transition ${tab === 'upcoming'
                                ? 'border-b-2 border-[#00b8ff] bg-[#0a2352] text-[#00b8ff]'
                                : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        <List className="h-3.5 w-3.5" />
                        UPCOMING ({counts.upcoming})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setTab('sold');
                        }}
                        className={`flex items-center justify-center gap-2 py-2.5 uppercase transition ${tab === 'sold'
                                ? 'border-b-2 border-emerald-400 bg-emerald-950/40 text-emerald-300'
                                : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        SOLD ({counts.sold})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            audio.click();
                            setTab('unsold');
                        }}
                        className={`flex items-center justify-center gap-2 py-2.5 uppercase transition ${tab === 'unsold'
                                ? 'border-b-2 border-rose-400 bg-rose-950/35 text-rose-300'
                                : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        <XCircle className="h-3.5 w-3.5" />
                        UNSOLD ({counts.unsold})
                    </button>
                </div>

                {statusMsg && (
                    <div className="border-b border-[#3898ff]/25 bg-[#0a2352]/90 px-4 py-1.5 font-mono text-[11px] font-bold text-[#ffe07d]">
                        {statusMsg}
                    </div>
                )}

                {/* SEARCH, ROLE & SET FILTER BAR */}
                <div className="flex flex-wrap items-center gap-2 border-b border-[#3898ff]/20 bg-[#040d21]/90 px-4 py-2.5">
                    <div className="relative min-w-[180px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search player, country, or team..."
                            className="w-full rounded-sm border border-[#3898ff]/35 bg-[#061533] py-1.5 pr-3 pl-8 text-xs font-semibold text-white outline-none focus:border-[#00b8ff]"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1 font-mono text-[10px] font-black">
                        {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as RoleFilter[]).map((rf) => (
                            <button
                                key={rf}
                                type="button"
                                onClick={() => setRoleFilter(rf)}
                                className={`rounded-sm border px-2 py-1 ${roleFilter === rf
                                        ? 'border-[#00b8ff] bg-[#00b8ff]/20 text-[#00b8ff]'
                                        : 'border-white/10 bg-[#061533] text-slate-400 hover:text-white'
                                    }`}
                            >
                                {rf}
                            </button>
                        ))}
                    </div>

                    <select
                        value={setFilter}
                        onChange={(e) =>
                            setSetFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                        }
                        className="rounded-sm border border-[#3898ff]/35 bg-[#061533] px-2 py-1 font-mono text-[10px] font-bold text-white outline-none"
                    >
                        <option value="ALL">ALL SETS</option>
                        {availableSets.map((s) => (
                            <option key={s} value={s}>
                                SET {s}
                            </option>
                        ))}
                    </select>

                    {tab === 'sold' && (
                        <button
                            type="button"
                            onClick={() => setSoldSort((s) => (s === 'price' ? 'name' : 'price'))}
                            className="hud-btn-secondary px-2.5 py-1 font-mono text-[10px]"
                        >
                            SORT: {soldSort === 'price' ? 'HIGHEST ₹' : 'A–Z'}
                        </button>
                    )}
                </div>

                {/* PLAYER GRID */}
                <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filtered.length === 0 ? (
                        <div className="col-span-full py-14 text-center font-mono text-xs text-[var(--text-muted)]">
                            No players found in {tab.toUpperCase()} for the selected filter.
                        </div>
                    ) : (
                        filtered.map((entry) => {
                            const p = entry.player;
                            const pidStr = String(p.id);
                            const baseCr = resolveBasePriceCr(p);
                            const setNo = resolveSetNumber(p);
                            const isBusy = uploadingPid === pidStr;

                            return (
                                <div
                                    key={`${tab}-${pidStr}`}
                                    className="hud-tile flex items-center justify-between gap-2.5 p-2.5"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <div className="relative">
                                            <PlayerPhoto
                                                player={p}
                                                teamAccent={
                                                    entry.team
                                                        ? TEAM_COLORS[entry.team]
                                                        : undefined
                                                }
                                                className="h-12 w-12"
                                                showBadge={false}
                                            />
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => triggerSingleUpload(p)}
                                                title={`Upload custom photo for ${p.name}`}
                                                className="absolute -right-1 -bottom-1 z-30 rounded-sm border border-[#00b8ff]/70 bg-[#041024] p-1 text-[#00b8ff] shadow hover:bg-[#00b8ff] hover:text-[#041024]"
                                            >
                                                <Camera className="h-2.5 w-2.5" />
                                            </button>
                                        </div>

                                        <div className="min-w-0">
                                            <div className="truncate text-xs font-extrabold text-white">
                                                {p.name}
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[9px] text-[var(--text-muted)]">
                                                <span className="rounded-sm bg-[#f5c542]/15 px-1 text-[#f5c542]">
                                                    {p.role}
                                                </span>
                                                <span>{getCountryCode(p.country)}</span>
                                                <span>· S{setNo}</span>
                                                <span>· OVR {p.rating ?? 80}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="shrink-0 text-right font-mono">
                                        {tab === 'sold' && entry.team ? (
                                            <div className="flex flex-col items-end gap-0.5">
                                                <div className="flex items-center gap-1">
                                                    <TeamShield team={entry.team} size="xs" />
                                                    <span className="tabular-nums text-xs font-black text-emerald-400">
                                                        {formatCr(entry.price ?? 0)}
                                                    </span>
                                                </div>
                                                <span className="text-[9px] text-slate-400">
                                                    {entry.isRetained ? 'RETAINED' : 'SOLD'}
                                                </span>
                                            </div>
                                        ) : tab === 'unsold' ? (
                                            <div className="flex flex-col items-end">
                                                <span className="rounded-sm bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black text-rose-300">
                                                    UNSOLD
                                                </span>
                                                <span className="mt-0.5 tabular-nums text-[10px] text-slate-400">
                                                    Base {formatCr(baseCr)}
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-end">
                                                <span className="tabular-nums text-xs font-black text-[#f5c542]">
                                                    {formatCr(baseCr)}
                                                </span>
                                                <span className="text-[9px] text-[#00b8ff]">
                                                    BASE
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}