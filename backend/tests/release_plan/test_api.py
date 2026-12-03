"""The routes, with store stubbed: auth, the range, and the v1 shape."""
from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.release_plan import store
from app.settings import settings

TOKEN = "blast-planner:s3cret"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
RANGE = "from=2027-01-01&to=2027-06-30"
ROW = {"id": 7, "key": "cal-4675", "calendar_id": "4675", "sheet_gid": None,
       "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE", "tabs": ["JAN 9-VAL&AM REPEAT"],
       "date": date(2027, 1, 9), "end_date": None, "tentative": False, "cancelled": False,
       "season": "S27", "season_id": 3,
       "styles": [{"slot": 1, "tab": "JAN 9-VAL&AM REPEAT", "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                   "collection": "AMERICANA", "photo_url": "/uploads/s27/a.jpg",
                   "colors": [{"name": "NAVY", "photo_url": "/uploads/s27/a.jpg"}]}]}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(settings, "read_tokens", TOKEN)
    monkeypatch.setattr(settings, "public_url", "https://pdm.example.com")
    return TestClient(app)


def test_no_token_is_401_in_the_v1_shape(client):
    r = client.get(f"/api/v1/release-plan?{RANGE}")
    assert r.status_code == 401
    assert r.json() == {"error": {"code": "unauthorized", "message": "A valid token is required."}}


def test_the_rest_of_the_api_keeps_its_401(client):
    r = client.get("/api/release-plan?season=S27")
    assert r.status_code == 401 and r.json() == {"error": "Sign in to read this"}


@pytest.mark.parametrize("qs", ["", "from=2027-01-01", "from=2027-01-01&to=nope",
                                "from=2027-02-01&to=2027-01-01", "from=2027-01-01&to=2028-03-01"])
def test_a_bad_range_is_422(client, monkeypatch, qs):
    monkeypatch.setattr(store, "releases", lambda **kw: pytest.fail("must not query"))
    r = client.get(f"/api/v1/release-plan?{qs}", headers=AUTH)
    assert r.status_code == 422 and r.json()["error"]["code"] == "invalid_range"


def test_nothing_planned_is_200(client, monkeypatch):
    monkeypatch.setattr(store, "releases", lambda **kw: [])
    r = client.get(f"/api/v1/release-plan?{RANGE}", headers=AUTH)
    assert r.status_code == 200
    body = r.json()
    assert body["releases"] == [] and body["synced_at"] is None
    assert body["date_time_zone"] == "America/New_York"


def test_the_v1_shape(client, monkeypatch):
    seen = {}

    def fake(**kw):
        seen.update(kw)
        return [ROW]
    monkeypatch.setattr(store, "releases", fake)
    monkeypatch.setattr(store, "synced_at",
                        lambda codes: datetime(2026, 12, 3, 1, 50, 12, tzinfo=timezone.utc))
    r = client.get(f"/api/v1/release-plan?{RANGE}", headers=AUTH)
    assert r.status_code == 200
    assert seen == {"start": date(2027, 1, 1), "end": date(2027, 6, 30)}
    body = r.json()
    assert body["synced_at"] == "2026-12-03T01:50:12Z"
    rel = body["releases"][0]
    assert rel["id"] == "S27:cal-4675" and rel["calendar_id"] == "4675"
    assert rel["styles"][0]["photo_url"] == "https://pdm.example.com/uploads/s27/a.jpg"


def test_an_unknown_v1_path_is_404(client):
    r = client.get("/api/v1/nothing", headers=AUTH)
    assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"


def test_a_read_token_cannot_sync(client):
    r = client.post("/api/release-plan/sync", json={"season": "S27"}, headers=AUTH)
    assert r.status_code == 403


def test_the_sheet_link_cannot_be_set_from_outside(client):
    r = client.put("/api/release-plan/source", json={"season": "S27", "sheet": "x"},
                   headers={"Authorization": "Bearer nope"})
    assert r.status_code == 401
    assert all(getattr(rt, "path", "") != "/api/release-plan/source" for rt in client.app.routes)
