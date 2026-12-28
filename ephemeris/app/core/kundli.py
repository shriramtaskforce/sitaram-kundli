"""Assemble a chart from birth details."""
from datetime import datetime, timezone

from ..config import settings
from . import charts, dasha, dosha, enums, ephemeris
from .panchang import birth_panchang
from .timeutil import julian_day_ut, local_to_utc


def build_chart(*, date: str, time: str | None, lat: float, lon: float, tz: str,
                time_accuracy: str = "exact", ayanamsha: str | None = None, node_type: str | None = None,
                fold: int | None = None, offset_override_minutes: int | None = None,
                as_of: datetime | None = None, dasha_depth: int = 2) -> dict:
    ayanamsha = ayanamsha or settings.ayanamsha
    node_type = node_type or settings.node_type
    as_of = as_of or datetime.now(timezone.utc)
    unknown = time_accuracy == "unknown"
    if not unknown and not time:
        raise ValueError("time_required")
    # Unknown time: noon is used for graha positions only; no lagna, houses, D9 lagna or dosha claims.
    utc, offset, warnings = local_to_utc(date, "12:00" if unknown else time, tz, fold, offset_override_minutes)
    jd = julian_day_ut(utc)
    pos = ephemeris.positions(jd, ayanamsha, node_type)
    lons = {k: v["longitude"] for k, v in pos.items()}
    lagna = None if unknown else ephemeris.ascendant(jd, lat, lon, ayanamsha)
    lagna_sign = None if lagna is None else charts.sign_index(lagna)
    grahas = [charts.describe(k, v["longitude"], v["speed"], lagna_sign, lons["sun"]) for k, v in pos.items()]
    d1 = {k: charts.sign_index(v) for k, v in lons.items()}
    d9 = {k: charts.navamsha_sign(v) for k, v in lons.items()}
    d9_lagna = None if lagna is None else charts.navamsha_sign(lagna)

    if unknown:
        # Report whether the Moon could be in another sign/nakshatra somewhere in that civil day.
        edges = []
        for t in ("00:00", "23:59"):
            u, _, _ = local_to_utc(date, t, tz, 0, offset_override_minutes)
            edges.append(ephemeris.positions(julian_day_ut(u), ayanamsha, node_type)["moon"]["longitude"])
        if len({charts.sign_index(e) for e in edges}) > 1:
            warnings.append("moon_rashi_uncertain")
        if len({charts.nakshatra_index(e) for e in edges}) > 1:
            warnings.append("moon_nakshatra_uncertain")
    elif time_accuracy == "approximate":
        warnings.append("approximate_time")
    if lagna is not None and charts.near_boundary(lagna, 30, 1.0):
        warnings.append("lagna_near_sign_boundary")

    timeline = summary = None
    if not unknown:
        timeline = dasha.vimshottari(lons["moon"], utc, dasha_depth, settings.dasha_year_days)
        summary = {"start_lord": timeline["start_lord"], "balance_years": timeline["balance_years"],
                   "current": dasha.current(timeline["maha"], as_of)}

    saturn_now = ephemeris.positions(julian_day_ut(as_of.astimezone(timezone.utc)), ayanamsha,
                                     node_type)["saturn"]["longitude"]
    exclude = frozenset(int(x) for x in settings.manglik_exclude_houses.split(",") if x.strip())
    doshas = [] if unknown else [dosha.manglik(lons, lagna, exclude), dosha.kaal_sarp(lons),
                                 dosha.pitra(lons, lagna), dosha.sade_sati(lons["moon"], saturn_now)]
    return {
        "meta": {"ayanamsha": ayanamsha, "ayanamsha_degrees": ephemeris.ayanamsha_value(jd, ayanamsha),
                 "node_type": node_type, "house_system": "whole_sign", "time_accuracy": time_accuracy,
                 "utc": utc.isoformat(), "utc_offset_minutes": offset, "julian_day_ut": jd,
                 "warnings": warnings},
        "lagna": None if lagna is None else {
            "longitude": lagna, "degree_in_sign": lagna % 30, "rashi": enums.rashi(lagna_sign),
            "nakshatra": enums.nakshatra(charts.nakshatra_index(lagna)), "pada": charts.pada(lagna)},
        "grahas": grahas,
        "charts": {"d1": charts.chart_model(lagna_sign, d1, "moon" if unknown else "lagna"),
                   "d9": charts.chart_model(d9_lagna, d9, "moon" if unknown else "lagna")},
        "dasha_summary": summary,
        "doshas": doshas,
        "birth_panchang": None if unknown else birth_panchang(jd, date, lat, lon, tz, ayanamsha),
    }
