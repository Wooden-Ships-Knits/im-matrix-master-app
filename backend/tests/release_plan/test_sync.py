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


# ------------------------------------------------------------ double photos
ROOT = "/web admin/photos/27spring"


def entry(path, h="h1", tag="file", size=9_000_000):
    name = path.rsplit("/", 1)[-1]
    return {"tag": tag, "name": name, "path_display": f"{ROOT}/{path}".upper(),
            "path_lower": f"{ROOT}/{path}".lower(), "content_hash": h, "size": size}


KATE_D = entry("S27 X/S27-KATE STRIPED V COTTON/S27 KATE STRIPED V CT CAPRICE PINK D H0117.jpg")
DAISY_D = entry("S27 X/S27-MINI DAISY V COTTON/S27 MINI DAISY V CT CHERRY PASTILLE D H0117.jpg")
SINGLE = entry("S27 X/S27-KATE STRIPED V COTTON/S27 KATE STRIPED V CT CAPRICE PINK H0118.jpg", "h9")


@pytest.fixture
def box(db, monkeypatch):
    """Dropbox and the store's double-photo tables, in memory."""
    from app.release_plan import dropbox
    kept = {"state": None, "files": {}, "doubles": {}, "put": [], "fetched": []}
    monkeypatch.setattr(dropbox, "configured", lambda: True)
    monkeypatch.setattr(dropbox, "season_folder", lambda code: f"ns:1/{code[1:]}SPRING")
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: ([KATE_D, DAISY_D, SINGLE], "c1"))
    monkeypatch.setattr(dropbox, "changes", lambda cursor: ([], cursor))
    monkeypatch.setattr(dropbox, "photo", lambda path, size: kept["fetched"].append(path) or b"jpeg")
    monkeypatch.setattr(store, "doubles_lock", lambda sid: contextlib.nullcontext(True))
    monkeypatch.setattr(store, "dropbox_cursors",
                        lambda sid: {kept["state"]["folder"]: kept["state"]} if kept["state"] else {})
    monkeypatch.setattr(settings, "release_plan_doubles_per_sync", 60)

    def listed(sid, folder, entries, cursor, full, wanted=None):
        if full:
            kept["files"].clear()
        for e in entries:
            if e["tag"] == "deleted":
                for p in [p for p in kept["files"]
                          if p == e["path_lower"] or p.startswith(e["path_lower"] + "/")]:
                    del kept["files"][p]
            else:
                kept["files"][e["path_lower"]] = e
        kept["state"] = {"folder": folder, "cursor": cursor, "wanted": wanted}
    monkeypatch.setattr(store, "dropbox_listed", listed)
    monkeypatch.setattr(store, "dropbox_files", lambda sid, folders, kind="double": [
        f for f in kept["files"].values() if f.get("kind", "double") == kind])
    own = [{"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK"]},
           {"id": 12, "name": "MINI DAISY V COTTON", "colours": ["CHERRY PASTILLE"]}]
    monkeypatch.setattr(store, "double_styles", lambda sid: (own, []))
    monkeypatch.setattr(store, "season_style_colours", lambda sid: own)
    monkeypatch.setattr(store, "photo_gaps", lambda sid: kept.get("gaps", set()))
    monkeypatch.setattr(store, "repeat_hashes", lambda sid: dict(kept.get("repeats", {})))

    def save_repeats(sid, found, copied):
        kept["repeats"] = {**{k: v for k, v in kept.get("repeats", {}).items()
                              if k in {(p.style_id, p.colour) for p in found}},
                           **{k: next(p.content_hash for p in found if (p.style_id, p.colour) == k)
                              for k in copied}}
        kept["repeat_found"] = found
    monkeypatch.setattr(store, "save_repeat_photos", save_repeats)
    monkeypatch.setattr(store, "double_paths", lambda sid: dict(kept["doubles"]))
    monkeypatch.setattr(store, "placed_style_ids", lambda sid: kept.get("planned", set()))

    def save(sid, found, copied, pending, unknown, error=None):
        kept["doubles"] = {d.content_hash: copied.get(d.content_hash) or kept["doubles"][d.content_hash]
                           for d in found if d.content_hash in copied or d.content_hash in kept["doubles"]}
        kept.update(found=found, pending=pending, unknown=unknown, error=error)
    monkeypatch.setattr(store, "save_doubles", save)
    monkeypatch.setattr(store, "dropbox_error", lambda sid, msg: kept.update(error=msg))
    monkeypatch.setattr(photos, "put", lambda name, data, ctype: kept["put"].append((name, ctype)))
    import app.routers.uploads as uploads
    monkeypatch.setattr(uploads, "shrink", lambda data: (b"small", ".jpg"))
    return kept


def test_a_double_in_two_folders_is_copied_once_and_tagged_with_both(box):
    out = sync.doubles("S27")
    assert out == {"photos": 1, "copied": 1, "repeat_photos": 0, "repeat_copied": 0, "pending": 0,
                   "failed": 0, "folders": ["27SPRING"]}
    # Only the D photo's files are kept, and the picture is fetched once.
    assert len(box["files"]) == 2 and len(box["fetched"]) == 1
    assert box["put"] == [("s27/doubles/kate-striped-v-cotton+mini-daisy-v-cotton-h0117-h1.jpg",
                           "image/jpeg")]
    assert box["found"][0].styles == {11: ["CAPRICE PINK"], 12: ["CHERRY PASTILLE"]}
    assert box["doubles"] == {"h1": "/uploads/s27/doubles/kate-striped-v-cotton+mini-daisy-v-cotton-h0117-h1.jpg"}


def test_the_next_read_asks_only_for_what_changed(box, monkeypatch):
    from app.release_plan import dropbox
    sync.doubles("S27")
    asked = []

    def changes(cursor):
        asked.append(cursor)
        return [entry("S27 X/S27-MINI DAISY V COTTON", tag="deleted")], "c2"
    monkeypatch.setattr(dropbox, "changes", changes)
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: pytest.fail("listed it all again"))
    out = sync.doubles("S27")
    assert asked == ["c1"] and box["state"]["cursor"] == "c2"
    # DAISY's folder went: the photo is KATE's alone now, and not copied again.
    assert box["found"][0].styles == {11: ["CAPRICE PINK"]}
    assert out["copied"] == 0 and len(box["fetched"]) == 1


def test_a_cursor_dropbox_no_longer_knows_lists_it_all(box, monkeypatch):
    from app.release_plan import dropbox
    sync.doubles("S27")

    def reset(cursor):
        raise dropbox.CursorReset("Dropbox answered 409", "reset/")
    monkeypatch.setattr(dropbox, "changes", reset)
    listed = []
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: listed.append(folder) or ([], "c3"))
    sync.doubles("S27")
    assert listed == ["ns:1/27SPRING"] and box["files"] == {} and box["found"] == []


def test_a_photo_that_will_not_copy_waits_for_the_next_read(box, monkeypatch):
    from app.release_plan import dropbox

    def broken(path, size):
        raise dropbox.DropboxError("Dropbox answered 500 to a download")
    monkeypatch.setattr(dropbox, "photo", broken)
    out = sync.doubles("S27")
    assert {k: out[k] for k in ("photos", "copied", "pending", "failed")} == \
        {"photos": 0, "copied": 0, "pending": 1, "failed": 1}
    assert "could not be copied" in box["error"]


def test_only_so_many_are_copied_at_once(box, monkeypatch):
    many = [entry(f"S27 X/S27-KATE STRIPED V COTTON/S27 KATE STRIPED V CT CAPRICE PINK D H{n:04}.jpg",
                  f"h{n}") for n in range(5)]
    monkeypatch.setattr(settings, "release_plan_doubles_per_sync", 2)
    from app.release_plan import dropbox
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: (many, "c1"))
    pick = lambda out: {k: out[k] for k in ("photos", "copied", "pending")}
    assert pick(sync.doubles("S27")) == {"photos": 2, "copied": 2, "pending": 3}
    assert pick(sync.doubles("S27")) == {"photos": 4, "copied": 2, "pending": 1}
    # 0: found and counted, nothing copied.
    monkeypatch.setattr(settings, "release_plan_doubles_per_sync", 0)
    assert pick(sync.doubles("S27")) == {"photos": 4, "copied": 0, "pending": 1}


def test_dropbox_down_is_recorded_and_raised(box, monkeypatch):
    from app.release_plan import dropbox

    def down(folder):
        raise dropbox.DropboxError("Dropbox refused the app's sign-in (400)")
    monkeypatch.setattr(dropbox, "list_folder", down)
    with pytest.raises(sync.SyncError) as e:
        sync.doubles("S27")
    assert e.value.status == 502 and "sign-in" in box["error"]


def test_a_season_not_being_planned_is_not_read(box, monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sheets", "")
    monkeypatch.setattr(store, "placements_count", lambda sid: 0)
    assert sync.doubles("S27") is None and box["state"] is None
    monkeypatch.setattr(store, "placements_count", lambda sid: 3)
    assert sync.doubles("S27") is not None


def test_no_dropbox_or_a_read_under_way_does_nothing(box, monkeypatch):
    from app.release_plan import dropbox
    monkeypatch.setattr(store, "doubles_lock", lambda sid: contextlib.nullcontext(False))
    assert sync.doubles("S27") is None and box["fetched"] == []
    monkeypatch.setattr(dropbox, "configured", lambda: False)
    assert sync.doubles("S27") is None


def test_a_repeats_earlier_shoot_is_read_too(box, monkeypatch):
    from app.release_plan import dropbox
    monkeypatch.setattr(store, "double_styles", lambda sid: ([
        {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK"]}], ["S26"]))
    read = []
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: read.append(folder) or ([], f"c-{folder}"))
    out = sync.doubles("S27")
    assert read == ["ns:1/27SPRING", "ns:1/26SPRING"] and out["folders"] == ["27SPRING", "26SPRING"]


def test_one_folder_down_does_not_stop_the_others(box, monkeypatch):
    from app.release_plan import dropbox
    monkeypatch.setattr(store, "double_styles", lambda sid: ([
        {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK"]},
        {"id": 12, "name": "MINI DAISY V COTTON", "colours": ["CHERRY PASTILLE"]}], ["S26"]))

    def some(folder):
        if "26" in folder:
            raise dropbox.DropboxError("Dropbox answered 500 to files/list_folder")
        return [KATE_D, DAISY_D], "c1"
    monkeypatch.setattr(dropbox, "list_folder", some)
    out = sync.doubles("S27")
    assert out["copied"] == 1 and "26SPRING" in box["error"]


def test_the_styles_on_the_board_are_copied_first(box, monkeypatch):
    from app.release_plan import dropbox
    many = [entry(f"S27 X/S27-KATE STRIPED V COTTON/S27 KATE STRIPED V CT CAPRICE PINK D H{n:04}.jpg", f"k{n}")
            for n in range(3)] + [DAISY_D]
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: (many, "c1"))
    monkeypatch.setattr(settings, "release_plan_doubles_per_sync", 1)
    box["planned"] = {12}                                # MINI DAISY is on the board
    sync.doubles("S27")
    assert list(box["doubles"]) == ["h1"]                # DAISY's double went first


def test_a_repeat_colour_without_a_photo_takes_one_from_its_earlier_shoot(box, monkeypatch):
    from app.release_plan import dropbox
    # KATE ran in S26 (its alias); S26's shoot has a single photo of CAPRICE PINK.
    monkeypatch.setattr(store, "double_styles", lambda sid: ([
        {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK", "BREAKER WHITE"]},
        {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK", "BREAKER WHITE"]}],
        ["S26"]))
    monkeypatch.setattr(store, "season_style_colours", lambda sid: [
        {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK", "BREAKER WHITE"]}])
    single = {"tag": "file", "name": "S26 KATE STRIPED V CT CAPRICE PINK M0042.jpg",
              "path_display": "/PHOTOS/26SPRING/S26 X/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT CAPRICE PINK M0042.jpg",
              "path_lower": "/photos/26spring/x/kate m0042.jpg", "content_hash": "single1", "size": 1}
    other = {**single, "name": "S26 KATE STRIPED V CT CAPRICE PINK M0043.jpg",
             "path_lower": "/photos/26spring/x/kate m0043.jpg", "content_hash": "single2"}
    listings = {"ns:1/27SPRING": [], "ns:1/26SPRING": [single, other]}
    monkeypatch.setattr(dropbox, "list_folder", lambda folder: (listings[folder], "c"))
    box["gaps"] = {(11, "CAPRICE PINK")}            # BREAKER WHITE has a photo already
    out = sync.doubles("S27")
    assert out["repeat_copied"] == 1 and out["repeat_photos"] == 1
    assert [p.colour for p in box["repeat_found"]] == ["CAPRICE PINK"]
    assert box["put"][0][0].startswith("s27/repeats/kate-striped-v-cotton_caprice-pink-")
    # Kept as singles; a second read copies nothing more.
    assert {f["kind"] for f in box["files"].values()} == {"single"}
    assert sync.doubles("S27")["repeat_copied"] == 0
