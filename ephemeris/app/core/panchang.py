"""Daily panchang. Elements are evaluated at local sunrise (udaya convention)."""
from datetime import date as Date, datetime, timedelta
from zoneinfo import ZoneInfo

from . import enums
from .charts import NAK_SPAN
from .ephemeris import positions, rise_set
from .timeutil import jd_to_local, julian_day_ut

# Eighth-part of daytime (1-8), indexed by Python weekday (Monday = 0)
RAHU_PART = [2, 7, 5, 6, 4, 3, 8]
YAMA_PART = [4, 3, 2, 1, 7, 6, 5]
GULIKA_PART = [6, 5, 4, 3, 2, 1, 7]


def _angles(jd: float, ayanamsha: str) -> tuple[float, float, float]:
    p = positions(jd, ayanamsha)
    sun, moon = p["sun"]["longitude"], p["moon"]["longitude"]
    return (moon - sun) % 360, moon, (sun + moon) % 360


def _end_time(jd: float, value, span: float, ayanamsha: str) -> float:
    """Bisection for the instant the current segment ends (all three angles increase)."""
    index = int(value(_angles(jd, ayanamsha)) // span)
    target = ((index + 1) * span) % 360
    lo, hi = jd, jd + 1.5
    for _ in range(40):
        mid = (lo + hi) / 2
        ahead = (value(_angles(mid, ayanamsha)) - target + 180) % 360 - 180
        lo, hi = (lo, mid) if ahead >= 0 else (mid, hi)
    return hi


def karana_name(index: int) -> str:
    """index 0..59 = half-tithi number from new moon."""
    if index == 0:
        return "Kimstughna"
    if index >= 57:
        return ["Shakuni", "Chatushpada", "Naga"][index - 57]
    return enums.KARANA_MOVABLE[(index - 1) % 7]


def tithi_info(index: int) -> dict:
    """index 0..29."""
    paksha = "shukla" if index < 15 else "krishna"
    name = "Purnima" if index == 14 else "Amavasya" if index == 29 else enums.TITHI[index % 15]
    return {"number": index % 15 + 1, "index": index, "paksha": paksha, "name_en": name}


def panchang(day: str, lat: float, lon: float, tz: str, ayanamsha: str = "lahiri") -> dict:
    d = Date.fromisoformat(day)
    midnight = datetime(d.year, d.month, d.day, tzinfo=ZoneInfo(tz))
    jd0 = julian_day_ut(midnight.astimezone(ZoneInfo("UTC")))
    rise = rise_set(jd0, "sun", lat, lon, True)
    sett = None if rise is None else rise_set(rise, "sun", lat, lon, False)
    if rise is None or sett is None:
        raise ValueError("no_sunrise")  # polar day/night
    elong, moon, total = _angles(rise, ayanamsha)

    def local(jd):
        return None if jd is None else jd_to_local(jd, tz).isoformat(timespec="minutes")

    def element(value, span, info):
        return {**info, "ends_at": local(_end_time(rise, value, span, ayanamsha))}

    part = (sett - rise) / 8

    def window(n):
        return {"start": local(rise + (n - 1) * part), "end": local(rise + n * part)}

    wd = d.weekday()
    muhurta = (sett - rise) / 15
    moonrise = rise_set(jd0, "moon", lat, lon, True)
    if moonrise is not None and moonrise >= jd0 + 1:
        moonrise = None
    nak = int(moon // NAK_SPAN)
    yoga = int(total // NAK_SPAN)
    kar = int(elong // 6)
    return {
        "date": day, "location": {"lat": lat, "lon": lon, "tz": tz},
        "sunrise": local(rise), "sunset": local(sett), "moonrise": local(moonrise),
        "vara": {"name_en": enums.VARA[wd][0], "name_hi": enums.VARA[wd][1]},
        "tithi": element(lambda a: a[0], 12, tithi_info(int(elong // 12))),
        "nakshatra": element(lambda a: a[1], NAK_SPAN, enums.nakshatra(nak)),
        "yoga": element(lambda a: a[2], NAK_SPAN, {"index": yoga, "name_en": enums.YOGA[yoga]}),
        "karana": element(lambda a: a[0], 6, {"index": kar, "name_en": karana_name(kar)}),
        "rahu_kaal": window(RAHU_PART[wd]), "yamaganda": window(YAMA_PART[wd]),
        "gulika_kaal": window(GULIKA_PART[wd]),
        # 8th of 15 daytime muhurtas; traditionally not used on Wednesday
        "abhijit": {"start": local(rise + 7 * muhurta), "end": local(rise + 8 * muhurta), "applicable": wd != 2},
    }


def birth_panchang(jd_birth: float, local_date: str, lat: float, lon: float, tz: str,
                   ayanamsha: str = "lahiri") -> dict:
    """Tithi, nakshatra, yoga, karana AT the birth instant; vara of the Vedic (sunrise-to-sunrise) day."""
    d = Date.fromisoformat(local_date)
    midnight = datetime(d.year, d.month, d.day, tzinfo=ZoneInfo(tz))
    rise = rise_set(julian_day_ut(midnight.astimezone(ZoneInfo("UTC"))), "sun", lat, lon, True)
    if rise is not None and jd_birth < rise:
        d -= timedelta(days=1)
    elong, moon, total = _angles(jd_birth, ayanamsha)
    yoga, kar = int(total // NAK_SPAN), int(elong // 6)
    return {"vara": {"name_en": enums.VARA[d.weekday()][0], "name_hi": enums.VARA[d.weekday()][1]},
            "vedic_date": d.isoformat(), "tithi": tithi_info(int(elong // 12)),
            "nakshatra": enums.nakshatra(int(moon // NAK_SPAN)),
            "yoga": {"index": yoga, "name_en": enums.YOGA[yoga]},
            "karana": {"index": kar, "name_en": karana_name(kar)}}
