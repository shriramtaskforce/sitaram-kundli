"""Regression tests for the class of error behind a wrong lagna degree (synthetic data)."""
import math
from datetime import date

import pytest

from app.core import ephemeris
from app.core.kundli import build_chart
from .conftest import AS_OF

LAT, LON = 26.8467, 80.9462
JD = 2446208.4791666665  # 1985-05-22 23:30:00 UT
ARCMIN = 1 / 60


def arc(a: float, b: float) -> float:
    """Signed difference a - b in degrees, in (-180, 180]."""
    return (a - b + 180) % 360 - 180


def test_same_instant_in_utc_and_ist_gives_identical_chart(lucknow):
    ist = build_chart(**lucknow)
    utc = build_chart(**{**lucknow, "date": "1985-05-22", "time": "23:30", "tz": "UTC"})
    for key in ("lagna", "grahas", "charts", "dasha_summary", "doshas"):
        assert ist[key] == utc[key], key
    assert ist["meta"]["julian_day_ut"] == utc["meta"]["julian_day_ut"]
    # Vara is left out on purpose: it follows the civil calendar of the zone supplied.
    for key in ("tithi", "nakshatra", "yoga", "karana"):
        assert ist["birth_panchang"][key] == utc["birth_panchang"][key]


@pytest.mark.parametrize("jd", [JD, 2448088.2708333335, 2460000.5])
def test_ayanamsha_is_applied_to_the_lagna(jd):
    sidereal = ephemeris.ascendant(jd, LAT, LON)
    tropical = ephemeris.tropical_ascendant(jd, LAT, LON)
    assert abs(arc(sidereal, tropical - ephemeris.ayanamsha_with_nutation(jd))) < 0.05 * ARCMIN
    assert abs(arc(sidereal, tropical)) > 20


def test_lagna_matches_independent_formula():
    """Meeus sidereal time and mean obliquity; does not use the library's house routine."""
    t = (JD - 2451545.0) / 36525
    gmst = 280.46061837 + 360.98564736629 * (JD - 2451545.0) + 0.000387933 * t * t - t ** 3 / 38710000
    ramc, eps = math.radians((gmst + LON) % 360), math.radians(23.439291 - 0.0130042 * t)
    asc = math.degrees(math.atan2(math.cos(ramc),
                                  -(math.sin(ramc) * math.cos(eps) + math.tan(math.radians(LAT)) * math.sin(eps))))
    assert abs(arc(asc % 360, ephemeris.tropical_ascendant(JD, LAT, LON))) < 1 * ARCMIN


@pytest.mark.parametrize("dlat,dlon,limit_arcmin", [(0.1, 0, 4), (-0.1, 0, 4), (0, 0.1, 8), (0, -0.1, 8)])
def test_coordinate_sensitivity_is_bounded(dlat, dlon, limit_arcmin):
    moved = ephemeris.ascendant(JD, LAT + dlat, LON + dlon)
    assert abs(arc(moved, ephemeris.ascendant(JD, LAT, LON))) < limit_arcmin * ARCMIN


@pytest.mark.parametrize("offset", [0, 270, 300, 360, -330])
def test_wrong_offset_is_caught(lucknow, offset):
    wrong = build_chart(**{**lucknow, "offset_override_minutes": offset})
    assert abs(arc(wrong["lagna"]["longitude"], build_chart(**lucknow)["lagna"]["longitude"])) > 5


def test_lagna_at_sunrise_is_close_to_the_sun():
    rise = ephemeris.rise_set(ephemeris.julday(1985, 5, 22, 18.5), "sun", LAT, LON, True)
    assert rise > JD  # born before sunrise
    sun = ephemeris.positions(rise)["sun"]["longitude"]
    assert abs(arc(ephemeris.ascendant(rise, LAT, LON), sun)) < 1.5
