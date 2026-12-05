"""Spec & pola sheets (migration 0040).

A sheet is one JSON document, edited in the browser and saved whole; the
migration says why. This module stores and lists the documents.

It also reads the SPEC sticker off the style a sheet belongs to: CAT,
SEASON, CONTENT, GAUGE, STYLE, #, channel and name. That way the sticker is
never typed twice and never drifts from the style.
"""
import json

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .db import pool, transaction

# Far above any real sheet: the paper example, with all its notes, is about
# 20KB. This is a wall against a runaway client, not a budget.
MAX_DOC_BYTES = 2_000_000

# whs_channel as the app stores it -> the channel cell of the SPEC sticker,
# spelled the way header-spec-pola prints it from the IM.
STICKER_CHANNEL = {"BOTH": "000+SY", "SY ONLY": "SY ONLY", "000 ONLY": "000"}

_STYLE = """
    SELECT s.id, s.style_name AS name, se.code AS season, se.season_number,
           se.cat_code, se.style_letter, col.name AS collection,
           cc.code AS content, s.gauge, s.gauge_detail, s.whs_channel,
           -- Padded to three, the way the team reads it off the sheet and
           -- the way related_styles() shows it.
           lpad(s.style_number::text, 3, '0') AS number,
           concat(se.cat_code, se.season_number, cc.code, s.gauge,
                  se.style_letter, s.style_number) AS style_code
      FROM styles s
      LEFT JOIN seasons se       ON se.id = s.season_id
      LEFT JOIN collections col  ON col.id = s.collection_id
      LEFT JOIN content_codes cc ON cc.id = s.content_code_id
"""

# What a list shows of a sheet, read out of the document. Revisions are kept
# newest first, so the first one is the last one made.
_SUMMARY = """
    ss.id AS sheet_id, ss.title, ss.version, ss.updated_at,
    (SELECT count(*) FROM jsonb_array_elements(ss.doc -> 'items') e
      WHERE e ->> 'kind' = 'pom') AS measures,
    (SELECT count(*) FROM jsonb_array_elements(ss.doc -> 'items') e
      WHERE e ->> 'kind' = 'piece') AS pieces,
    ss.doc -> 'revisions' -> 0 ->> 'date' AS last_revision
"""


class Conflict(Exception):
    """The sheet was saved by someone else after this copy was opened."""


def _sticker(st: dict) -> dict:
    return {
        "cat": st["cat_code"] or "",
        "season": "" if st["season_number"] is None else str(st["season_number"]),
        "content": st["content"] or "",
        "gauge": st["gauge"] or "",
        "style": st["style_letter"] or "",
        "no": st["number"] or "",
        "channel": STICKER_CHANNEL.get(st["whs_channel"] or "", ""),
        "name": st["name"] or "",
    }


def _style(cur, style_id: int) -> dict | None:
    cur.execute(_STYLE + " WHERE s.id = %s", (style_id,))
    st = cur.fetchone()
    if st is None:
        return None
    return {
        "id": st["id"], "name": st["name"], "season": st["season"],
        "collection": st["collection"], "style_code": st["style_code"],
        "gauge_detail": st["gauge_detail"], "sticker": _sticker(st),
    }


def _check(doc) -> None:
    if not isinstance(doc, dict) or not isinstance(doc.get("items"), list):
        raise ValueError("doc must be a sheet: an object with an items list")
    if doc.get("v") != 1:
        raise ValueError("doc is not a version 1 sheet")
    if len(json.dumps(doc, separators=(",", ":"))) > MAX_DOC_BYTES:
        raise ValueError("The sheet is too big to save (over 2 MB)")


def _title(cur, style_id: int | None, doc: dict) -> str:
    """A style's sheet is called after the style. A loose sheet is called
    whatever its own sticker says."""
    if style_id is not None:
        cur.execute("SELECT style_name FROM styles WHERE id = %s", (style_id,))
        row = cur.fetchone()
        if row is None:
            raise LookupError("Style not found")
        return row["style_name"] or ""
    header = doc.get("header") if isinstance(doc.get("header"), dict) else {}
    return str(header.get("name") or "").strip()[:200] or "Untitled"


def season_list(season: str | None) -> dict:
    """The season's styles, each with its sheet if it has one, and the loose
    sheets, started from scratch and belonging to no style."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        styles = []
        if season:
            cur.execute(f"""
                SELECT s.id AS style_id, s.style_name AS name,
                       col.name AS collection,
                       concat(se.cat_code, se.season_number, cc.code, s.gauge,
                              se.style_letter, s.style_number) AS style_code,
                       {_SUMMARY}
                  FROM styles s
                  JOIN seasons se            ON se.id = s.season_id
                  LEFT JOIN collections col  ON col.id = s.collection_id
                  LEFT JOIN content_codes cc ON cc.id = s.content_code_id
                  LEFT JOIN spec_sheets ss   ON ss.style_id = s.id
                 WHERE se.code = %s AND s.status <> 'draft'
                 ORDER BY col.name NULLS LAST, s.style_name
            """, (season,))
            styles = cur.fetchall()
        cur.execute(f"""
            SELECT {_SUMMARY} FROM spec_sheets ss
             WHERE ss.style_id IS NULL ORDER BY ss.updated_at DESC
        """)
        loose = cur.fetchall()
    return {"styles": styles, "loose": loose}


def for_style(style_id: int) -> dict | None:
    """A style's sheet (None until it is first saved), its sticker, and the
    sheets of the same garment in other seasons, which a new season's spec
    usually starts from."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        style = _style(cur, style_id)
        if style is None:
            return None
        cur.execute("""
            SELECT id, style_id, title, doc, version, updated_at
              FROM spec_sheets WHERE style_id = %s
        """, (style_id,))
        sheet = cur.fetchone()
        cur.execute(f"""
            SELECT s.id AS style_id, s.style_name AS name, se.code AS season,
                   {_SUMMARY}
              FROM styles me
              JOIN styles s        ON s.product_id = me.product_id AND s.id <> me.id
              JOIN spec_sheets ss  ON ss.style_id = s.id
              LEFT JOIN seasons se ON se.id = s.season_id
             WHERE me.id = %s AND me.product_id IS NOT NULL
             ORDER BY se.season_number DESC NULLS LAST
        """, (style_id,))
        related = cur.fetchall()
    return {"style": style, "sheet": sheet, "related": related}


def get(sheet_id: int) -> dict | None:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT id, style_id, title, doc, version, updated_at
              FROM spec_sheets WHERE id = %s
        """, (sheet_id,))
        sheet = cur.fetchone()
        if sheet is None:
            return None
        style = _style(cur, sheet["style_id"]) if sheet["style_id"] else None
    return {"style": style, "sheet": sheet, "related": []}


def create(style_id: int | None, doc: dict) -> dict:
    """A new sheet. A style has one sheet at most: a second is refused, and
    the caller opens the one that is there."""
    _check(doc)
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        title = _title(cur, style_id, doc)
        cur.execute("""
            INSERT INTO spec_sheets (style_id, title, doc) VALUES (%s, %s, %s)
            ON CONFLICT (style_id) WHERE style_id IS NOT NULL DO NOTHING
            RETURNING id, style_id, title, version, updated_at
        """, (style_id, title, Jsonb(doc)))
        row = cur.fetchone()
    if row is None:
        raise Conflict("This style already has a sheet. Reload to open it.")
    return row


def save(sheet_id: int, doc: dict, version: int | None, force: bool = False) -> dict:
    """Replace a sheet's document. `version` is the one the editor opened;
    if somebody saved since, nothing is written unless `force` says to."""
    _check(doc)
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT style_id, version FROM spec_sheets WHERE id = %s FOR UPDATE",
                    (sheet_id,))
        now = cur.fetchone()
        if now is None:
            raise LookupError("Sheet not found")
        if not force and now["version"] != version:
            raise Conflict("Someone else saved this sheet after you opened it.")
        title = _title(cur, now["style_id"], doc)
        cur.execute("""
            UPDATE spec_sheets
               SET doc = %s, title = %s, version = version + 1, updated_at = now()
             WHERE id = %s
            RETURNING id, style_id, title, version, updated_at
        """, (Jsonb(doc), title, sheet_id))
        return cur.fetchone()


def delete(sheet_id: int) -> bool:
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM spec_sheets WHERE id = %s RETURNING id", (sheet_id,))
        return cur.fetchone() is not None
