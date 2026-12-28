"""Golden charts. Synthetic test data. Values frozen from Swiss Ephemeris 3.02 (pyswisseph3 3.2.1, built-in data); they match the
earlier 2.10.03 Moshier values within tolerance. Tolerance: 0.02 degrees (1.2 arc-minutes)."""
import pytest

from app.core.kundli import build_chart
from app.core.timeutil import TimeError, local_to_utc
from .conftest import AS_OF, DEG


def by(chart):
    return {g["graha"]: g for g in chart["grahas"]}


def test_lucknow_1985(lucknow):
    c = build_chart(**lucknow)
    g = by(c)
    assert c["meta"]["utc_offset_minutes"] == 330
    assert c["meta"]["utc"] == "1985-05-22T23:30:00+00:00"
    assert c["meta"]["ayanamsha_degrees"] == pytest.approx(23.653, abs=0.005)
    assert c["lagna"]["rashi"]["key"] == "vrishabha"
    assert c["lagna"]["degree_in_sign"] == pytest.approx(2.892, abs=DEG)
    assert (c["lagna"]["nakshatra"]["name_en"], c["lagna"]["pada"]) == ("Krittika", 2)
    assert (g["moon"]["rashi"]["key"], g["moon"]["nakshatra"]["name_en"], g["moon"]["pada"]) == ("mithuna", "Ardra", 2)
    assert g["moon"]["longitude"] == pytest.approx(72.801, abs=DEG)
    assert g["sun"]["rashi"]["key"] == "vrishabha"
    assert g["rahu"]["rashi"]["key"] == "mesha" and g["ketu"]["rashi"]["key"] == "tula"
    assert c["charts"]["d9"]["houses"][0]["rashi_index"] == 9  # Makara
    bp = c["birth_panchang"]  # born before sunrise, so the Vedic day is 22 May (Wednesday)
    assert (bp["vedic_date"], bp["vara"]["name_en"]) == ("1985-05-22", "Budhavara")
    assert (bp["tithi"]["paksha"], bp["tithi"]["name_en"], bp["nakshatra"]["name_en"]) == ("shukla", "Tritiya", "Ardra")
    s = c["dasha_summary"]
    assert s["start_lord"] == "rahu"
    assert s["balance_years"] == pytest.approx(9.718, abs=0.02)
    assert [x["lord"] for x in s["current"]] == ["saturn", "rahu"]
    d = {x["code"]: x for x in c["doshas"]}
    assert d["manglik"]["present"] and d["manglik"]["severity"] == "medium"
    assert d["manglik"]["from"] == ["lagna", "moon"]
    assert d["manglik"]["cancellations"] == ["jupiter_aspect"]
    assert not d["kaal_sarp"]["present"] and not d["pitra"]["present"]
    assert not d["sade_sati"]["present"] and d["sade_sati"]["dhaiya"] is None


def test_lucknow_1985_frozen_details(lucknow):
    c = build_chart(**lucknow)
    g = by(c)
    assert g["sun"]["degree_in_sign"] == pytest.approx(8.146, abs=DEG)
    assert (g["sun"]["nakshatra"]["name_en"], g["sun"]["pada"]) == ("Krittika", 4)
    for node, sign, nak, pada in (("rahu", "mesha", "Bharani", 4), ("ketu", "tula", "Vishakha", 2)):
        assert (g[node]["rashi"]["key"], g[node]["nakshatra"]["name_en"], g[node]["pada"]) == (sign, nak, pada)
        assert g[node]["degree_in_sign"] == pytest.approx(23.980, abs=DEG)
    bp = c["birth_panchang"]
    assert (bp["yoga"]["name_en"], bp["karana"]["name_en"]) == ("Shula", "Gara")
    saturn, rahu = c["dasha_summary"]["current"]  # as of 2026-12-26
    assert (saturn["start"].date().isoformat(), saturn["end"].date().isoformat()) == ("2011-02-09", "2030-02-09")
    assert (rahu["start"].date().isoformat(), rahu["end"].date().isoformat()) == ("2024-09-22", "2027-07-29")


def test_new_york_1990_dst():
    c = build_chart(date="1990-07-15", time="14:30", lat=40.7128, lon=-74.0060, tz="America/New_York", as_of=AS_OF)
    g = by(c)
    assert c["meta"]["utc_offset_minutes"] == -240
    assert c["lagna"]["rashi"]["key"] == "tula"
    assert c["lagna"]["degree_in_sign"] == pytest.approx(13.219, abs=DEG)
    assert (g["moon"]["rashi"]["key"], g["moon"]["nakshatra"]["name_en"], g["moon"]["pada"]) == ("mesha", "Ashwini", 2)
    assert c["dasha_summary"]["start_lord"] == "ketu"
    d = {x["code"]: x for x in c["doshas"]}
    assert d["manglik"]["cancellations"] == ["mars_own_sign"]
    assert d["sade_sati"]["phase"] == "rising"


def test_unknown_time(lucknow):
    c = build_chart(**{**lucknow, "time": None, "time_accuracy": "unknown"})
    assert c["lagna"] is None and c["dasha_summary"] is None and c["doshas"] == []
    assert all(g["house"] is None for g in c["grahas"])
    assert c["charts"]["d1"]["reference"] == "moon"
    assert "moon_nakshatra_uncertain" in c["meta"]["warnings"]


@pytest.mark.parametrize("lat,lon,tz,offset,degree,d9", [
    (27.7172, 85.3240, "Asia/Kathmandu", 345, 14.375, 4),
    (26.9798, 84.8507, "Asia/Kolkata", 330, 17.938, 5),
])
def test_timezone_boundary(lat, lon, tz, offset, degree, d9):
    c = build_chart(date="1995-01-10", time="06:15", lat=lat, lon=lon, tz=tz, as_of=AS_OF)
    assert c["meta"]["utc_offset_minutes"] == offset
    assert c["lagna"]["degree_in_sign"] == pytest.approx(degree, abs=DEG)
    assert c["charts"]["d9"]["houses"][0]["rashi_index"] == d9


def test_wartime_india_offset():
    assert local_to_utc("1943-01-01", "12:00", "Asia/Kolkata")[1] == 390


def test_dst_gap_and_overlap():
    with pytest.raises(TimeError) as gap:
        local_to_utc("2024-03-10", "02:30", "America/New_York")
    assert gap.value.code == "nonexistent_local_time"
    with pytest.raises(TimeError) as overlap:
        local_to_utc("2024-11-03", "01:30", "America/New_York")
    assert overlap.value.code == "ambiguous_local_time"
    assert local_to_utc("2024-11-03", "01:30", "America/New_York", fold=1)[1] == -300
