"""Sync and the board's first fill, with Google, the calendar, the photos
and the database stubbed."""
import contextlib

import pytest

from app import photos
from app.release_plan import calendar, sheet, store, sync
from app.settings import settings

SE = {"id": 3, "code": "S27"}
SNAP = {"tabs": [{"gid": 1, "title": "INDEX"}, {"gid": 2, "title": "JAN 2-NH REPEATS"},
                 {"gid": 3, "title": "TBD-ESS NEW"}],
        "index": [["STYLE", "RELEASE 1", "RELEASE 2"],
                  ["ALI SLOUCHY TOP COTTON", "JAN 2-NH REPEATS", "TBD-ESS NEW"],
                  ["BEACH V COTTON", "JAN 2-NH REPEATS"]]}
CAL = [{"id": "4649", "type": "release", "date": "2027-01-02", "name": "REPEATS S27 RELEASE",
        "collections": ["ESSENTIALS", "BEACH + LAKE"]},
       {"id": "4979", "type": "release", "date": "2027-06-30", "name": "PRE-RELEASE GAME DAY",
        "collections": ["GAME DAY"]}]


@pytest.fixture
def db(monkeypatch):
    saved = {}
    monkeypatch.setattr(settings, "release_plan_sheets", "S27:abc")
    monkeypatch.setattr(store, "season", lambda code: SE if code == "S27" else None)
    monkeypatch.setattr(store, "season_lock", lambda sid: contextlib.nullcontext())
    monkeypatch.setattr(store, "set_source", lambda sid, sheet_id: saved.update(sheet=sheet_id))
    monkeypatch.setattr(store, "source", lambda sid: {"spreadsheet_id": "abc"})
    monkeypatch.setattr(store, "season_styles", lambda sid: [
        {"id": 1, "name": "ALI SLOUCHY TOP COTTON", "colorways": 7},
        {"id": 2, "name": "BEACH V COTTON", "colorways": 2}])
    monkeypatch.setattr(store, "style_collections", lambda sid: {1: "ESSENTIALS", 2: "BEACH"})
    monkeypatch.setattr(store, "save_plan",
                        lambda sid, plan, found=(): saved.update(plan=plan, photos=found))
    monkeypatch.setattr(store, "save_error", lambda sid, msg: saved.update(error=msg))
    monkeypatch.setattr(store, "page", lambda code: {"season": code})
    monkeypatch.setattr(store, "placements_count", lambda sid: saved.get("count", 0))
    monkeypatch.setattr(store, "seed", lambda sid, placements: saved.update(
        seeded=placements, count=len(placements)))
    monkeypatch.setattr(calendar, "configured", lambda: True)
    monkeypatch.setattr(calendar, "release_items", lambda start, end: CAL)
    monkeypatch.setattr(photos, "names", lambda folder: [f"{folder}beach-v-cotton_khaki.jpg"])
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    return saved


# ------------------------------------------------------------------ sync
def test_a_sync_takes_the_releases_from_the_calendar_and_leaves_the_sheet_alone(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: pytest.fail("a sync does not read the sheet"))
    assert sync.run("S27") == {"season": "S27"}
    assert [(r.key, r.collections) for r in db["plan"].releases] == [
        ("cal-4649", ["ESSENTIALS", "BEACH + LAKE"]), ("cal-4979", ["GAME DAY"])]
    assert db["plan"].links == []


def test_the_calendar_is_asked_for_the_whole_season(db, monkeypatch):
    asked = []
    monkeypatch.setattr(calendar, "release_items", lambda s, e: asked.append((s, e)) or CAL)
    sync.run("S27")
    assert [(s.isoformat(), e.isoformat()) for s, e in asked] == [("2027-01-01", "2027-06-30")]


def test_a_calendar_failure_keeps_the_old_plan(db, monkeypatch):
    def down(start, end):
        raise calendar.CalendarError("Marketing Calendar did not answer: timed out")
    monkeypatch.setattr(calendar, "release_items", down)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 502 and "plan" not in db
    assert db["error"] == "Marketing Calendar did not answer: timed out"


def test_without_a_calendar_the_sheet_tabs_are_the_releases(db, monkeypatch):
    monkeypatch.setattr(calendar, "configured", lambda: False)
    sync.run("S27")
    assert [r.key for r in db["plan"].releases] == ["tab-2", "tab-3"]


def test_without_a_calendar_a_sheet_failure_keeps_the_old_plan(db, monkeypatch):
    monkeypatch.setattr(calendar, "configured", lambda: False)

    def refuse(sid):
        raise sheet.SheetError(502, "The sheet is not shared with x@y")
    monkeypatch.setattr(sheet, "read", refuse)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 502 and db["error"] == "The sheet is not shared with x@y"


def test_nothing_set_up_is_400_and_no_season_is_404(db, monkeypatch):
    with pytest.raises(sync.SyncError) as err:
        sync.run("S99")
    assert err.value.status == 404
    monkeypatch.setattr(settings, "release_plan_sheets", "")
    monkeypatch.setattr(calendar, "configured", lambda: False)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 400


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


# ------------------------------------------------------------------ the board's first fill
def test_the_board_is_filled_once_from_index(db):
    out = sync.seed("S27")
    assert db["seeded"] == [
        ("cal-4649", "ESSENTIALS", 1),        # ALI is ESSENTIALS in PDM
        ("unscheduled", "", 1),               # its second release, TBD-ESS NEW, has no date
        ("cal-4649", "BEACH + LAKE", 2),      # BEACH goes under BEACH + LAKE
    ]
    assert out["placed"] == 3 and out["unscheduled"] == 1


def test_a_board_with_styles_is_not_refilled(db):
    db["count"] = 5
    with pytest.raises(sync.SyncError) as err:
        sync.seed("S27")
    assert err.value.status == 409 and "seeded" not in db
    sync.seed("S27", force=True)
    assert db["seeded"]


def test_the_fill_needs_the_sheet(db, monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sheets", "")
    with pytest.raises(sync.SyncError) as err:
        sync.seed("S27")
    assert err.value.status == 400
