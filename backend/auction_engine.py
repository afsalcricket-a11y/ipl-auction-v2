import asyncio
import hashlib
import logging
import os
import random
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import HTTPException
from supabase import Client

try:
    from models import next_bid_increment
except Exception:
    def next_bid_increment(current_bid: float) -> float:
        if current_bid < 1.0:
            return 0.1
        if current_bid < 2.0:
            return 0.2
        if current_bid < 5.0:
            return 0.25
        if current_bid < 10.0:
            return 0.5
        return 1.0


logger = logging.getLogger("auction_engine")

ALL_TEAMS = ["CSK", "MI", "RCB", "KKR", "DC", "SRH", "RR", "PBKS", "GT", "LSG"]

MAX_RETENTIONS = 6
MAX_SQUAD_SIZE = 25
MIN_SQUAD_TARGET = 18
MAX_OVERSEAS = 8
UNCAPPED_COST = 4.0

ROLE_TARGETS: Dict[str, int] = {
    "WK": 2,
    "BAT": 6,
    "AR": 5,
    "BOWL": 7,
}

RET_PLANS: Dict[str, List[float]] = {
    "18_14_11_18_14_8": [18.0, 14.0, 11.0, 18.0, 14.0, 8.0],
    "18_14_11": [18.0, 14.0, 11.0, 18.0, 14.0, 4.0],
    "18_14_8": [18.0, 14.0, 8.0, 18.0, 14.0, 4.0],
}


def get_slabs(room: Optional[Dict[str, Any]]) -> List[float]:
    plan = (room or {}).get("ret_plan") or "18_14_11_18_14_8"
    return RET_PLANS.get(plan, RET_PLANS["18_14_11_18_14_8"])


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime) -> str:
    return dt.isoformat()


def parse_ts(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    try:
        dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def normalize_role(player: Dict[str, Any]) -> str:
    raw = str(
        player.get("role")
        or player.get("pos")
        or player.get("category")
        or "BAT"
    ).strip().upper()
    if "WK" in raw or "KEEP" in raw:
        return "WK"
    if "AR" in raw or "ALL" in raw:
        return "AR"
    if "BOWL" in raw or "PACE" in raw or "SPIN" in raw or "FAST" in raw:
        return "BOWL"
    return "BAT"


def is_overseas(player: Dict[str, Any]) -> bool:
    country = str(player.get("country") or "India").strip().lower()
    return country not in ("india", "ind", "")


def get_orig_team(player: Dict[str, Any]) -> Optional[str]:
    for key in ("team26", "cur_team", "prev_team", "ipl_team"):
        val = player.get(key)
        if val:
            clean = str(val).strip().upper()
            if clean in ALL_TEAMS:
                return clean
    return None


def is_uncapped(player: Dict[str, Any]) -> bool:
    if player.get("is_uncapped") is not None:
        return bool(player.get("is_uncapped"))
    if player.get("uncapped") is not None:
        return bool(player.get("uncapped"))
    cap = str(player.get("capped") or "").strip().lower()
    if cap == "uncapped":
        return True
    if cap == "capped":
        return False
    base = float(player.get("base") or 0.2)
    set_ord = int(player.get("set_order") or 10)
    return (not is_overseas(player)) and base <= 0.30 and set_ord >= 7


def estimate_rating(player: Dict[str, Any]) -> float:
    for key in ("rating", "ovr", "overall"):
        if player.get(key) is not None:
            try:
                return float(player[key])
            except Exception:
                pass
    base = float(player.get("base") or 0.2)
    set_ord = int(player.get("set_order") or 10)
    if set_ord <= 1:
        return 94.0 if base >= 2.0 else 91.0
    if set_ord == 2:
        return 91.0 if base >= 2.0 else 88.0
    if set_ord <= 4:
        return 87.0 if base >= 1.5 else 83.0
    if set_ord <= 6:
        return 82.0 if base >= 1.0 else 78.0
    if base >= 1.0:
        return 79.0
    if base >= 0.5:
        return 76.0
    return 72.0


def team_variance(code: str, team: str, pid: int) -> float:
    """Deterministic +/-12% franchise personality variance."""
    digest = hashlib.md5(f"{code}:{team}:{pid}".encode()).hexdigest()
    frac = int(digest[:4], 16) / 65535.0
    return 0.88 + (frac * 0.24)


def base_fair_value(player: Dict[str, Any]) -> float:
    rating = estimate_rating(player)
    base = float(player.get("base") or 0.2)
    if rating >= 93:
        est = 16.5
    elif rating >= 90:
        est = 12.5
    elif rating >= 86:
        est = 8.5
    elif rating >= 82:
        est = 5.2
    elif rating >= 78:
        est = 2.6
    elif rating >= 75:
        est = 1.2
    else:
        est = 0.5
    return max(base, est)


class AuctionEngine:
    def __init__(self, sb: Client):
        self.sb = sb
        self._locks: Dict[str, asyncio.Lock] = {}
        self._closed_lots: Dict[str, Set[int]] = {}
        self._known_human_teams: Dict[str, Set[str]] = {}
        self._v2_rooms: Set[str] = set()
        self._lot_opened_at: Dict[str, Tuple[int, datetime]] = {}
        self._rtm_opened_at: Dict[str, Tuple[int, int, datetime]] = {}
        self._last_bid_at: Dict[str, datetime] = {}
        self._players_cache: Dict[int, Dict[str, Any]] = {}
        self._task: Optional[asyncio.Task] = None
        self.ai_enabled = os.getenv("AI_ENABLED", "false").lower() == "true"

    def lock_for(self, code: str) -> asyncio.Lock:
        if code not in self._locks:
            self._locks[code] = asyncio.Lock()
        return self._locks[code]

    async def start(self):
        await self._load_players_cache()
        self._task = asyncio.create_task(self._loop())

    async def stop(self):
        if self._task:
            self._task.cancel()

    async def _load_players_cache(self):
        res = await asyncio.to_thread(
            lambda: self.sb.table("players").select("*").limit(1000).execute()
        )
        self._players_cache = {p["id"]: p for p in (res.data or [])}

    def _ensure_players_cache_sync(self):
        if not self._players_cache:
            res = self.sb.table("players").select("*").limit(1000).execute()
            self._players_cache = {p["id"]: p for p in (res.data or [])}

    def _get_room(self, code: str) -> Optional[Dict[str, Any]]:
        res = self.sb.table("rooms").select("*").eq("code", code).execute()
        return res.data[0] if res.data else None

    def _is_v2_room_sync(self, code: str, room: Optional[Dict[str, Any]] = None) -> bool:
        """Detect ipl-auction-v2 rooms so the backend loop never collides with the v2 frontend."""
        if code in self._v2_rooms:
            return True
        if room and (room.get("title") or room.get("cur_player") is not None):
            self._v2_rooms.add(code)
            return True
        try:
            chk = (
                self.sb.table("room_members")
                .select("uid")
                .eq("room_code", code)
                .limit(1)
                .execute()
            )
            if chk.data:
                self._v2_rooms.add(code)
                return True
        except Exception:
            pass
        return False

    def _is_ai_room(self, room: Optional[Dict[str, Any]]) -> bool:
        if not room:
            return False
        mode = (room.get("mode") or "").strip().lower()
        return self.ai_enabled or bool(room.get("ai_enabled")) or "ai" in mode

    def _is_retention_mode(self, room: Optional[Dict[str, Any]]) -> bool:
        if not room:
            return False
        mode = (room.get("mode") or "").strip().lower()
        return mode in ("m2", "m2_ai", "ai_ret") or room.get("phase") == "retention"

    def _active_teams(self, code: str) -> Set[str]:
        mem_res = (
            self.sb.table("members")
            .select("team")
            .eq("room", code)
            .eq("removed", False)
            .execute()
        )
        return {m["team"] for m in (mem_res.data or []) if m.get("team") in ALL_TEAMS}

    def _post_chat_sync(self, code: str, name: str, msg: str) -> None:
        try:
            self.sb.table("chat").insert({"room": code, "name": name, "msg": msg}).execute()
        except Exception as exc:
            logger.warning("Chat notice skipped for %s: %s", code, exc)

    def _lock_team_retention_sync(self, code: str, team: str) -> None:
        try:
            chk = (
                self.sb.table("ret_lock")
                .select("team")
                .eq("room", code)
                .eq("team", team)
                .limit(1)
                .execute()
            )
            if not chk.data:
                self.sb.table("ret_lock").insert({"room": code, "team": team}).execute()
        except Exception:
            pass

    def _detect_ai_handover_sync(self, room: Dict[str, Any]) -> None:
        code = room["code"]
        current_humans = self._active_teams(code)
        prev_humans = self._known_human_teams.get(code)
        if prev_humans is None:
            self._known_human_teams[code] = set(current_humans)
            return

        newly_claimed = current_humans - prev_humans
        self._known_human_teams[code] = set(current_humans)

        for team in sorted(newly_claimed):
            self._lock_team_retention_sync(code, team)
            try:
                mem_res = (
                    self.sb.table("members")
                    .select("name")
                    .eq("room", code)
                    .eq("team", team)
                    .eq("removed", False)
                    .limit(1)
                    .execute()
                )
                m_name = mem_res.data[0]["name"] if mem_res.data else "A player"
                self._post_chat_sync(
                    code,
                    "🤖 AI HANDOVER",
                    f"{m_name} joined mid-auction and took control of {team} from AI!",
                )
            except Exception as exc:
                logger.warning("AI handover notice skipped for %s/%s: %s", code, team, exc)

    # -------------------- SQUAD & AI VALUATION HELPERS --------------------

    def _load_all_team_stats_sync(self, code: str) -> Dict[str, Dict[str, Any]]:
        self._ensure_players_cache_sync()
        rt_res = self.sb.table("room_teams").select("*").eq("room", code).execute()
        rt_map = {r["team"]: r for r in (rt_res.data or []) if r.get("team") in ALL_TEAMS}

        rp_res = (
            self.sb.table("room_players")
            .select("pid,team,status")
            .eq("room", code)
            .in_("status", ["sold", "retained"])
            .execute()
        )
        rp_rows = rp_res.data or []

        ret_res = (
            self.sb.table("retention")
            .select("team")
            .eq("room", code)
            .eq("choice", "retain")
            .execute()
        )
        ret_counts: Dict[str, int] = {t: 0 for t in ALL_TEAMS}
        for row in ret_res.data or []:
            tm = row.get("team")
            if tm in ret_counts:
                ret_counts[tm] += 1

        stats_map: Dict[str, Dict[str, Any]] = {}
        for t in ALL_TEAMS:
            rt = rt_map.get(t, {})
            purse = float(rt["purse"]) if rt.get("purse") is not None else 120.0
            rtm = (
                int(rt["rtm"])
                if rt.get("rtm") is not None
                else max(0, MAX_RETENTIONS - ret_counts[t])
            )
            stats_map[t] = {
                "purse": purse,
                "squad": 0,
                "overseas": 0,
                "rtm": rtm,
                "roles": {"WK": 0, "BAT": 0, "AR": 0, "BOWL": 0},
            }

        for r in rp_rows:
            tm = r.get("team")
            if tm not in stats_map:
                continue
            st = stats_map[tm]
            st["squad"] += 1
            p = self._players_cache.get(r["pid"])
            if p:
                role = normalize_role(p)
                st["roles"][role] = st["roles"].get(role, 0) + 1
                if is_overseas(p):
                    st["overseas"] += 1

        return stats_map

    def _team_stats(self, code: str, team: str) -> Dict[str, Any]:
        return self._load_all_team_stats_sync(code).get(
            team,
            {
                "purse": 120.0,
                "squad": 0,
                "overseas": 0,
                "rtm": 0,
                "roles": {"WK": 0, "BAT": 0, "AR": 0, "BOWL": 0},
            },
        )

    def _can_acquire_stats(
        self, stats: Dict[str, Any], player: Dict[str, Any], price: float
    ) -> Optional[str]:
        if stats["purse"] < price:
            return f"Insufficient purse (₹{stats['purse']:.2f} Cr left)"
        if stats["squad"] >= MAX_SQUAD_SIZE:
            return "Squad full (25/25)"
        if is_overseas(player) and stats["overseas"] >= MAX_OVERSEAS:
            return "Overseas limit reached (8/8)"
        return None

    def _can_acquire(
        self, room: Dict[str, Any], team: str, player: Dict[str, Any], price: float
    ) -> Optional[str]:
        stats = self._team_stats(room["code"], team)
        return self._can_acquire_stats(stats, player, price)

    def _evaluate_ai_max_bid(
        self,
        code: str,
        team: str,
        stats: Dict[str, Any],
        player: Dict[str, Any],
        max_cap: float = 0.0,
    ) -> float:
        """Smart IPL-owner valuation balancing roles, overseas cap, and purse."""
        if stats["squad"] >= MAX_SQUAD_SIZE:
            return 0.0
        os_flag = is_overseas(player)
        if os_flag and stats["overseas"] >= MAX_OVERSEAS:
            return 0.0

        base_price = float(player.get("base") or 0.2)
        slots_after = max(0, MIN_SQUAD_TARGET - stats["squad"] - 1)
        affordable = round(max(0.0, stats["purse"] - (slots_after * 0.30)), 2)
        if affordable < base_price:
            return 0.0

        role = normalize_role(player)
        have_role = stats["roles"].get(role, 0)
        target_role = ROLE_TARGETS.get(role, 5)

        if have_role == 0 and role in ("WK", "AR"):
            need_mult = 1.25
        elif have_role < target_role * 0.5:
            need_mult = 1.15
        elif have_role < target_role:
            need_mult = 1.00
        elif have_role == target_role:
            need_mult = 0.62
        else:
            need_mult = 0.25

        rating = estimate_rating(player)
        if os_flag and stats["overseas"] >= 6 and rating < 85:
            need_mult *= 0.45

        slots_left = max(1, MIN_SQUAD_TARGET - stats["squad"])
        avg_per_slot = stats["purse"] / slots_left
        purse_factor = min(1.25, max(0.55, avg_per_slot / 4.5))

        raw_val = (
            base_fair_value(player)
            * need_mult
            * purse_factor
            * team_variance(code, team, int(player["id"]))
        )

        if get_orig_team(player) == team:
            raw_val *= 1.08

        capped = min(affordable, raw_val)
        if max_cap > 0:
            capped = min(capped, max_cap)

        return round(int(capped * 20) / 20.0, 2)

    def _get_retained_pids_sync(self, code: str) -> Set[int]:
        res = (
            self.sb.table("retention")
            .select("pid")
            .eq("room", code)
            .eq("choice", "retain")
            .execute()
        )
        return {int(r["pid"]) for r in (res.data or []) if r.get("pid") is not None}

    # -------------------- AI AUTO-RETENTION & SEEDING --------------------

    def _run_ai_retentions_sync(
        self,
        room: Dict[str, Any],
        pool_players: List[Dict[str, Any]],
        existing_ret_by_team: Dict[str, List[int]],
    ) -> Dict[str, List[Tuple[int, float]]]:
        """
        AI franchises automatically retain a balanced 3-5 player core from their
        previous IPL squad, keeping healthy auction purse + 1-3 RTM cards.
        """
        code = room["code"]
        human_teams = self._active_teams(code)
        slabs = get_slabs(room)
        taken_pids: Set[int] = {
            pid for plist in existing_ret_by_team.values() for pid in plist
        }
        ai_picked_map: Dict[str, List[Tuple[int, float]]] = {}
        summary_lines: List[str] = []

        for ai_team in ALL_TEAMS:
            if ai_team in human_teams:
                continue
            if existing_ret_by_team.get(ai_team):
                self._lock_team_retention_sync(code, ai_team)
                continue

            candidates = [
                p
                for p in pool_players
                if p["id"] not in taken_pids and get_orig_team(p) == ai_team
            ]

            def score_p(p: Dict[str, Any]) -> float:
                s = estimate_rating(p)
                if not is_overseas(p):
                    s += 3.5
                if normalize_role(p) in ("AR", "WK"):
                    s += 2.5
                return s

            candidates.sort(key=score_p, reverse=True)

            picked: List[Tuple[Dict[str, Any], float]] = []
            purse = 120.0
            capped_idx = 0
            os_cnt = 0
            role_cnt = {"WK": 0, "BAT": 0, "AR": 0, "BOWL": 0}

            for p in candidates:
                if len(picked) >= 5:
                    break
                os_flag = is_overseas(p)
                if os_flag and os_cnt >= 2:
                    continue
                role = normalize_role(p)
                if role_cnt.get(role, 0) >= 2:
                    continue

                uncapped = is_uncapped(p)
                if uncapped:
                    cost = UNCAPPED_COST
                else:
                    if capped_idx >= len(slabs):
                        continue
                    cost = slabs[capped_idx]

                fair = base_fair_value(p) * team_variance(code, ai_team, int(p["id"]))
                if fair < cost * 0.78:
                    continue
                if purse - cost < 48.0:
                    continue

                picked.append((p, cost))
                purse = round(purse - cost, 2)
                if not uncapped:
                    capped_idx += 1
                if os_flag:
                    os_cnt += 1
                role_cnt[role] = role_cnt.get(role, 0) + 1

            ai_picked_map[ai_team] = [(int(p["id"]), cost) for p, cost in picked]
            for p, _ in picked:
                pid = int(p["id"])
                taken_pids.add(pid)
                try:
                    self.sb.table("retention").insert(
                        {"room": code, "team": ai_team, "pid": pid, "choice": "retain"}
                    ).execute()
                except Exception:
                    pass

            self._lock_team_retention_sync(code, ai_team)
            rtm_left = max(0, MAX_RETENTIONS - len(picked))
            if picked:
                names = ", ".join(p.get("name", f"#{p['id']}") for p, _ in picked)
                summary_lines.append(f"{ai_team}: {names} (₹{purse:.1f}Cr, {rtm_left} RTM)")

        if summary_lines:
            self._post_chat_sync(
                code,
                "🤖 AI RETENTIONS",
                "AI franchises locked retentions — " + " | ".join(summary_lines[:5]),
            )
            if len(summary_lines) > 5:
                self._post_chat_sync(
                    code, "🤖 AI RETENTIONS", " | ".join(summary_lines[5:])
                )

        return ai_picked_map

    async def _ensure_room_seeded(self, room: Dict[str, Any], apply_retentions: bool = False):
        code = room["code"]
        is_ret_mode = self._is_retention_mode(room)
        is_ai = self._is_ai_room(room)
        slabs = get_slabs(room)

        if not self._players_cache:
            await self._load_players_cache()

        def _seed_sync():
            rt_res = self.sb.table("room_teams").select("*").eq("room", code).execute()
            existing_rt = {r["team"]: r for r in (rt_res.data or [])}
            missing_teams = [
                {"room": code, "team": t, "purse": 120.0, "rtm": 0 if not is_ret_mode else None}
                for t in ALL_TEAMS
                if t not in existing_rt
            ]
            if missing_teams:
                self.sb.table("room_teams").insert(missing_teams).execute()

            all_players = list(self._players_cache.values())
            pool_players = [p for p in all_players if p.get("pool") == "v2"] or all_players

            retained_by_team: Dict[str, List[int]] = {t: [] for t in ALL_TEAMS}
            retained_owner_cost: Dict[int, Tuple[str, float]] = {}

            ret_res = (
                self.sb.table("retention")
                .select("*")
                .eq("room", code)
                .eq("choice", "retain")
                .order("id")
                .execute()
            )
            for row in ret_res.data or []:
                tm = row.get("team")
                pid = row.get("pid")
                if tm in retained_by_team and pid is not None:
                    pid_int = int(pid)
                    if pid_int not in retained_owner_cost and len(retained_by_team[tm]) < MAX_RETENTIONS:
                        idx = len(retained_by_team[tm])
                        p_obj = self._players_cache.get(pid_int, {})
                        slab = (
                            UNCAPPED_COST
                            if is_uncapped(p_obj)
                            else (slabs[idx] if idx < len(slabs) else slabs[-1])
                        )
                        retained_by_team[tm].append(pid_int)
                        retained_owner_cost[pid_int] = (tm, slab)

            ai_cost_override: Dict[str, float] = {}
            if apply_retentions and is_ret_mode and is_ai:
                ai_picked = self._run_ai_retentions_sync(room, pool_players, retained_by_team)
                for ai_team, pairs in ai_picked.items():
                    total_cost = 0.0
                    for pid_int, cost in pairs:
                        if pid_int not in retained_owner_cost:
                            retained_by_team[ai_team].append(pid_int)
                            retained_owner_cost[pid_int] = (ai_team, cost)
                            total_cost += cost
                    ai_cost_override[ai_team] = round(total_cost, 2)

            rp_res = self.sb.table("room_players").select("pid,status").eq("room", code).execute()
            existing_rp = {int(r["pid"]): r["status"] for r in (rp_res.data or [])}

            now_iso = iso(utc_now())
            to_insert = []
            for p in pool_players:
                pid = int(p["id"])
                if pid in retained_owner_cost:
                    owner, cost = retained_owner_cost[pid]
                    if pid not in existing_rp:
                        to_insert.append({
                            "room": code,
                            "pid": pid,
                            "status": "sold",
                            "team": owner,
                            "price": cost,
                            "sold_at": now_iso,
                        })
                    elif existing_rp[pid] == "pending":
                        self.sb.table("room_players").update({
                            "status": "sold",
                            "team": owner,
                            "price": cost,
                            "sold_at": now_iso,
                        }).eq("room", code).eq("pid", pid).execute()
                else:
                    if pid not in existing_rp:
                        to_insert.append({"room": code, "pid": pid, "status": "pending"})

            if to_insert:
                for i in range(0, len(to_insert), 100):
                    self.sb.table("room_players").insert(to_insert[i : i + 100]).execute()

            if not is_ret_mode:
                self.sb.table("room_teams").update({"rtm": 0}).eq("room", code).execute()

            if apply_retentions and is_ret_mode:
                for t in ALL_TEAMS:
                    plist = retained_by_team.get(t, [])
                    if t in ai_cost_override:
                        cost = ai_cost_override[t]
                    else:
                        cost = sum(retained_owner_cost[pid][1] for pid in plist if pid in retained_owner_cost)
                    rtm_cards = max(0, MAX_RETENTIONS - len(plist))
                    cur_rt = existing_rt.get(t, {})
                    if (
                        t in ai_cost_override
                        or cur_rt.get("rtm") is None
                        or float(cur_rt.get("purse", 120.0)) == 120.0
                    ):
                        self.sb.table("room_teams").update({
                            "purse": round(max(0.0, 120.0 - cost), 2),
                            "rtm": rtm_cards,
                        }).eq("room", code).eq("team", t).execute()

        await asyncio.to_thread(_seed_sync)

    # -------------------- SHORTLIST MANAGEMENT --------------------

    async def get_shortlist(self, code: str, team: str) -> List[Dict[str, Any]]:
        clean_team = team.strip().upper()
        res = await asyncio.to_thread(
            lambda: self.sb.table("room_shortlists")
            .select("*")
            .eq("room_code", code)
            .eq("team", clean_team)
            .execute()
        )
        return res.data or []

    async def upsert_shortlist(
        self, code: str, uid: str, team: str, pid: int, max_bid: float, auto_bid: bool = True
    ) -> Dict[str, Any]:
        clean_team = team.strip().upper()
        if clean_team not in ALL_TEAMS:
            raise HTTPException(400, "Invalid franchise code")
        if max_bid <= 0:
            raise HTTPException(400, "Max auto-bid price must be greater than 0")

        def _save_sync():
            mem_res = (
                self.sb.table("members")
                .select("team,removed")
                .eq("room", code)
                .eq("uid", uid)
                .execute()
            )
            mem = mem_res.data[0] if mem_res.data else None
            if not mem or mem.get("removed") or mem.get("team") != clean_team:
                raise HTTPException(403, f"You do not control {clean_team}")

            self.sb.table("room_shortlists").upsert(
                {
                    "room_code": code,
                    "team": clean_team,
                    "player_id": str(int(pid)),
                    "max_bid": round(float(max_bid), 2),
                    "auto_bid": bool(auto_bid),
                },
                on_conflict="room_code,team,player_id",
            ).execute()
            return {"ok": True}

        return await asyncio.to_thread(_save_sync)

    async def remove_shortlist(self, code: str, uid: str, team: str, pid: int) -> Dict[str, Any]:
        clean_team = team.strip().upper()

        def _del_sync():
            mem_res = (
                self.sb.table("members")
                .select("team,removed")
                .eq("room", code)
                .eq("uid", uid)
                .execute()
            )
            mem = mem_res.data[0] if mem_res.data else None
            if not mem or mem.get("removed") or mem.get("team") != clean_team:
                raise HTTPException(403, f"You do not control {clean_team}")

            self.sb.table("room_shortlists").delete().eq("room_code", code).eq(
                "team", clean_team
            ).eq("player_id", str(int(pid))).execute()
            return {"ok": True}

        return await asyncio.to_thread(_del_sync)

    def _load_shortlists_by_pid_sync(self, code: str) -> Dict[int, List[Dict[str, Any]]]:
        try:
            res = (
                self.sb.table("room_shortlists")
                .select("*")
                .eq("room_code", code)
                .eq("auto_bid", True)
                .execute()
            )
            rows = res.data or []
        except Exception:
            return {}
        out: Dict[int, List[Dict[str, Any]]] = {}
        for r in rows:
            try:
                pid = int(r["player_id"])
                out.setdefault(pid, []).append(r)
            except Exception:
                continue
        return out

    def _simulate_lot_outcome(
        self,
        room: Dict[str, Any],
        player: Dict[str, Any],
        teams_stats: Dict[str, Dict[str, Any]],
        human_teams: Set[str],
        shortlist_rows: List[Dict[str, Any]],
        starting_bid: float = 0.0,
        starting_bidder: Optional[str] = None,
    ) -> Tuple[Optional[str], float, bool]:
        code = room["code"]
        base_price = float(player.get("base") or 0.2)
        max_cap = float(room.get("max_bid") or 0.0)
        is_ai = self._is_ai_room(room)
        is_ret_mode = self._is_retention_mode(room)

        bidders: Dict[str, float] = {}

        if starting_bidder and starting_bidder in teams_stats and starting_bid >= base_price:
            bidders[starting_bidder] = max(bidders.get(starting_bidder, 0.0), round(starting_bid, 2))

        for sl in shortlist_rows:
            if not sl.get("auto_bid"):
                continue
            tm = str(sl.get("team") or "").strip().upper()
            if tm not in teams_stats:
                continue
            st = teams_stats[tm]
            if self._can_acquire_stats(st, player, base_price) is not None:
                continue
            limit = float(sl.get("max_bid") or 0.0)
            if max_cap > 0:
                limit = min(limit, max_cap)
            limit = min(limit, st["purse"])
            if limit >= base_price:
                bidders[tm] = max(bidders.get(tm, 0.0), round(limit, 2))

        if is_ai:
            for tm in ALL_TEAMS:
                if tm in human_teams:
                    continue
                ai_limit = self._evaluate_ai_max_bid(code, tm, teams_stats[tm], player, max_cap)
                if ai_limit >= base_price:
                    bidders[tm] = max(bidders.get(tm, 0.0), ai_limit)

        if not bidders:
            return None, 0.0, False

        if len(bidders) == 1:
            sole = next(iter(bidders))
            final_price = max(base_price, starting_bid if sole == starting_bidder else base_price)
            winner_team = sole
            price = round(final_price, 2)
        else:
            ranked = sorted(
                bidders.items(),
                key=lambda kv: (kv[1], teams_stats[kv[0]]["purse"]),
                reverse=True,
            )
            winner_team, winner_max = ranked[0]
            runner_team, runner_max = ranked[1]

            price = max(base_price, starting_bid if starting_bidder else base_price)
            holder = starting_bidder if starting_bidder else None

            while True:
                step = price if holder is None else round(price + next_bid_increment(price), 2)
                if step <= runner_max:
                    price = step
                    holder = runner_team
                else:
                    break

                step = round(price + next_bid_increment(price), 2)
                if step <= winner_max:
                    price = step
                    holder = winner_team
                else:
                    break

            price = round(price, 2)

        orig_team = get_orig_team(player)
        if (
            is_ret_mode
            and is_ai
            and orig_team
            and orig_team != winner_team
            and orig_team not in human_teams
            and orig_team in teams_stats
        ):
            ai_st = teams_stats[orig_team]
            if ai_st["rtm"] > 0 and self._can_acquire_stats(ai_st, player, price) is None:
                ai_rtm_val = round(
                    self._evaluate_ai_max_bid(code, orig_team, ai_st, player, max_cap) * 1.12,
                    2,
                )
                if price <= ai_rtm_val:
                    return orig_team, price, True

        return winner_team, price, False

    # -------------------- PUBLIC API ACTIONS --------------------

    async def place_bid(
        self,
        code: str,
        uid: str,
        expected_cur: Optional[int] = None,
        expected_bid: Optional[float] = None,
    ) -> Dict[str, Any]:
        async with self.lock_for(code):
            def _exec_bid() -> Dict[str, Any]:
                mem_res = (
                    self.sb.table("members")
                    .select("team,removed")
                    .eq("room", code)
                    .eq("uid", uid)
                    .execute()
                )
                mem = mem_res.data[0] if mem_res.data else None
                if not mem or mem.get("removed") or not mem.get("team"):
                    raise HTTPException(403, "Pick a franchise before bidding")
                team = mem["team"]

                room = self._get_room(code)
                if not room:
                    raise HTTPException(404, "Room not found")

                now = utc_now()
                now_ms = int(now.timestamp() * 1000)

                if room.get("status") != "live" or not room.get("cur"):
                    raise HTTPException(
                        409,
                        {"message": "Lot closed — moving to next player", "room": room, "server_ms": now_ms},
                    )
                if room.get("rtm_on"):
                    raise HTTPException(
                        400,
                        {"message": "RTM decision in progress", "room": room, "server_ms": now_ms},
                    )

                if expected_cur is not None and int(expected_cur) != int(room["cur"]):
                    raise HTTPException(
                        409,
                        {"message": "Player already changed", "room": room, "server_ms": now_ms},
                    )

                ends_at_cur = parse_ts(room.get("ends_at"))
                if ends_at_cur and now > (ends_at_cur + timedelta(milliseconds=250)):
                    raise HTTPException(
                        409,
                        {"message": "Time expired — hammer down!", "room": room, "server_ms": now_ms},
                    )

                prev_bidder = room.get("bidder") or None
                if prev_bidder == team:
                    raise HTTPException(
                        409,
                        {"message": "Your franchise already leads", "room": room, "server_ms": now_ms},
                    )

                self._ensure_players_cache_sync()
                player = self._players_cache.get(room["cur"])
                if not player:
                    raise HTTPException(404, "Player not found")

                cur_bid = float(room.get("bid") or 0)
                base_price = float(player.get("base") or 0.2)
                new_bid = (
                    round(cur_bid + next_bid_increment(cur_bid), 2)
                    if prev_bidder
                    else round(base_price, 2)
                )

                if expected_bid is not None and abs(round(float(expected_bid), 2) - new_bid) > 0.001:
                    raise HTTPException(
                        409,
                        {
                            "message": f"{prev_bidder} bid ₹{cur_bid:.2f} Cr first — tap again for ₹{new_bid:.2f} Cr",
                            "room": room,
                            "server_ms": now_ms,
                        },
                    )

                max_bid = float(room.get("max_bid") or 0)
                if max_bid > 0 and new_bid > max_bid:
                    raise HTTPException(400, f"Exceeds host max bid cap (₹{max_bid:.2f} Cr)")

                err = self._can_acquire(room, team, player, new_bid)
                if err:
                    raise HTTPException(400, err)

                bid_sec = max(3, min(30, int(room.get("bid_sec") or 6)))
                stamp_now = utc_now()
                new_ends_at = stamp_now + timedelta(seconds=bid_sec)

                q = (
                    self.sb.table("rooms")
                    .update(
                        {
                            "bid": new_bid,
                            "bidder": team,
                            "rtm_on": False,
                            "ends_at": iso(new_ends_at),
                            "left_ms": None,
                        }
                    )
                    .eq("code", code)
                    .eq("cur", room["cur"])
                    .eq("status", "live")
                )
                if prev_bidder is None:
                    q = q.is_("bidder", "null")
                else:
                    q = q.eq("bidder", prev_bidder)

                upd = q.execute()
                if upd.data:
                    self._last_bid_at[code] = stamp_now
                    return {
                        "ok": True,
                        "bid": new_bid,
                        "bidder": team,
                        "room": upd.data[0],
                        "server_ms": int(stamp_now.timestamp() * 1000),
                    }

                fresh = self._get_room(code)
                raise HTTPException(
                    409,
                    {
                        "message": "Another team bid first — tap again",
                        "room": fresh,
                        "server_ms": int(utc_now().timestamp() * 1000),
                    },
                )

            return await asyncio.to_thread(_exec_bid)

    async def handle_rtm(
        self, code: str, uid: str, action: str, amt: Optional[float], match: Optional[bool]
    ) -> Dict[str, Any]:
        async with self.lock_for(code):
            def _exec_rtm() -> Dict[str, Any]:
                room = self._get_room(code)
                if not room or not room.get("rtm_on") or not room.get("cur"):
                    raise HTTPException(400, "No active RTM window")

                mem_res = (
                    self.sb.table("members")
                    .select("team,removed")
                    .eq("room", code)
                    .eq("uid", uid)
                    .execute()
                )
                mem = mem_res.data[0] if mem_res.data else None
                team = mem["team"] if mem and not mem.get("removed") else None
                if not team:
                    raise HTTPException(403, "No active franchise")

                stage = int(room.get("rtm_stage") or 1)
                cur_bid = float(room.get("bid") or 0)
                self._ensure_players_cache_sync()
                player = self._players_cache.get(room["cur"])
                if not player:
                    raise HTTPException(404, "Player not found")

                if stage == 1:
                    if team != room.get("rtm_team"):
                        raise HTTPException(403, f"Only {room.get('rtm_team')} can act in RTM Stage 1")
                    if action == "respond" and match is False:
                        self._finalize_sale_sync(room, player, room["bidder"], cur_bid, use_rtm=False)
                    elif action == "raise":
                        if amt is None or round(amt, 2) < cur_bid:
                            raise HTTPException(400, f"RTM counter-offer must be at least ₹{cur_bid:.2f} Cr")
                        raised = round(amt, 2)
                        err = self._can_acquire(room, team, player, raised)
                        if err:
                            raise HTTPException(400, err)
                        now = utc_now()
                        ends_at = now + timedelta(seconds=7)
                        self._rtm_opened_at[code] = (int(room["cur"]), 2, now)
                        self.sb.table("rooms").update(
                            {
                                "bid": raised,
                                "rtm_stage": 2,
                                "ends_at": iso(ends_at),
                            }
                        ).eq("code", code).eq("cur", room["cur"]).execute()
                    else:
                        raise HTTPException(400, "Invalid RTM Stage 1 action")

                elif stage == 2:
                    if team != room.get("bidder"):
                        raise HTTPException(403, f"Only {room.get('bidder')} can decide in RTM Stage 2")
                    if action == "respond" and match is True:
                        err = self._can_acquire(room, team, player, cur_bid)
                        if err:
                            raise HTTPException(400, err)
                        self._finalize_sale_sync(room, player, room["bidder"], cur_bid, use_rtm=False)
                    elif action == "respond" and match is False:
                        self._finalize_sale_sync(room, player, room["rtm_team"], cur_bid, use_rtm=True)
                    else:
                        raise HTTPException(400, "Invalid RTM Stage 2 action")
                else:
                    raise HTTPException(400, "Invalid RTM state")

                return {
                    "ok": True,
                    "room": self._get_room(code),
                    "server_ms": int(utc_now().timestamp() * 1000),
                }

            return await asyncio.to_thread(_exec_rtm)

    async def host_control(
        self, code: str, uid: str, act: str, payload: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        async with self.lock_for(code):
            room = await asyncio.to_thread(self._get_room, code)
            if not room:
                raise HTTPException(404, "Room not found")
            if str(room.get("admin")) != str(uid):
                raise HTTPException(403, "Only the room host can perform this action")

            payload = payload or {}

            if act in ("start", "finish_retention"):
                if "ai_enabled" in payload:
                    room = dict(room)
                    room["ai_enabled"] = bool(payload["ai_enabled"])
                apply_ret = self._is_retention_mode(room) and (
                    act == "finish_retention" or room.get("phase") == "retention"
                )
                await self._ensure_room_seeded(room, apply_retentions=apply_ret)

            def _exec_ctrl() -> Dict[str, Any]:
                r = self._get_room(code)
                now = utc_now()
                if act in ("start", "finish_retention"):
                    if r.get("status") == "live" and r.get("phase") == "auction" and r.get("cur"):
                        return {
                            "ok": True,
                            "room": r,
                            "server_ms": int(now.timestamp() * 1000),
                        }
                    self._closed_lots[code] = set()
                    self._lot_opened_at.pop(code, None)
                    self._rtm_opened_at.pop(code, None)
                    self._known_human_teams[code] = self._active_teams(code)

                    sec = max(3, min(30, int(r.get("bid_sec") or 6)))
                    is_ai_mode = self._is_ai_room(r) or bool(payload.get("ai_enabled"))
                    upd_start: Dict[str, Any] = {
                        "status": "live",
                        "phase": "auction",
                        "late_join": True,
                        "rtm_on": False,
                        "bid_sec": sec,
                        "cur": None,
                        "bid": 0,
                        "bidder": None,
                        "res_kind": None,
                        "res_pid": None,
                        "ends_at": None,
                        "next_at": iso(now),
                    }
                    if is_ai_mode:
                        upd_start["ai_enabled"] = True

                    try:
                        self.sb.table("rooms").update(upd_start).eq("code", code).execute()
                    except Exception:
                        upd_start.pop("ai_enabled", None)
                        self.sb.table("rooms").update(upd_start).eq("code", code).execute()

                    self._advance_next_lot_sync(self._get_room(code), extra_sec=1.0)

                elif act == "settings" and payload:
                    upd_fields: Dict[str, Any] = {}
                    if "bid_sec" in payload:
                        new_sec = max(3, min(30, int(payload["bid_sec"])))
                        upd_fields["bid_sec"] = new_sec
                        if r.get("status") == "live" and r.get("cur"):
                            upd_fields["ends_at"] = iso(now + timedelta(seconds=new_sec))
                    if "max_bid" in payload:
                        upd_fields["max_bid"] = float(payload["max_bid"] or 0)
                    if "ret_plan" in payload and payload["ret_plan"] in RET_PLANS:
                        upd_fields["ret_plan"] = payload["ret_plan"]
                    if "late_join" in payload:
                        upd_fields["late_join"] = bool(payload["late_join"])
                    if "spectators" in payload:
                        upd_fields["spectators"] = bool(payload["spectators"])
                    if "ret_visible" in payload:
                        upd_fields["ret_visible"] = bool(payload["ret_visible"])
                    if "listed" in payload:
                        upd_fields["listed"] = bool(payload["listed"])
                    if "ai_enabled" in payload:
                        upd_fields["ai_enabled"] = bool(payload["ai_enabled"])
                    if upd_fields:
                        try:
                            self.sb.table("rooms").update(upd_fields).eq("code", code).execute()
                        except Exception:
                            upd_fields.pop("ret_plan", None)
                            upd_fields.pop("ai_enabled", None)
                            if upd_fields:
                                self.sb.table("rooms").update(upd_fields).eq("code", code).execute()

                elif act == "pause" and r.get("status") == "live":
                    ends_at = parse_ts(r.get("ends_at"))
                    left_ms = max(1000, int((ends_at - now).total_seconds() * 1000)) if ends_at else 5000
                    self.sb.table("rooms").update(
                        {"status": "paused", "left_ms": left_ms}
                    ).eq("code", code).execute()

                elif act == "resume" and r.get("status") == "paused":
                    left_ms = int(r.get("left_ms") or 5000)
                    ends_at = now + timedelta(milliseconds=left_ms)
                    if r.get("cur"):
                        self._lot_opened_at[code] = (int(r["cur"]), now)
                    self.sb.table("rooms").update(
                        {"status": "live", "ends_at": iso(ends_at), "left_ms": None}
                    ).eq("code", code).execute()

                elif act in ("skip", "skip_player") and r.get("cur"):
                    self._ensure_players_cache_sync()
                    player = self._players_cache.get(int(r["cur"]))
                    if player:
                        force_unsold = bool(payload.get("force_unsold", False))
                        if force_unsold:
                            self._mark_unsold_sync(r, player)
                        else:
                            self._skip_current_player_smart_sync(r, player)

                elif act == "skip_set":
                    self._skip_current_set_sync(r)

                elif act == "end":
                    self._known_human_teams.pop(code, None)
                    self._lot_opened_at.pop(code, None)
                    self._rtm_opened_at.pop(code, None)
                    self.sb.table("rooms").update(
                        {"status": "ended", "cur": None, "rtm_on": False, "ends_at": None}
                    ).eq("code", code).execute()

                return {
                    "ok": True,
                    "room": self._get_room(code),
                    "server_ms": int(utc_now().timestamp() * 1000),
                }

            return await asyncio.to_thread(_exec_ctrl)

    # -------------------- SMART SKIP PLAYER & SKIP SET --------------------

    def _skip_current_player_smart_sync(self, room: Dict[str, Any], player: Dict[str, Any]) -> None:
        code = room["code"]
        pid = int(player["id"])
        teams_stats = self._load_all_team_stats_sync(code)
        human_teams = self._active_teams(code)
        shortlists = self._load_shortlists_by_pid_sync(code).get(pid, [])

        winner, price, used_rtm = self._simulate_lot_outcome(
            room=room,
            player=player,
            teams_stats=teams_stats,
            human_teams=human_teams,
            shortlist_rows=shortlists,
            starting_bid=float(room.get("bid") or 0.0),
            starting_bidder=room.get("bidder"),
        )

        if winner:
            if used_rtm:
                self._post_chat_sync(
                    code,
                    "🃏 AI RTM",
                    f"{winner} exercised RTM for {player.get('name', f'#{pid}')} at ₹{price:.2f} Cr!",
                )
            self._finalize_sale_sync(room, player, winner, price, use_rtm=used_rtm)
        else:
            self._mark_unsold_sync(room, player)

    def _skip_current_set_sync(self, room: Dict[str, Any]) -> None:
        code = room["code"]
        self._ensure_players_cache_sync()
        retained_pids = self._get_retained_pids_sync(code)

        pend_res = (
            self.sb.table("room_players")
            .select("pid")
            .eq("room", code)
            .eq("status", "pending")
            .execute()
        )
        pending_pids = [
            int(r["pid"])
            for r in (pend_res.data or [])
            if int(r["pid"]) not in retained_pids and int(r["pid"]) in self._players_cache
        ]
        if not pending_pids:
            self._advance_next_lot_sync(room)
            return

        cur_pid = room.get("cur")
        if cur_pid is not None and int(cur_pid) in self._players_cache:
            target_set = int(self._players_cache[int(cur_pid)].get("set_order") or 1)
        else:
            target_set = min(
                int(self._players_cache[pid].get("set_order") or 99) for pid in pending_pids
            )

        set_pids = sorted(
            [
                pid
                for pid in pending_pids
                if int(self._players_cache[pid].get("set_order") or 99) == target_set
            ]
        )
        if not set_pids:
            self._advance_next_lot_sync(room)
            return

        teams_stats = self._load_all_team_stats_sync(code)
        human_teams = self._active_teams(code)
        shortlists_by_pid = self._load_shortlists_by_pid_sync(code)
        closed = self._closed_lots.setdefault(code, set())
        now_iso = iso(utc_now())

        sold_summary: List[str] = []
        unsold_cnt = 0

        for pid in set_pids:
            player = self._players_cache[pid]
            is_cur = cur_pid is not None and pid == int(cur_pid)
            winner, price, used_rtm = self._simulate_lot_outcome(
                room=room,
                player=player,
                teams_stats=teams_stats,
                human_teams=human_teams,
                shortlist_rows=shortlists_by_pid.get(pid, []),
                starting_bid=float(room.get("bid") or 0.0) if is_cur else 0.0,
                starting_bidder=room.get("bidder") if is_cur else None,
            )

            closed.add(pid)
            if winner and winner in teams_stats:
                st = teams_stats[winner]
                st["purse"] = round(max(0.0, st["purse"] - price), 2)
                st["squad"] += 1
                role = normalize_role(player)
                st["roles"][role] = st["roles"].get(role, 0) + 1
                if is_overseas(player):
                    st["overseas"] += 1
                if used_rtm:
                    st["rtm"] = max(0, st["rtm"] - 1)

                self.sb.table("room_players").update(
                    {"status": "sold", "team": winner, "price": price, "sold_at": now_iso}
                ).eq("room", code).eq("pid", pid).eq("status", "pending").execute()

                rtm_tag = " (RTM)" if used_rtm else ""
                sold_summary.append(f"{player.get('name', f'#{pid}')} → {winner} ₹{price:.2f}Cr{rtm_tag}")
            else:
                unsold_cnt += 1
                self.sb.table("room_players").update({"status": "unsold"}).eq(
                    "room", code
                ).eq("pid", pid).eq("status", "pending").execute()

        for tm, st in teams_stats.items():
            self.sb.table("room_teams").update(
                {"purse": st["purse"], "rtm": st["rtm"]}
            ).eq("room", code).eq("team", tm).execute()

        msg = f"Set {target_set} skipped: {len(sold_summary)} sold, {unsold_cnt} unsold."
        if sold_summary:
            msg += " " + " | ".join(sold_summary[:6])
            if len(sold_summary) > 6:
                msg += f" (+{len(sold_summary) - 6} more)"
        self._post_chat_sync(code, "⏩ SET SKIPPED", msg)

        self._lot_opened_at.pop(code, None)
        self._rtm_opened_at.pop(code, None)
        self.sb.table("rooms").update(
            {
                "cur": None,
                "bid": 0,
                "bidder": None,
                "rtm_on": False,
                "rtm_team": None,
                "rtm_stage": 1,
                "ends_at": None,
                "res_kind": None,
                "res_pid": None,
                "next_at": iso(utc_now()),
            }
        ).eq("code", code).execute()

        self._advance_next_lot_sync(self._get_room(code), extra_sec=1.0)

    # -------------------- BACKGROUND ENGINE LOOP --------------------

    async def _loop(self):
        while True:
            try:
                def _fetch_live_rooms():
                    try:
                        return (
                            self.sb.table("rooms")
                            .select("code,title,cur_player")
                            .eq("status", "live")
                            .neq("phase", "retention")
                            .execute()
                        )
                    except Exception:
                        return (
                            self.sb.table("rooms")
                            .select("code")
                            .eq("status", "live")
                            .neq("phase", "retention")
                            .execute()
                        )

                res = await asyncio.to_thread(_fetch_live_rooms)
                for row in res.data or []:
                    code = row.get("code")
                    if not code:
                        continue
                    # Never interfere with ipl-auction-v2 rooms (managed by v2 frontend)
                    if code in self._v2_rooms or row.get("title") or row.get("cur_player") is not None:
                        self._v2_rooms.add(code)
                        continue
                    try:
                        await self._tick_room(code)
                    except Exception as room_exc:
                        logger.exception("Room tick error (%s): %s", code, room_exc)
            except Exception as exc:
                logger.exception("Auction loop error: %s", exc)
            await asyncio.sleep(0.12)

    async def _tick_room(self, code: str):
        async with self.lock_for(code):
            def _tick_sync():
                if code in self._v2_rooms:
                    return

                room = self._get_room(code)
                if not room or room.get("status") != "live" or room.get("phase") == "retention":
                    return

                if self._is_v2_room_sync(code, room):
                    return

                is_ai_active = self._is_ai_room(room)
                if is_ai_active:
                    self._detect_ai_handover_sync(room)

                now = utc_now()
                cur_pid = room.get("cur")

                if not cur_pid:
                    target = parse_ts(room.get("next_at")) or parse_ts(room.get("res_until"))
                    if not target or now >= target:
                        self._advance_next_lot_sync(room)
                    return

                cur_pid = int(cur_pid)

                # Verify lot is still active ('pending' or 'live')
                rp_cur = (
                    self.sb.table("room_players")
                    .select("status")
                    .eq("room", code)
                    .eq("pid", cur_pid)
                    .execute()
                )
                if rp_cur.data and all(r.get("status") not in ("pending", "live") for r in rp_cur.data):
                    self.sb.table("rooms").update(
                        {"cur": None, "ends_at": None}
                    ).eq("code", code).eq("cur", cur_pid).execute()
                    self._advance_next_lot_sync(self._get_room(code))
                    return

                self._ensure_players_cache_sync()
                player = self._players_cache.get(cur_pid)
                if not player:
                    self.sb.table("rooms").update(
                        {"cur": None, "ends_at": None}
                    ).eq("code", code).eq("cur", cur_pid).execute()
                    self._advance_next_lot_sync(self._get_room(code))
                    return

                # Guard against stale/missing ends_at when a lot first appears
                ends_at = parse_ts(room.get("ends_at"))
                tracked = self._lot_opened_at.get(code)
                if tracked is None or tracked[0] != cur_pid:
                    self._lot_opened_at[code] = (cur_pid, now)
                    if not room.get("rtm_on") and (
                        ends_at is None or (ends_at - now).total_seconds() < 2.0
                    ):
                        sec = max(3, min(30, int(room.get("bid_sec") or 6)))
                        healed_ends = now + timedelta(seconds=sec)
                        self.sb.table("rooms").update(
                            {"ends_at": iso(healed_ends)}
                        ).eq("code", code).eq("cur", cur_pid).execute()
                        return
                elif ends_at is None:
                    sec = max(3, min(30, int(room.get("bid_sec") or 6)))
                    self.sb.table("rooms").update(
                        {"ends_at": iso(now + timedelta(seconds=sec))}
                    ).eq("code", code).eq("cur", cur_pid).execute()
                    return

                # Enforce minimum 2.0s display dwell so a new player can never flash & vanish
                opened_at = self._lot_opened_at[code][1]
                if not room.get("rtm_on") and (now - opened_at).total_seconds() < 2.0:
                    return

                # Smart AI RTM decision handling (Stage 1 & Stage 2)
                if room.get("rtm_on") and is_ai_active:
                    if self._try_ai_rtm_decision_sync(room, player, now):
                        return

                if now >= ends_at:
                    if room.get("rtm_on"):
                        stage = int(room.get("rtm_stage") or 1)
                        cur_bid = float(room.get("bid") or 0)
                        if stage == 1:
                            self._finalize_sale_sync(room, player, room["bidder"], cur_bid, use_rtm=False)
                        else:
                            self._finalize_sale_sync(room, player, room["rtm_team"], cur_bid, use_rtm=True)
                    else:
                        if not room.get("bidder"):
                            self._mark_unsold_sync(room, player)
                        else:
                            self._handle_hammer_down_sync(room, player)
                    return

                if not room.get("rtm_on"):
                    last_bid = self._last_bid_at.get(code)
                    if last_bid and (now - last_bid).total_seconds() < 0.65:
                        return

                    if self._try_shortlist_autobid_sync(room, player):
                        return

                    if is_ai_active:
                        remaining_s = (ends_at - now).total_seconds()
                        bid_sec = int(room.get("bid_sec") or 6)
                        if 0.6 <= remaining_s <= max(1.2, bid_sec - 0.7) and random.random() < 0.28:
                            self._try_ai_bid_sync(room, player)

            await asyncio.to_thread(_tick_sync)

    # -------------------- SMART RTM HANDLING (HUMAN + AI) --------------------

    def _handle_hammer_down_sync(self, room: Dict[str, Any], player: Dict[str, Any]):
        code = room["code"]
        bidder = room["bidder"]
        cur_bid = float(room["bid"])
        orig_team = get_orig_team(player)
        human_teams = self._active_teams(code)
        is_ai = self._is_ai_room(room)

        eligible_rtm_team = (
            orig_team
            and orig_team != bidder
            and (orig_team in human_teams or is_ai)
        )

        if self._is_retention_mode(room) and eligible_rtm_team:
            stats = self._team_stats(code, orig_team)
            can_buy = self._can_acquire_stats(stats, player, cur_bid) is None
            if stats["rtm"] > 0 and can_buy:
                now = utc_now()
                ends_at = now + timedelta(seconds=7)
                self._rtm_opened_at[code] = (int(player["id"]), 1, now)
                self.sb.table("rooms").update(
                    {
                        "rtm_on": True,
                        "rtm_team": orig_team,
                        "rtm_stage": 1,
                        "rtm_orig_bid": cur_bid,
                        "ends_at": iso(ends_at),
                    }
                ).eq("code", code).eq("cur", player["id"]).execute()
                return

        self._finalize_sale_sync(room, player, bidder, cur_bid, use_rtm=False)

    def _try_ai_rtm_decision_sync(
        self, room: Dict[str, Any], player: Dict[str, Any], now: datetime
    ) -> bool:
        code = room["code"]
        pid = int(player["id"])
        stage = int(room.get("rtm_stage") or 1)
        cur_bid = float(room.get("bid") or 0.0)
        max_cap = float(room.get("max_bid") or 0.0)
        human_teams = self._active_teams(code)

        rtm_track = self._rtm_opened_at.get(code)
        if rtm_track is None or rtm_track[0] != pid or rtm_track[1] != stage:
            self._rtm_opened_at[code] = (pid, stage, now)
            return False

        if (now - rtm_track[2]).total_seconds() < 1.5:
            return False

        if stage == 1:
            rtm_team = room.get("rtm_team")
            if not rtm_team or rtm_team in human_teams:
                return False

            stats = self._team_stats(code, rtm_team)
            ai_rtm_max = round(
                self._evaluate_ai_max_bid(code, rtm_team, stats, player, max_cap) * 1.12,
                2,
            )
            can_buy = self._can_acquire_stats(stats, player, cur_bid) is None
            if stats["rtm"] > 0 and can_buy and cur_bid <= ai_rtm_max:
                bump = next_bid_increment(cur_bid)
                if cur_bid + bump <= ai_rtm_max and stats["purse"] >= cur_bid + bump:
                    offer = round(cur_bid + bump, 2)
                else:
                    offer = round(cur_bid, 2)

                ends_at = now + timedelta(seconds=7)
                self._rtm_opened_at[code] = (pid, 2, now)
                self.sb.table("rooms").update(
                    {
                        "bid": offer,
                        "rtm_stage": 2,
                        "ends_at": iso(ends_at),
                    }
                ).eq("code", code).eq("cur", pid).execute()
                self._post_chat_sync(
                    code,
                    "🃏 AI RTM",
                    f"{rtm_team} activated RTM for {player.get('name', f'#{pid}')} at ₹{offer:.2f} Cr! {room.get('bidder')} to match or pass.",
                )
            else:
                self._post_chat_sync(
                    code,
                    "🃏 AI RTM",
                    f"{rtm_team} declined RTM on {player.get('name', f'#{pid}')} (too expensive for team balance).",
                )
                self._finalize_sale_sync(room, player, room["bidder"], cur_bid, use_rtm=False)
            return True

        if stage == 2:
            bidder = room.get("bidder")
            if not bidder or bidder in human_teams:
                return False

            stats = self._team_stats(code, bidder)
            ai_max = self._evaluate_ai_max_bid(code, bidder, stats, player, max_cap)
            can_buy = self._can_acquire_stats(stats, player, cur_bid) is None
            if can_buy and cur_bid <= ai_max:
                self._post_chat_sync(
                    code,
                    "🤖 AI MATCHED",
                    f"{bidder} matched ₹{cur_bid:.2f} Cr to keep {player.get('name', f'#{pid}')}!",
                )
                self._finalize_sale_sync(room, player, bidder, cur_bid, use_rtm=False)
            else:
                self._post_chat_sync(
                    code,
                    "🃏 RTM WON",
                    f"{bidder} passed — {room.get('rtm_team')} wins {player.get('name', f'#{pid}')} via RTM for ₹{cur_bid:.2f} Cr!",
                )
                self._finalize_sale_sync(room, player, room["rtm_team"], cur_bid, use_rtm=True)
            return True

        return False

    # -------------------- LOT SETTLEMENT & ADVANCEMENT --------------------

    def _is_set_done(self, code: str, player: Dict[str, Any]) -> bool:
        set_order = player.get("set_order") or 1
        retained_pids = self._get_retained_pids_sync(code)
        pend = (
            self.sb.table("room_players")
            .select("pid")
            .eq("room", code)
            .eq("status", "pending")
            .neq("pid", player["id"])
            .execute()
        )
        for row in pend.data or []:
            pid = int(row["pid"])
            if pid in retained_pids:
                continue
            p = self._players_cache.get(pid)
            if p and (p.get("set_order") or 1) == set_order:
                return False
        return True

    def _finalize_sale_sync(
        self,
        room: Dict[str, Any],
        player: Dict[str, Any],
        winner_team: str,
        price: float,
        use_rtm: bool,
    ):
        code = room["code"]
        pid = int(player["id"])
        closed = self._closed_lots.setdefault(code, set())
        if pid in closed:
            return

        chk = (
            self.sb.table("room_players")
            .select("status")
            .eq("room", code)
            .eq("pid", pid)
            .execute()
        )
        if not chk.data or all(r.get("status") not in ("pending", "live") for r in chk.data):
            closed.add(pid)
            return

        closed.add(pid)
        set_done = self._is_set_done(code, player)
        self.sb.rpc(
            "commit_lot_sale",
            {
                "p_code": code,
                "p_pid": pid,
                "p_team": winner_team,
                "p_price": price,
                "p_use_rtm": use_rtm,
                "p_set_done": set_done,
            },
        ).execute()

        self.sb.table("rooms").update({"ends_at": None}).eq("code", code).is_(
            "cur", "null"
        ).execute()
        self._lot_opened_at.pop(code, None)
        self._rtm_opened_at.pop(code, None)

    def _mark_unsold_sync(self, room: Dict[str, Any], player: Dict[str, Any]):
        code = room["code"]
        pid = int(player["id"])
        closed = self._closed_lots.setdefault(code, set())
        if pid in closed:
            return

        now = utc_now()
        set_done = self._is_set_done(code, player)
        wait = timedelta(seconds=1.1)

        upd_rp = (
            self.sb.table("room_players")
            .update({"status": "unsold"})
            .eq("room", code)
            .eq("pid", pid)
            .in_("status", ["pending", "live"])
            .execute()
        )
        closed.add(pid)
        if not upd_rp.data:
            return

        self.sb.table("rooms").update(
            {
                "cur": None,
                "bid": 0,
                "bidder": None,
                "rtm_on": False,
                "rtm_team": None,
                "rtm_stage": 1,
                "ends_at": None,
                "res_kind": "unsold",
                "res_pid": pid,
                "res_team": None,
                "res_price": 0,
                "res_setdone": set_done,
                "res_until": iso(now + wait),
                "next_at": iso(now + wait),
            }
        ).eq("code", code).eq("cur", pid).execute()
        self._lot_opened_at.pop(code, None)
        self._rtm_opened_at.pop(code, None)

    def _advance_next_lot_sync(self, room: Optional[Dict[str, Any]], extra_sec: float = 0.0):
        if not room:
            return
        code = room["code"]
        retained_pids = self._get_retained_pids_sync(code)

        pend_res = (
            self.sb.table("room_players")
            .select("pid")
            .eq("room", code)
            .eq("status", "pending")
            .execute()
        )
        raw_pending = [int(r["pid"]) for r in (pend_res.data or [])]

        stray_retained = [pid for pid in raw_pending if pid in retained_pids]
        for pid in stray_retained:
            self.sb.table("room_players").update({"status": "sold"}).eq(
                "room", code
            ).eq("pid", pid).eq("status", "pending").execute()

        pending_pids = [pid for pid in raw_pending if pid not in retained_pids]
        if not pending_pids:
            self._known_human_teams.pop(code, None)
            self._lot_opened_at.pop(code, None)
            self._rtm_opened_at.pop(code, None)
            self.sb.table("rooms").update(
                {"status": "ended", "cur": None, "rtm_on": False, "ends_at": None}
            ).eq("code", code).execute()
            return

        self._ensure_players_cache_sync()
        candidates = [
            self._players_cache[pid] for pid in pending_pids if pid in self._players_cache
        ]
        if not candidates:
            return

        candidates.sort(key=lambda p: (p.get("set_order") or 99, p["id"]))
        nxt = candidates[0]

        now = utc_now()
        bid_sec = max(3.0, float(room.get("bid_sec") or 6)) + extra_sec
        ends_at = now + timedelta(seconds=bid_sec)

        upd = (
            self.sb.table("rooms")
            .update(
                {
                    "cur": nxt["id"],
                    "bid": float(nxt.get("base") or 0.2),
                    "bidder": None,
                    "rtm_on": False,
                    "rtm_team": None,
                    "rtm_stage": 1,
                    "rtm_orig_bid": None,
                    "res_kind": None,
                    "res_pid": None,
                    "res_team": None,
                    "res_price": None,
                    "res_until": None,
                    "next_at": None,
                    "ends_at": iso(ends_at),
                }
            )
            .eq("code", code)
            .is_("cur", "null")
            .execute()
        )
        if upd.data:
            self._lot_opened_at[code] = (int(nxt["id"]), now)

    # -------------------- LIVE AUTO-BIDDING (SHORTLIST + SMART AI) --------------------

    def _write_auto_bid_atomic(
        self, room: Dict[str, Any], team: str, new_bid: float
    ) -> bool:
        code = room["code"]
        now = utc_now()
        bid_sec = max(3, min(30, int(room.get("bid_sec") or 6)))
        q = (
            self.sb.table("rooms")
            .update(
                {
                    "bid": new_bid,
                    "bidder": team,
                    "rtm_on": False,
                    "ends_at": iso(now + timedelta(seconds=bid_sec)),
                }
            )
            .eq("code", code)
            .eq("cur", room["cur"])
            .eq("status", "live")
        )
        if room.get("bidder") is None:
            q = q.is_("bidder", "null")
        else:
            q = q.eq("bidder", room["bidder"])
        res = q.execute()
        if res.data:
            self._last_bid_at[code] = now
            return True
        return False

    def _try_shortlist_autobid_sync(
        self, room: Dict[str, Any], player: Dict[str, Any]
    ) -> bool:
        code = room["code"]
        pid = int(player["id"])
        sl_rows = self._load_shortlists_by_pid_sync(code).get(pid, [])
        if not sl_rows:
            return False

        cur_bid = float(room.get("bid") or 0.0)
        base_price = float(player.get("base") or 0.2)
        new_bid = (
            round(cur_bid + next_bid_increment(cur_bid), 2)
            if room.get("bidder")
            else round(base_price, 2)
        )
        max_cap = float(room.get("max_bid") or 0.0)
        if max_cap > 0 and new_bid > max_cap:
            return False

        teams_stats = self._load_all_team_stats_sync(code)
        random.shuffle(sl_rows)
        for sl in sl_rows:
            tm = str(sl.get("team") or "").strip().upper()
            if tm not in teams_stats or tm == room.get("bidder"):
                continue
            if float(sl.get("max_bid") or 0.0) < new_bid:
                continue
            if self._can_acquire_stats(teams_stats[tm], player, new_bid) is None:
                if self._write_auto_bid_atomic(room, tm, new_bid):
                    return True
        return False

    def _try_ai_bid_sync(self, room: Dict[str, Any], player: Dict[str, Any]):
        code = room["code"]
        human_teams = self._active_teams(code)
        ai_teams = [t for t in ALL_TEAMS if t not in human_teams and t != room.get("bidder")]
        if not ai_teams:
            return

        cur_bid = float(room.get("bid") or 0.0)
        base_price = float(player.get("base") or 0.2)
        new_bid = (
            round(cur_bid + next_bid_increment(cur_bid), 2)
            if room.get("bidder")
            else round(base_price, 2)
        )
        max_cap = float(room.get("max_bid") or 0.0)
        if max_cap > 0 and new_bid > max_cap:
            return

        teams_stats = self._load_all_team_stats_sync(code)
        random.shuffle(ai_teams)
        latest_humans = self._active_teams(code)

        for team in ai_teams:
            if team in latest_humans:
                continue
            st = teams_stats[team]
            ai_max = self._evaluate_ai_max_bid(code, team, st, player, max_cap)
            if new_bid > ai_max:
                continue
            if self._can_acquire_stats(st, player, new_bid) is None:
                if team in self._active_teams(code):
                    continue
                if self._write_auto_bid_atomic(room, team, new_bid):
                    break