"""Every name in capitals (migration 0075)."""
import os

import pytest
from psycopg.rows import dict_row

from app import prototap, repo
from app.db import pool


def test_what_is_typed():
    assert repo.similar_list("F26 Chunky  Crew\nf26 - chunky crew\nInez Cardi") == "F26 CHUNKY CREW\nINEZ CARDI"
    assert prototap._free("based_body", " Ava  Raglan Crew ") == "AVA RAGLAN CREW"
    assert prototap._free("sleeve_category", "Raglan") == "Raglan"  # an answer, not a name


@pytest.mark.skipif(os.environ.get("CXL_DB_TESTS") != "1", reason="set CXL_DB_TESTS=1 to run against the database")
def test_the_database_holds_it():
    """However it comes in: an import writes past every screen. Rolled back."""
    pool.open(wait=True)
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("UPDATE styles SET based_body = ' Ava  Raglan Crew', similar_style_past = E'F26 a\\nF25 b'"
                    " WHERE id = (SELECT min(id) FROM styles WHERE locked_at IS NULL)"
                    " RETURNING based_body, similar_style_past")
        assert cur.fetchone() == {"based_body": "AVA RAGLAN CREW", "similar_style_past": "F26 A\nF25 B"}
        conn.rollback()
