"""/api/sf: who may use it (spec §4.5, §8), the seasons, the batch list and the batch card (§5)."""
import pytest
from fastapi.testclient import TestClient

from im2sf import batch as B
from test_im2sf_build import season_file

from app.auth import require_operator
from app.main import app
from app.routers import sf_upload

FILL = {"season": "F27", "batch_id": "2026-01-02_100000", "job_id": "1", "edit_id": "e1",
        "name": "laporan_validasi.xlsx"}


def every_route():
    for route in sf_upload.router.routes:
        path = route.path
        for key, value in FILL.items():
            path = path.replace("{" + key + ":path}", value).replace("{" + key + "}", value)
        for method in sorted(route.methods):
            yield method, path


def test_every_route_depends_on_require_operator():
    assert len(sf_upload.router.routes) > 0
    for route in sf_upload.router.routes:
        assert any(d.dependency is require_operator for d in route.dependencies), route.path


@pytest.mark.parametrize("method,path", sorted(every_route()))
def test_without_a_token_401_and_for_a_guest_403(method, path, guest):
    assert TestClient(app).request(method, path).status_code == 401
    r = guest.request(method, path)
    assert r.status_code == 403 and "error" in r.json()


def test_me_says_uploads_are_off_and_which_seasons_have_settings(store, operator, monkeypatch):
    assert operator.get("/api/sf/me").json() == {
        "uploads_enabled": False, "seasons": [{"season": "F27", "name": "F27", "kind": "product", "wip": False}]}
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    assert operator.get("/api/sf/me").json()["uploads_enabled"] is True
    swatch = store.tmp / "swatch"
    swatch.mkdir()
    season_file(swatch, season="F27 SWATCH", kind="swatch").rename(store.tmp / "seasons" / "F27-SWATCH.json")
    seasons = operator.get("/api/sf/me").json()["seasons"]
    assert [s["season"] for s in seasons] == ["F27", "F27-SWATCH"]   # by season name, not file name ("-" < ".")


def test_a_season_without_settings(store, operator):
    r = operator.get("/api/sf/S28/batches")
    assert r.status_code == 404 and r.json() == {"error": "No upload settings for S28 yet"}


def test_no_batch_yet(store, operator):
    assert operator.get("/api/sf/F27/batches").json() == {"batches": [], "upload_running": False}
    assert operator.get("/api/sf/F27/batches/latest").status_code == 404


def test_batches_newest_first_and_an_older_open_one_is_outdated(store, operator, make_batch):
    old, new = make_batch(0), make_batch(1)
    listed = operator.get("/api/sf/F27/batches").json()
    assert [(b["id"], b["status"]) for b in listed["batches"]] == [(new.name, B.SIAP), (old.name, B.USANG)]
    first = listed["batches"][0]
    assert (first["created_by"], first["source"], first["im_name"]) == ("operator", "im", "F27 IM.xlsx")
    assert first["attempts"] == [] and listed["upload_running"] is False


def test_the_batch_card(store, operator, make_batch):
    old, new = make_batch(0), make_batch(1)
    card = operator.get("/api/sf/F27/batches/latest").json()
    assert (card["id"], card["status"], card["is_latest"]) == (new.name, B.SIAP, True)
    assert (card["source"], card["im_name"], card["products"], card["edits"]) == ("im", "F27 IM.xlsx", 16, 0)
    assert card["dry_run"]["insert"] == 16 and card["dry_run_steps"]
    assert card["can_edit"] and not card["can_upload"] and not card["can_upload_selected"]   # uploads are off
    older = operator.get(f"/api/sf/F27/batches/{old.name}").json()
    assert older["status"] == B.USANG and not older["can_edit"]
    assert operator.get("/api/sf/F27/batches/2026-01-02_235959").status_code == 404
    assert operator.get("/api/sf/F27/batches/nope").status_code == 404


def test_with_uploads_on_the_newest_ready_batch_can_be_uploaded(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)
    card = operator.get(f"/api/sf/F27/batches/{d.name}").json()
    assert card["can_upload"] and card["can_upload_selected"] and card["uploads_enabled"]
