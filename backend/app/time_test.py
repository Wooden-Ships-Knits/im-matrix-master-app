"""What the time test sends: the minutes a garment actually took.

The time test (another app, on tablets at the line) times the panels and the
steps of a garment. This writes its figures beside the targets, in Actual,
and can write nothing else: no target, no price, no name. The steps go where
the style editor's Actual column keeps them (style_operation_actuals), the
panels to a table of their own (migration 0061).

A figure is written by its name, so a key left out means nothing at all, and
null takes one away. The same figures sent twice change nothing the second
time, not even when the style was last saved.
"""
from __future__ import annotations

from decimal import Decimal

from psycopg.rows import dict_row

from .db import transaction
from .prototap import PANEL_KEYS, PANELS, figure

PARTS = ("panels", "operations")


def _minutes(given, what: str) -> dict:
    if given is None:
        return {}
    if not isinstance(given, dict):
        raise ValueError(f"{what} is an object of minutes by name")
    out = {}
    for name, v in given.items():
        n = figure(v, f"{what}.{name}")
        out[name] = None if n is None else round(Decimal(str(n)), 2)
    return out


def panels_of(cur, style_id: int) -> list[dict]:
    """The panels of a style that were timed, in the order of the form."""
    cur.execute("SELECT panel, minutes FROM style_knit_actuals WHERE style_id = %s",
                (style_id,))
    timed = {r["panel"]: r["minutes"] for r in cur.fetchall()}
    return [{"key": k, "name": n, "minutes": timed[k]} for k, n in PANELS if k in timed]


def _put(cur, table: str, column: str, style_id: int, given: dict) -> int:
    """Write what differs. table and column are this file's, never a caller's."""
    cur.execute(f"SELECT {column} AS k, minutes FROM {table} WHERE style_id = %s", (style_id,))
    was = {r["k"]: r["minutes"] for r in cur.fetchall()}
    changed = 0
    for k, minutes in given.items():
        if was.get(k) == minutes:
            continue
        if minutes is None:
            cur.execute(f"DELETE FROM {table} WHERE style_id = %s AND {column} = %s", (style_id, k))
        else:
            cur.execute(f"INSERT INTO {table} (style_id, {column}, minutes) VALUES (%s, %s, %s)"
                        f" ON CONFLICT (style_id, {column}) DO UPDATE SET minutes = EXCLUDED.minutes",
                        (style_id, k, minutes))
        changed += 1
    return changed


def save(style_id: int, payload) -> dict:
    """Write the figures named in `payload`. Answers how many changed, and
    the operations it names that this app does not have."""
    if not isinstance(payload, dict) or any(k not in PARTS for k in payload):
        raise ValueError("Send panels and operations, and nothing else")
    panels = _minutes(payload.get("panels"), "panels")
    steps = _minutes(payload.get("operations"), "operations")
    if odd := [k for k in panels if k not in PANEL_KEYS]:
        raise ValueError(f"No panel is called {odd[0]!r}")
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT 1 FROM styles WHERE id = %s FOR UPDATE", (style_id,))
        if not cur.fetchone():
            raise LookupError("Style not found")
        cur.execute("SELECT id, code FROM operations")
        ids = {r["code"]: r["id"] for r in cur.fetchall()}
        n = _put(cur, "style_knit_actuals", "panel", style_id, panels)
        n += _put(cur, "style_operation_actuals", "operation_id", style_id,
                  {ids[c]: m for c, m in steps.items() if c in ids})
        if n:
            cur.execute("UPDATE styles SET updated_at = now() WHERE id = %s", (style_id,))
    return {"id": style_id, "changed": n, "unknown": [c for c in steps if c not in ids]}
