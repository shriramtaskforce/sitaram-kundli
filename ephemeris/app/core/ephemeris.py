"""Thin, thread-safe wrapper over Swiss Ephemeris 3 (sidereal, geocentric, apparent).

The ONLY module allowed to import the library (enforced by tests/test_isolation.py).
"""
import threading

import swisseph3 as swe

from ..config import settings

AYANAMSHA_MODES = {"lahiri": swe.SIDM_LAHIRI, "raman": swe.SIDM_RAMAN, "kp": swe.SIDM_KRISHNAMURTI}
PLANETS = {"sun": swe.SUN, "moon": swe.MOON, "mars": swe.MARS, "mercury": swe.MERCURY,
           "jupiter": swe.JUPITER, "venus": swe.VENUS, "saturn": swe.SATURN}
_LOCK = threading.Lock()  # swe.set_sid_mode is process-global state


class EphemerisError(RuntimeError):
    pass


def _flags() -> int:
    return swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED


def _calc(jd: float, body: int) -> tuple[float, float]:
    values, retflag = swe.calc_ut(jd, body, _flags())
    if settings.require_ephe_files and not retflag & swe.FLG_SWIEPH:
        raise EphemerisError("Swiss Ephemeris data was not used for this calculation")
    return values[0] % 360, values[3]


def _prepare(ayanamsha: str) -> None:
    if ayanamsha not in AYANAMSHA_MODES:
        raise ValueError(f"unknown ayanamsha: {ayanamsha}")
    if settings.ephe_path:
        swe.set_ephe_path(settings.ephe_path)
    swe.set_sid_mode(AYANAMSHA_MODES[ayanamsha], 0, 0)


def positions(jd: float, ayanamsha: str = "lahiri", node_type: str = "mean") -> dict:
    with _LOCK:
        _prepare(ayanamsha)
        out = {}
        for name, body in PLANETS.items():
            lon, speed = _calc(jd, body)
            out[name] = {"longitude": lon, "speed": speed}
        lon, speed = _calc(jd, swe.MEAN_NODE if node_type == "mean" else swe.TRUE_NODE)
        out["rahu"] = {"longitude": lon, "speed": speed}
        out["ketu"] = {"longitude": (lon + 180) % 360, "speed": speed}
        return out


def ascendant(jd: float, lat: float, lon: float, ayanamsha: str = "lahiri") -> float:
    """Sidereal lagna. Houses for MVP are whole-sign, so only the ascendant degree is used."""
    with _LOCK:
        _prepare(ayanamsha)
        _cusps, ascmc = swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)
        return ascmc[0] % 360


def ayanamsha_value(jd: float, ayanamsha: str = "lahiri") -> float:
    with _LOCK:
        _prepare(ayanamsha)
        return swe.get_ayanamsa_ut(jd)


def tropical_ascendant(jd: float, lat: float, lon: float) -> float:
    """For verification tests only."""
    with _LOCK:
        _prepare("lahiri")
        return swe.houses_ex(jd, lat, lon, b"W", 0)[1][0] % 360


def ayanamsha_with_nutation(jd: float, ayanamsha: str = "lahiri") -> float:
    """Ayanamsha referred to the true equinox; for verification tests only."""
    with _LOCK:
        _prepare(ayanamsha)
        return swe.get_ayanamsa_ex_ut(jd, swe.FLG_SWIEPH)[1]


def julday(year: int, month: int, day: int, hour: float) -> float:
    return swe.julday(year, month, day, hour, swe.GREG_CAL)


def revjul(jd: float) -> tuple[int, int, int, float]:
    return swe.revjul(jd, swe.GREG_CAL)


def rise_set(jd_start: float, body: str, lat: float, lon: float, rising: bool) -> float | None:
    """Next rise or set after jd_start (upper limb with refraction: the visible sunrise)."""
    with _LOCK:
        _prepare("lahiri")
        flag = swe.CALC_RISE if rising else swe.CALC_SET
        res, times = swe.rise_trans(jd_start, PLANETS[body], flag, (lon, lat, 0.0), 1013.25, 15.0, swe.FLG_SWIEPH)
    return None if res != 0 else times[0]


def library_info() -> dict:
    return {"swisseph": swe.version, "ephe_path_set": bool(settings.ephe_path)}
