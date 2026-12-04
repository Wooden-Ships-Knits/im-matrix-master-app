"""Column filters for the Salesforce upload's tables (Sheets/Excel style).

Ported unchanged from UPLOADS FALL (dashboard/api/filters.py), so a filter means here what it meant there.
A filter per column: two conditions joined by and/or (a rule with an empty term is off), plus an
optional list of ticked values (`included`, None = everything). Applied on the server because the
tables are paged there.
"""
import json
import math

TEXT_CONDITIONS = ("contains", "not-contains", "starts", "ends", "equals")
NUMBER_CONDITIONS = ("gt", "gte", "lt", "lte", "eq", "neq")


def to_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def to_number(value):
    if isinstance(value, bool) or value is None:
        return math.nan
    if isinstance(value, (int, float)):
        return float(value) if math.isfinite(value) else math.nan
    cleaned = "".join(ch for ch in str(value) if ch in "0123456789.+-")
    try:
        return float(cleaned) if cleaned else math.nan
    except ValueError:
        return math.nan


def column_kind(values):
    """'number' when every filled cell is a number, else 'text'."""
    filled = [v for v in values if v is not None and v != ""]
    if filled and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in filled):
        return "number"
    return "text"


def rule_matches(value, rule):
    condition, term = rule.get("condition", "contains"), str(rule.get("term", "")).strip()
    if condition in NUMBER_CONDITIONS:
        cell, number = to_number(value), to_number(term)
        if math.isnan(cell) or math.isnan(number):
            return False
        return {"gt": cell > number, "gte": cell >= number, "lt": cell < number, "lte": cell <= number,
                "eq": cell == number, "neq": cell != number}[condition]
    text, term = to_text(value).lower(), term.lower()
    return {"contains": term in text, "not-contains": term not in text, "starts": text.startswith(term),
            "ends": text.endswith(term), "equals": text == term}.get(condition, True)


def matches(value, flt):
    rules = [r for r in flt.get("rules", []) if str(r.get("term", "")).strip()]
    if rules:
        results = [rule_matches(value, r) for r in rules]
        if not (any(results) if flt.get("join") == "or" else all(results)):
            return False
    included = flt.get("included")
    return included is None or to_text(value) in set(included)


def parse(text):
    """The `filters` query parameter: JSON {column: filter}; bad input means no filter."""
    if not text:
        return {}
    try:
        data = json.loads(text)
    except ValueError:
        return {}
    return {k: v for k, v in data.items() if isinstance(v, dict)} if isinstance(data, dict) else {}


def apply(items, filters, skip=None):
    """Rows that pass every column filter (except `skip`, used to list one column's own values)."""
    active = {c: f for c, f in filters.items() if c != skip}
    return [row for row in items if all(matches(row.get(c), f) for c, f in active.items())]


def sort(items, spec, kind_of):
    """spec "COLUMN:asc|desc"; blanks stay at the end either way, like a spreadsheet."""
    if not spec or ":" not in spec:
        return items
    column, direction = spec.rsplit(":", 1)
    kind = kind_of(column)
    filled = [r for r in items if r.get(column) not in (None, "")]
    blank = [r for r in items if r.get(column) in (None, "")]
    if kind == "number":
        key = lambda r: to_number(r.get(column)) if not math.isnan(to_number(r.get(column))) else math.inf  # noqa: E731
    else:
        key = lambda r: to_text(r.get(column)).lower()  # noqa: E731
    return sorted(filled, key=key, reverse=direction == "desc") + blank
