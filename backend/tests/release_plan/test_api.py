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
                   "colors": [{"name": "NAVY", "photo_url": "/uploads/s27/a.jpg"}],
                   "double_photos": [{"photo_url": "/uploads/s27/doubles/a+b-h0117-0123456789.jpg",
                                "colours": ["NAVY"],
                                "with": [{"style_id": 4790, "name": "FLAG CREW COTTON",
                                          "colours": []}]}]}]}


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
    assert rel["styles"][0]["double_photos"] == [{
        "photo_url": "https://pdm.example.com/uploads/s27/doubles/a+b-h0117-0123456789.jpg",
        "shoot": None,
        "colours": ["NAVY"],
        "with": [{"style_id": 4790, "name": "FLAG CREW COTTON", "colours": []}]}]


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





def operator(monkeypatch):
    from app.auth import OPERATOR as ROLE, issue
    return {"Authorization": f"Bearer {issue(ROLE)['token']}"}


def test_an_operator_writes_a_note(client, monkeypatch):
    saved = {}
    monkeypatch.setattr(store, "season", lambda code: {"id": 3, "code": "S27"} if code == "S27" else None)
    monkeypatch.setattr(store, "release_exists", lambda sid, key: key == "cal-4675")
    monkeypatch.setattr(store, "set_note", lambda sid, key, style, note: saved.update(
        args=(sid, key, style, note)))
    body = {"season": "S27", "release": "cal-4675", "style_id": 4812, "note": "  hero of the blast "}
    r = client.put("/api/release-plan/note", json=body, headers=operator(monkeypatch))
    assert r.status_code == 200 and r.json() == {"note": "hero of the blast"}
    assert saved["args"] == (3, "cal-4675", 4812, "hero of the blast")


def test_a_note_needs_a_real_release_and_a_sane_length(client, monkeypatch):
    monkeypatch.setattr(store, "season", lambda code: {"id": 3, "code": "S27"})
    monkeypatch.setattr(store, "release_exists", lambda sid, key: key == "cal-4675")
    monkeypatch.setattr(store, "set_note", lambda *a: pytest.fail("must not save"))
    h = operator(monkeypatch)
    r = client.put("/api/release-plan/note", json={"season": "S27", "release": "cal-1", "style_id": 1,
                                                   "note": "x"}, headers=h)
    assert r.status_code == 404
    r = client.put("/api/release-plan/note", json={"season": "S27", "release": "cal-4675", "style_id": 1,
                                                   "note": "x" * 501}, headers=h)
    assert r.status_code == 400


def test_a_read_token_cannot_write_a_note(client):
    r = client.put("/api/release-plan/note", json={}, headers=AUTH)
    assert r.status_code == 403


JPG = (b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00\xff\xdb\x00C\x00"
       + b"\xff" * 64 + b"\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xc4\x00\x14"
       + b"\x00\x01" + b"\x00" * 15 + b"\xff\xda\x00\x08\x01\x01\x00\x00?\x10")


def test_one_photo_is_tagged_with_several_styles(client, monkeypatch):
    from app.release_plan import store as st
    from app import photos
    saved, put = {}, {}
    monkeypatch.setattr(st, "season", lambda code: {"id": 3, "code": "S27"})
    monkeypatch.setattr(st, "season_style_names", lambda sid, ids: {668: "BEACH V COTTON", 734: "CYNTHIA HALF SLEEVE TOP COTTON"})
    monkeypatch.setattr(st, "add_release_photo", lambda sid, path, tags: saved.update(path=path, tags=tags) or 9)
    monkeypatch.setattr(photos, "put", lambda name, data, ct: put.update(name=name))
    monkeypatch.setattr("app.routers.release_plan.shrink", lambda data: (b"jpeg", ".jpg"))
    tags = '[{"style_id": 668, "colour": "MYKONOS/BREAKER WHITE"}, {"style_id": 734}]'
    r = client.post("/api/release-plan/photos", headers=operator(monkeypatch),
                    data={"season": "S27", "tags": tags},
                    files={"image": ("group.jpg", JPG, "image/jpeg")})
    assert r.status_code == 200, r.text
    assert put["name"].startswith("s27/release-plan/beach-v-cotton+cynthia-half-sleeve-top-cotton-")
    assert saved["path"] == "/uploads/" + put["name"]
    assert saved["tags"] == [(668, "MYKONOS/BREAKER WHITE"), (734, None)]


def test_a_photo_needs_at_least_one_style_of_the_season(client, monkeypatch):
    from app.release_plan import store as st
    monkeypatch.setattr(st, "season", lambda code: {"id": 3, "code": "S27"})
    monkeypatch.setattr(st, "season_style_names", lambda sid, ids: {668: "BEACH V COTTON"})
    monkeypatch.setattr(st, "add_release_photo", lambda *a: pytest.fail("must not save"))
    h = operator(monkeypatch)
    for tags in ("[]", "not json", '[{"style_id": 999}]'):
        r = client.post("/api/release-plan/photos", headers=h, data={"season": "S27", "tags": tags},
                        files={"image": ("g.jpg", JPG, "image/jpeg")})
        assert r.status_code == 400, (tags, r.text)


# ------------------------------------------------------------------ the board
@pytest.fixture
def board_store(monkeypatch):
    calls = {}
    monkeypatch.setattr(store, "season", lambda code: {"id": 3, "code": "S27"} if code == "S27" else None)
    monkeypatch.setattr(store, "season_style_names", lambda sid, ids: {i: "X" for i in ids if i in (668, 734)})
    monkeypatch.setattr(store, "placeable", lambda sid, key: {
        "cal-4685": ["LUCKY", "EASTER"], "unscheduled": []}.get(key))
    monkeypatch.setattr(store, "place", lambda *a: calls.update(place=a))
    monkeypatch.setattr(store, "unplace", lambda *a: calls.update(unplace=a))
    return calls


def test_a_style_is_placed_on_a_release_and_collection(client, monkeypatch, board_store):
    h = operator(monkeypatch)
    r = client.post("/api/release-plan/board/place", headers=h, json={
        "season": "S27", "release": "cal-4685", "collection": "EASTER", "style_id": 668,
        "from_release": "unscheduled"})
    assert r.status_code == 200, r.text
    assert board_store["place"] == (3, "cal-4685", "EASTER", 668, "unscheduled", None)


def test_a_placement_must_name_a_real_release_collection_and_style(client, monkeypatch, board_store):
    h = operator(monkeypatch)
    bad = [({"release": "cal-1", "collection": "", "style_id": 668}, 404),
           ({"release": "cal-4685", "collection": "VDAY", "style_id": 668}, 400),
           ({"release": "cal-4685", "collection": "LUCKY", "style_id": 999}, 400),
           ({"release": "unscheduled", "collection": "LUCKY", "style_id": 668}, 400)]
    for body, status in bad:
        r = client.post("/api/release-plan/board/place", headers=h, json={"season": "S27", **body})
        assert r.status_code == status, (body, r.text)
    assert "place" not in board_store


def test_a_style_is_taken_off_a_release(client, monkeypatch, board_store):
    r = client.post("/api/release-plan/board/remove", headers=operator(monkeypatch),
                    json={"season": "S27", "release": "cal-4685", "style_id": 734})
    assert r.status_code == 200 and board_store["unplace"] == (3, "cal-4685", 734)


def test_a_read_token_cannot_change_the_board(client, board_store):
    r = client.post("/api/release-plan/board/place", headers=AUTH,
                    json={"season": "S27", "release": "cal-4685", "style_id": 668})
    assert r.status_code == 403 and "place" not in board_store


def test_sync_answers_then_reads_the_double_photos(client, monkeypatch):
    from app.release_plan import auto, sync
    monkeypatch.setattr(sync, "run", lambda code: {"season": "S27", "releases": []})
    later = []
    monkeypatch.setattr(auto, "read_doubles_soon", later.append)
    r = client.post("/api/release-plan/sync", json={"season": "s27"}, headers=operator(monkeypatch))
    assert r.status_code == 200 and later == ["S27"]


def test_a_colour_box_legend_is_set_and_checked(client, monkeypatch, board_store):
    saved = {}
    monkeypatch.setattr(store, "set_colour_mark", lambda sid, key, style, colour, legend: saved.update(
        args=(sid, key, style, colour, legend)))
    h = operator(monkeypatch)
    ok = {"season": "S27", "release": "cal-4685", "style_id": 668, "colour": "NAVY"}
    r = client.post("/api/release-plan/board/legend", json={**ok, "legend": "future_release"}, headers=h)
    assert r.status_code == 200 and saved["args"][2:] == (668, "NAVY", "future_release")
    assert client.post("/api/release-plan/board/legend", json={**ok, "legend": None}, headers=h).status_code == 200
    assert saved["args"][4] is None
    assert client.post("/api/release-plan/board/legend", json={**ok, "legend": "pink"}, headers=h).status_code == 400
    assert client.post("/api/release-plan/board/legend", json={**ok, "colour": ""}, headers=h).status_code == 400
    assert client.post("/api/release-plan/board/legend", json={**ok, "release": "cal-1", "legend": "new"},
                       headers=h).status_code == 404
    # A read token cannot.
    assert client.post("/api/release-plan/board/legend", json={**ok, "legend": "new"}, headers=AUTH).status_code == 403


def test_a_photo_of_several_styles_is_served(client, monkeypatch):
    from app import photos
    if not photos.on_gcs():
        pytest.skip("the bucket route is only there with a bucket")
    monkeypatch.setattr(photos, "link", lambda name: f"https://storage.example.com/{name}")
    r = client.get("/uploads/s27/doubles/kate-striped-v-cotton+mini-daisy-v-cotton-m0117-0123456789.jpg",
                   follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"].endswith("+mini-daisy-v-cotton-m0117-0123456789.jpg")
    # Anything but a slug's characters and "+" is still no photo.
    assert client.get("/uploads/s27/x%20y.jpg", follow_redirects=False).status_code == 404
    assert client.get("/uploads/s27/X.jpg", follow_redirects=False).status_code == 404


def test_printing_a_release_is_its_print_date(client, monkeypatch, board_store):
    monkeypatch.setattr(store, "mark_printed", lambda sid, key: "2026-12-04T06:00:00Z")
    h = operator(monkeypatch)
    r = client.post("/api/release-plan/board/printed", json={"season": "S27", "release": "cal-4685"}, headers=h)
    assert r.status_code == 200 and r.json() == {"release": "cal-4685", "printed_at": "2026-12-04T06:00:00Z"}
    assert client.post("/api/release-plan/board/printed", json={"season": "S27", "release": "cal-1"},
                       headers=h).status_code == 404


def test_a_double_photo_is_picked_over_a_style(client, monkeypatch, board_store):
    saved = {}
    monkeypatch.setattr(store, "is_double_of", lambda sid, style, url: url == "/uploads/s27/doubles/x.jpg")
    monkeypatch.setattr(store, "set_double_pick", lambda *a: saved.update(args=a))
    h = operator(monkeypatch)
    ok = {"season": "S27", "release": "cal-4685", "style_id": 668, "slot": 1}
    r = client.post("/api/release-plan/board/double", json={**ok, "photo_url": "/uploads/s27/doubles/x.jpg"}, headers=h)
    assert r.status_code == 200 and saved["args"][2:] == (668, 1, "/uploads/s27/doubles/x.jpg")
    assert client.post("/api/release-plan/board/double", json={**ok, "photo_url": None}, headers=h).status_code == 200
    assert client.post("/api/release-plan/board/double", json={**ok, "photo_url": "/elsewhere.jpg"},
                       headers=h).status_code == 400
    assert client.post("/api/release-plan/board/double", json={**ok, "slot": 5, "photo_url": None},
                       headers=h).status_code == 400


def test_a_note_on_a_style_with_no_date_yet(client, monkeypatch):
    saved = {}
    monkeypatch.setattr(store, "season", lambda code: {"id": 3, "code": "S27"})
    monkeypatch.setattr(store, "release_exists", lambda sid, key: False)
    monkeypatch.setattr(store, "set_note", lambda *a: saved.update(args=a))
    r = client.put("/api/release-plan/note", headers=operator(monkeypatch),
                   json={"season": "S27", "release": "unscheduled", "style_id": 668, "note": "wait"})
    assert r.status_code == 200 and saved["args"] == (3, "unscheduled", 668, "wait")


def test_a_note_on_a_double_photo_slot(client, monkeypatch, board_store):
    saved = {}
    monkeypatch.setattr(store, "set_head_note", lambda *a: saved.update(args=a))
    h = operator(monkeypatch)
    ok = {"season": "S27", "release": "cal-4685", "style_id": 668, "slot": 1}
    r = client.post("/api/release-plan/board/head-note", json={**ok, "note": "  for the  email "}, headers=h)
    assert r.status_code == 200 and saved["args"] == (3, "cal-4685", 668, 1, "for the email")
    assert client.post("/api/release-plan/board/head-note", json={**ok, "note": ""}, headers=h).status_code == 200
    assert saved["args"][4] == ""
    bad = [({**ok, "slot": 2, "note": "x"}, 400), ({**ok, "note": "x" * 501}, 400),
           ({**ok, "release": "cal-1", "note": "x"}, 404), ({**ok, "style_id": 999, "note": "x"}, 400)]
    for body, status in bad:
        assert client.post("/api/release-plan/board/head-note", json=body, headers=h).status_code == status, body
    assert client.post("/api/release-plan/board/head-note", json={**ok, "note": "x"},
                       headers=AUTH).status_code == 403


def test_a_style_colour_cells_are_put_in_order(client, monkeypatch, board_store):
    saved = {}
    monkeypatch.setattr(store, "set_colour_order", lambda *a: saved.update(args=a))
    h = operator(monkeypatch)
    ok = {"season": "S27", "release": "cal-4685", "style_id": 668}
    r = client.post("/api/release-plan/board/order", json={**ok, "colours": ["NAVY", " RED "]}, headers=h)
    assert r.status_code == 200 and saved["args"] == (3, "cal-4685", 668, ["NAVY", "RED"])
    assert client.post("/api/release-plan/board/order", json={**ok, "colours": []}, headers=h).status_code == 200
    assert saved["args"][3] == []
    bad = [({**ok, "colours": "NAVY"}, 400), ({**ok, "colours": ["NAVY", "NAVY"]}, 400),
           ({**ok, "colours": [""]}, 400), ({**ok, "colours": [1]}, 400),
           ({**ok, "colours": [f"C{i}" for i in range(61)]}, 400),
           ({**ok, "release": "cal-1", "colours": []}, 404)]
    for body, status in bad:
        assert client.post("/api/release-plan/board/order", json=body, headers=h).status_code == status, body
    assert client.post("/api/release-plan/board/order", json={**ok, "colours": []},
                       headers=AUTH).status_code == 403


def test_a_style_lands_where_it_was_dropped(client, monkeypatch, board_store):
    h = operator(monkeypatch)
    ok = {"season": "S27", "release": "cal-4685", "collection": "EASTER", "style_id": 668}
    r = client.post("/api/release-plan/board/place", headers=h, json={**ok, "order": [734, 668, 12]})
    assert r.status_code == 200 and board_store["place"] == (3, "cal-4685", "EASTER", 668, None, [734, 668, 12])
    for order in ([734, 12], [668, 668], "668", [668, "12"], [True, 668], list(range(501)) + [668]):
        r = client.post("/api/release-plan/board/place", headers=h, json={**ok, "order": order})
        assert r.status_code == 400, order
