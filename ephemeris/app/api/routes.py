import hashlib
import json
from datetime import datetime, timezone
from functools import lru_cache

from fastapi import APIRouter, Depends, Header, HTTPException, Query

from .. import licence
from ..config import settings
from ..core import dasha, ephemeris
from ..core.kundli import build_chart
from ..core.panchang import panchang
from ..core.timeutil import TimeError, local_to_utc
from .models import ChartRequest, DashaRequest, PanchangQuery


def require_key(x_api_key: str = Header(default="")):
    if not settings.service_api_key or x_api_key != settings.service_api_key:
        raise HTTPException(401, {"code": "unauthorised", "message": "Bad or missing service key"})


def require_licence():
    """The one request-time compliance point: stop serving once a commercial licence lapses."""
    if licence.current().expired():
        raise HTTPException(503, {"code": "licence_expired"})


router = APIRouter()
internal = APIRouter(prefix="/internal/v1", dependencies=[Depends(require_key), Depends(require_licence)])


def fail(exc: Exception):
    code = getattr(exc, "code", None) or str(exc)
    raise HTTPException(422, {"code": code, "message": str(exc)})


@router.get("/healthz")
def healthz():
    lic = licence.current()
    require_licence()
    try:
        ephemeris.positions(2451545.0)
    except Exception as exc:  # health check must report, not crash
        raise HTTPException(503, {"code": "ephemeris_unavailable"}) from exc
    return {"status": "ok", **ephemeris.library_info(), "licence_mode": lic.mode,
            "licence_expiry": None if lic.expiry is None else lic.expiry.isoformat()}


@internal.get("/attribution")
def attribution():
    return licence.current().attribution()


@internal.post("/chart")
def chart(req: ChartRequest):
    # TODO: in-memory LRU keyed by sha256 of the canonical request + current date (never log the key input).
    try:
        return build_chart(**req.model_dump())
    except (TimeError, ValueError) as exc:
        fail(exc)


@internal.post("/dasha")
def dasha_timeline(req: DashaRequest):
    if req.time_accuracy == "unknown":
        raise HTTPException(422, {"code": "time_required_for_dasha", "message": "Birth time is needed"})
    try:
        utc, _, _ = local_to_utc(req.date, req.time, req.tz, req.fold, req.offset_override_minutes)
        base = build_chart(**req.model_dump(exclude={"depth"}))
    except (TimeError, ValueError) as exc:
        fail(exc)
    moon = next(g for g in base["grahas"] if g["graha"] == "moon")["longitude"]
    out = dasha.vimshottari(moon, utc, req.depth, settings.dasha_year_days)
    out["current"] = dasha.current(out["maha"], datetime.now(timezone.utc))
    out["year_days"] = settings.dasha_year_days
    return out


@lru_cache(maxsize=4096)
def _panchang_cached(date: str, lat: float, lon: float, tz: str) -> str:
    return json.dumps(panchang(date, lat, lon, tz, settings.ayanamsha), ensure_ascii=False)


@internal.get("/panchang")
def panchang_route(date: str = Query(), lat: float = Query(), lon: float = Query(), tz: str = Query()):
    try:
        q = PanchangQuery(date=date, lat=lat, lon=lon, tz=tz)
        return json.loads(_panchang_cached(q.date, round(q.lat, 2), round(q.lon, 2), q.tz))
    except (TimeError, ValueError, KeyError) as exc:
        fail(exc)


def request_hash(payload: dict) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
