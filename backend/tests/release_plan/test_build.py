"""The release plan's rules, against the S27 sheet as it was on 2026-12-03."""
import json
from datetime import date
from pathlib import Path

import pytest

from app.release_plan import build

SNAP = json.loads((Path(__file__).parent / "fixtures" / "s27_sheet.json").read_text())
# Every style INDEX names, as if PDM had all of them.
ALL = [{"id": i, "name": row[0], "colorways": 2}
       for i, row in enumerate(SNAP["index"][1:], start=1)]
IDS = {s["name"]: s["id"] for s in ALL}


def by_name(releases):
    return {r.name: r for r in releases}


# ------------------------------------------------------------------ names
@pytest.mark.parametrize("a,b", [
    ("TBD FEB 6 - BL", "TBD FEB 6-BL"),
    ("JAN 9-VAL&AM REPEAT ", "JAN 9-VAL&AM REPEAT"),
    ("TBD MAR 27 - BC NEW", "tbd mar 27-bc  new"),
    ("MAR 27 & 28", "MAR 27&28"),
])
def test_tab_names_that_mean_the_same_tab(a, b):
    assert build.norm(a) == build.norm(b)


# ------------------------------------------------------------------ dates
@pytest.mark.parametrize("title,first,last", [
    ("JAN 2-NH REPEATS", date(2027, 1, 2), None),
    ("JAN 16&17", date(2027, 1, 16), date(2027, 1, 17)),
    ("MAY 29&30&31", date(2027, 5, 29), date(2027, 5, 31)),
    ("JAN 9&10-TBD", date(2027, 1, 9), date(2027, 1, 10)),
    ("TBD FEB 6 - BL", date(2027, 2, 6), None),
    # Its row 4 holds 2020-02-20 and 2021-02-21. The title is what counts.
    ("FEB 20&21-SALE", date(2027, 2, 20), date(2027, 2, 21)),
    ("JUN 12&13", date(2027, 6, 12), date(2027, 6, 13)),
    ("TBD-ESS NEW", None, None),
])
def test_dates_come_from_the_title_and_the_season(title, first, last):
    assert build.tab_dates(title, "S27") == (first, last)


def test_a_january_tab_in_a_fall_plan_is_the_next_january():
    assert build.tab_dates("JAN 8", "F27") == (date(2028, 1, 8), None)
    assert build.tab_dates("DEC 31&JAN 1", "F27") == (date(2027, 12, 31), date(2028, 1, 1))


def test_a_day_that_does_not_exist_is_no_date():
    assert build.tab_dates("FEB 30", "S27") == (None, None)


def test_tentative_is_tbd_anywhere_in_the_title_or_no_date():
    rel = by_name(build.releases_from_tabs(SNAP["tabs"], "S27"))
    assert rel["TBD FEB 6 - BL"].tentative
    assert rel["JAN 9&10-TBD"].tentative
    assert rel["TBD-ESS NEW"].tentative and rel["TBD-ESS NEW"].date is None
    assert not rel["JAN 16&17"].tentative


def test_index_and_cxl_are_not_releases():
    rel = build.releases_from_tabs(SNAP["tabs"], "S27")
    assert len(rel) == 34
    assert {"INDEX", "CXL"}.isdisjoint(r.name for r in rel)
    assert sum(1 for r in rel if r.date is None) == 1
    # Titles trimmed, gids as Google gave them, order as in the sheet.
    assert rel[0].name == "TBD-ESS NEW" and rel[0].gid == 910823523
    assert by_name(rel)["JAN 9-VAL&AM REPEAT"].gid == 429862976


def test_calendar_range_spans_the_dated_tabs():
    rel = build.releases_from_tabs(SNAP["tabs"], "S27")
    assert build.calendar_range(rel) == (date(2027, 1, 2), date(2027, 6, 13))
    assert build.calendar_range([]) is None


# ------------------------------------------------------------------ INDEX
def test_every_index_cell_that_names_a_tab_becomes_a_link():
    plan = build.build(SNAP, "S27", ALL)
    # 114 RELEASE 1 cells, one of which is a colour, and 11 RELEASE 2 cells.
    assert len(plan.links) == 113 + 11
    rel = by_name(plan.releases)
    crop = sorted((k.slot, k.gid) for k in plan.links
                  if k.style_id == IDS["CROP BOYFRIEND CREW COTTON"])
    assert crop == [(1, rel["JAN 2-NH REPEATS"].gid), (2, rel["TBD-ESS NEW"].gid)]


def test_a_value_that_is_not_a_tab_is_a_problem():
    plan = build.build(SNAP, "S27", ALL)
    assert {"kind": "release_not_a_tab", "row": 85, "style": "PERFECT TEE COTTON",
            "value": "DARKEST INDIGO"} in plan.problems


def test_index_names_that_drift_from_the_tab_still_match():
    plan = build.build(SNAP, "S27", ALL)
    rel = by_name(plan.releases)
    bumble = [k.gid for k in plan.links if k.style_id == IDS["BUMBLE BEE CREW CHUNKY COTTON"]]
    assert bumble == [rel["TBD FEB 6 - BL"].gid]


def test_styles_pdm_does_not_have_are_problems_not_links():
    styles = [s for s in ALL if s["name"] != "SUNRISE ZIP HOODIE COTTON"]
    plan = build.build(SNAP, "S27", styles)
    assert {"kind": "style_not_found", "row": 108,
            "name": "SUNRISE ZIP HOODIE COTTON"} in plan.problems
    assert len(plan.links) == 124 - 1


def test_style_names_match_ignoring_case_and_spacing():
    styles = [{"id": 1, "name": "  marina crew   mercer ", "colorways": 3}]
    plan = build.build(SNAP, "S27", styles)
    assert [k.style_id for k in plan.links] == [1]


def test_two_styles_of_one_name_keep_the_one_with_colourways():
    styles = [{"id": 1, "name": "MARINA CREW MERCER", "colorways": 6},
              {"id": 2, "name": "MARINA CREW MERCER", "colorways": 0}]
    plan = build.build(SNAP, "S27", styles)
    assert [k.style_id for k in plan.links] == [1]
    assert not [p for p in plan.problems if p["kind"] == "style_ambiguous"]


def test_two_styles_both_with_colourways_are_both_linked_and_reported():
    styles = [{"id": 1, "name": "MARINA CREW MERCER", "colorways": 6},
              {"id": 2, "name": "MARINA CREW MERCER", "colorways": 1}]
    plan = build.build(SNAP, "S27", styles)
    assert sorted(k.style_id for k in plan.links) == [1, 2]
    assert {"kind": "style_ambiguous", "row": 69, "name": "MARINA CREW MERCER",
            "style_ids": [1, 2]} in plan.problems


def test_an_index_that_is_not_a_release_plan_is_refused():
    with pytest.raises(build.NotAReleasePlan):
        build.build({"tabs": SNAP["tabs"], "index": [["NAME", "DATE"]]}, "S27", ALL)
    with pytest.raises(build.NotAReleasePlan):
        build.build({"tabs": SNAP["tabs"], "index": []}, "S27", ALL)


# ------------------------------------------------------------------ calendar
def item(id, day, name="X", tentative=False, cancelled=False):
    return {"id": id, "type": "release", "unit": "retail", "channel": None,
            "date": day, "end_date": None, "name": name, "collections": [],
            "tentative": tentative, "cancelled": cancelled,
            "updated_at": "2026-12-01T00:00:00Z"}


def test_without_a_calendar_the_sheet_decides():
    plan = build.build(SNAP, "S27", ALL, calendar=None)
    assert by_name(plan.releases)["JAN 9-VAL&AM REPEAT"].calendar_names == []
    assert not [p for p in plan.problems if "calendar" in p["kind"]]


def test_calendar_items_on_the_tab_dates_name_and_confirm_it():
    cal = [item("18339", "2027-01-09", "V DAY RELEASE / REPEATS AMERICANA RELEASE")]
    rel = by_name(build.build(SNAP, "S27", ALL, calendar=cal).releases)
    r = rel["JAN 9-VAL&AM REPEAT"]
    assert r.calendar_ids == ["18339"]
    assert r.calendar_names == ["V DAY RELEASE / REPEATS AMERICANA RELEASE"]
    assert not r.tentative and not r.cancelled
    # Every tab on that day takes it, and the calendar's word beats "TBD".
    assert rel["TBD JAN 9-VAL NEW"].calendar_ids == ["18339"]
    assert not rel["TBD JAN 9-VAL NEW"].tentative
    assert rel["JAN 9&10-TBD"].calendar_ids == ["18339"]


def test_a_tab_whose_items_are_all_cancelled_is_cancelled():
    cal = [item("1", "2027-01-02", cancelled=True)]
    r = by_name(build.build(SNAP, "S27", ALL, calendar=cal).releases)["JAN 2-NH REPEATS"]
    assert r.cancelled and not r.tentative


def test_several_items_on_one_date():
    cal = [item("1", "2027-01-02", "A", tentative=True), item("2", "2027-01-02", "B")]
    r = by_name(build.build(SNAP, "S27", ALL, calendar=cal).releases)["JAN 2-NH REPEATS"]
    assert r.calendar_names == ["A", "B"] and r.tentative and not r.cancelled


def test_dates_and_items_that_do_not_meet_are_problems():
    cal = [item("9", "2027-01-03", "ORPHAN"), item("10", "2027-01-04", "GONE", cancelled=True)]
    problems = build.build(SNAP, "S27", ALL, calendar=cal).problems
    assert {"kind": "date_not_in_calendar", "release": "JAN 2-NH REPEATS",
            "date": "2027-01-02"} in problems
    assert {"kind": "calendar_release_without_tab", "calendar_id": "9",
            "name": "ORPHAN", "date": "2027-01-03"} in problems
    # A cancelled item with no tab is not worth anyone's attention.
    assert not [p for p in problems if p.get("calendar_id") == "10"]


def test_an_unreadable_calendar_keeps_what_the_last_sync_had():
    gid = 1701329994  # JAN 2-NH REPEATS
    previous = {gid: {"calendar_ids": ["1"], "calendar_names": ["NH"],
                      "tentative": True, "cancelled": False}}
    message = "Marketing Calendar answered 503: no error code"
    plan = build.build(SNAP, "S27", ALL, calendar_error=message, previous=previous)
    r = by_name(plan.releases)["JAN 2-NH REPEATS"]
    assert r.calendar_names == ["NH"] and r.tentative
    assert {"kind": "calendar_unreachable", "message": message} in plan.problems
