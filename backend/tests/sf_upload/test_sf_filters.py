"""The column filters of the upload tables (ported from UPLOADS FALL dashboard/api/filters.py)."""
from app import sf_filters as F

ROWS = [{"NAME": "ALIANA", "P": 70}, {"NAME": "BOO", "P": 99.0}, {"NAME": None, "P": None}]


def test_rules_join_and_ticked_values():
    contains = {"NAME": {"rules": [{"condition": "contains", "term": "ali"}], "join": "and", "included": None}}
    assert F.apply(ROWS, contains) == [ROWS[0]]
    gt = {"P": {"rules": [{"condition": "gt", "term": "80"}, {"condition": "lt", "term": ""}], "join": "and"}}
    assert F.apply(ROWS, gt) == [ROWS[1]]   # the rule with an empty term is off
    either = {"NAME": {"rules": [{"condition": "equals", "term": "boo"}, {"condition": "starts", "term": "al"}],
                       "join": "or"}}
    assert F.apply(ROWS, either) == ROWS[:2]
    ticked = {"P": {"rules": [], "included": ["99"]}}
    assert F.apply(ROWS, ticked) == [ROWS[1]]   # 99.0 is ticked as 99
    assert F.apply(ROWS, ticked, skip="P") == ROWS   # a column's own tick list ignores its own filter


def test_parse_drops_what_is_not_a_filter():
    assert F.parse("") == {} and F.parse("not json") == {} and F.parse("[1]") == {}
    assert F.parse('{"A": {"rules": []}, "B": 3}') == {"A": {"rules": []}}


def test_sort_keeps_blanks_last():
    rows = [{"P": 5}, {"P": None}, {"P": 70}, {"P": 12}]
    assert [r["P"] for r in F.sort(rows, "P:desc", lambda c: "number")] == [70, 12, 5, None]
    assert [r["P"] for r in F.sort(rows, "P:asc", lambda c: "text")] == [12, 5, 70, None]   # as text
    assert F.sort(rows, "", lambda c: "text") == rows
    assert F.column_kind([1, 2.5, None, ""]) == "number" and F.column_kind([1, "a"]) == "text"
