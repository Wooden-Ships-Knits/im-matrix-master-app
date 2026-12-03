"""One sync, with the sheet, the calendar and the database stubbed."""
import pytest

from app import photos
from app.release_plan import calendar, sheet, store, sync

SE = {"id": 3, "code": "S27"}
SNAP = {"tabs": [{"gid": 1, "title": "INDEX"}, {"gid": 2, "title": "JAN 2-NH REPEATS"}],
        "index": [["STYLE", "RELEASE 1", "RELEASE 2"],
                  ["ALI SLOUCHY TOP COTTON", "JAN 2-NH REPEATS"]]}


@pytest.fixture
def db(monkeypatch):
    saved = {}
    monkeypatch.setattr(store, "season", lambda code: SE if code == "S27" else None)
    monkeypatch.setattr(store, "source", lambda sid: {"spreadsheet_id": "abc"})
    monkeypatch.setattr(store, "season_styles",
                        lambda sid: [{"id": 1, "name": "ALI SLOUCHY TOP COTTON", "colorways": 7}])
    monkeypatch.setattr(store, "previous_calendar", lambda sid: {})
    monkeypatch.setattr(store, "save_plan",
                        lambda sid, plan, found=(): saved.update(plan=plan, photos=found))
    monkeypatch.setattr(store, "save_error", lambda sid, msg: saved.update(error=msg))
    monkeypatch.setattr(store, "page", lambda code: {"season": code})
    monkeypatch.setattr(calendar, "configured", lambda: False)
    monkeypatch.setattr(photos, "names", lambda folder: [f"{folder}beach-v-cotton_khaki.jpg"])
    return saved


def test_a_sync_saves_the_plan(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    assert sync.run("S27") == {"season": "S27"}
    assert [(k.gid, k.style_id) for k in db["plan"].links] == [(2, 1)]


def test_a_sheet_failure_keeps_the_old_plan(db, monkeypatch):
    def refuse(sid):
        raise sheet.SheetError(502, "The sheet is not shared with x@y")
    monkeypatch.setattr(sheet, "read", refuse)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 502
    assert db == {"error": "The sheet is not shared with x@y"}


def test_a_calendar_failure_does_not_stop_the_sync(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    monkeypatch.setattr(calendar, "configured", lambda: True)

    def down(start, end):
        raise calendar.CalendarError("Marketing Calendar did not answer: timed out")
    monkeypatch.setattr(calendar, "release_items", down)
    sync.run("S27")
    assert {"kind": "calendar_unreachable",
            "message": "Marketing Calendar did not answer: timed out"} in db["plan"].problems


def test_an_index_that_is_not_a_plan_is_422(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: {"tabs": [], "index": [["X"]]})
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 422 and "plan" not in db and "error" in db


def test_no_sheet_linked_is_400_and_no_season_is_404(db, monkeypatch):
    with pytest.raises(sync.SyncError) as err:
        sync.run("S99")
    assert err.value.status == 404
    monkeypatch.setattr(store, "source", lambda sid: None)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 400


def test_a_saved_snapshot_skips_google(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: pytest.fail("must not read Google"))
    sync.run("S27", snapshot=SNAP)
    assert db["plan"].links


def test_the_colour_photos_are_listed_for_the_season(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    sync.run("S27")
    assert db["photos"] == ["s27/colours/beach-v-cotton_khaki.jpg"]


def test_an_unreadable_bucket_keeps_the_last_list(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    monkeypatch.setattr(store, "source", lambda sid: {"spreadsheet_id": "abc",
                                                      "colour_photos": ["s27/colours/old.jpg"]})

    def down(folder):
        raise OSError("bucket unreachable")
    monkeypatch.setattr(photos, "names", down)
    sync.run("S27")
    assert db["photos"] == ["s27/colours/old.jpg"]
    assert {"kind": "photos_unreachable", "message": "bucket unreachable"} in db["plan"].problems
