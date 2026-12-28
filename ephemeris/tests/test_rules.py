from datetime import datetime, timedelta, timezone

import pytest

from app.core import charts, dasha, dosha

BIRTH = datetime(2000, 1, 1, tzinfo=timezone.utc)


@pytest.mark.parametrize("lon,expected", [
    (0.0, 0), (29.99, 8),       # Mesha (movable) starts from Mesha, ends Dhanu
    (30.0, 9), (59.99, 5),      # Vrishabha (fixed) starts from Makara, ends Kanya
    (60.0, 6), (89.99, 2),      # Mithuna (dual) starts from Tula, ends Mithuna
    (90.0, 3), (120.0, 0), (150.0, 9), (359.99, 11),
])
def test_navamsha(lon, expected):
    assert charts.navamsha_sign(lon) == expected


def test_nakshatra_edges():
    assert charts.nakshatra_index(66.6666) == 4
    assert charts.nakshatra_index(66.6667) == 5
    assert charts.pada(359.999) == 4


def test_dasha_totals_and_boundary():
    out = dasha.vimshottari(0.0, BIRTH)  # start of Ashwini: full 7 years of Ketu
    assert out["balance_years"] == 7
    assert sum(y for _, y in dasha.LORDS) == 120
    end = out["maha"][0]["end"]
    assert end == BIRTH + timedelta(days=7 * 365.25)
    assert dasha.current(out["maha"], end - timedelta(seconds=1))[0]["lord"] == "ketu"
    assert dasha.current(out["maha"], end)[0]["lord"] == "venus"  # half-open interval


def base(**kw):
    lon = dict(sun=10, moon=40, mars=70, mercury=20, jupiter=130, venus=50, saturn=200, rahu=300, ketu=120)
    lon.update(kw)
    return lon


def test_manglik_positive():
    r = dosha.manglik(base(mars=185, jupiter=250, moon=40, venus=50), lagna_lon=5)
    assert r["present"] and "lagna" in r["from"] and r["cancellations"] == []


def test_manglik_negative():
    r = dosha.manglik(base(mars=70, moon=10, venus=10), lagna_lon=5)  # 3rd from all three
    assert not r["present"] and r["severity"] == "none"


def test_manglik_cancellation_lowers_severity():
    r = dosha.manglik(base(mars=280, moon=100, venus=100, jupiter=30), lagna_lon=100)  # exalted Mars in 7th
    assert "mars_exalted" in r["cancellations"] and r["severity"] == "medium"


def test_kaal_sarp():
    hemmed = base(sun=10, moon=40, mars=70, mercury=20, jupiter=90, venus=50, saturn=100, rahu=0, ketu=180)
    assert dosha.kaal_sarp(hemmed)["present"]
    assert not dosha.kaal_sarp({**hemmed, "saturn": 200})["present"]


def test_pitra():
    assert dosha.pitra(base(sun=100, saturn=105), None)["present"]
    assert not dosha.pitra(base(sun=100, saturn=140), None)["present"]


@pytest.mark.parametrize("saturn,phase,dhaiya", [(45, "rising", None), (75, "peak", None),
                                                  (105, "setting", None), (165, None, "kantaka"),
                                                  (285, None, "ashtama"), (345, None, None)])
def test_sade_sati(saturn, phase, dhaiya):
    r = dosha.sade_sati(75, saturn)  # natal Moon in Mithuna
    assert (r["phase"], r["dhaiya"]) == (phase, dhaiya)
