"""How a colour is to be photographed (repo.shoot_plan)."""
import json
from pathlib import Path

import pytest

from app import repo


def test_what_is_off_is_left_out():
    assert repo.shoot_plan({"kind": "quick", "models": [
        {"who": "M", "quick": True, "later": False}, {"who": "A"}],
        "marks": ["best", "cc", "cc"], "note": "  CC FROM\nMINK "}) == {
            "kind": "quick", "models": [{"who": "M", "quick": True}, {"who": "A"}],
            "marks": ["cc", "best"], "note": "CC FROM MINK"}


def test_nothing_planned_is_empty():
    for nothing in (None, "", {}, {"kind": None, "models": [], "marks": [], "note": " "}):
        assert repo.shoot_plan(nothing) == {}
    assert repo.shoot_said({}) == ""


def test_in_words():
    assert repo.shoot_said({"kind": "regular", "models": [{"who": "M", "again": True}, {"who": "I"}],
                            "marks": ["have"], "note": "TBD SY"}) == (
        "regular shoot · Mieke (reshoot), Ilene · already have image · TBD SY")


@pytest.mark.parametrize("bad", [
    "quick", {"kind": "slow"}, {"models": [{"who": "Z"}]}, {"models": ["M"]}, {"models": {"M": {}}},
    {"marks": ["nice"]}, {"star": True}, {"note": "X" * (repo.SHOOT_NOTE_LONGEST + 1)}])
def test_refused(bad):
    with pytest.raises(ValueError):
        repo.shoot_plan(bad)


def test_the_workbooks_marks_are_all_plans():
    rows = json.loads((Path(__file__).parents[1] / "scripts" / "shoot_marks.json").read_text())
    assert len({(r["season"], r["collection"], r["style"], r["colour"]) for r in rows}) == len(rows) > 700
    for r in rows:
        assert repo.shoot_plan(r["shoot"]), r
