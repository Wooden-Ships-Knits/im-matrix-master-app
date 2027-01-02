"""The app's data as rows: filter them, count them, add them up.

For "how many", "which ones" and "how much", where the graph's one thing at a
time is the long way round. Asked with fields and conditions and never with
SQL: nothing Claude writes reaches the database, and the accounts table is
not on the list.
"""
from __future__ import annotations

from collections import defaultdict

from .. import costing, master_data
from .graph import Graph, plain

MOST = 200

# What a colour, size, yarn line or sale is told by, taken from its style.
OF_STYLE = ("name", "season", "collection", "smaller_collection")

ABOUT = {
    "styles": "one row per style. new is true when its garment ran in no earlier season and"
              " false for a repeat; seasons_run lists every season it ran in, later ones too",
    "colours": "one row per style and colour",
    "yarn_lines": "one row per yarn in a colour",
    "sizes": "one row per style and size: weights, pieces per box",
    "measurements": "one row per style, point and size, in cm",
    "sales": "one row per style, colour, channel and period: pieces sold. The periods overlap",
    "costing": "one row per style and finishing at its main size: cost, price, margin."
               " Needs a season",
    "planning": "the MASTER DATA PLANNING sheet, one row per style and colour. Needs a season",
}
# Every field there is, told beforehand: asked for the first real questions,
# half of the lookups guessed a name first. The sheet's columns are its own.
FIELDS = {
    "styles": "style_id name season code product_id garment collection smaller_collection"
              " collection_sy sy_name warehouse base_body yarn material gauge construction ends"
              " ply print_placement sleeve_category sleeve_length length_category bottom_type"
              " other_tags"
              " distressed tag wholesale_price retail_price sy_price sy_sale_price sample_price"
              " similar_styles notes has_photo needs_photo locked repeat_waiting updated colours"
              " new seasons_run",
    "colours": "colour warehouse rep_sample pen has_photo needs_photo shoot",
    "yarn_lines": "colour line yarn percent ends",
    "sizes": "size weight_kg pre_weight_kg pcs_per_box",
    "measurements": "point size cm",
    "sales": "colour source_color channel pieces sold_from sold_to",
    "costing": "style_id name style_number collection variant size chosen_000 chosen_sy sells_000"
               " sells_sy warehouse landed_usd sy1_usd sy2_usd whls retail margin_whls"
               " margin_retail_1pc margin_retail_2pc margin_whls_low margin_whls_high"
               " margin_retail_low margin_retail_high whls_at_target retail_at_markup"
               " retail_at_target estimated missing",
}
# What is listed when nobody says which fields.
FIRST = {"styles": ["style_id", "name", "season", "collection"],
         "costing": ["style_id", "name", "collection", "variant", "size", "landed_usd",
                     "sy1_usd", "whls", "retail", "margin_whls", "margin_retail_1pc",
                     "estimated", "missing"]}
SEASONAL = ("costing", "planning")
# One name for one thing, whichever table it is in.
SAME = {"id": "style_id", "style_name": "name", "whs_channel": "warehouse"}


def about() -> str:
    """The tables with their fields, for Claude."""
    of_style = ", ".join(("style_id", *OF_STYLE))
    out = []
    for name, what in ABOUT.items():
        fields = ", ".join(FIELDS.get(name, "").split())
        if name not in ("styles", *SEASONAL):
            fields = f"{of_style}, {fields}"
        out.append(f"{name} ({what}): {fields or 'the columns of the sheet'}")
    return "; ".join(out)


def rows_of(graph: Graph, table: str, season: str | None) -> list[dict]:
    if table == "styles":
        return [{SAME.get(k, k): v for k, v in r.items()} for r in graph.rows["styles"]]
    if table in SEASONAL:
        if not season:
            raise ValueError(f"{table} needs a season, like S27")
        return _costing(season) if table == "costing" else _planning(season)
    colours = {c["colour_id"]: c for c in graph.rows["colours"]}
    out = []
    for r in graph.rows[table]:
        r = dict(r)
        if table == "yarn_lines":
            colour = colours.get(r["colour_id"])
            if colour is None:
                continue
            r["style_id"], r["colour"] = colour["style_id"], colour["colour"]
        style = graph.names.get(r["style_id"])
        if style is None:
            continue
        r.pop("colour_id", None)
        out.append({"style_id": r.pop("style_id"), **{k: style[k] for k in OF_STYLE}, **r})
    return out


def _costing(season: str) -> list[dict]:
    board = costing.board(season.upper())
    if board is None:
        raise ValueError(f"There is no season {season}")
    return [{SAME.get(k, k): plain(v) if not isinstance(v, (list, dict)) else v
             for k, v in r.items()} for r in board["rows"]]


def _planning(season: str) -> list[dict]:
    got = master_data.season(season.upper())
    if got is None:
        raise ValueError(f"There is no season {season}")
    names, seen = [], defaultdict(int)
    for c in got["columns"]:
        name = " ".join(str(c.get("label") or c.get("field") or "column").split())
        seen[name] += 1
        names.append(name if seen[name] == 1 else f"{name} ({seen[name]})")
    return [{"row": r["n"], **dict(zip(names, r["c"]))} for r in got["rows"]]


def _number(value):
    if isinstance(value, bool) or value is None:
        return None
    try:
        return float(str(value).replace(",", "").replace("$", "").replace("%", "").strip())
    except ValueError:
        return None


def _text(value) -> str:
    if isinstance(value, bool):
        return "yes" if value else "no"
    return "" if value is None else " ".join(str(value).split()).lower()


def _same(have, want) -> bool:
    if isinstance(have, bool):
        return _text(have) == {"true": "yes", "false": "no"}.get(_text(want), _text(want))
    a, b = _number(have), _number(want)
    return a == b if a is not None and b is not None else _text(have) == _text(want)


def _holds(row: dict, test: dict) -> bool:
    have, how, want = row[test["field"]], test["is"], test.get("value")
    if how in ("empty", "filled"):
        return (_text(have) == "") == (how == "empty")
    if how in ("equal", "not equal"):
        return any(_same(have, w) for w in (want if isinstance(want, list) else [want])) \
            == (how == "equal")
    if how in ("contains", "not contains"):
        return (_text(want) in _text(have)) == (how == "contains")
    a, b = _number(have), _number(want)
    if b is None:
        raise ValueError(f"{how!r} needs a number")
    if a is None:
        return False
    return {"above": a > b, "below": a < b, "at least": a >= b, "at most": a <= b}[how]


def _one_period(rows: list[dict]) -> None:
    """Refuse to add up periods that hold the same sales.

    Every period is a whole fetch of its own: January to December has July in
    it, and July to December was fetched as well.
    """
    periods = defaultdict(set)
    for r in rows:
        periods[r["season"], r["channel"]].add((r["sold_from"], r["sold_to"]))
    for (season, channel), had in periods.items():
        if len(had) > 1:
            raise ValueError(
                f"{season} {channel} sales were fetched for periods that overlap, so adding them"
                " counts pieces twice. Choose one with sold_from and sold_to in `where`, or put"
                " both in `group_by`. It has: "
                + ", ".join(f"{a} to {b}" for a, b in sorted(had)))


def _measure(rows: list[dict], how: str, field: str):
    if how == "distinct":
        return len({_text(r[field]) for r in rows} - {""})
    numbers = [n for n in (_number(r[field]) for r in rows) if n is not None]
    if not numbers:
        return None
    return plain({"sum": sum, "min": min, "max": max,
                  "average": lambda n: sum(n) / len(n)}[how](numbers))


def ask(graph: Graph, table: str, season: str | None = None, where: list[dict] | None = None,
        group_by: list[str] | None = None, measures: list[dict] | None = None,
        show: list[str] | None = None, sort: str | None = None, descending: bool = False,
        limit: int = 50) -> dict:
    rows = rows_of(graph, table, season)
    fields = list(rows[0]) if rows else []
    if season and "season" in fields:
        rows = [r for r in rows if _text(r["season"]) == _text(season)]

    def known(name):
        if fields and name not in fields:
            raise ValueError(f"{table} has no {name!r}. Its fields: {', '.join(fields)}")
        return name

    for test in where or []:
        known(test["field"])
    rows = [r for r in rows if all(_holds(r, t) for t in where or [])]
    matched = len(rows)

    if group_by or measures:
        groups = defaultdict(list)
        for f in group_by or []:
            known(f)
        for m in measures or []:
            known(m["field"])
        if not group_by:
            groups[()] = []  # a total is a line even when it is none
        for r in rows:
            groups[tuple(_text(r[f]) for f in group_by or [])].append(r)
        out = []
        for members in groups.values():
            if table == "sales" and any(m["how"] in ("sum", "average") for m in measures or []):
                _one_period(members)
            line = {f: members[0][f] for f in group_by or []}
            line["count"] = len(members)
            for m in measures or []:
                line[f"{m['how']} of {m['field']}"] = _measure(members, m["how"], m["field"])
            out.append(line)
        sort, descending = (sort, descending) if sort else ("count", True)
        columns = list(out[0]) if out else []
    else:
        out = rows
        few = FIRST.get(table, fields[:14])
        columns = [known(f) for f in show] if show else [f for f in few if f in fields]

    if sort:
        if out and sort not in out[0]:
            raise ValueError(f"Cannot sort by {sort!r}. Use one of: {', '.join(out[0])}")
        blank = [r for r in out if _text(r[sort]) == ""]
        rest = [r for r in out if _text(r[sort]) != ""]
        numeric = all(_number(r[sort]) is not None for r in rest)
        rest.sort(key=lambda r: _number(r[sort]) if numeric else _text(r[sort]),
                  reverse=descending)
        out = rest + blank
    limit = max(1, min(limit, MOST))
    answer = {"rows_matched": matched, "lines": len(out), "shown": min(limit, len(out)),
              "columns": columns, "rows": [[r[c] for c in columns] for r in out[:limit]]}
    if sort and len(out) > limit:
        # Or "the highest is this one" is said of one of three that are.
        last = _text(out[limit - 1][sort])
        same = sum(_text(r[sort]) == last for r in out[limit:])
        if last and same:
            answer["not_shown"] = f"{same} more with the same {sort} as the last line." \
                                  f" A limit of {limit + same} shows them"
    if not (group_by or measures or show):
        answer["other_fields"] = [f for f in fields if f not in columns]
    return answer
