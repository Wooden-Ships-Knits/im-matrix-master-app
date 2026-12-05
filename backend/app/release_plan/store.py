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
from . import calendar, dropbox, view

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
        _touch(cur, season_id, key)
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


# ------------------------------------------------------------ double photos
# One Dropbox read of a season at a time; the season id is the second key.
DOUBLES_LOCK = 7302


@contextmanager
def doubles_lock(season_id):
    """Yields True for the caller that gets the season's Dropbox read, False
    for one that finds it taken: the timer and Sync meet, and the second
    leaves it to the first rather than copying the same photos twice."""
    with pool.connection() as conn:
        got = conn.execute("SELECT pg_try_advisory_lock(%s, %s)",
                           (DOUBLES_LOCK, season_id)).fetchone()[0]
        try:
            yield got
        finally:
            if got:
                conn.execute("SELECT pg_advisory_unlock(%s, %s)", (DOUBLES_LOCK, season_id))


def dropbox_state(season_id) -> dict | None:
    """How the season's last Dropbox read went, its folders, and how many
    double photos it has."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT b.listed_at, b.pending, b.unknown, b.last_error, b.last_error_at,
                              (SELECT count(*) FROM release_plan_doubles d
                               WHERE d.season_id = b.season_id) AS photos,
                              (SELECT count(*) FROM release_plan_repeat_photos r
                               WHERE r.season_id = b.season_id) AS repeat_photos
                       FROM release_plan_dropbox b WHERE b.season_id = %s""", (season_id,))
        row = cur.fetchone()
        if row is None:
            return None
        cur.execute("""SELECT folder, listed_at FROM release_plan_dropbox_folders
                       WHERE season_id = %s ORDER BY folder DESC""", (season_id,))
        row["folders"] = cur.fetchall()
        return row


def dropbox_cursors(season_id) -> dict:
    """{folder: {cursor, wanted}} for the folders read before; `wanted` is
    which single photos that listing kept (sync.doubles)."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT folder, cursor, wanted FROM release_plan_dropbox_folders
                       WHERE season_id = %s""", (season_id,))
        return {r["folder"]: r for r in cur.fetchall()}


def dropbox_listed(season_id, folder, entries, cursor, full, wanted=None) -> None:
    """What Dropbox listed in one folder, kept: all of it (`full`, which
    replaces that folder's files) or what changed since its cursor, in
    Dropbox's order — a deletion takes a file, or every file in a deleted
    folder. Only the files the caller passes are kept — the doubles, the
    repeat styles' single photos (`kind`), and the deletions."""
    with transaction() as conn, conn.cursor() as cur:
        if full:
            cur.execute("DELETE FROM release_plan_dropbox_files WHERE season_id = %s AND folder = %s",
                        (season_id, folder))
        for e in entries:
            if e["tag"] == "deleted":
                cur.execute("""DELETE FROM release_plan_dropbox_files
                               WHERE season_id = %s
                                 AND (path_lower = %s OR starts_with(path_lower, %s))""",
                            (season_id, e["path_lower"], e["path_lower"] + "/"))
            else:
                cur.execute("""INSERT INTO release_plan_dropbox_files
                                   (season_id, folder, kind, path_lower, path_display, name,
                                    content_hash, size)
                               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                               ON CONFLICT (season_id, path_lower) DO UPDATE
                               SET folder = EXCLUDED.folder, kind = EXCLUDED.kind,
                                   path_display = EXCLUDED.path_display, name = EXCLUDED.name,
                                   content_hash = EXCLUDED.content_hash, size = EXCLUDED.size""",
                            (season_id, folder, e.get("kind", "double"), e["path_lower"],
                             e["path_display"], e["name"], e["content_hash"], e["size"]))
        cur.execute("""INSERT INTO release_plan_dropbox_folders
                           (season_id, folder, cursor, wanted, listed_at)
                       VALUES (%s, %s, %s, %s, now())
                       ON CONFLICT (season_id, folder) DO UPDATE
                       SET cursor = EXCLUDED.cursor, wanted = EXCLUDED.wanted, listed_at = now()""",
                    (season_id, folder, cursor, wanted))


def dropbox_files(season_id, folders, kind="double") -> list[dict]:
    """The files of one kind — "double", or "single" (repeat styles' single
    photos) — in these folders (a folder no longer read is left out)."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT path_lower, path_display, name, content_hash, size
                       FROM release_plan_dropbox_files
                       WHERE season_id = %s AND folder = ANY(%s) AND kind = %s""",
                    (season_id, list(folders), kind))
        return cur.fetchall()


def season_style_colours(season_id) -> list[dict]:
    """[{id, name, colours}]: every style of the season with all its colours."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT s.id, s.style_name AS name,
                              coalesce(array_agg(cw.ws_tag_color ORDER BY cw.sort_order)
                                       FILTER (WHERE cw.ws_tag_color IS NOT NULL), '{}') AS colours
                       FROM styles s LEFT JOIN style_colorways cw ON cw.style_id = s.id
                       WHERE s.season_id = %s GROUP BY s.id, s.style_name""", (season_id,))
        return cur.fetchall()


def double_styles(season_id) -> tuple[list[dict], list[str]]:
    """What the shoots' photos are matched against: the season's styles, and
    each repeat style once more under every name it ran under in an earlier
    season (the same product), with those seasons' colours too. And every
    earlier season a repeat ran in, latest first, whose shoot folders are
    read as well: a repeat's photos were taken the season it was new, which
    is not always the last one it ran (FLAG V TEE COTTON ran F26 on S26's
    photos)."""
    styles = season_style_colours(season_id)
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT s.id, o.style_name AS name, se2.code AS season, se2.season_number,
                   coalesce((SELECT array_agg(cw.ws_tag_color ORDER BY cw.sort_order)
                             FROM style_colorways cw
                             WHERE cw.style_id = o.id AND cw.ws_tag_color IS NOT NULL),
                            '{}') AS colours
            FROM styles s
            JOIN seasons se ON se.id = s.season_id
            JOIN styles o ON o.product_id = s.product_id AND o.id <> s.id
            JOIN seasons se2 ON se2.id = o.season_id AND se2.season_number < se.season_number
            WHERE s.season_id = %s
            ORDER BY se2.season_number DESC""", (season_id,))
        earlier = cur.fetchall()
    own = {s["id"]: s for s in styles}
    for e in earlier:
        own[e["id"]]["colours"] = list(dict.fromkeys(own[e["id"]]["colours"] + e["colours"]))
    aliases, seen = [], set()
    for e in earlier:
        if (e["id"], e["name"]) not in seen:
            seen.add((e["id"], e["name"]))
            aliases.append({"id": e["id"], "name": e["name"], "colours": own[e["id"]]["colours"]})
    seasons = list(dict.fromkeys(e["season"] for e in earlier))
    return styles + aliases, seasons


def photo_gaps(season_id) -> set:
    """{(style id, colour)}: the season's SY colours with no photo by the
    colour rule without repeats (view.colour_photos) — the ones a repeat's
    earlier shoot may fill."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"""SELECT s.id AS style_id, s.style_name AS name, s.photo_url,
                               {COLOURS_SQL} AS colors
                        FROM styles s WHERE s.season_id = %s""", (season_id,))
        styles = cur.fetchall()
        tagged, files, _, _ = _photo_context(cur, [season_id], {s["style_id"] for s in styles})
    gaps = set()
    for s in styles:
        mine = tagged.get(s["style_id"], {})
        for c in view.colour_photos(s["photo_url"], s["colors"], files.get(season_id), s["name"],
                                    s["style_id"], {k: v for k, v in mine.items() if k}):
            if not c["photo_url"]:
                gaps.add((s["style_id"], c["name"]))
    return gaps


def repeat_hashes(season_id) -> dict:
    """{(style id, colour): content hash} of the repeat photos already copied."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("""SELECT style_id, colour, content_hash FROM release_plan_repeat_photos
                       WHERE season_id = %s""", (season_id,))
        return {(r[0], r[1]): r[2] for r in cur.fetchall()}


def save_repeat_photos(season_id, found, copied) -> None:
    """The repeat photos as they are now (`found`, doubles.repeat_photos) and
    the copies made this time (`copied`, {(style id, colour): /uploads path}):
    those added or replaced, and any whose photo is no longer found dropped."""
    with transaction() as conn, conn.cursor() as cur:
        by_key = {(p.style_id, p.colour): p for p in found}
        cur.executemany("""INSERT INTO release_plan_repeat_photos
                               (season_id, style_id, colour, content_hash, shoot, path)
                           VALUES (%s, %s, %s, %s, %s, %s)
                           ON CONFLICT (season_id, style_id, colour) DO UPDATE
                           SET content_hash = EXCLUDED.content_hash, shoot = EXCLUDED.shoot,
                               path = EXCLUDED.path, imported_at = now()""",
                        [(season_id, k[0], k[1], by_key[k].content_hash, by_key[k].shoot, path)
                         for k, path in copied.items()])
        cur.execute("SELECT style_id, colour FROM release_plan_repeat_photos WHERE season_id = %s",
                    (season_id,))
        gone = [r for r in cur.fetchall() if (r[0], r[1]) not in by_key]
        cur.executemany("""DELETE FROM release_plan_repeat_photos
                           WHERE season_id = %s AND style_id = %s AND colour = %s""",
                        [(season_id, sid, colour) for sid, colour in gone])


def double_paths(season_id) -> dict:
    """{content hash: /uploads path} for the doubles already copied."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT content_hash, path FROM release_plan_doubles WHERE season_id = %s",
                    (season_id,))
        return dict(cur.fetchall())


def save_doubles(season_id, found, copied, pending, unknown, error=None) -> None:
    """The season's doubles as they are now (`found`, doubles.plan) and the
    copies made this time (`copied`, {content hash: /uploads path}), in one
    go: the new ones added, the ones no longer in Dropbox dropped, and every
    double's styles written again."""
    with transaction() as conn, conn.cursor() as cur:
        cur.executemany("""INSERT INTO release_plan_doubles (season_id, content_hash, shoot, shot, path)
                           VALUES (%s, %s, %s, %s, %s)
                           ON CONFLICT (season_id, content_hash)
                           DO UPDATE SET path = EXCLUDED.path, shot = EXCLUDED.shot,
                                         shoot = EXCLUDED.shoot""",
                        [(season_id, d.content_hash, d.shoot, d.shot, copied[d.content_hash])
                         for d in found if d.content_hash in copied])
        cur.execute("""DELETE FROM release_plan_doubles
                       WHERE season_id = %s AND NOT (content_hash = ANY(%s))""",
                    (season_id, [d.content_hash for d in found]))
        cur.execute("SELECT content_hash, id FROM release_plan_doubles WHERE season_id = %s",
                    (season_id,))
        ids = dict(cur.fetchall())
        cur.execute("""DELETE FROM release_plan_double_styles ds USING release_plan_doubles d
                       WHERE d.id = ds.double_id AND d.season_id = %s""", (season_id,))
        cur.executemany("""INSERT INTO release_plan_double_styles (double_id, style_id, colours)
                           VALUES (%s, %s, %s)""",
                        [(ids[d.content_hash], sid, colours)
                         for d in found if d.content_hash in ids
                         for sid, colours in d.styles.items()])
        cur.execute("""INSERT INTO release_plan_dropbox
                           (season_id, listed_at, pending, unknown, last_error, last_error_at)
                       VALUES (%s, now(), %s, %s, %s, CASE WHEN %s::text IS NULL THEN NULL ELSE now() END)
                       ON CONFLICT (season_id) DO UPDATE
                       SET listed_at = now(), pending = EXCLUDED.pending, unknown = EXCLUDED.unknown,
                           last_error = EXCLUDED.last_error, last_error_at = EXCLUDED.last_error_at""",
                    (season_id, pending, Jsonb(list(unknown)), error, error))


def dropbox_error(season_id, message) -> None:
    """A Dropbox read that failed: say so; the doubles already copied stay."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""INSERT INTO release_plan_dropbox (season_id, last_error, last_error_at)
                       VALUES (%s, %s, now())
                       ON CONFLICT (season_id) DO UPDATE
                       SET last_error = EXCLUDED.last_error, last_error_at = now()""",
                    (season_id, message))


UNSCHEDULED = "unscheduled"     # the board's "No date yet": planned, not dated


def _touch(cur, season_id, *keys) -> None:
    """These releases changed now: their LAST UPDATE."""
    for key in dict.fromkeys(k for k in keys if k):
        cur.execute("""INSERT INTO release_plan_release_log (season_id, release_key, updated_at)
                       VALUES (%s, %s, now())
                       ON CONFLICT (season_id, release_key) DO UPDATE SET updated_at = now()""",
                    (season_id, key))


def mark_printed(season_id, key):
    """A release printed from the board now: its PRINT DATE. Returns it."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""INSERT INTO release_plan_release_log (season_id, release_key, printed_at)
                       VALUES (%s, %s, now())
                       ON CONFLICT (season_id, release_key) DO UPDATE SET printed_at = now()
                       RETURNING printed_at""", (season_id, key))
        return view.utc(cur.fetchone()[0])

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
    style ({style_id: {colour or None: path}}), the bucket's colour files
    per season ({season_id: {stem: name}}), and each style's double photos
    ({style_id: [{photo_url, colours, with}]}, `with` the other styles in
    the picture), and each repeat style's photos from an earlier shoot
    ({style_id: {colour: path}})."""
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
    cur.execute("""
        SELECT ds.style_id, d.path, d.shoot, ds.colours,
               coalesce((SELECT jsonb_agg(jsonb_build_object(
                                    'style_id', o.style_id, 'name', s2.style_name,
                                    'colours', o.colours) ORDER BY s2.style_name)
                         FROM release_plan_double_styles o JOIN styles s2 ON s2.id = o.style_id
                         WHERE o.double_id = d.id AND o.style_id <> ds.style_id),
                        '[]'::jsonb) AS others
        FROM release_plan_double_styles ds JOIN release_plan_doubles d ON d.id = ds.double_id
        WHERE ds.style_id = ANY(%s)
        ORDER BY ds.style_id, d.shot, d.id""", (list(style_ids),))
    doubles = {}
    for r in cur.fetchall():
        doubles.setdefault(r["style_id"], []).append(
            {"photo_url": r["path"], "shoot": r["shoot"], "colours": list(r["colours"] or []),
             "with": r["others"]})
    cur.execute("""SELECT style_id, colour, path FROM release_plan_repeat_photos
                   WHERE style_id = ANY(%s)""", (list(style_ids),))
    repeats = {}
    for r in cur.fetchall():
        repeats.setdefault(r["style_id"], {})[r["colour"]] = r["path"]
    return tagged, files, doubles, repeats


def _with_photos(style, files, tagged, doubles=None, repeats=None) -> dict:
    """A style's release photo, each colour's photo (view.colour_photos) and
    its double photos."""
    mine = tagged.get(style["style_id"], {})
    style["double_photos"] = (doubles or {}).get(style["style_id"], [])
    style["release_photo"] = mine.get(None) or next(iter(mine.values()), None)
    style["colors"] = view.colour_photos(style["photo_url"], style["colors"], files,
                                         style["name"], style["style_id"],
                                         {c: u for c, u in mine.items() if c},
                                         (repeats or {}).get(style["style_id"]))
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
        tagged, files, doubles, repeats = _photo_context(cur, seasons, {f["style_id"] for f in found})
        by_key = {(r["season_id"], r["key"]): r for r in rows}
        for f in found:
            release = by_key.get((f.pop("season_id"), f.pop("release_key")))
            if release is not None:
                release["styles"].append(
                    _with_photos(f, files.get(release["season_id"]), tagged, doubles, repeats))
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
        # LAST UPDATE and PRINT DATE, as the sheet's tabs had them. Before
        # anything was logged, the latest of what the release already holds.
        cur.execute("""
            SELECT k.key,
                   greatest(l.updated_at,
                            (SELECT max(a.placed_at) FROM release_plan_assignments a
                             WHERE a.season_id = %(s)s AND a.release_key = k.key),
                            (SELECT max(m.updated_at) FROM release_plan_colour_marks m
                             WHERE m.season_id = %(s)s AND m.release_key = k.key),
                            (SELECT max(n.updated_at) FROM release_plan_notes n
                             WHERE n.season_id = %(s)s AND n.release_key = k.key)) AS updated_at,
                   l.printed_at
            FROM (SELECT key FROM release_plans WHERE season_id = %(s)s
                  UNION SELECT %(u)s) k
            LEFT JOIN release_plan_release_log l ON l.season_id = %(s)s AND l.release_key = k.key""",
                    {"s": se["id"], "u": UNSCHEDULED})
        log = {r["key"]: r for r in cur.fetchall()}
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
        tagged, files, doubles, repeats = _photo_context(cur, [se["id"]], set(sy) | set(extra))
    library = []
    for r in list(sy.values()) + others:
        new = set(r.get("new_colorways") or [])
        own = r.get("colorway_photos") or {}
        style = {"style_id": r["id"], "name": r["name"], "collection": r.get("collection"),
                 "photo_url": r.get("image_path"), "is_repeat": bool(r.get("is_repeat")),
                 "last_season": r.get("last_season"), "on_sy": r["id"] in sy,
                 "colors": [{"name": c, "photo_url": own.get(c)} for c in r.get("colorways") or []]}
        _with_photos(style, files.get(se["id"]), tagged, doubles, repeats)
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
                      "collections": list(r["collections"] or []),
                      "updated_at": view.utc((log.get(r["key"]) or {}).get("updated_at")),
                      "printed_at": view.utc((log.get(r["key"]) or {}).get("printed_at"))}
                     for r in rels],
        "unscheduled": {"updated_at": view.utc((log.get(UNSCHEDULED) or {}).get("updated_at")),
                        "printed_at": view.utc((log.get(UNSCHEDULED) or {}).get("printed_at"))},
        # A placement whose release left the calendar is shown, not lost.
        "placed": [{**p, "gone": p["release_key"] not in keys} for p in placed],
        "library": library,
        # The legend of each colour box (legend.py).
        "marks": colour_marks(se["id"]),
        # The double photos picked over a style's colours on a release.
        "picks": double_picks(se["id"]),
        # The order its colour cells were dragged into, its note, and the
        # notes on its double photos.
        "orders": colour_orders(se["id"]),
        "notes": style_notes(se["id"]),
        "head_notes": head_notes(se["id"]),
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


def place(season_id, key, collection, style_id, from_key=None, order=None) -> None:
    """Put a style on a release, under a collection; moved, if it came from
    another release. It goes to the end of the collection — or, given
    `order` (style ids, the collection as it should read), where that puts
    it, and the rest of the collection with it; a style of the collection
    left out of `order` goes after those in it."""
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, key, from_key)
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
        if order:
            cur.execute("""UPDATE release_plan_assignments a SET sort_order = o.n - 1
                           FROM unnest(%s::bigint[]) WITH ORDINALITY AS o(style_id, n)
                           WHERE a.season_id = %s AND a.release_key = %s AND a.collection = %s
                             AND a.style_id = o.style_id""",
                        (list(order), season_id, key, collection))
            cur.execute("""UPDATE release_plan_assignments SET sort_order = sort_order + %s
                           WHERE season_id = %s AND release_key = %s AND collection = %s
                             AND NOT (style_id = ANY(%s::bigint[]))""",
                        (len(order), season_id, key, collection, list(order)))


def unplace(season_id, key, style_id) -> None:
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, key)
        cur.execute("""DELETE FROM release_plan_assignments
                       WHERE season_id = %s AND release_key = %s AND style_id = %s""",
                    (season_id, key, style_id))


# ------------------------------------------------------------ the legend
def colour_marks(season_id) -> list[dict]:
    """[{release_key, style_id, colour, legend, source}]: the boxes' legend
    as set in PDM (release_plan/legend.py): on the board ('manual'), or the
    S27 sheet's own, copied once on 4 Dec 2026 ('sheet')."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT release_key, style_id, colour, legend, source
                       FROM release_plan_colour_marks WHERE season_id = %s
                       ORDER BY release_key, style_id, colour""", (season_id,))
        return cur.fetchall()


def set_colour_mark(season_id, key, style_id, colour, legend) -> None:
    """A box's legend set on the board; None takes the mark off (SY-AV's word
    again)."""
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, key)
        if legend is None:
            cur.execute("""DELETE FROM release_plan_colour_marks
                           WHERE season_id = %s AND release_key = %s AND style_id = %s
                             AND colour = %s""", (season_id, key, style_id, colour))
            return
        cur.execute("""INSERT INTO release_plan_colour_marks
                           (season_id, release_key, style_id, colour, legend, source)
                       VALUES (%s, %s, %s, %s, %s, 'manual')
                       ON CONFLICT (season_id, release_key, style_id, colour)
                       DO UPDATE SET legend = EXCLUDED.legend, source = 'manual',
                                     updated_at = now()""",
                    (season_id, key, style_id, colour, legend))


def double_picks(season_id) -> list[dict]:
    """[{release_key, style_id, slot, photo_url}]: the double photo picked
    for each slot over a style's colours on a release."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT release_key, style_id, slot, photo_url FROM release_plan_double_picks
                       WHERE season_id = %s ORDER BY release_key, style_id, slot""", (season_id,))
        return cur.fetchall()


def set_double_pick(season_id, key, style_id, slot, photo_url) -> None:
    """Pick a double photo for one slot over a style; None lets it fill itself again."""
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, key)
        if photo_url is None:
            cur.execute("""DELETE FROM release_plan_double_picks
                           WHERE season_id = %s AND release_key = %s AND style_id = %s AND slot = %s""",
                        (season_id, key, style_id, slot))
            return
        cur.execute("""INSERT INTO release_plan_double_picks
                           (season_id, release_key, style_id, slot, photo_url)
                       VALUES (%s, %s, %s, %s, %s)
                       ON CONFLICT (season_id, release_key, style_id, slot)
                       DO UPDATE SET photo_url = EXCLUDED.photo_url, picked_at = now()""",
                    (season_id, key, style_id, slot, photo_url))


def style_notes(season_id) -> list[dict]:
    """[{release_key, style_id, note}]: the team's note on each style on a
    release (set_note), for the board."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT release_key, style_id, note FROM release_plan_notes
                       WHERE season_id = %s ORDER BY release_key, style_id""", (season_id,))
        return cur.fetchall()


def head_notes(season_id) -> list[dict]:
    """[{release_key, style_id, slot, note}]: the note on each double photo
    slot over a style on a release."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT release_key, style_id, slot, note FROM release_plan_head_notes
                       WHERE season_id = %s ORDER BY release_key, style_id, slot""", (season_id,))
        return cur.fetchall()


def set_head_note(season_id, key, style_id, slot, note) -> None:
    """The note on a double photo slot over a style; empty removes it."""
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, key)
        if not note:
            cur.execute("""DELETE FROM release_plan_head_notes
                           WHERE season_id = %s AND release_key = %s AND style_id = %s AND slot = %s""",
                        (season_id, key, style_id, slot))
            return
        cur.execute("""INSERT INTO release_plan_head_notes (season_id, release_key, style_id, slot, note)
                       VALUES (%s, %s, %s, %s, %s)
                       ON CONFLICT (season_id, release_key, style_id, slot)
                       DO UPDATE SET note = EXCLUDED.note, updated_at = now()""",
                    (season_id, key, style_id, slot, note))


def colour_orders(season_id) -> list[dict]:
    """[{release_key, style_id, colours}]: the order a style's colour cells
    were dragged into on a release."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT release_key, style_id, colours FROM release_plan_colour_orders
                       WHERE season_id = %s ORDER BY release_key, style_id""", (season_id,))
        return [{**r, "colours": list(r["colours"])} for r in cur.fetchall()]


def set_colour_order(season_id, key, style_id, colours) -> None:
    """A style's colour cells on a release, in this order; empty goes back
    to SY-AV's."""
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, key)
        if not colours:
            cur.execute("""DELETE FROM release_plan_colour_orders
                           WHERE season_id = %s AND release_key = %s AND style_id = %s""",
                        (season_id, key, style_id))
            return
        cur.execute("""INSERT INTO release_plan_colour_orders (season_id, release_key, style_id, colours)
                       VALUES (%s, %s, %s, %s)
                       ON CONFLICT (season_id, release_key, style_id)
                       DO UPDATE SET colours = EXCLUDED.colours, updated_at = now()""",
                    (season_id, key, style_id, list(colours)))


def is_double_of(season_id, style_id, photo_url) -> bool:
    """Is this one of the style's double photos?"""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("""SELECT 1 FROM release_plan_doubles d
                       JOIN release_plan_double_styles ds ON ds.double_id = d.id
                       WHERE d.season_id = %s AND ds.style_id = %s AND d.path = %s""",
                    (season_id, style_id, photo_url))
        return cur.fetchone() is not None


def placed_style_ids(season_id) -> set:
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT DISTINCT style_id FROM release_plan_assignments WHERE season_id = %s",
                    (season_id,))
        return {r[0] for r in cur.fetchall()}


def placements_count(season_id) -> int:
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM release_plan_assignments WHERE season_id = %s",
                    (season_id,))
        return cur.fetchone()[0]


def seed(season_id, placements) -> int:
    """The board's first contents, [(key, collection, style_id)], in one go."""
    with transaction() as conn, conn.cursor() as cur:
        _touch(cur, season_id, *(k for k, _, _ in placements))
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
    box = dropbox_state(se["id"]) if dropbox.configured() else None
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
        # The double photos: Dropbox's shoot folder, read every sync.
        "doubles": None if not dropbox.configured() else {
            "folders": [f["folder"].rsplit("/", 1)[-1] for f in box["folders"]] if box else [],
            "listed_at": view.utc(box["listed_at"]) if box else None,
            "photos": box["photos"] if box else 0,
            "repeat_photos": box["repeat_photos"] if box else 0,
            "pending": box["pending"] if box else 0,
            "last_error": box["last_error"] if box else None,
        },
        "problems": (src["problems"] if src else [])
                    + [{"kind": "double_folder_unknown", "folder": f}
                       for f in (box["unknown"] if box else [])],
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
