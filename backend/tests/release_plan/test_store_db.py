"""store.py against a real database. Writes a season S99 and removes it.

    docker compose exec -T -e RELEASE_PLAN_DB_TESTS=1 backend \\
        python -m pytest tests/release_plan/test_store_db.py -q

Off by default: it writes, to whichever database this container points at.
"""
import os
from datetime import date

import pytest

from app.db import pool, transaction
from app.release_plan import build, store, view

pytestmark = pytest.mark.skipif(os.environ.get("RELEASE_PLAN_DB_TESTS") != "1",
                                reason="set RELEASE_PLAN_DB_TESTS=1 to run against the database")


@pytest.fixture
def s99():
    pool.open(wait=True)
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM seasons WHERE code = 'S99'")
        cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 99) RETURNING id")
        sid = cur.fetchone()[0]
        # Two real styles with a photo and a colour on SY, to link to.
        cur.execute(f"""SELECT s.id, s.style_name, min(cw.ws_tag_color)
                        FROM styles s JOIN style_colorways cw ON cw.style_id = s.id
                        WHERE s.photo_url IS NOT NULL AND {store.SY_COLOURS}
                        GROUP BY s.id, s.style_name ORDER BY s.id LIMIT 2""")
        styles = cur.fetchall()
    assert len(styles) == 2, "needs a database with styles in it"
    yield sid, styles
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM seasons WHERE id = %s", (sid,))


SNAP = {"tabs": [{"gid": 1, "title": "INDEX"}, {"gid": 11, "title": "JAN 2-NH REPEATS"},
                 {"gid": 12, "title": "TBD-ESS NEW"}],
        "index": [["STYLE", "RELEASE 1", "RELEASE 2"],
                  ["A", "JAN 2-NH REPEATS", "TBD-ESS NEW"],
                  ["B", "JAN 2-NH REPEATS"],
                  ["NOPE", "JAN 2-NH REPEATS"]]}


def test_round_trip(s99):
    sid, ((a, a_name, a_colour), (b, _, _)) = s99
    store.set_source(sid, "abc123")
    cal = [{"id": "77", "type": "release", "date": "2099-01-02", "name": "NEW YEAR RELEASE",
            "collections": ["ESSENTIALS", "BEACH + LAKE"]},
           {"id": "78", "type": "release", "date": "2099-06-30", "name": "TBD", "tentative": True}]
    plan = build.build(None, "S99", [], calendar=cal)
    found = f"s99/colours/{view.slug(a_name)}_{view.slug(a_colour)}.jpg"
    store.save_plan(sid, plan, [found])

    # The board: A under ESSENTIALS, B under BEACH + LAKE, then B moved to
    # "No date yet"; A also on the second release.
    assert store.placeable(sid, "cal-77") == ["ESSENTIALS", "BEACH + LAKE"]
    assert store.placeable(sid, "cal-1") is None and store.placeable(sid, "unscheduled") == []
    store.place(sid, "cal-77", "ESSENTIALS", a)
    store.place(sid, "cal-77", "BEACH + LAKE", b)
    store.place(sid, "unscheduled", "", b, from_key="cal-77")
    store.place(sid, "cal-78", "", a)
    assert store.placements_count(sid) == 3

    page = store.page("S99")
    assert page["source"]["spreadsheet_id"] == "abc123" and page["source"]["synced_at"]
    names = [r["name"] for r in page["releases"]]
    assert names == ["NEW YEAR RELEASE", "TBD", "No date yet"]
    jan2, jun30, undated = page["releases"]
    assert jan2["id"] == "S99:cal-77" and jan2["collections"] == ["ESSENTIALS", "BEACH + LAKE"]
    assert [(s["style_id"], s["release_collection"], s["slot"]) for s in jan2["styles"]] == [
        (a, "ESSENTIALS", 1)]
    assert [(s["style_id"], s["slot"]) for s in jun30["styles"]] == [(a, 2)]
    assert [s["style_id"] for s in undated["styles"]] == [b]
    # Only SY colours, and the one named in the bucket has that photo.
    colour = next(c for c in jan2["styles"][0]["colors"] if c["name"] == a_colour)
    assert colour["photo_url"] == f"/uploads/{found}"

    rows = store.releases(start=date(2099, 1, 1), end=date(2099, 1, 31))
    assert [r["name"] for r in rows] == ["NEW YEAR RELEASE"]
    assert store.synced_at(["S99"]) is not None

    # A note is kept by release key and style, so the next sync keeps it.
    store.set_note(sid, "cal-77", a, "hero of the blast")
    store.save_plan(sid, plan, [found])
    assert store.page("S99")["releases"][0]["styles"][0]["note"] == "hero of the blast"

    # One photo of both styles; A's tag names its colour.
    store.add_release_photo(sid, "/uploads/s99/release-plan/a+b-t.jpg", [(a, a_colour), (b, None)])
    rel = store.page("S99")["releases"]
    assert rel[0]["styles"][0]["release_photo"] == "/uploads/s99/release-plan/a+b-t.jpg"
    assert rel[2]["styles"][0]["release_photo"] == "/uploads/s99/release-plan/a+b-t.jpg"

    store.unplace(sid, "cal-78", a)
    assert store.page("S99")["releases"][1]["styles"] == []

    store.save_error(sid, "boom")
    assert store.page("S99")["source"]["last_error"] == "boom"
    store.save_plan(sid, plan, [found])
    assert store.page("S99")["source"]["last_error"] is None


def test_seed_fills_in_order(s99):
    sid, ((a, _, _), (b, _, _)) = s99
    store.save_plan(sid, build.build(None, "S99", [], calendar=[
        {"id": "77", "type": "release", "date": "2099-01-02", "name": "R"}]))
    assert store.seed(sid, [("cal-77", "", a), ("cal-77", "", b), ("unscheduled", "", a)]) == 3
    assert store.placements_count(sid) == 3


def test_unknown_season_and_no_source(s99):
    assert store.page("S98") is None
    page = store.page("S99")
    assert page["source"] is None and page["problems"] == [] and page["releases"] == []
    assert page["season"] == "S99" and "calendar" in page


def test_double_photos_round_trip(s99, monkeypatch):
    from app.release_plan import doubles, dropbox
    monkeypatch.setattr(dropbox, "configured", lambda: True)
    sid, ((a, _, a_colour), (b, b_name, _)) = s99
    store.save_plan(sid, build.build(None, "S99", [], calendar=[
        {"id": "77", "type": "release", "date": "2099-01-02", "name": "R"}]))
    store.place(sid, "cal-77", "", a)

    def f(path, h):
        return {"tag": "file", "name": path.rsplit("/", 1)[-1], "path_display": f"/P/99SPRING/{path}",
                "path_lower": f"/p/99spring/{path}".lower(), "content_hash": h, "size": 10}
    store.dropbox_listed(sid, "ns:1/99SPRING", [
        f("S99-A/A CT X D M0001.jpg", "h1"), f("S99-B/B CT Y D M0001.jpg", "h1"),
        f("S99-A/EXTRA/A CT X D M0002.jpg", "h2")], "c1", full=True)
    assert len(store.dropbox_files(sid, ["ns:1/99SPRING"])) == 3
    # What changed: a folder gone takes its files; the cursor moves on.
    store.dropbox_listed(sid, "ns:1/99SPRING", [
        {"tag": "deleted", "name": "EXTRA", "path_display": "/P/99SPRING/S99-A/EXTRA",
         "path_lower": "/p/99spring/s99-a/extra", "content_hash": None, "size": None}],
        "c2", full=False)
    assert {r["content_hash"] for r in store.dropbox_files(sid, ["ns:1/99SPRING"])} == {"h1"}
    assert store.dropbox_cursors(sid)["ns:1/99SPRING"]["cursor"] == "c2"
    assert store.dropbox_files(sid, ["ns:1/98SPRING"]) == []

    pic = "/uploads/s99/doubles/a+b-m0001-h1.jpg"
    store.save_doubles(sid, [doubles.Double("h1", "/p/x.jpg", 10, "M0001", {a: [a_colour], b: []}, "S98")],
                       {"h1": pic}, pending=2, unknown=["OLD NAME CREW"])
    assert store.double_paths(sid) == {"h1": pic}
    page = store.page("S99")
    assert page["doubles"]["photos"] == 1 and page["doubles"]["pending"] == 2
    assert page["doubles"]["folders"] == ["99SPRING"]
    assert {"kind": "double_folder_unknown", "folder": "OLD NAME CREW"} in page["problems"]
    assert page["releases"][0]["styles"][0]["double_photos"] == [{
        "photo_url": pic, "shoot": "S98", "colours": [a_colour],
        "with": [{"style_id": b, "name": b_name, "colours": []}]}]

    # A repeat colour's photo from an earlier shoot: kept, then dropped when not found.
    rp = doubles.RepeatPhoto(a, a_colour, "r1", "/p/r.jpg", 1, "S98")
    store.save_repeat_photos(sid, [rp], {(a, a_colour): "/uploads/s99/repeats/a_x-r1.jpg"})
    assert store.repeat_hashes(sid) == {(a, a_colour): "r1"}
    assert store.page("S99")["doubles"]["repeat_photos"] == 1
    store.save_repeat_photos(sid, [], {})
    assert store.repeat_hashes(sid) == {}
    assert isinstance(store.photo_gaps(sid), set)

    # Gone from Dropbox: gone from the plan. A failed read is said, and keeps them.
    store.save_doubles(sid, [], {}, pending=0, unknown=[])
    assert store.double_paths(sid) == {}
    store.dropbox_error(sid, "Dropbox answered 401")
    assert store.page("S99")["doubles"]["last_error"] == "Dropbox answered 401"


def test_colour_marks_and_when_a_release_was_changed_and_printed(s99):
    sid, ((a, _, a_colour), (b, _, _)) = s99
    store.save_plan(sid, build.build(None, "S99", [], calendar=[
        {"id": "77", "type": "release", "date": "2099-01-02", "name": "R"},
        {"id": "78", "type": "release", "date": "2099-02-02", "name": "S"}]))
    store.set_colour_mark(sid, "cal-77", a, a_colour, "future_release")
    assert [(m["style_id"], m["legend"], m["source"]) for m in store.colour_marks(sid)] == \
        [(a, "future_release", "manual")]
    board = store.board("S99")
    r77 = next(r for r in board["releases"] if r["key"] == "cal-77")
    r78 = next(r for r in board["releases"] if r["key"] == "cal-78")
    assert r77["updated_at"] and r77["printed_at"] is None and r78["updated_at"] is None
    store.set_colour_mark(sid, "cal-77", a, a_colour, None)
    assert store.colour_marks(sid) == []
    store.place(sid, "cal-78", "", b)
    printed = store.mark_printed(sid, "cal-78")
    r78 = next(r for r in store.board("S99")["releases"] if r["key"] == "cal-78")
    assert r78["updated_at"] and r78["printed_at"] == printed


def test_a_picked_double_photo_is_kept_and_let_go(s99):
    sid, ((a, _, _), _) = s99
    store.save_plan(sid, build.build(None, "S99", [], calendar=[
        {"id": "77", "type": "release", "date": "2099-01-02", "name": "R"}]))
    store.set_double_pick(sid, "cal-77", a, 0, "/uploads/s99/doubles/x.jpg")
    assert store.double_picks(sid) == [{"release_key": "cal-77", "style_id": a, "slot": 0,
                                        "photo_url": "/uploads/s99/doubles/x.jpg"}]
    assert store.board("S99")["picks"][0]["photo_url"] == "/uploads/s99/doubles/x.jpg"
    store.set_double_pick(sid, "cal-77", a, 0, None)
    assert store.double_picks(sid) == []
    assert store.is_double_of(sid, a, "/uploads/s99/doubles/x.jpg") is False


def test_colour_order_and_notes_on_a_style_and_its_double_photo(s99):
    sid, ((a, _, _), _) = s99
    store.save_plan(sid, build.build(None, "S99", [], calendar=[
        {"id": "77", "type": "release", "date": "2099-01-02", "name": "R"}]))
    store.set_colour_order(sid, "cal-77", a, ["RED", "NAVY"])
    store.set_colour_order(sid, "cal-77", a, ["NAVY", "RED"])
    store.set_note(sid, "unscheduled", a, "later")
    store.set_head_note(sid, "cal-77", a, 1, "for the email")
    board = store.board("S99")
    assert board["orders"] == [{"release_key": "cal-77", "style_id": a, "colours": ["NAVY", "RED"]}]
    assert board["notes"] == [{"release_key": "unscheduled", "style_id": a, "note": "later"}]
    assert board["head_notes"] == [{"release_key": "cal-77", "style_id": a, "slot": 1, "note": "for the email"}]
    r77 = next(r for r in board["releases"] if r["key"] == "cal-77")
    assert r77["updated_at"] and board["unscheduled"]["updated_at"]
    store.set_colour_order(sid, "cal-77", a, [])
    store.set_head_note(sid, "cal-77", a, 1, "")
    store.set_note(sid, "unscheduled", a, "")
    assert store.colour_orders(sid) == [] and store.head_notes(sid) == [] and store.style_notes(sid) == []


def test_a_style_dropped_between_two_lands_there(s99):
    sid, ((a, _, _), (b, _, _)) = s99
    store.save_plan(sid, build.build(None, "S99", [], calendar=[
        {"id": "77", "type": "release", "date": "2099-01-02", "name": "R", "collections": ["X"]},
        {"id": "78", "type": "release", "date": "2099-02-02", "name": "S"}]))
    store.place(sid, "cal-77", "X", a)
    store.place(sid, "cal-78", "", b)
    zone = lambda: [p["style_id"] for p in store.board("S99")["placed"]          # noqa: E731
                    if p["release_key"] == "cal-77" and p["collection"] == "X"]
    assert zone() == [a]
    # B comes over from the other release and is dropped before A.
    store.place(sid, "cal-77", "X", b, "cal-78", [b, a])
    assert zone() == [b, a]
    # A is dragged back in front, in the same collection.
    store.place(sid, "cal-77", "X", a, "cal-77", [a, b])
    assert zone() == [a, b]
    # An order that leaves a style out puts it after the rest.
    store.place(sid, "cal-77", "X", b, "cal-77", [b])
    assert zone() == [b, a]
