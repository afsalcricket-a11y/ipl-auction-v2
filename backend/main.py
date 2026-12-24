import asyncio
import os
import time
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client

from auction_engine import AuctionEngine

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ.get("SUPABASE_SERVICE_KEY")
    or os.environ.get("SUPABASE_KEY")
    or os.environ.get("SUPABASE_ANON_KEY")
    or ""
).strip()

sb = create_client(SUPABASE_URL, SUPABASE_KEY)
engine = AuctionEngine(sb)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await engine.start()
    yield
    await engine.stop()


app = FastAPI(title="IPL Auction v2 Engine", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class BidReq(BaseModel):
    cur: Optional[int] = None
    bid: Optional[float] = None


class RtmReq(BaseModel):
    action: str
    amt: Optional[float] = None
    m: Optional[bool] = None


class ControlReq(BaseModel):
    act: str
    p: Optional[Dict[str, Any]] = None
    payload: Optional[Dict[str, Any]] = None


class ShortlistReq(BaseModel):
    team: str
    pid: int
    max_bid: float
    auto_bid: bool = True


async def resolve_uid(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Missing auth token — please refresh the page")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(401, "Empty auth token — please refresh the page")
    try:
        res = await asyncio.to_thread(lambda: sb.auth.get_user(token))
        user = getattr(res, "user", None)
        if not user or not getattr(user, "id", None):
            raise HTTPException(401, "Invalid session — please refresh the page")
        return str(user.id)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(401, "Session expired — please refresh the page")


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/time")
def server_time():
    return {"server_ms": int(time.time() * 1000)}


@app.post("/rooms/{code}/bid")
async def place_bid(
    code: str,
    req: BidReq,
    authorization: Optional[str] = Header(default=None),
):
    uid = await resolve_uid(authorization)
    return await engine.place_bid(
        code=code,
        uid=uid,
        expected_cur=req.cur,
        expected_bid=req.bid,
    )


@app.post("/rooms/{code}/rtm")
async def rtm_action(
    code: str,
    req: RtmReq,
    authorization: Optional[str] = Header(default=None),
):
    uid = await resolve_uid(authorization)
    return await engine.handle_rtm(
        code=code,
        uid=uid,
        action=req.action,
        amt=req.amt,
        match=req.m,
    )


@app.post("/rooms/{code}/control")
async def host_control(
    code: str,
    req: ControlReq,
    authorization: Optional[str] = Header(default=None),
):
    uid = await resolve_uid(authorization)
    return await engine.host_control(
        code=code,
        uid=uid,
        act=req.act,
        payload=req.p if req.p is not None else req.payload,
    )


@app.get("/rooms/{code}/shortlist/{team}")
async def list_shortlist(code: str, team: str):
    return {"ok": True, "items": await engine.get_shortlist(code, team)}


@app.post("/rooms/{code}/shortlist")
async def save_shortlist(
    code: str,
    req: ShortlistReq,
    authorization: Optional[str] = Header(default=None),
):
    uid = await resolve_uid(authorization)
    return await engine.upsert_shortlist(
        code=code,
        uid=uid,
        team=req.team,
        pid=req.pid,
        max_bid=req.max_bid,
        auto_bid=req.auto_bid,
    )


@app.delete("/rooms/{code}/shortlist/{team}/{pid}")
async def delete_shortlist(
    code: str,
    team: str,
    pid: int,
    authorization: Optional[str] = Header(default=None),
):
    uid = await resolve_uid(authorization)
    return await engine.remove_shortlist(code=code, uid=uid, team=team, pid=pid)