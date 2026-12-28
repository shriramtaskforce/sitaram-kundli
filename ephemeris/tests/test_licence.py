"""Licence modes: startup validation, health report, attribution, identical output."""
import os
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import licence
from app.main import app

ROOT = Path(__file__).resolve().parents[1]
client = TestClient(app)
AUTH = {"x-api-key": "test-key-local-only"}
KEY = "DUMMY-ORDER-REF-7f3a"
FUTURE = (date.today() + timedelta(days=400)).isoformat()
COMMERCIAL = {"EPHEMERIS_LICENCE_MODE": "commercial", "EPHEMERIS_LICENCE_KEY": KEY,
              "EPHEMERIS_LICENCEE_NAME": "TEST LICENCEE", "EPHEMERIS_LICENCE_EXPIRY": FUTURE}
AGPL = {"EPHEMERIS_LICENCE_MODE": "agpl", "EPHEMERIS_SOURCE_URL": "https://example.org/source"}
LICENCE_VARS = ("EPHEMERIS_LICENCE_MODE", "EPHEMERIS_LICENCE_KEY", "EPHEMERIS_LICENCEE_NAME",
                "EPHEMERIS_LICENCE_EXPIRY", "EPHEMERIS_SOURCE_URL", "EPHEMERIS_ATTRIBUTION_TEXT",
                "PUBLIC_DEPLOYMENT")


def clean_env(extra: dict) -> dict:
    env = {k: v for k, v in os.environ.items() if k not in LICENCE_VARS}
    return {**env, "SERVICE_API_KEY": AUTH["x-api-key"], **extra}


def run(code: str, extra: dict):
    return subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=clean_env(extra), capture_output=True)


@pytest.fixture
def use_licence(monkeypatch):
    def apply(env):
        lic = licence.load(env)
        monkeypatch.setattr(licence, "current", lambda: lic)
        return lic
    return apply


@pytest.mark.parametrize("env,match", [
    ({"EPHEMERIS_LICENCE_MODE": "free"}, "agpl"),
    ({"PUBLIC_DEPLOYMENT": "yes"}, "PUBLIC_DEPLOYMENT"),
    ({"PUBLIC_DEPLOYMENT": "true"}, "EPHEMERIS_SOURCE_URL"),
    ({"EPHEMERIS_SOURCE_URL": "http://example.org"}, "https"),
    ({"EPHEMERIS_LICENCE_KEY": KEY}, "must be empty"),
    ({**COMMERCIAL, "EPHEMERIS_LICENCE_KEY": ""}, "EPHEMERIS_LICENCE_KEY"),
    ({**COMMERCIAL, "EPHEMERIS_LICENCEE_NAME": " "}, "EPHEMERIS_LICENCEE_NAME"),
    ({**COMMERCIAL, "EPHEMERIS_LICENCE_EXPIRY": ""}, "EPHEMERIS_LICENCE_EXPIRY"),
    ({**COMMERCIAL, "EPHEMERIS_LICENCE_EXPIRY": "31/12/2032"}, "ISO date"),
    ({**COMMERCIAL, "EPHEMERIS_LICENCE_EXPIRY": "2020-01-01"}, "expired"),
])
def test_invalid_configuration_is_refused(env, match):
    with pytest.raises(licence.LicenceError, match=match) as err:
        licence.load(env)
    assert KEY not in str(err.value)


def test_valid_on_expiry_day_and_not_after():
    env = {**COMMERCIAL, "EPHEMERIS_LICENCE_EXPIRY": "2032-12-31"}
    assert not licence.load(env, today=date(2032, 12, 31)).expired(date(2032, 12, 31))
    with pytest.raises(licence.LicenceError):
        licence.load(env, today=date(2033, 1, 1))


def test_private_agpl_without_source_url_warns(caplog):
    assert licence.load({}).mode == "agpl"
    assert "do NOT expose" in caplog.text


def test_key_is_never_kept_or_logged(caplog):
    caplog.set_level("DEBUG")
    lic = licence.load({**COMMERCIAL, "EPHEMERIS_LICENCE_EXPIRY": date.today().isoformat()})
    assert KEY not in repr(lic) + str(lic.attribution()) + caplog.text


@pytest.mark.parametrize("extra,ok", [({}, True), (COMMERCIAL, True), ({**AGPL, "PUBLIC_DEPLOYMENT": "true"}, True),
                                      ({"PUBLIC_DEPLOYMENT": "true"}, False),
                                      ({**COMMERCIAL, "EPHEMERIS_LICENCE_EXPIRY": "2020-01-01"}, False),
                                      ({"EPHEMERIS_LICENCE_MODE": KEY}, False)])
def test_service_startup(extra, ok):
    done = run("import app.main", extra)
    assert (done.returncode == 0) is ok, done.stderr.decode()
    assert KEY.encode() not in done.stdout + done.stderr


@pytest.mark.parametrize("env,expiry", [(AGPL, None), (COMMERCIAL, FUTURE)])
def test_healthz_reports_mode_and_expiry_only(use_licence, env, expiry):
    use_licence(env)
    body = client.get("/healthz").json()
    assert (body["licence_mode"], body["licence_expiry"]) == (env["EPHEMERIS_LICENCE_MODE"], expiry)
    assert KEY not in str(body)


def test_lapsed_licence_stops_service(monkeypatch):
    lapsed = licence.Licence("commercial", True, expiry=date(2020, 1, 1))
    monkeypatch.setattr(licence, "current", lambda: lapsed)
    assert client.get("/healthz").status_code == 503
    assert client.post("/internal/v1/chart", json={}, headers=AUTH).status_code == 503


def test_attribution_follows_mode(use_licence):
    def fetch(env):
        use_licence(env)
        return client.get("/internal/v1/attribution", headers=AUTH).json()

    agpl = fetch(AGPL)
    assert "Affero" in agpl["text"] and agpl["source_url"] == AGPL["EPHEMERIS_SOURCE_URL"]
    commercial = fetch(COMMERCIAL)
    assert commercial == {"licence_mode": "commercial", "text": "SWISS EPHEMERIS Inside", "source_url": None}
    assert "Astrodienst" not in commercial["text"]
    assert fetch({**COMMERCIAL, "EPHEMERIS_ATTRIBUTION_TEXT": "Agreed wording"})["text"] == "Agreed wording"


GOLDEN = """
import sys
from datetime import datetime, timezone
from fastapi.testclient import TestClient
import app.core.kundli as kundli
from app.main import app

class Frozen(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 26, tzinfo=timezone.utc)

kundli.datetime = Frozen
r = TestClient(app).post("/internal/v1/chart", headers={"x-api-key": "test-key-local-only"}, json={
    "date": "1985-05-23", "time": "05:00", "lat": 26.8467, "lon": 80.9462, "tz": "Asia/Kolkata"})
r.raise_for_status()
sys.stdout.buffer.write(r.content)
"""


def test_golden_chart_is_byte_identical_in_both_modes():
    agpl, commercial = run(GOLDEN, AGPL), run(GOLDEN, COMMERCIAL)
    assert agpl.returncode == 0 == commercial.returncode, agpl.stderr.decode() + commercial.stderr.decode()
    assert len(agpl.stdout) > 2000
    assert agpl.stdout == commercial.stdout
