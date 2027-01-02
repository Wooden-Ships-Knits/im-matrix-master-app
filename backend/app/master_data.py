"""Master Data: a season laid out the way MASTER DATA PLANNING is.

Asked for on 31 Dec 2026: "Master Data should be like this. Build it similar
like in the spreadsheet." The spreadsheet has a tab per season, one row per
style and colour, and it follows each of them from the IM through its
release, its photos and its sale. The team types into it every day.

READ ONLY, and read from the sheet itself rather than copied into tables: a
second copy that can be typed into would disagree with the first within a
day. What the app adds is what the sheet has no room for — which style a row
is, and its photo.

A season whose tab is missing, or is laid out the old way (S26 and F25 have
their headings a dozen rows down), is answered with the same columns filled
from the app's own data, as far as it holds them: `source.kind` is "app".

Signed in as the release plan's service account (release_plan/sheet.py).
"""
from __future__ import annotations

import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

from psycopg.rows import dict_row

from .db import pool
from .release_plan import sheet as google
from .release_plan.sheet import SheetError
from .settings import settings

# The sheet's own row 1 is the groups and row 2 the headings.
HEAD_ROWS = 2
# How long one read of a tab serves everybody. Refresh reads it again.
KEEP_SECONDS = 180

WHITE = "#ffffff"
# One letter per cell instead of a colour per cell: a tab is 120,000 cells
# in a dozen colours. "." is white.
LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"


def words(value) -> str:
    """Upper case, letters and figures only, one space between."""
    return re.sub(r"[^A-Z0-9]+", " ", str(value or "").upper()).strip()


def bare_code(value) -> str:
    """"K57C2W009" and "K57C2W9" are one code: the sheet pads the number."""
    return re.sub(r"(?<=[A-Z])0+(?=\d+$)", "", words(value))


def _hex(colour) -> str:
    if colour is None:
        return WHITE
    return "#" + "".join(f"{round((colour.get(k) or 0) * 255):02x}"
                         for k in ("red", "green", "blue"))


def as_date(shown: str, raw) -> str | None:
    """A date as YYYY-MM-DD, or None for anything else.

    The sheet shows "Tue, Sep 1", which has lost its year, and holds a count
    of days since 30 Dec 1899. A plain figure of that size shows as itself,
    so what is shown has to have a letter or a slash in it.
    """
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        return None
    if not 36000 < raw < 73000 or not re.search(r"[A-Za-z/]", shown):
        return None
    return (date(1899, 12, 30) + timedelta(days=int(raw))).isoformat()


# ---- what a column is -------------------------------------------------------
# The Advanced view reads columns by meaning, not by letter: the two tabs do
# not have them in the same places and the team moves them. First match wins.
JOBS = (("COLOR CORRECT", "cc"), ("FULL PRICE", "fp"), ("SALE", "sale"))
JOB_PARTS = {"PIC": "pic", "START DATE": "start", "TARGET COMPLETE DATE": "target",
             "ACTUAL COMPLETE DATE": "actual"}
FIELDS = (
    ("warehouse", r"^WAREHOUSE"), ("collection_000", r"^COLLECTION 000$"),
    ("collection_sy", r"^COLLECTION SY$"), ("yarn", r"^YARN$"),
    ("past_code", r"^PAST CODE$"), ("from_season", r"^FROM WHAT SEASON$"),
    ("code", r"^CODE$"), ("name", r"^DESCRIPTION$"), ("colour", r"^COLOU?R$"),
    ("number", r"^NUMBER$"), ("custom_name", r"^NAME$"),
    ("pre_release", r"^PRE RELEASE DATE$"), ("pre_release_actual", r"^ACTUAL PRE RELEASE DATE$"),
    ("rf", r"^RF DATE$"), ("release", r"^ACTUAL RELEASE DATE$"),
    ("discontinue", r"^DISCONTINUE DATE$"), ("cancel", r"^CANCEL DATE$"),
    ("status", r"^STATUS$"), ("total_stock", r"^TOTAL STOCK SAMPLE$"),
    ("stock", r"^QTY FULL PRICE STOCK$"), ("samples", r"^QTY SAMPLE( SHIPPED TO REPS)?$"),
    ("sales_short", r"^L\d+D SALES DATA$"), ("slow_final", r"^PB FINAL FOR SS$"),
    ("price_full_im", r"IM FULL PRICE$"), ("price_full", r"^PB ADJUSTED FULL PRICE$"),
    ("price_sale_im", r"IM SALE PRICE$"), ("price_sale", r"^PB ADJUSTED SALE PRICE$"),
    ("edits", r"^SIGNIFICANT LIST"), ("photography", r"^PHOTOGRAPHY$"),
    ("io_plan", r"^IO PLAN$"), ("base_body", r"^BASE BODY$"),
)
SIZES = (("X S", "xs"), ("S M", "sm"), ("M L", "ml"), ("X L", "xl"))
SIZE_PARTS = {"WIDTH CM": "width", "LENGTH CM": "length", "WIDTH INCH": "width_in",
              "LENGTH INCH": "length_in", "WEIGHTS": "weight"}


def field_of(group: str, label: str) -> str | None:
    """What a column means, from its group and its heading."""
    g, h = words(group), words(label)
    if h in JOB_PARTS:
        for name, key in JOBS:
            if g == name:
                return f"{key}_{JOB_PARTS[h]}"
        return None
    if h in SIZE_PARTS:
        for name, key in SIZES:
            if g.startswith(name):
                return f"{SIZE_PARTS[h]}_{key}"
        return None
    if h == "HAVE NEED" and g == "VIDEO":
        return "video"
    return next((key for key, rule in FIELDS if re.search(rule, h)), None)


def _keys(columns) -> list[dict]:
    """A key per column that stays its own when the team moves the column:
    what it means, or what it is headed."""
    seen: dict[str, int] = {}
    for i, c in enumerate(columns):
        key = f"rule{i}" if c["rule"] else c["field"] or f"{words(c['group'])}/{words(c['label'])}"
        seen[key] = seen.get(key, 0) + 1
        c["key"] = key if seen[key] == 1 else f"{key}#{seen[key]}"
    return columns


def _columns(values, unmerged, grid) -> list[dict]:
    top = values[0] if values else []
    heads = values[1] if len(values) > 1 else []
    colours = [[_hex(((c.get("effectiveFormat") or {}).get("backgroundColor")))
                for c in (row.get("values") or [])]
               for row in (grid.get("rowData") or [])[:HEAD_ROWS]]
    meta = grid.get("columnMetadata") or []
    count = max(len(heads), len(top))
    at = lambda row, i, other: row[i] if i < len(row) else other  # noqa: E731
    out, seen = [], set()
    for i in range(count):
        start = unmerged.get(i, i)
        group = " ".join(str(at(top, start, "")).split())
        label = " ".join(str(at(heads, i, "")).split())
        # Column A holds a stray mark; a heading with nothing readable in it
        # is one of the red rules between the sections.
        rule = not re.search(r"\w", label)
        field = None if rule else field_of(group, label)
        if field in seen:
            field = None
        elif field:
            seen.add(field)
        out.append({
            "label": "" if rule else label, "group": group,
            "rule": rule, "field": field,
            "color": at(colours[1], i, WHITE) if len(colours) > 1 else WHITE,
            "group_color": at(colours[0], start, WHITE) if colours else WHITE,
            "width": (meta[i].get("pixelSize") if i < len(meta) else None) or 100,
            "hidden": bool(i < len(meta) and meta[i].get("hiddenByUser")),
        })
    return _keys(out)


def parse(shown, raw, grid, merges) -> tuple[list, list, list] | None:
    """(columns, rows, palette) of one tab, or None when it is not laid out
    with its headings on row 2 (S26, F25).

    A row is {n: its row in the sheet, c: [texts], b: one letter a cell}.
    """
    unmerged = {}
    for m in merges or []:
        if m.get("startRowIndex", 0) == 0:
            start = m.get("startColumnIndex", 0)
            unmerged.update({i: start for i in range(start, m["endColumnIndex"])})
    columns = _columns(shown, unmerged, grid)
    fields = {c["field"]: i for i, c in enumerate(columns) if c["field"]}
    if not {"code", "name", "colour"} <= set(fields):
        return None
    keys = [fields[k] for k in ("code", "name", "colour")]

    letters, rows = {WHITE: "."}, []
    grid_rows = grid.get("rowData") or []
    for n in range(HEAD_ROWS, len(shown)):
        texts, figures = shown[n], raw[n] if n < len(raw) else []
        cells = []
        for i in range(len(columns)):
            text = str(texts[i]).strip() if i < len(texts) else ""
            when = as_date(text, figures[i]) if text and i < len(figures) else None
            cells.append(when or text)
        if not any(cells[k] for k in keys):
            continue
        paints = (grid_rows[n].get("values") or []) if n < len(grid_rows) else []
        marks = ""
        for i in range(len(columns)):
            colour = _hex((paints[i].get("effectiveFormat") or {}).get("backgroundColor")
                          if i < len(paints) else None)
            if colour not in letters:
                # Past the alphabet a colour is drawn white, not wrong.
                letters[colour] = LETTERS[len(letters) - 1] if len(letters) <= len(LETTERS) else "."
            marks += letters[colour]
        rows.append({"n": n + 1, "c": cells, "b": marks})

    # A column of nothing but broken formulas is put away with the hidden ones.
    for i, c in enumerate(columns):
        filled = [r["c"][i] for r in rows if r["c"][i]]
        if filled and all(v.startswith("#") and v.endswith(("!", "?", "A")) for v in filled):
            c["hidden"] = True
    palette = {letter: colour for colour, letter in letters.items() if letter != "."}
    return columns, rows, palette


# ---- reading the sheet ------------------------------------------------------
_kept: dict[str, tuple[float, dict]] = {}
_reading = threading.Lock()


def _read_tab(season: str) -> dict:
    """The season's tab, parsed. `columns` is None when there is none to use."""
    book = settings.master_data_sheet
    if not book:
        raise SheetError(503, "No Master Data sheet is set up")
    session, email, project = google._account()  # noqa: SLF001 - the same reader
    get = lambda url, params: google._get(session, url, params, email, project)  # noqa: E731, SLF001
    meta = get(f"{google.API}/{book}",
               {"fields": "properties.title,sheets.properties(sheetId,title)"})
    title = (meta.get("properties") or {}).get("title", "")
    tab = next((s["properties"] for s in meta.get("sheets") or []
                if s["properties"]["title"].strip().upper() == season.upper()), None)
    out = {"title": title, "read_at": datetime.now(timezone.utc).isoformat(),
           "url": f"https://docs.google.com/spreadsheets/d/{book}/edit",
           "columns": None, "rows": [], "palette": {}, "reason": "no_tab"}
    if not tab:
        return out
    out["url"] += f"#gid={tab['sheetId']}"
    # Quoted: F26 without the quotes is a cell, not a tab.
    where = "'" + tab["title"].replace("'", "''") + "'"
    values = f"{google.API}/{book}/values/{quote(where, safe='')}"
    with ThreadPoolExecutor(3) as pool3:
        shown = pool3.submit(get, values, {})
        raw = pool3.submit(get, values, {"valueRenderOption": "UNFORMATTED_VALUE",
                                         "dateTimeRenderOption": "SERIAL_NUMBER"})
        grid = pool3.submit(get, f"{google.API}/{book}", {
            "ranges": where,
            "fields": "sheets(merges,data(columnMetadata(pixelSize,hiddenByUser),"
                      "rowData.values(effectiveFormat.backgroundColor)))"})
        shown, raw, grid = shown.result(), raw.result(), grid.result()
    tab_grid = (grid.get("sheets") or [{}])[0]
    got = parse(shown.get("values") or [], raw.get("values") or [],
                (tab_grid.get("data") or [{}])[0], tab_grid.get("merges"))
    if got is None:
        return {**out, "reason": "old_layout"}
    columns, rows, palette = got
    return {**out, "reason": None, "columns": columns, "rows": rows, "palette": palette}


def _tab(season: str, fresh: bool) -> tuple[dict, str | None]:
    """The tab, and why it is not today's when it is not.

    One read at a time: ten people opening the page at nine o'clock are one
    read of the sheet, not ten.
    """
    asked = time.monotonic()
    with _reading:
        kept = _kept.get(season)
        # Somebody else's read, finished while this one waited, is fresh.
        if kept and (kept[0] >= asked or (not fresh and asked - kept[0] < KEEP_SECONDS)):
            return kept[1], None
        try:
            tab = _read_tab(season)
        except SheetError as exc:
            if kept:
                return kept[1], str(exc)
            raise
        _kept[season] = (time.monotonic(), tab)
        return tab, None


# ---- the app's own side -----------------------------------------------------
STYLES = """
SELECT s.id, s.style_name AS name, s.style_name_sy AS name_sy, s.photo_url AS photo,
       concat(se.cat_code, se.season_number, cc.code, s.gauge, se.style_letter,
              s.style_number) AS code,
       col.name AS collection, s.collection_sy, s.yarn_type, s.based_body, s.whs_channel,
       COALESCE(s.sy_retail_price_usd, s.whls_retail_price_usd) AS full_price,
       s.final_sale_price_usd AS sale_price
  FROM styles s
  JOIN seasons se            ON se.id = s.season_id
  LEFT JOIN content_codes cc ON cc.id = s.content_code_id
  LEFT JOIN collections col  ON col.id = s.collection_id
 WHERE se.code = %s
 ORDER BY s.style_name, s.id
"""
COLOURS = """
SELECT cw.style_id, cw.ws_tag_color AS colour, cw.photo_url AS photo, cw.whs_channel
  FROM style_colorways cw
  JOIN styles s   ON s.id = cw.style_id
  JOIN seasons se ON se.id = s.season_id
 WHERE se.code = %s
 ORDER BY cw.style_id, cw.ws_tag_color, cw.id
"""
MEASURES = """
SELECT m.style_id, z.code AS size, m.point, m.value_cm
  FROM style_measurements m
  JOIN sizes z    ON z.id = m.size_id
  JOIN styles s   ON s.id = m.style_id
  JOIN seasons se ON se.id = s.season_id
 WHERE se.code = %s
"""
WEIGHTS = """
SELECT ss.style_id, z.code AS size, ss.finished_wt_kg AS weight
  FROM style_sizes ss
  JOIN sizes z    ON z.id = ss.size_id
  JOIN styles s   ON s.id = ss.style_id
  JOIN seasons se ON se.id = s.season_id
 WHERE se.code = %s
"""


def _app(season: str) -> dict | None:
    """The season's styles and colours, or None when there is no such season."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT 1 FROM seasons WHERE code = %s", (season,))
        if not cur.fetchone():
            return None
        out = {}
        for key, sql in (("styles", STYLES), ("colours", COLOURS),
                         ("measures", MEASURES), ("weights", WEIGHTS)):
            cur.execute(sql, (season,))
            out[key] = [dict(r) for r in cur.fetchall()]
        return out


def link(rows, fields, app) -> int:
    """Give each row its style and its photo; answers how many were found.

    By name, then by the name's words in any order ("CHUNKY CREW" and "CREW
    CHUNKY" are both written), then by code. A name shared by two styles is
    settled by the colour. The photo is the colour's own, or the style's.
    """
    by_name, by_words, by_code = {}, {}, {}
    for s in app["styles"]:
        for name in {words(s["name"]), words(s["name_sy"])} - {""}:
            by_name.setdefault(name, []).append(s)
            by_words.setdefault(" ".join(sorted(name.split())), []).append(s)
        by_code.setdefault(bare_code(s["code"]), []).append(s)
    colours = {}
    for c in app["colours"]:
        colours.setdefault((c["style_id"], words(c["colour"])), c)
    found = 0
    for r in rows:
        name, colour = words(r["c"][fields["name"]]), words(r["c"][fields["colour"]])
        hits = (by_name.get(name) or by_words.get(" ".join(sorted(name.split())))
                or by_code.get(bare_code(r["c"][fields["code"]])) or [])
        style = next((s for s in hits if (s["id"], colour) in colours),
                     hits[0] if hits else None)
        if not style:
            continue
        found += 1
        own = colours.get((style["id"], colour))
        r["style_id"] = style["id"]
        if own and own["photo"]:
            r["photo"] = own["photo"]
        elif style["photo"]:
            r["photo"] = style["photo"]
            r["style_photo"] = True    # another colour's, perhaps
    return found


CHANNELS = {"000 ONLY": "000 ONLY", "SY ONLY": "SY ONLY", "BOTH": "000/SY AV"}
YARNS = {"YST": "Grassy", "YCA": "Cotton"}
# What the app holds, under the sheet's own headings and colours.
OWN = (
    ("WAREHOUSE", "FROM IM", "#cccccc", 120, "warehouse"),
    ("COLLECTION - 000", "FROM IM", "#6fa8dc", 130, "collection_000"),
    ("COLLECTION - SY", "FROM IM", "#6fa8dc", 130, "collection_sy"),
    ("YARN", "FROM IM", "#cccccc", 80, "yarn"), ("CODE", "FROM IM", "#cccccc", 110, "code"),
    ("DESCRIPTION", "FROM IM", "#cccccc", 280, "name"),
    ("COLOR", "FROM IM", "#cccccc", 210, "colour"), None,
    ("IM FULL PRICE", "PRICE", "#a4c2f4", 90, "price_full_im"),
    ("IM SALE PRICE", "PRICE", "#a4c2f4", 90, "price_sale_im"), None,
    *((label, group, colour, 80, f"{part}_{size}")
      for group, size in (("X/S - (2-4)", "xs"), ("S/M - (6-8)", "sm"),
                          ("M/L - (10-12)", "ml"), ("X/L - (14-16)", "xl"))
      for label, colour, part in (
          ("WIDTH CM", "#c27ba0", "width"), ("LENGTH CM", "#c27ba0", "length"),
          ("WIDTH INCH", "#8e7cc3", "width_in"), ("LENGTH INCH", "#8e7cc3", "length_in"),
          ("WEIGHTS", "#6fa8dc", "weight"))),
    ("BASE BODY", "", "#e69138", 220, "base_body"),
)


def _figure(value, places) -> str:
    """7.50 as "7.5", and nothing at all for an empty one."""
    return "" if value is None else f"{float(value):.{places}f}".rstrip("0").rstrip(".")


def _inch(cm) -> str:
    """To the nearest half inch, as the sheet rounds it."""
    return "" if cm is None else f"{int(float(cm) / 2.54 * 2 + 0.5) / 2:.2f}"


def from_app(app) -> tuple[list, list, dict]:
    """(columns, rows, palette) for a season the sheet has no tab for."""
    columns = []
    for c in OWN:
        label, group, colour, width, field = c or ("", "", "#ff0000", 21, None)
        columns.append({"label": label, "group": group, "rule": c is None,
                        "field": field, "color": colour,
                        "group_color": "#ff0000" if c is None else WHITE,
                        "width": width, "hidden": False})
    _keys(columns)
    size_key = {"X/S": "xs", "S/M": "sm", "M/L": "ml", "X/L": "xl"}
    sizes: dict[int, dict] = {}
    for m in app["measures"]:
        z = size_key.get(m["size"])
        part = "length" if "Length" in m["point"] else "width"
        if z and m["value_cm"] is not None:
            sizes.setdefault(m["style_id"], {}).update({
                f"{part}_{z}": _figure(m["value_cm"], 2), f"{part}_in_{z}": _inch(m["value_cm"])})
    for w in app["weights"]:
        z = size_key.get(w["size"])
        if z:
            sizes.setdefault(w["style_id"], {})[f"weight_{z}"] = _figure(w["weight"], 4)
    of_style: dict[int, list] = {}
    for c in app["colours"]:
        of_style.setdefault(c["style_id"], []).append(c)

    money = lambda v: f"${_figure(v, 2)}" if v is not None else ""  # noqa: E731
    # Yellow: a length or a width nobody has filled in at S/M, the size the
    # others are graded from.
    paint = lambda f, v: ("A" if f["rule"]  # noqa: E731
                          else "B" if f["field"] in ("width_sm", "length_sm") and not v else ".")
    rows = []
    for s in app["styles"]:
        for c in of_style.get(s["id"]) or [{}]:     # a style with no colour is still a row
            channel = c.get("whs_channel") or s["whs_channel"]
            values = {
                "warehouse": CHANNELS.get(channel, channel or ""),
                "collection_000": s["collection"], "collection_sy": s["collection_sy"],
                "yarn": YARNS.get(s["yarn_type"], s["yarn_type"]), "code": s["code"],
                "name": s["name"], "colour": c.get("colour"),
                "price_full_im": money(s["full_price"]), "price_sale_im": money(s["sale_price"]),
                "base_body": s["based_body"], **sizes.get(s["id"], {}),
            }
            cells = [" ".join(str(values.get(f["field"]) or "").split()) for f in columns]
            rows.append({"n": len(rows) + 1, "c": cells,
                         "b": "".join(paint(f, v) for f, v in zip(columns, cells))})
    return columns, rows, {"A": "#ff0000", "B": "#ffff00"}


def season(code: str, fresh: bool = False) -> dict | None:
    """One season's Master Data. None when there is no such season."""
    app = _app(code)
    if app is None:
        return None
    problem = None
    try:
        tab, problem = _tab(code, fresh)
    except SheetError as exc:
        tab, problem = {"columns": None, "reason": "unread"}, str(exc)
    source = {"title": tab.get("title"), "url": tab.get("url"), "read_at": tab.get("read_at"),
              "reason": tab.get("reason"), "problem": problem}
    if tab["columns"]:
        source["kind"] = "sheet"
        columns, palette = tab["columns"], tab["palette"]
        # Copies: the kept rows are shared by every request.
        rows = [dict(r) for r in tab["rows"]]
    else:
        source["kind"] = "app"
        columns, rows, palette = from_app(app)
    fields = {c["field"]: i for i, c in enumerate(columns) if c["field"]}
    source["linked"] = link(rows, fields, app)
    return {"season": code, "source": source, "columns": columns, "rows": rows,
            "palette": palette}
