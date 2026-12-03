"""The release plan in PDM's database: what a sync writes, and what the page
and /api/v1 read. SQL only; the rules are in build.py and view.py."""
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from ..db import pool, transaction
# The SY-AV sheet's own rule for which colours are on SY: one sentence,
# kept in one place (repo.py, and channel.js in the browser).
from ..repo import _colour_filter
from ..settings import settings
from . import calendar, view

SY_COLOURS = _colour_filter("sy", False)


# The first key of the advisory lock that keeps a season to one sync at a
# time; the season id is the second. Any number no other code uses.
LOCK_SPACE = 7301


@contextmanager
def season_lock(season_id):
    """One sync of a season at a time. The Sync button and the timer can
    meet; the second waits for the first (a few seconds) rather than both
    deleting and rewriting the same releases at once."""
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_lock(%s, %s)", (LOCK_SPACE, season_id))
        try:
            yield
        finally:
            conn.execute("SELECT pg_advisory_unlock(%s, %s)", (LOCK_SPACE, season_id))


def synced_seasons() -> list[str]:
    """The seasons that have been synced at least once."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("""SELECT se.code FROM release_plan_sources src
                       JOIN seasons se ON se.id = src.season_id ORDER BY se.code""")
        return [r[0] for r in cur.fetchall()]


def season(code) -> dict | None:
    """{id, code} for a season code, or None. Never creates one."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, code FROM seasons WHERE code = %s",
                    (str(code or "").strip().upper(),))
        return cur.fetchone()


def source(season_id) -> dict | None:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT spreadsheet_id, synced_at, problems, colour_photos,
                              last_error, last_error_at
                       FROM release_plan_sources WHERE season_id = %s""", (season_id,))
        return cur.fetchone()


def set_source(season_id, spreadsheet_id) -> None:
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""INSERT INTO release_plan_sources (season_id, spreadsheet_id)
                       VALUES (%s, %s)
                       ON CONFLICT (season_id)
                       DO UPDATE SET spreadsheet_id = EXCLUDED.spreadsheet_id""",
                    (season_id, spreadsheet_id))


def season_styles(season_id) -> list[dict]:
    """[{id, name, colorways}] — what build.py matches INDEX names against."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT s.id, s.style_name AS name, count(cw.id) AS colorways
                       FROM styles s LEFT JOIN style_colorways cw ON cw.style_id = s.id
                       WHERE s.season_id = %s GROUP BY s.id, s.style_name""", (season_id,))
        return cur.fetchall()


def save_plan(season_id, plan, colour_photos=()) -> None:
    """Replace the season's releases with this plan, all or nothing, with
    the photo names found under <season>/colours/ at the same time."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM release_plans WHERE season_id = %s", (season_id,))
        ids = {}
        for r in plan.releases:
            cur.execute("""INSERT INTO release_plans
                               (season_id, key, calendar_id, sheet_gid, name, tabs, date,
                                end_date, tentative, cancelled, sort_order)
                           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                           RETURNING id""",
                        (season_id, r.key, r.calendar_id, r.gid, r.name, r.tabs, r.date,
                         r.end_date, r.tentative, r.cancelled, r.sort_order))
            ids[r.key] = cur.fetchone()[0]
        cur.executemany("""INSERT INTO release_plan_styles
                               (release_plan_id, style_id, slot, sheet_row, tab, sheet_note)
                           VALUES (%s, %s, %s, %s, %s, %s)""",
                        [(ids[k.key], k.style_id, k.slot, k.sheet_row, k.tab,
                          k.sheet_note or None)
                         for k in plan.links])
        cur.execute("""UPDATE release_plan_sources
                       SET synced_at = now(), problems = %s, colour_photos = %s,
                           last_error = NULL, last_error_at = NULL
                       WHERE season_id = %s""",
                    (Jsonb(plan.problems), Jsonb(list(colour_photos)), season_id))


def release_exists(season_id, key) -> bool:
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT 1 FROM release_plans WHERE season_id = %s AND key = %s",
                    (season_id, key))
        return cur.fetchone() is not None


def set_note(season_id, key, style_id, note) -> None:
    """The team's note on a style in a release. An empty note removes it."""
    with transaction() as conn, conn.cursor() as cur:
        if not note:
            cur.execute("""DELETE FROM release_plan_notes
                           WHERE season_id = %s AND release_key = %s AND style_id = %s""",
                        (season_id, key, style_id))
            return
        cur.execute("""INSERT INTO release_plan_notes (season_id, release_key, style_id, note)
                       VALUES (%s, %s, %s, %s)
                       ON CONFLICT (season_id, release_key, style_id)
                       DO UPDATE SET note = EXCLUDED.note, updated_at = now()""",
                    (season_id, key, style_id, note))


def season_style_names(season_id, style_ids) -> dict:
    """{style id: name} for those of these ids that are styles of the season."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, style_name FROM styles WHERE season_id = %s AND id = ANY(%s)",
                    (season_id, list(style_ids)))
        return dict(cur.fetchall())


def add_release_photo(season_id, path, tags) -> int:
    """One photo and its styles, [(style_id, colour or None)], together."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("INSERT INTO release_plan_photos (season_id, path) VALUES (%s, %s) RETURNING id",
                    (season_id, path))
        photo_id = cur.fetchone()[0]
        cur.executemany("""INSERT INTO release_plan_photo_styles (photo_id, style_id, colour)
                           VALUES (%s, %s, %s)""",
                        [(photo_id, style_id, colour) for style_id, colour in tags])
        return photo_id


def save_error(season_id, message) -> None:
    """A sync that failed: say so, and leave the last good plan alone."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""UPDATE release_plan_sources
                       SET last_error = %s, last_error_at = now()
                       WHERE season_id = %s""", (message, season_id))


def releases(season_id=None, start=None, end=None) -> list[dict]:
    """Releases with their styles and their SY-AV colours.

    By season (the page; undated last) or by a date range (/api/v1; a
    release counts when its date…end_date overlaps the range, and undated
    ones never do).

    The colours are the ones the SY-AV sheet shows: the release plan is
    the SY store's. Each knows whether it is FIRST in the style's own list,
    which is what decides whether the style's photo is its photo.
    """
    where, args = [], []
    if season_id is not None:
        where.append("rp.season_id = %s")
        args.append(season_id)
    if start is not None:
        where.append("rp.date IS NOT NULL AND rp.date <= %s"
                     " AND coalesce(rp.end_date, rp.date) >= %s")
        args += [end, start]
    sql = f"""
        SELECT rp.id, rp.key, rp.calendar_id, rp.sheet_gid, rp.name, rp.tabs,
               rp.date, rp.end_date, rp.tentative, rp.cancelled,
               se.code AS season, rp.season_id
        FROM release_plans rp JOIN seasons se ON se.id = rp.season_id
        {('WHERE ' + ' AND '.join(where)) if where else ''}
        ORDER BY rp.date NULLS LAST, se.code, rp.sort_order"""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        rows = cur.fetchall()
        for r in rows:
            r["styles"] = []
        if not rows:
            return rows
        # The style's own order is the Matrix's: sort_order, then name.
        cur.execute(f"""
            SELECT rps.release_plan_id, rps.slot, rps.tab, rps.sheet_note, n.note,
                   s.id AS style_id,
                   s.style_name AS name, c.name AS collection, s.photo_url,
                   coalesce((SELECT jsonb_agg(jsonb_build_object(
                                        'name', cw.ws_tag_color, 'photo_url', cw.photo_url,
                                        'first', cw.place = 1)
                                    ORDER BY cw.place)
                             FROM (SELECT c2.*, row_number() OVER (
                                          ORDER BY c2.sort_order, c2.ws_tag_color) AS place
                                   FROM style_colorways c2 WHERE c2.style_id = s.id) cw
                             WHERE {SY_COLOURS}),
                            '[]'::jsonb) AS colors
            FROM release_plan_styles rps
            JOIN release_plans rp ON rp.id = rps.release_plan_id
            JOIN styles s ON s.id = rps.style_id
            LEFT JOIN release_plan_notes n
                   ON n.season_id = rp.season_id AND n.release_key = rp.key
                  AND n.style_id = s.id
            LEFT JOIN collections c ON c.id = s.collection_id
            WHERE rps.release_plan_id = ANY(%s)
            ORDER BY rps.sheet_row, s.id""", ([r["id"] for r in rows],))
        found = cur.fetchall()
        # The newest release-plan photo tagged with each style (and colour).
        cur.execute("""SELECT DISTINCT ON (t.style_id, coalesce(t.colour, ''))
                              t.style_id, t.colour, p.path
                       FROM release_plan_photo_styles t
                       JOIN release_plan_photos p ON p.id = t.photo_id
                       WHERE t.style_id = ANY(%s)
                       ORDER BY t.style_id, coalesce(t.colour, ''), p.uploaded_at DESC, p.id DESC""",
                    (list({s["style_id"] for s in found}),))
        tagged = {}
        for t in cur.fetchall():
            tagged.setdefault(t["style_id"], {})[t["colour"]] = t["path"]
        cur.execute("""SELECT season_id, colour_photos FROM release_plan_sources
                       WHERE season_id = ANY(%s)""",
                    (list({r["season_id"] for r in rows}),))
        files = {f["season_id"]: view.colour_files(f["colour_photos"]) for f in cur.fetchall()}
        by_id = {r["id"]: r for r in rows}
        for s in found:
            release = by_id[s.pop("release_plan_id")]
            mine = tagged.get(s["style_id"], {})
            # A photo of the style, or failing that the newest of it in any colour.
            s["release_photo"] = mine.get(None) or next(iter(mine.values()), None)
            s["colors"] = view.colour_photos(s["photo_url"], s["colors"],
                                             files.get(release["season_id"]),
                                             s["name"], s["style_id"],
                                             {c: u for c, u in mine.items() if c})
            release["styles"].append(s)
    return rows


def synced_at(season_codes):
    """The oldest last-sync among these seasons: how stale the answer may be."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("""SELECT min(src.synced_at)
                       FROM release_plan_sources src JOIN seasons se ON se.id = src.season_id
                       WHERE se.code = ANY(%s)""", (list(season_codes),))
        return cur.fetchone()[0]


def page(code) -> dict | None:
    """Everything the Release Plan page shows for one season. None: no such season."""
    se = season(code)
    if not se:
        return None
    src = source(se["id"])
    return {
        "season": se["code"],
        # Where the plan comes from: the calendar for the releases, and
        # the season's sheet (RELEASE_PLAN_SHEETS) for the styles in them.
        "calendar": calendar.configured(),
        "sync_minutes": settings.release_plan_sync_minutes,
        "source": None if not src else {
            "spreadsheet_id": src["spreadsheet_id"],
            "sheet_url": (view.sheet_url(src["spreadsheet_id"])
                          if src["spreadsheet_id"] else None),
            "synced_at": view.utc(src["synced_at"]),
            "last_error": src["last_error"],
            "last_error_at": view.utc(src["last_error_at"]),
        },
        "problems": src["problems"] if src else [],
        "releases": [_with_notes(view.api_release(r, None), r)
                     for r in releases(season_id=se["id"])],
    }


def _with_notes(out, row) -> dict:
    """The page's release: the API's, plus the release's key and each style's
    notes, which are for the team and not part of /api/v1."""
    out["key"] = row["key"]
    for style, src in zip(out["styles"], row["styles"]):
        style["note"] = src.get("note")
        style["sheet_note"] = src.get("sheet_note")
    return out
