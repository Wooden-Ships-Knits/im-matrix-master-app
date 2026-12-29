"""ProtoTap: which base bodies a new prototype is offered (app/prototap.py)."""
import os

import pytest

from app import prototap, repo
from app.db import pool, transaction


@pytest.mark.parametrize("text, machines", [
    ("3B + 3GG", ["3B", "3GG"]), ("5 & 3", ["3GG", "5GG"]), ("1.5 + 3G", ["1.5GG", "3GG"]),
    ("3GP, 3 GG", ["3GP", "3GG"]), ("X", []), ("", []), (None, [])])
def test_a_gauge_is_read_however_the_workbook_wrote_it(text, machines):
    assert prototap.machines_of(text) == machines


@pytest.mark.skipif(os.environ.get("PROTOTAP_DB_TESTS") != "1",
                    reason="set PROTOTAP_DB_TESTS=1 to run against the database")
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

    def style(name, season, body, gauge="3GG"):
        repo.save_style({"name": name, "season": season, "status": "active",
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
        style("BODIED CREW TWICE", "F96", " BODY 96 ", "1.5GG & 3GG")
        style("BODIED CREW NONE", "F96", "")
        rows = prototap.base_bodies("f96")
        assert [(r["body"], r["name"]) for r in rows] == [
            ("BODY 95", "BODIED CREW 95"), ("BODY 96", "BODIED CREW 96"),
            ("BODY 96", "BODIED CREW TWICE")]
        assert rows[0] == {"body": "BODY 95", "name": "BODIED CREW 95", "yarn_type": "YST",
                           "gauge": ["3GG"], "name_temporary": False}
        assert rows[-1]["gauge"] == ["1.5GG", "3GG"]
        assert prototap.base_bodies("S99") == []
    finally:
        clear()
