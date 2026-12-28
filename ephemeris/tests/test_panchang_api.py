
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
H = {"x-api-key": "test-key-local-only"}
AYODHYA = dict(lat=26.7922, lon=82.1998, tz="Asia/Kolkata")


def minutes(iso):
    return int(iso[11:13]) * 60 + int(iso[14:16])


def get(date):
    r = client.get("/internal/v1/panchang", params={"date": date, **AYODHYA}, headers=H)
    assert r.status_code == 200
    return r.json()


def test_panchang_2026_12_26():
    p = get("2026-12-26")
    assert (p["tithi"]["paksha"], p["tithi"]["name_en"]) == ("krishna", "Tritiya")
    assert p["nakshatra"]["name_en"] == "Pushya" and p["yoga"]["name_en"] == "Vaidhriti"
    assert p["karana"]["name_en"] == "Vanija" and p["vara"]["name_en"] == "Shanivara"
    assert abs(minutes(p["sunrise"]) - (6 * 60 + 47)) <= 2
    assert abs(minutes(p["rahu_kaal"]["start"]) - (9 * 60 + 24)) <= 2


def test_panchang_diwali_2026():
    p = get("2026-11-08")
    assert p["tithi"]["name_en"] == "Chaturdashi"
    assert abs(minutes(p["tithi"]["ends_at"]) - (11 * 60 + 28)) <= 2


def test_healthz():
    assert client.get("/healthz").json()["status"] == "ok"


def test_auth_required():
    assert client.post("/internal/v1/chart", json={}).status_code == 401


def test_validation_errors():
    good = dict(date="1985-05-23", time="05:00", **AYODHYA)
    assert client.post("/internal/v1/chart", json=good, headers=H).status_code == 200
    for bad in ({**good, "date": "23-05-1985"}, {**good, "lat": 95}, {**good, "time": None},
                {**good, "extra": 1}):
        r = client.post("/internal/v1/chart", json=bad, headers=H)
        assert r.status_code == 422 and "1985" not in r.text
    r = client.post("/internal/v1/chart", json={**good, "tz": "Mars/Base"}, headers=H)
    assert r.json()["detail"]["code"] == "invalid_timezone"
