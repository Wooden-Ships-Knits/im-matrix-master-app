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


def style_collections(season_id) -> dict:
    """{style id: PDM collection name} for the season."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("""SELECT s.id, c.name FROM styles s
                       LEFT JOIN collections c ON c.id = s.collection_id
                       WHERE s.season_id = %s""", (season_id,))
        return dict(cur.fetchall())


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
                                end_date, tentative, cancelled, sort_order, collections)
                           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                           RETURNING id""",
                        (season_id, r.key, r.calendar_id, r.gid, r.name, r.tabs, r.date,
                         r.end_date, r.tentative, r.cancelled, r.sort_order, r.collections))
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


UNSCHEDULED = "unscheduled"     # the board's "No date yet": planned, not dated

# A style's SY-AV colours, each knowing whether it is first in the style's
# own list. Used wherever a style is drawn with its colours.
COLOURS_SQL = f"""
    coalesce((SELECT jsonb_agg(jsonb_build_object(
                         'name', cw.ws_tag_color, 'photo_url', cw.photo_url,
                         'first', cw.place = 1)
                     ORDER BY cw.place)
              FROM (SELECT c2.*, row_number() OVER (
                           ORDER BY c2.sort_order, c2.ws_tag_color) AS place
                    FROM style_colorways c2 WHERE c2.style_id = s.id) cw
              WHERE {SY_COLOURS}),
             '[]'::jsonb)"""


def _photo_context(cur, season_ids, style_ids):
    """What the photo rules need: the release-plan photos tagged with each
    style ({style_id: {colour or None: path}}), and the bucket's colour files
    per season ({season_id: {stem: name}})."""
    cur.execute("""SELECT DISTINCT ON (t.style_id, coalesce(t.colour, ''))
                          t.style_id, t.colour, p.path
                   FROM release_plan_photo_styles t
                   JOIN release_plan_photos p ON p.id = t.photo_id
                   WHERE t.style_id = ANY(%s)
                   ORDER BY t.style_id, coalesce(t.colour, ''), p.uploaded_at DESC, p.id DESC""",
                (list(style_ids),))
    tagged = {}
    for t in cur.fetchall():
        tagged.setdefault(t["style_id"], {})[t["colour"]] = t["path"]
    cur.execute("""SELECT season_id, colour_photos FROM release_plan_sources
                   WHERE season_id = ANY(%s)""", (list(season_ids),))
    files = {f["season_id"]: view.colour_files(f["colour_photos"]) for f in cur.fetchall()}
    return tagged, files


def _with_photos(style, files, tagged) -> dict:
    """A style's release photo and each colour's photo (view.colour_photos)."""
    mine = tagged.get(style["style_id"], {})
    style["release_photo"] = mine.get(None) or next(iter(mine.values()), None)
    style["colors"] = view.colour_photos(style["photo_url"], style["colors"], files,
                                         style["name"], style["style_id"],
                                         {c: u for c, u in mine.items() if c})
    return style


def releases(season_id=None, start=None, end=None, unscheduled=False) -> list[dict]:
    """Releases with the styles placed on them on the board, and those
    styles' SY-AV colours.

    By season (the page, with `unscheduled` for the board's "No date yet")
    or by a date range (/api/v1; a release counts when its date…end_date
    overlaps the range, and undated ones never do).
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
               rp.collections, rp.date, rp.end_date, rp.tentative, rp.cancelled,
               se.code AS season, rp.season_id
        FROM release_plans rp JOIN seasons se ON se.id = rp.season_id
        {('WHERE ' + ' AND '.join(where)) if where else ''}
        ORDER BY rp.date NULLS LAST, se.code, rp.sort_order"""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        rows = cur.fetchall()
        if unscheduled and season_id is not None:
            cur.execute("SELECT code FROM seasons WHERE id = %s", (season_id,))
            rows.append({"id": None, "key": UNSCHEDULED, "calendar_id": None, "sheet_gid": None,
                         "name": "No date yet", "tabs": [], "collections": [], "date": None,
                         "end_date": None, "tentative": True, "cancelled": False,
                         "season": cur.fetchone()["code"], "season_id": season_id})
        for r in rows:
            r["styles"] = []
        if not rows:
            return rows
        seasons = list({r["season_id"] for r in rows})
        # slot: which of the style's releases this is, by date, across the season.
        cur.execute(f"""
            SELECT a.season_id, a.release_key, a.collection AS release_collection,
                   n.note, s.id AS style_id, s.style_name AS name,
                   c.name AS collection, s.photo_url, {COLOURS_SQL} AS colors,
                   row_number() OVER (PARTITION BY a.season_id, a.style_id
                                      ORDER BY rp.date NULLS LAST, a.release_key) AS slot
            FROM release_plan_assignments a
            JOIN styles s ON s.id = a.style_id
            LEFT JOIN release_plans rp ON rp.season_id = a.season_id AND rp.key = a.release_key
            LEFT JOIN release_plan_notes n
                   ON n.season_id = a.season_id AND n.release_key = a.release_key
                  AND n.style_id = s.id
            LEFT JOIN collections c ON c.id = s.collection_id
            WHERE a.season_id = ANY(%s)
            ORDER BY a.collection, a.sort_order, s.style_name""", (seasons,))
        found = cur.fetchall()
        tagged, files = _photo_context(cur, seasons, {f["style_id"] for f in found})
        by_key = {(r["season_id"], r["key"]): r for r in rows}
        for f in found:
            release = by_key.get((f.pop("season_id"), f.pop("release_key")))
            if release is not None:
                release["styles"].append(_with_photos(f, files.get(release["season_id"]), tagged))
    return rows


# ------------------------------------------------------------------ the board
def board(code) -> dict | None:
    """Everything the planning board draws for a season: its releases with
    their collections (the drop zones), what is placed where, and the
    library — the season's SY-AV styles (repo.matrix_rows, channel "sy"),
    each with its photos, repeat style and new/repeat colours."""
    from .. import repo  # noqa: PLC0415 - repo is large; only the board needs it

    se = season(code)
    if not se:
        return None
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT key, name, date, end_date, tentative, cancelled, collections
                       FROM release_plans WHERE season_id = %s
                       ORDER BY date NULLS LAST, sort_order""", (se["id"],))
        rels = cur.fetchall()
        cur.execute("""SELECT release_key, style_id, collection, sort_order
                       FROM release_plan_assignments WHERE season_id = %s
                       ORDER BY release_key, collection, sort_order""", (se["id"],))
        placed = cur.fetchall()
        # The SY-AV sheet's styles: those with at least one colour on SY.
        sy = {r["id"]: r for r in repo.matrix_rows(season=se["code"], channel="sy")
              if r.get("colorways")}
        # A placed style that has no SY colour is still drawn, as itself.
        extra = sorted({p["style_id"] for p in placed} - set(sy))
        cur.execute(f"""SELECT s.id, s.style_name AS name, c.name AS collection,
                               s.photo_url AS image_path
                        FROM styles s LEFT JOIN collections c ON c.id = s.collection_id
                        WHERE s.id = ANY(%s)""", (extra,))
        others = cur.fetchall()
        tagged, files = _photo_context(cur, [se["id"]], set(sy) | set(extra))
    library = []
    for r in list(sy.values()) + others:
        new = set(r.get("new_colorways") or [])
        own = r.get("colorway_photos") or {}
        style = {"style_id": r["id"], "name": r["name"], "collection": r.get("collection"),
                 "photo_url": r.get("image_path"), "is_repeat": bool(r.get("is_repeat")),
                 "last_season": r.get("last_season"), "on_sy": r["id"] in sy,
                 "colors": [{"name": c, "photo_url": own.get(c)} for c in r.get("colorways") or []]}
        _with_photos(style, files.get(se["id"]), tagged)
        for c in style["colors"]:
            c["new"] = c["name"] in new
        library.append(style)
    library.sort(key=lambda s: s["name"])
    keys = {r["key"] for r in rels} | {UNSCHEDULED}
    return {
        "season": se["code"],
        "releases": [{"key": r["key"], "name": r["name"],
                      "date": r["date"].isoformat() if r["date"] else None,
                      "end_date": r["end_date"].isoformat() if r["end_date"] else None,
                      "tentative": r["tentative"], "cancelled": r["cancelled"],
                      "collections": list(r["collections"] or [])} for r in rels],
        # A placement whose release left the calendar is shown, not lost.
        "placed": [{**p, "gone": p["release_key"] not in keys} for p in placed],
        "library": library,
    }


def placeable(season_id, key) -> list[str] | None:
    """The collections of a release one can place on, or None if it is not
    a release of the season. "No date yet" takes no collection."""
    if key == UNSCHEDULED:
        return []
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT collections FROM release_plans WHERE season_id = %s AND key = %s",
                    (season_id, key))
        row = cur.fetchone()
        return None if row is None else list(row[0] or [])


def place(season_id, key, collection, style_id, from_key=None) -> None:
    """Put a style on a release, under a collection; moved, if it came from
    another release. It goes to the end of the collection."""
    with transaction() as conn, conn.cursor() as cur:
        if from_key and from_key != key:
            cur.execute("""DELETE FROM release_plan_assignments
                           WHERE season_id = %s AND release_key = %s AND style_id = %s""",
                        (season_id, from_key, style_id))
        cur.execute("""SELECT coalesce(max(sort_order) + 1, 0) FROM release_plan_assignments
                       WHERE season_id = %s AND release_key = %s AND collection = %s""",
                    (season_id, key, collection))
        last = cur.fetchone()[0]
        cur.execute("""INSERT INTO release_plan_assignments
                           (season_id, release_key, style_id, collection, sort_order)
                       VALUES (%s, %s, %s, %s, %s)
                       ON CONFLICT (season_id, release_key, style_id)
                       DO UPDATE SET collection = EXCLUDED.collection,
                                     sort_order = EXCLUDED.sort_order, placed_at = now()""",
                    (season_id, key, style_id, collection, last))


def unplace(season_id, key, style_id) -> None:
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""DELETE FROM release_plan_assignments
                       WHERE season_id = %s AND release_key = %s AND style_id = %s""",
                    (season_id, key, style_id))


def placements_count(season_id) -> int:
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM release_plan_assignments WHERE season_id = %s",
                    (season_id,))
        return cur.fetchone()[0]


def seed(season_id, placements) -> int:
    """The board's first contents, [(key, collection, style_id)], in one go."""
    with transaction() as conn, conn.cursor() as cur:
        order: dict = {}
        for key, collection, style_id in placements:
            n = order.get((key, collection), 0)
            order[(key, collection)] = n + 1
            cur.execute("""INSERT INTO release_plan_assignments
                               (season_id, release_key, style_id, collection, sort_order)
                           VALUES (%s, %s, %s, %s, %s)
                           ON CONFLICT DO NOTHING""",
                        (season_id, key, style_id, collection, n))
        return sum(order.values())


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
        # "No date yet" only when something is planned there.
        "releases": [_with_notes(view.api_release(r, None), r)
                     for r in releases(season_id=se["id"], unscheduled=True)
                     if r["key"] != UNSCHEDULED or r["styles"]],
    }


def _with_notes(out, row) -> dict:
    """The page's release: the API's, plus the release's key and each style's
    notes, which are for the team and not part of /api/v1."""
    out["key"] = row["key"]
    for style, src in zip(out["styles"], row["styles"]):
        style["note"] = src.get("note")
    return out
