"""Typing into the IM Sheet: one cell at a time, by the superadmin account.

Asked for on 14 Dec 2026, with the sheet's Packing & box columns on screen:
"in IM SHEET, i expect they can input data from here but only by the Super
admin role that is able to do that."

ONE CELL, NOT A SAVE. The style page saves a style whole — every child table
cleared and written again from the form (repo.write_style) — because a form
holds the whole style. A sheet holds one cell of 400,000, so this stores that
one value in the one row it lives in and touches nothing else: no colourway
is rebuilt, no pen or photograph has to be carried across.

WHAT CAN BE TYPED is what is STORED. The sheet's columns are of two kinds —
a value somebody entered, and a figure the costing views work out from those
(a landed cost, a margin, a gross weight). Only the first kind is in the
tables below. A worked-out figure has no cell in the database to type into;
it changes when what it is worked out from does, which is why the answer to
every edit is the whole style read again (im_sheet.one).

WHERE A CELL LIVES decides how far an edit reaches, and the page says so on
the cell before anybody types:

  the style    styles — printed on every row of the garment, so every row
               of it changes
  a size       style_sizes — every colour of that size
  a colour     style_colorways / colorway_yarns — every size of that colour

The keys are the sheet's own column keys (frontend/src/imsheet.js), and
frontend/test/sheet.test.mjs holds the two lists against each other: a
column the page offers to edit and this module refuses would be a box that
throws its typing away.
"""
from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

from psycopg import errors
from psycopg.rows import dict_row

from . import im_sheet, repo
from .db import transaction

TEXT, NUM, INT = "text", "num", "int"

# sheet column -> (column of `styles`, what kind of value it holds)
STYLE_CELLS = {
    # -- the code --
    "gauge": ("gauge", TEXT),
    "number": ("style_number", INT),
    "whs_code": ("whs_code", TEXT),
    "cc": ("cc_marker", TEXT),
    # -- how it is knitted --
    # Not the construction or the tension: the same on every style and not
    # typed (repo.FIXED, 14 Dec 2026). Nor the logo label or details: their
    # columns left the sheet on 16 Dec 2026 (c95773d), so no cell of theirs
    # can be opened to type into.
    "care": ("composition_care", TEXT),
    "ends": ("total_ends", TEXT),
    "gauge_full": ("gauge_detail", TEXT),
    # -- how long it takes --
    "min_prod": ("knit_minutes_prod", NUM),
    "min_dev": ("knit_minutes_dev", NUM),
    "min_breakdown": ("knit_minutes_breakdown", TEXT),
    "home_price": ("finishing_home_price_idr", NUM),
    "home_min": ("finishing_home_minutes", NUM),
    "embro_price": ("embroidery_price_idr", NUM),
    "embro_min": ("embroidery_minutes", NUM),
    # -- how it is packed --
    # Not the hang tag: it follows the season (repo.HANG_TAGS, 14 Dec 2026
    # — "make this automatic and uneditable"). Nor how it is bagged and
    # packed, nor the box: only the pieces in it are typed (repo.FIXED and
    # repo.BOX, the same day). Nor how it ships, nor the special
    # instructions, since 25 Dec 2026 (repo.FIXED).
    "based_body": ("based_body", TEXT),
    # -- what it costs, and to land --
    "admin_pct": ("admin_pct", NUM),
    # Not the duty category or the tariff category: they follow the content
    # code, or the yarn (repo.duty_for, 25 Dec 2026).
    "declared": ("declared_value_usd", NUM),
    # -- what it sells for --
    "whls": ("whls_line_price_usd", NUM),
    "retail": ("whls_retail_price_usd", NUM),
    "sy_retail": ("sy_retail_price_usd", NUM),
    "sale": ("final_sale_price_usd", NUM),
    "sample": ("final_sample_price_usd", NUM),
    "repeat_note": ("similar_repeat_price_note", TEXT),
}

# The style's cells that are not a plain column: a link to another table, or
# a value with a rule attached. Each has a function of its own below.
STYLE_SPECIAL = ("content", "sells", "material")

# sheet column -> (column of `style_sizes`, kind)
SIZE_CELLS = {
    "pre_wt": ("pre_component_wt_kg", NUM),
    "dist_wt": ("distribution_wt_kg", NUM),
    "fin_wt": ("finished_wt_kg", NUM),
    "pcs": ("pcs_per_box", INT),
}

# sheet column -> (column of `style_colorways`, kind)
COLOUR_CELLS = {
    "sequence": ("color_sequence", TEXT),
    "restrict": ("sell_restriction", TEXT),
}
COLOUR_SPECIAL = ("cw_whs", "reps")

# A yarn slot's three cells — c3_pct, c3_ends, c3_color — and an operation's
# minutes, op_LINK. The sheet makes these columns from the season's data, so
# they are patterns rather than a list.
YARN_CELL = re.compile(r"^c(\d{1,2})_(pct|ends|color)$")
OP_CELL = re.compile(r"^op_([A-Z0-9_]+)$")


# ---------------------------------------------------------------- the value
def _text(value):
    """What was typed, trimmed; None for an emptied cell.

    An emptied cell is "not known" and is stored as NULL, never as "" — the
    rule update_matrix_fields keeps, so the sheet, the Matrix and the
    importer agree on what absent looks like.
    """
    if value is None:
        return None
    return str(value).strip() or None


def _figure(value, label: str, whole: bool = False):
    """A number as it was typed, or None for an emptied cell.

    Read strictly. The sheet shows "$63.00", "Rp 12.500" and "97.93%", so a
    currency sign or a percent sign around the figure is let through — but a
    comma is refused rather than guessed at: "12,500" is twelve and a half
    to one reader and twelve thousand five hundred to another, and a guess
    that is wrong stores a cost a thousand times out with nothing to show
    for it.
    """
    text = _text(value)
    if text is None:
        return None
    text = re.sub(r"^(\$|rp\.?|idr)\s*", "", text, flags=re.I)
    text = re.sub(r"\s*%$", "", text).strip()
    if "," in text:
        raise ValueError(
            f"{label}: write the figure with a point and no thousands"
            " separators — 12500.5, not 12,500.5")
    try:
        number = Decimal(text)
    except (InvalidOperation, ValueError):
        raise ValueError(f"{label} takes a number — {str(value).strip()!r} is not one") from None
    if not number.is_finite():
        raise ValueError(f"{label} takes a number — {str(value).strip()!r} is not one")
    if number < 0:
        raise ValueError(f"{label} cannot be less than nothing")
    if whole:
        if number != number.to_integral_value():
            raise ValueError(f"{label} takes a whole number")
        if number > 32767:
            raise ValueError(f"{label}: {text} is too large to be right")
        return int(number)
    return number


def _typed(value, kind: str, label: str):
    if kind == TEXT:
        return _text(value)
    return _figure(value, label, whole=(kind == INT))


def _yes(value) -> bool | None:
    """A tick box's answer: True, or None for "nobody has said".

    None rather than False, because that is what every colour in the
    database holds today (reps_color is NULL on all of them) and the sheet
    prints an X for True and nothing for the rest.
    """
    if isinstance(value, bool):
        return True if value else None
    return True if (_text(value) or "").lower() in ("x", "1", "true", "yes", "y") else None


# ---------------------------------------------------------------- the style
def _set_style(cur, style: dict, key: str, value, label: str) -> None:
    style_id = style["id"]
    sets: dict = {}
    if key in STYLE_CELLS:
        column, kind = STYLE_CELLS[key]
        sets[column] = _typed(value, kind, label)
        if key == "min_dev":
            # A sum, once a panel is entered (migration 0058). Said here
            # rather than let the database put the sum back without a word.
            cur.execute("SELECT num_nonnulls(knit_left_sleeve_min, knit_right_sleeve_min,"
                        " knit_front_min, knit_back_min, knit_collar_min) AS n"
                        " FROM styles WHERE id = %s", (style_id,))
            if cur.fetchone()["n"]:
                raise ValueError(f"{label} is the sum of this style's panels."
                                 " Change them under Operations in the style editor")
    elif key == "content":
        # The content code is a row of content_codes, learned as it is
        # typed and kept in upper case — repo.write_style's rule, and its
        # reasons.
        code = _text(value)
        sets["content_code_id"] = (
            repo.get_or_create(cur, "content_codes", "code", code.upper())
            if code else None)
    elif key == "sells":
        # The channel and the two tick boxes are one fact written twice
        # (repo.CHANNEL_SELLS): setting one sets the other, or the sheet
        # and the style page would say different things about the garment.
        channel = (_text(value) or "").upper() or None
        if channel and channel not in repo.WHS_CHANNELS:
            raise ValueError(
                f"{channel!r} is not a sell channel"
                f" — expected one of {', '.join(repo.WHS_CHANNELS)}")
        sets["whs_channel"] = channel
        if channel:
            sets["sell_sy"], sets["sell_000"] = repo.CHANNEL_SELLS[channel]
    elif key == "material":
        # By name, at this season's own price (repo._material_id).
        sets["material_id"] = repo._material_id(cur, _text(value), style["season_id"])
    else:                                               # pragma: no cover
        raise ValueError(f"{label} is not typed on the style")
    # The duty category follows these two, here as on the style page.
    basis = repo.duty_basis(cur, style_id) if key in ("content", "material") else None
    assignments = ", ".join(f"{column} = %s" for column in sets)
    cur.execute(f"UPDATE styles SET {assignments} WHERE id = %s",
                [*sets.values(), style_id])
    if basis:
        repo.follow_duty(cur, style_id, basis)


# ----------------------------------------------------------------- the size
def _set_size(cur, style_id: int, size: str | None, key: str, value,
              label: str) -> None:
    code = _text(size)
    if not code:
        raise ValueError(f"{label} belongs to a size — which one?")
    cur.execute("""
        SELECT ss.id, ss.pre_component_wt_kg
          FROM style_sizes ss JOIN sizes z ON z.id = ss.size_id
         WHERE ss.style_id = %s AND z.code = %s
    """, (style_id, code))
    row = cur.fetchone()
    if not row:
        raise LookupError(f"This style does not come in {code}")
    column, kind = SIZE_CELLS[key]
    typed = _typed(value, kind, label)
    if key == "pre_wt" and typed != row["pre_component_wt_kg"]:
        # A new pre-component weight drops the distribution and pricing
        # weights the IM worked out from the old one. Kept, they would win
        # over it in v_style_costing and the new weight would cost nothing
        # — the style page's own rule (repo.write_style), and the reason a
        # weight typed here moves the costs along the row.
        cur.execute(
            "UPDATE style_sizes SET pre_component_wt_kg = %s,"
            " distribution_wt_kg = NULL, pricing_wt_kg = NULL WHERE id = %s",
            (typed, row["id"]))
        return
    cur.execute(f"UPDATE style_sizes SET {column} = %s WHERE id = %s",
                (typed, row["id"]))


# --------------------------------------------------------------- the colour
def _colourway(cur, style_id: int, colorway_id, label: str) -> int:
    try:
        wanted = int(colorway_id)
    except (TypeError, ValueError):
        raise ValueError(f"{label} belongs to a colour — which one?") from None
    cur.execute("SELECT id FROM style_colorways WHERE id = %s AND style_id = %s",
                (wanted, style_id))
    if not cur.fetchone():
        raise LookupError("That colour is not one of this style's")
    return wanted


def _set_colour(cur, cw_id: int, key: str, value, label: str) -> None:
    if key in COLOUR_CELLS:
        column, kind = COLOUR_CELLS[key]
        typed = _typed(value, kind, label)
    elif key == "cw_whs":
        column = "whs_channel"
        typed = (_text(value) or "").upper() or None
        if typed and typed not in repo.WHS_CHANNELS:
            raise ValueError(
                f"{typed!r} is not a sales channel"
                f" — expected one of {', '.join(repo.WHS_CHANNELS)}")
    else:                                               # reps
        column, typed = "reps_color", _yes(value)
    cur.execute(f"UPDATE style_colorways SET {column} = %s WHERE id = %s",
                (typed, cw_id))


def _set_yarn(cur, cw_id: int, slot: int, part: str, value, label: str) -> None:
    """One of a yarn slot's three cells.

    The NAME is the line: naming a yarn in an empty slot makes the line,
    and emptying the name takes the line away with its share and its ends —
    which is what the style page's BOM does with a line that has no yarn.
    So a share or an ends count needs the yarn named first; without it
    there is no line to put the figure on.
    """
    if not 1 <= slot <= repo.BOM_SLOTS:
        raise ValueError(f"A colour has {repo.BOM_SLOTS} yarn lines, and {slot} is not one of them")
    if part == "color":
        name = _text(value)
        if name is None:
            cur.execute("DELETE FROM colorway_yarns WHERE colorway_id = %s AND slot = %s",
                        (cw_id, slot))
            return
        yarn_id = repo.get_or_create(cur, "yarn_colors", "name", name)
        cur.execute("""
            INSERT INTO colorway_yarns (colorway_id, slot, yarn_color_id)
            VALUES (%s, %s, %s)
            ON CONFLICT (colorway_id, slot) DO UPDATE
               SET yarn_color_id = EXCLUDED.yarn_color_id
        """, (cw_id, slot, yarn_id))
        return
    column = "percent" if part == "pct" else "ends"
    typed = _figure(value, label)
    if part == "pct" and typed is not None and typed > 100:
        raise ValueError(f"{label} is a share of the garment — it cannot be more than 100")
    cur.execute(f"UPDATE colorway_yarns SET {column} = %s"
                " WHERE colorway_id = %s AND slot = %s RETURNING id",
                (typed, cw_id, slot))
    if not cur.fetchone():
        if typed is None:
            return                      # nothing there, and nothing wanted
        raise ValueError(f"Name the yarn in COLOR{slot} first — there is no line to put {label} on")


# ----------------------------------------------------------- the operations
def _set_operation(cur, style_id: int, code: str, value, label: str) -> None:
    """The minutes typed for one operation on this style.

    The style's own row (colorway_id NULL), which is the one the sheet
    prints. Emptied, the style goes back to the season's standard for that
    operation — and a row that carries a price instead of minutes (the IM
    loader's) keeps its price.
    """
    cur.execute("SELECT id FROM operations WHERE code = %s", (code,))
    op = cur.fetchone()
    if not op:
        raise LookupError(f"There is no operation {code}")
    minutes = _figure(value, label)
    if minutes is None:
        cur.execute("""
            DELETE FROM style_operations
             WHERE style_id = %s AND operation_id = %s
               AND colorway_id IS NULL AND price_idr IS NULL
        """, (style_id, op["id"]))
        cur.execute("""
            UPDATE style_operations SET minutes = NULL
             WHERE style_id = %s AND operation_id = %s AND colorway_id IS NULL
        """, (style_id, op["id"]))
        return
    cur.execute("""
        INSERT INTO style_operations (style_id, operation_id, minutes)
        VALUES (%s, %s, %s)
        ON CONFLICT (style_id, operation_id, colorway_id) DO UPDATE
           SET minutes = EXCLUDED.minutes
    """, (style_id, op["id"], minutes))


# ------------------------------------------------------------------ the way in
def editable(key: str) -> bool:
    """Whether the sheet's column `key` is one that can be typed into."""
    key = key or ""
    return (key in STYLE_CELLS or key in STYLE_SPECIAL or key in SIZE_CELLS
            or key in COLOUR_CELLS or key in COLOUR_SPECIAL
            or bool(YARN_CELL.match(key)) or bool(OP_CELL.match(key)))


def _apply(cur, style: dict, key: str, value, size, colorway_id,
           label: str) -> None:
    """Store one cell of `style` on the caller's cursor. The one place a
    typed cell and an imported one are both written, so the two keep the
    same rules."""
    style_id = style["id"]
    yarn, op = YARN_CELL.match(key), OP_CELL.match(key)
    if key in STYLE_CELLS or key in STYLE_SPECIAL:
        _set_style(cur, style, key, value, label)
    elif key in SIZE_CELLS:
        _set_size(cur, style_id, size, key, value, label)
    elif yarn:
        _set_yarn(cur, _colourway(cur, style_id, colorway_id, label),
                  int(yarn.group(1)), yarn.group(2), value, label)
    elif op:
        _set_operation(cur, style_id, op.group(1), value, label)
    else:
        _set_colour(cur, _colourway(cur, style_id, colorway_id, label),
                    key, value, label)


def _refuse(key: str, label: str) -> None:
    if not editable(key):
        raise ValueError(
            f"{label} is not typed into the sheet — it is set automatically,"
            " worked out by the costing, or belongs to the season")


def set_cell(style_id: int, key: str, value, size: str | None = None,
             colorway_id=None, label: str | None = None) -> dict:
    """Store one cell of the sheet and answer with the style, read again.

    `key` is the sheet's column; `size` and `colorway_id` say which row of
    the style the cell is on, and are read only for a column that belongs
    to a size or to a colour. `label` is the column's heading, so a refusal
    can name the cell the way the person typing sees it.

    ValueError for a value the cell cannot hold, LookupError for a style, a
    size, a colour or an operation that is not there.
    """
    key = (key or "").strip()
    label = _text(label) or key
    _refuse(key, label)
    try:
        with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
            # FOR UPDATE: two cells of one style saved at the same moment
            # are stored one after the other, and each answer is read after
            # its own write.
            cur.execute("SELECT id, season_id FROM styles WHERE id = %s FOR UPDATE",
                        (style_id,))
            style = cur.fetchone()
            if not style:
                raise LookupError("No such style")
            _apply(cur, style, key, value, size, colorway_id, label)
            # The style was changed, whichever of its tables the cell is in.
            cur.execute("UPDATE styles SET updated_at = now(),"
                        " version = version + 1 WHERE id = %s", (style_id,))
            return im_sheet.one(cur, style_id)
    except errors.DataError as exc:
        # A figure the column has no room for: 1,000,000 kg in a cell that
        # holds five figures before the point. A message, not a 500.
        raise ValueError(f"{label}: that figure is too large to be right") from exc


# A yarn line is made by naming its yarn, so in one import the name goes in
# before the share and the ends that sit on it.
def _order(cell: dict) -> int:
    m = YARN_CELL.match(cell.get("key") or "")
    return 0 if (m and m.group(2) == "color") else 1


MAX_CELLS = 20000


def set_cells(cells: list, season: str) -> dict:
    """Store many cells at once — the IM Sheet's Import, 22 Dec 2026: "when
    the team import, we will show the summary a list of things that will be
    updated."

    The page has already shown that list and the person has said yes; this
    stores exactly it. ALL OR NOTHING: one transaction, so a file with one
    bad figure in it changes nothing, and the refusal names the style and
    the column so it can be put right in the file. Every cell goes through
    the same _apply a typed cell does. A locked style is refused by its
    trigger (migration 0055) the same way.

    Each style must be in `season`: the page imports into the season it is
    showing, and an id from another season's file is a mistake, not a
    reason to change that season.
    """
    if not isinstance(cells, list) or not cells:
        raise ValueError("Nothing to update")
    if len(cells) > MAX_CELLS:
        raise ValueError(f"{len(cells):,} cells is more than one import takes"
                         f" ({MAX_CELLS:,}) — split the file")
    styles: dict = {}
    try:
        with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
            for cell in sorted(cells, key=_order):
                if not isinstance(cell, dict):
                    raise ValueError("Each change has to say which cell")
                key = (cell.get("key") or "").strip()
                label = _text(cell.get("label")) or key
                _refuse(key, label)
                try:
                    style_id = int(cell.get("style_id"))
                except (TypeError, ValueError):
                    raise ValueError(f"{label}: which style?") from None
                style = styles.get(style_id)
                if style is None:
                    cur.execute("""
                        SELECT s.id, s.season_id, s.style_name
                          FROM styles s JOIN seasons se ON se.id = s.season_id
                         WHERE s.id = %s AND se.code = %s FOR UPDATE OF s
                    """, (style_id, season))
                    style = cur.fetchone()
                    if not style:
                        raise LookupError(
                            f"Style {style_id} is not one of {season}'s")
                    styles[style_id] = style
                try:
                    _apply(cur, style, key, cell.get("value"), cell.get("size"),
                           cell.get("colorway_id"), label)
                except (ValueError, LookupError) as exc:
                    raise type(exc)(f"{style['style_name']}: {exc}") from None
            cur.execute("UPDATE styles SET updated_at = now(),"
                        " version = version + 1 WHERE id = ANY(%s)",
                        (list(styles),))
    except errors.DataError as exc:
        raise ValueError("One of the figures is too large to be right") from exc
    return {"cells": len(cells), "styles": len(styles)}


def set_header_color(code: str, key: str, color: str) -> dict:
    """Give one heading of a season's sheet a colour, and answer with all of
    that season's. Green takes the row away rather than storing it.

    Here and not in im_sheet.py, which only reads. The colours and the
    query that reads them back are that module's (HEADER_COLORS,
    HEADER_COLORS_OF), so the sheet and this answer cannot disagree.

    ValueError for a colour not in the list or a key that cannot be one;
    LookupError for a season that does not exist.
    """
    color = (color or "").strip().lower()
    if color not in im_sheet.HEADER_COLORS:
        raise ValueError(f"{color or 'No colour'} is not one of the heading colours")
    key = (key or "").strip()
    if not key or len(key) > 80 or any(ord(ch) < 32 for ch in key):
        raise ValueError("Which column?")
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id FROM seasons WHERE code = %s", (code,))
        row = cur.fetchone()
        if not row:
            raise LookupError(f"There is no season {code}")
        if color == "green":
            cur.execute("DELETE FROM im_sheet_header_colors"
                        " WHERE season_id = %s AND column_key = %s",
                        (row["id"], key))
        else:
            cur.execute("""
                INSERT INTO im_sheet_header_colors (season_id, column_key, color)
                VALUES (%s, %s, %s)
                ON CONFLICT (season_id, column_key)
                DO UPDATE SET color = EXCLUDED.color, updated_at = now()""",
                (row["id"], key, color))
        cur.execute(im_sheet.HEADER_COLORS_OF, (code,))
        return {r["column_key"]: r["color"] for r in cur.fetchall()}
