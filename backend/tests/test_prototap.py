"""ProtoTap: which base bodies a new prototype is offered (app/prototap.py)."""
import os

import pytest

from app import prototap, repo, time_test
from app.db import pool, transaction


@pytest.mark.parametrize("text, machines", [
    ("3B + 3GG", ["3B", "3GG"]), ("5 & 3", ["3GG", "5GG"]), ("1.5 + 3G", ["1.5GG", "3GG"]),
    ("3GP, 3 GG", ["3GP", "3GG"]), ("1,5GG", ["1.5GG"]), ("3,5GG", ["3GG", "5GG"]), ("X", []), ("", []), (None, [])])
def test_a_gauge_is_read_however_the_workbook_wrote_it(text, machines):
    assert prototap.machines_of(text) == machines


@pytest.mark.parametrize("code, text, machine", [
    ("3", "1.5 + 3GG", "3GG"), ("2I", "1.5 GG", "3B"), (" 1j ", "", "1.5GG"), ("9", "3GG", "3BP"),
    ("", "3GG + 7GG", "3GG"), (None, "1,5GG", "1.5GG"), ("7", "5GG", "5GG"), ("", "", None)])
def test_the_main_machine_is_the_one_in_the_im_code(code, text, machine):
    """The Matrix's text only speaks for a style without a code we know."""
    assert prototap.main_machine(code, text) == machine


db = pytest.mark.skipif(os.environ.get("PROTOTAP_DB_TESTS") != "1",
                        reason="set PROTOTAP_DB_TESTS=1 to run against the database")


@db
def test_one_box_changed_on_a_stored_prototype_leaves_the_others():
    """In a season of its own, S99, removed after."""
    pool.open(wait=True)

    def clear():
        with transaction() as conn, conn.cursor() as cur:
            season = "(SELECT id FROM seasons WHERE code = 'S99')"
            cur.execute(f"DELETE FROM styles WHERE season_id IN {season}")
            cur.execute(f"DELETE FROM products WHERE first_season_id IN {season}")
            cur.execute(f"DELETE FROM collections WHERE season_id IN {season}")
            cur.execute("DELETE FROM seasons WHERE code = 'S99'")

    clear()
    try:
        with transaction() as conn, conn.cursor() as cur:
            cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 99)")
        sid = prototap.save({"season": "S99", "temporary_name": "BOXED CREW", "collection": "BEACH",
                             "yarn_type": "YP", "gauge": ["3GG"], "finished_g": 250}, "test")
        want = prototap.load(sid)["form"]
        assert (want["collection"], want["yarn_type"], want["finished_g"]) == ("BEACH", "YP", 250)
        for change in ({"collection": "HARBOUR"}, {"finished_g": 275}, {"yarn_type": "YCA"}):
            prototap.save(change, "test", sid)
            want |= change
            assert prototap.load(sid)["form"] == want
        # what the tablet records of it (app/time_test.py) stands beside the form
        assert prototap.load(sid)["actual"] == {"minutes": None, "finished_g": None}
        time_test.save(sid, {"panels": {"penel_depan": 16.5}, "operations": {"LINK": 28.25, "EMBRO": 0}, "weights": {"S/M": 0.255}})
        got = prototap.load(sid)
        assert (got["actual"], got["form"]) == ({"minutes": 44.75, "finished_g": 255}, want)
    finally:
        clear()


@db
def test_base_bodies_are_of_two_years_and_of_the_same_kind_of_season():
    """In seasons of its own, F94 to F97 and S96, removed after."""
    pool.open(wait=True)
    years = range(94, 98)

    def clear():
        with transaction() as conn, conn.cursor() as cur:
            seasons = "(SELECT id FROM seasons WHERE year_yy BETWEEN 94 AND 97)"
            cur.execute(f"DELETE FROM styles WHERE season_id IN {seasons}")
            cur.execute(f"DELETE FROM products WHERE first_season_id IN {seasons}")
            cur.execute("DELETE FROM seasons WHERE year_yy BETWEEN 94 AND 97")

    def style(name, season, body, gauge="3GG", code=""):
        repo.save_style({"name": name, "season": season, "status": "active", "gauge_code": code,
                         "based_body": body, "gauge": gauge, "yarn_type": "YST"})

    clear()
    try:
        with transaction() as conn, conn.cursor() as cur:
            for y in years:
                cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('FALL', %s)", (y,))
            cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 96)")
        for y in years:
            style(f"BODIED CREW {y}", f"F{y}", f"BODY {y}")
        style("BODIED CREW SPRING", "S96", "BODY SPRING")
        style("BODIED CREW TWICE", "F96", " BODY 96 ", "1.5GG & 3GG", "3")
        style("BODIED CREW NONE", "F96", "")
        rows = prototap.base_bodies("f96")
        assert [(r["body"], r["name"]) for r in rows] == [
            ("BODY 95", "BODIED CREW 95"), ("BODY 96", "BODIED CREW 96"),
            ("BODY 96", "BODIED CREW TWICE")]
        assert rows[0] == {"body": "BODY 95", "name": "BODIED CREW 95", "yarn_type": "YST",
                           "gauge": "3GG", "name_temporary": False}
        assert rows[-1]["gauge"] == "3GG", "the IM code's, over the 1.5GG of the Matrix"
        assert prototap.base_bodies("S99") == []
    finally:
        clear()
