"""What a save changed, as the pop-up and the edit history say it
(app/changes.py), and how similar styles are stored (app/repo.py).

Pure functions only: nothing here needs the database.
"""
from decimal import Decimal

import pytest

from app import changes, repo


def style(**values):
    return {"name": "A", "season": "F27", "values": values}


def test_only_what_changed_is_listed():
    assert changes.diff(style(Tag="C1", Gauge="3G"), style(Tag="C2", Gauge="3G")) == [
        {"field": "Tag", "was": "C1", "now": "C2"}]
    assert changes.diff(style(Tag="C1"), style(Tag="C1")) == []


def test_filled_and_emptied():
    assert changes.diff(style(), style(Tag="C1")) == [{"field": "Tag", "was": "", "now": "C1"}]
    assert changes.diff(style(Tag="C1"), style()) == [{"field": "Tag", "was": "C1", "now": ""}]


def test_a_colour_that_came_is_one_line():
    now = style(**{"Color SNOW": "YP SNOW", "Color SNOW, place": "between the lines"})
    assert [r["field"] for r in changes.diff(style(), now)] == ["Color SNOW"]
    # Said about a colour that was there all along, it is a line of its own.
    was = style(**{"Color SNOW": "YP SNOW"})
    assert [r["field"] for r in changes.diff(was, now)] == ["Color SNOW, place"]


def test_a_photo_is_not_an_address():
    assert changes.diff(style(Photo="/a.jpg"), style(Photo="/b.jpg")) == [
        {"field": "Photo", "was": "the old photo", "now": "a new photo"}]


def test_values_as_a_person_reads_them():
    assert [changes.text(v) for v in (None, False, True, Decimal("12.50"), 100, " x ")] == [
        "", "", "Yes", "12.5", "100", "x"]


def test_similar_styles_are_one_to_a_line():
    assert repo.similar_list([" F26 -  A ", "", "f26 - a", "B"]) == "F26 - A\nB"
    assert repo.similar_list("A\nB") == "A\nB"
    # The dash is the older way of writing the same style.
    assert repo.similar_list(["F26 - A", "F26 A"]) == "F26 - A"
    assert [repo.similar_said(n) for n in ("F26 - A", "s25 -A", "JACK-O-LANTERN", "-")] == [
        "F26 A", "S25 A", "JACK-O-LANTERN", "-"]
    assert repo.similar_list("") is None and repo.similar_list(None) is None
    with pytest.raises(ValueError):
        repo.similar_list([str(i) for i in range(repo.SIMILAR_MAX + 1)])
