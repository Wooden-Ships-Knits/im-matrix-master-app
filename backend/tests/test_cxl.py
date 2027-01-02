"""CXL: a deleted style comes back as it was (repo.restore_style)."""
import os

import pytest
from psycopg.rows import dict_row

from app import repo
from app.db import pool, transaction

pytestmark = pytest.mark.skipif(os.environ.get("CXL_DB_TESTS") != "1",
                                reason="set CXL_DB_TESTS=1 to run against the database")
SEASON = "S96"


def run(sql, args=()):
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        return cur.fetchall() if cur.description else None


def clear():
    ids = "(SELECT id FROM seasons WHERE code = 'S96')"
    run("DELETE FROM style_changes WHERE season = 'S96'")
    run("DELETE FROM deleted_styles WHERE season = 'S96'")
    run(f"DELETE FROM styles WHERE season_id IN {ids}")
    run(f"DELETE FROM products WHERE first_season_id IN {ids}")
    run(f"DELETE FROM collections WHERE season_id IN {ids}")
    run("DELETE FROM seasons WHERE code = 'S96'")


@pytest.fixture
def season():
    """A season of its own, gone afterwards."""
    pool.open(wait=True)
    clear()
    run("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 96)")
    yield
    clear()


def make(name, collection="FALL"):
    return repo.save_style({
        "name": name, "season": SEASON, "collection": collection, "status": "active",
        "colorways": [{"name": "LATTE", "yarns": []}, {"name": "KHAKI"}],
        "measurements": [{"pom": "Lebar", "size": "S/M", "value_cm": 50}]})


def copy(sid):
    """Everything on the style. The database gives the rows in any order."""
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        return {table: sorted(rows, key=str)
                for table, rows in repo._style_snapshot(cur, sid).items()}


def test_everything_comes_back(season):
    make("CXL FIRST CREW")
    sid = make("CXL TEST CREW")
    make("CXL LAST CREW")
    latte, khaki = [r["id"] for r in run(
        "SELECT id FROM style_colorways WHERE style_id = %s ORDER BY ws_tag_color DESC", (sid,))]
    # The one that points comes first by id or not: both ways have to work.
    run("UPDATE style_colorways SET subbed_to_colorway_id = %s WHERE id = %s", (khaki, latte))
    run("INSERT INTO style_sales (style_id, colorway_id, season_id, channel, quantity,"
        " period_start, period_end) SELECT %s, %s, season_id, 'SY', 7, now(), now()"
        " FROM styles WHERE id = %s", (sid, latte, sid))
    run("INSERT INTO style_steps (style_id, step) VALUES (%s, 'S')", (sid,))
    run("INSERT INTO style_prototypes (style_id, temporary_name) VALUES (%s, 'TEMP')", (sid,))
    before = copy(sid)
    assert {"style_sales", "style_steps", "style_measurements", "style_prototypes"} <= before.keys()

    repo.delete_style(sid, "ai")
    assert repo.load_style(sid) is None
    [gone] = repo.deleted_styles(SEASON)
    assert gone["restorable"]

    back = repo.restore_style(gone["id"], "ai")
    assert (back["id"], back["left_behind"]) == (sid, 0)
    assert copy(sid) == before
    assert repo.deleted_styles(SEASON) == []
    [kept] = run("SELECT by, place FROM style_changes WHERE style_id = %s", (sid,))
    assert kept == {"by": "ai", "place": "CXL"}
    assert repo.restore_style(gone["id"], "ai") is None


def test_what_is_gone_is_made_again_or_left_empty(season):
    sid = make("CXL TEST CREW", "HOLIDAY")
    repo.delete_style(sid, "ai")
    ids = "(SELECT id FROM seasons WHERE code = 'S96')"
    run(f"DELETE FROM collections WHERE season_id IN {ids}")
    run(f"DELETE FROM products WHERE first_season_id IN {ids}")
    [gone] = repo.deleted_styles(SEASON)
    repo.restore_style(gone["id"])
    [row] = run("SELECT c.name, s.product_id FROM styles s"
                " JOIN collections c ON c.id = s.collection_id WHERE s.id = %s", (sid,))
    assert row["name"] == "HOLIDAY" and row["product_id"]


def test_a_style_made_again_is_not_doubled(season):
    repo.delete_style(make("CXL TEST CREW"), "ai")
    make("CXL TEST CREW")
    [gone] = repo.deleted_styles(SEASON)
    with pytest.raises(ValueError, match="already"):
        repo.restore_style(gone["id"])
    assert len(repo.deleted_styles(SEASON)) == 1


def test_yr_and_sale_stay_away(season):
    repo.delete_style(make("CXL TEST CREW", "SALE"), "ai")
    [gone] = repo.deleted_styles(SEASON)
    assert not gone["restorable"]
    with pytest.raises(ValueError, match="not a collection"):
        repo.restore_style(gone["id"])
