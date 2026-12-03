"""One sync, with the sheet, the calendar, the photos and the database stubbed."""
import contextlib

import pytest

from app import photos
from app.release_plan import calendar, sheet, store, sync
from app.settings import settings

SE = {"id": 3, "code": "S27"}
SNAP = {"tabs": [{"gid": 1, "title": "INDEX"}, {"gid": 2, "title": "JAN 2-NH REPEATS"}],
        "index": [["STYLE", "RELEASE 1", "RELEASE 2"],
                  ["ALI SLOUCHY TOP COTTON", "JAN 2-NH REPEATS"]]}
CAL = [{"id": "4649", "type": "release", "date": "2027-01-02", "name": "REPEATS S27 RELEASE"},
       {"id": "4979", "type": "release", "date": "2027-06-30", "name": "PRE-RELEASE GAME DAY"}]


@pytest.fixture
def db(monkeypatch):
    saved = {}
    monkeypatch.setattr(settings, "release_plan_sheets", "S27:abc")
    monkeypatch.setattr(store, "season", lambda code: SE if code == "S27" else None)
    monkeypatch.setattr(store, "season_lock", lambda sid: contextlib.nullcontext())
    monkeypatch.setattr(store, "set_source", lambda sid, sheet_id: saved.update(sheet=sheet_id))
    monkeypatch.setattr(store, "source", lambda sid: {"spreadsheet_id": "abc"})
    monkeypatch.setattr(store, "season_styles",
                        lambda sid: [{"id": 1, "name": "ALI SLOUCHY TOP COTTON", "colorways": 7}])
    monkeypatch.setattr(store, "save_plan",
                        lambda sid, plan, found=(): saved.update(plan=plan, photos=found))
    monkeypatch.setattr(store, "save_error", lambda sid, msg: saved.update(error=msg))
    monkeypatch.setattr(store, "page", lambda code: {"season": code})
    monkeypatch.setattr(calendar, "configured", lambda: True)
    monkeypatch.setattr(calendar, "release_items", lambda start, end: CAL)
    monkeypatch.setattr(photos, "names", lambda folder: [f"{folder}beach-v-cotton_khaki.jpg"])
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    return saved


def test_the_calendar_gives_the_releases_and_the_sheet_the_styles(db):
    assert sync.run("S27") == {"season": "S27"}
    assert db["sheet"] == "abc"
    assert [r.key for r in db["plan"].releases] == ["cal-4649", "cal-4979"]
    assert [(k.key, k.style_id, k.tab) for k in db["plan"].links] == [
        ("cal-4649", 1, "JAN 2-NH REPEATS")]


def test_the_sheet_comes_from_settings_not_a_pasted_link(db, monkeypatch):
    asked = []
    monkeypatch.setattr(sheet, "read", lambda sid: asked.append(sid) or SNAP)
    sync.run("S27")
    assert asked == ["abc"]


def test_a_season_without_a_sheet_is_the_calendar_alone(db, monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sheets", "")
    monkeypatch.setattr(sheet, "read", lambda sid: pytest.fail("there is no sheet to read"))
    sync.run("S27")
    assert db["sheet"] is None and len(db["plan"].releases) == 2 and db["plan"].links == []


def test_a_sheet_failure_keeps_the_old_plan(db, monkeypatch):
    def refuse(sid):
        raise sheet.SheetError(502, "The sheet is not shared with x@y")
    monkeypatch.setattr(sheet, "read", refuse)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 502 and "plan" not in db
    assert db["error"] == "The sheet is not shared with x@y"


def test_a_calendar_failure_keeps_the_old_plan(db, monkeypatch):
    def down(start, end):
        raise calendar.CalendarError("Marketing Calendar did not answer: timed out")
    monkeypatch.setattr(calendar, "release_items", down)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 502 and "plan" not in db
    assert db["error"] == "Marketing Calendar did not answer: timed out"


def test_the_calendar_is_asked_for_the_whole_season(db, monkeypatch):
    asked = []
    monkeypatch.setattr(calendar, "release_items", lambda s, e: asked.append((s, e)) or CAL)
    sync.run("S27")
    assert [(s.isoformat(), e.isoformat()) for s, e in asked] == [("2027-01-01", "2027-06-30")]


def test_without_a_calendar_the_tabs_are_the_releases(db, monkeypatch):
    monkeypatch.setattr(calendar, "configured", lambda: False)
    sync.run("S27")
    assert [r.key for r in db["plan"].releases] == ["tab-2"]


def test_nothing_set_up_is_400_and_no_season_is_404(db, monkeypatch):
    with pytest.raises(sync.SyncError) as err:
        sync.run("S99")
    assert err.value.status == 404
    monkeypatch.setattr(settings, "release_plan_sheets", "")
    monkeypatch.setattr(calendar, "configured", lambda: False)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 400


def test_an_index_that_is_not_a_plan_is_422(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: {"tabs": [], "index": [["X"]]})
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 422 and "plan" not in db and "error" in db


def test_a_saved_snapshot_skips_google(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: pytest.fail("must not read Google"))
    sync.run("S27", snapshot=SNAP)
    assert db["plan"].links


def test_the_colour_photos_are_listed_for_the_season(db):
    sync.run("S27")
    assert db["photos"] == ["s27/colours/beach-v-cotton_khaki.jpg"]


def test_an_unreadable_bucket_keeps_the_last_list(db, monkeypatch):
    monkeypatch.setattr(store, "source", lambda sid: {"spreadsheet_id": "abc",
                                                      "colour_photos": ["s27/colours/old.jpg"]})

    def down(folder):
        raise OSError("bucket unreachable")
    monkeypatch.setattr(photos, "names", down)
    sync.run("S27")
    assert db["photos"] == ["s27/colours/old.jpg"]
    assert {"kind": "photos_unreachable", "message": "bucket unreachable"} in db["plan"].problems


def test_a_tab_dated_outside_the_season_widens_the_calendar_read(db, monkeypatch):
    asked = []
    monkeypatch.setattr(calendar, "release_items", lambda s, e: asked.append((s, e)) or CAL)
    late = {**SNAP, "tabs": SNAP["tabs"] + [{"gid": 9, "title": "JUL 3"}]}
    monkeypatch.setattr(sheet, "read", lambda sid: late)
    sync.run("S27")
    assert [(s.isoformat(), e.isoformat()) for s, e in asked] == [
        ("2027-01-01", "2027-06-30"), ("2027-01-01", "2027-07-03")]
