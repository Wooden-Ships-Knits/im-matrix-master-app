"""What the time test sends: what a garment actually took and weighed.

The time test (another app, on tablets at the line) times the panels and the
steps of a garment and weighs it finished. This writes its figures beside the
targets, in Actual, and can write nothing else: no target, no price, no name,
and not the weight a style is costed on. The steps go where the style editor's
Actual column keeps them (style_operation_actuals), the panels and the weight
to tables of their own (migrations 0061 and 0069).

That is of its time test. What the tablets recorded of the very first sample,
one garment and no target, comes under `recording`, the same three parts
again. It is no Actual: it is kept apart (0070), and ProtoTap shows it.

A figure is written by its name, so a key left out means nothing at all, and
null takes one away. The same figures sent twice change nothing the second
time, not even when the style was last saved.
"""
from __future__ import annotations

from decimal import Decimal

from psycopg.rows import dict_row

from .db import transaction
from .prototap import PANEL_KEYS, PANELS, figure

# what may be sent -> the decimals its figures are kept with
PARTS = {"panels": 2, "operations": 2, "weights": 5}
RECORDING = "recording"


def _object(payload: dict, what: str) -> dict:
    given = payload.get(what)
    if given is None:
        return {}
    if not isinstance(given, dict):
        raise ValueError(f"{what} is an object of figures by name")
    return given


def _figures(payload: dict, what: str) -> dict:
    given = _object(payload, what)
    out = {}
    for name, v in given.items():
        n = figure(v, f"{what}.{name}")
        out[name] = None if n is None else round(Decimal(str(n)), PARTS[what])
    return out


def panels_of(cur, style_id: int) -> list[dict]:
    """The panels of a style that were timed, in the order of the form."""
    cur.execute("SELECT panel, minutes FROM style_knit_actuals WHERE style_id = %s",
                (style_id,))
    timed = {r["panel"]: r["minutes"] for r in cur.fetchall()}
    return [{"key": k, "name": n, "minutes": timed[k]} for k, n in PANELS if k in timed]


def weights_of(cur, style_id: int) -> list[dict]:
    """What the time test weighed of a style, by size."""
    cur.execute("SELECT z.code AS size, a.weight_kg FROM style_weight_actuals a"
                " JOIN sizes z ON z.id = a.size_id WHERE a.style_id = %s"
                " ORDER BY z.sort_order", (style_id,))
    return [dict(r) for r in cur.fetchall()]


def recording_of(cur, style_id: int) -> dict:
    """What was recorded of a style's first sample: {part: {name: figure}}."""
    out = {part: {} for part in PARTS}
    cur.execute("SELECT part, name, figure FROM style_recordings WHERE style_id = %s", (style_id,))
    for r in cur.fetchall():
        out[r["part"]][r["name"]] = r["figure"]
    return out


def _record(cur, style_id: int, part: str, given: dict) -> int:
    """Write what differs of one part of the recording."""
    was, changed = recording_of(cur, style_id)[part], 0
    for name, v in given.items():
        if was.get(name) == v:
            continue
        if v is None:
            cur.execute("DELETE FROM style_recordings WHERE style_id = %s AND part = %s AND name = %s",
                        (style_id, part, name))
        else:
            cur.execute("INSERT INTO style_recordings (style_id, part, name, figure) VALUES (%s, %s, %s, %s)"
                        " ON CONFLICT (style_id, part, name) DO UPDATE SET figure = EXCLUDED.figure",
                        (style_id, part, name, v))
        changed += 1
    return changed


def _put(cur, table: str, column: str, style_id: int, given: dict, kept: str = "minutes") -> int:
    """Write what differs. table, column and kept are this file's, never a caller's."""
    cur.execute(f"SELECT {column} AS k, {kept} AS v FROM {table} WHERE style_id = %s", (style_id,))
    was = {r["k"]: r["v"] for r in cur.fetchall()}
    changed = 0
    for k, v in given.items():
        if was.get(k) == v:
            continue
        if v is None:
            cur.execute(f"DELETE FROM {table} WHERE style_id = %s AND {column} = %s", (style_id, k))
        else:
            cur.execute(f"INSERT INTO {table} (style_id, {column}, {kept}) VALUES (%s, %s, %s)"
                        f" ON CONFLICT (style_id, {column}) DO UPDATE SET {kept} = EXCLUDED.{kept}",
                        (style_id, k, v))
        changed += 1
    return changed


def save(style_id: int, payload) -> dict:
    """Write the figures named in `payload`. Answers how many changed, and
    the operations it names that this app does not have."""
    if not isinstance(payload, dict) or any(k not in (*PARTS, RECORDING) for k in payload):
        raise ValueError("Send panels, operations, weights and recording, and nothing else")
    first = _object(payload, RECORDING)
    if any(k not in PARTS for k in first):
        raise ValueError("A recording is panels, operations and weights, and nothing else")
    panels, steps, weights = (_figures(payload, k) for k in PARTS)
    recorded = {k: _figures(first, k) for k in PARTS}
    if odd := [k for k in (*panels, *recorded["panels"]) if k not in PANEL_KEYS]:
        raise ValueError(f"No panel is called {odd[0]!r}")
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT 1 FROM styles WHERE id = %s FOR UPDATE", (style_id,))
        if not cur.fetchone():
            raise LookupError("Style not found")
        cur.execute("SELECT id, code FROM operations")
        ids = {r["code"]: r["id"] for r in cur.fetchall()}
        cur.execute("SELECT id, code FROM sizes")
        sizes = {r["code"]: r["id"] for r in cur.fetchall()}
        if odd := [k for k in (*weights, *recorded["weights"]) if k not in sizes]:
            raise ValueError(f"No size is called {odd[0]!r}")
        n = _put(cur, "style_knit_actuals", "panel", style_id, panels)
        n += _put(cur, "style_operation_actuals", "operation_id", style_id,
                  {ids[c]: m for c, m in steps.items() if c in ids})
        n += _put(cur, "style_weight_actuals", "size_id", style_id,
                  {sizes[z]: kg for z, kg in weights.items()}, "weight_kg")
        odd = [c for c in dict.fromkeys((*steps, *recorded["operations"])) if c not in ids]
        recorded["operations"] = {c: m for c, m in recorded["operations"].items() if c in ids}
        n += sum(_record(cur, style_id, part, given) for part, given in recorded.items())
        if n:
            cur.execute("UPDATE styles SET updated_at = now() WHERE id = %s", (style_id,))
    return {"id": style_id, "changed": n, "unknown": odd}
