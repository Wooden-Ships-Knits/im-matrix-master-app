"""A substitute colour sells as the colour it stands in for (app/sales/text.py)."""
import os

import pytest

from app import repo
from app.db import pool, transaction
from app.sales.text import base_colour, sales_colour


def test_the_number_goes_wherever_it_stands():
    assert base_colour("OAT HEATHER 2") == "OAT HEATHER"
    assert base_colour("INDIGO COAST HEATHER 2/ALMOND BUTTER") == "INDIGO COAST HEATHER/ALMOND BUTTER"
    assert base_colour("INKY NIGHT 4/CERULEAN 3") == "INKY NIGHT/CERULEAN"
    assert base_colour("BREAKER WHITE STRIPE 2") == "BREAKER WHITE STRIPE"


def test_other_numbers_stay():
    for colour in ("OAT HEATHER", "14-RED GINGER/PURE SNOW", "", "PANTONE 19"):
        assert base_colour(colour) == colour


def test_the_base_wins_and_nothing_is_lost():
    colours = {"OAT HEATHER": 1, "OAT HEATHER 2": 2, "LATTE 2": 3}
    assert sales_colour(colours, "OAT HEATHER 2") == 1
    assert sales_colour(colours, "OAT HEATHER") == 1
    assert sales_colour(colours, "LATTE 2") == 3
    assert sales_colour(colours, "KHAKI") is None


@pytest.mark.skipif(os.environ.get("COLOUR_DB_TESTS") != "1",
                    reason="set COLOUR_DB_TESTS=1 to run against the database")
def test_a_number_does_not_get_onto_a_style():
    """On a style of its own, in a season of its own, both removed after."""
    pool.open(wait=True)

    def clear():
        with transaction() as conn, conn.cursor() as cur:
            season = "(SELECT id FROM seasons WHERE code = 'S97')"
            cur.execute(f"DELETE FROM styles WHERE season_id IN {season}")
            cur.execute(f"DELETE FROM products WHERE first_season_id IN {season}")
            cur.execute("DELETE FROM seasons WHERE code = 'S97'")

    def colours(sid):
        return sorted(c["name"] for c in repo.load_style(sid)["colorways"])

    clear()
    try:
        with transaction() as conn, conn.cursor() as cur:
            cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 97)")
        form = {"name": "NUMBERED CREW", "season": "S97", "status": "active"}
        sid = repo.save_style({**form, "colorways": [
            {"name": "LATTE"}, {"name": "LATTE 2"}, {"name": "KHAKI 2/BLACK"}]})
        assert colours(sid) == ["KHAKI/BLACK", "LATTE"]
        with pytest.raises(ValueError, match="already a colourway"):
            repo.add_colorway(sid, "Latte 3")
        assert repo.add_colorway(sid, "fig 2")["color"] == "FIG"
        with pytest.raises(ValueError, match="already a colourway"):
            repo.rename_colorway(sid, "FIG", "LATTE 2")
        # A page left open since before the merge does not bring one back.
        repo.save_style({**form, "version": repo.load_style(sid)["version"], "colorways": [
            {"name": n} for n in ("KHAKI/BLACK", "LATTE", "LATTE 5", "FIG")]}, sid)
        assert colours(sid) == ["FIG", "KHAKI/BLACK", "LATTE"]
        # A save writes the colours again, and what the Matrix said stays on.
        repo.set_colorway_highlight(sid, "FIG", "yellow")
        repo.save_style({"colorways": repo.load_style(sid)["colorways"]}, sid)
        with pool.connection() as conn:
            assert conn.execute("SELECT highlight FROM style_colorways WHERE style_id = %s"
                                " AND ws_tag_color = 'FIG'", (sid,)).fetchone()[0] == "yellow"
    finally:
        clear()
