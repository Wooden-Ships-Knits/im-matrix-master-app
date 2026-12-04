"""The release plan's rules, against the S27 sheet as it was on 2026-12-03."""
import json
from datetime import date
from pathlib import Path

import pytest

from app.release_plan import build

FIX = Path(__file__).parent / "fixtures"
SNAP = json.loads((FIX / "s27_sheet.json").read_text())
# The Marketing Calendar's releases and sales for Jan-Jun 2027, as it answered on 3 Dec 2026.
CAL = json.loads((FIX / "s27_calendar.json").read_text())["items"]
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
    assert rel[0].key == "tab-910823523" and rel[0].tabs == ["TBD-ESS NEW"]
    assert by_name(rel)["JAN 9-VAL&AM REPEAT"].gid == 429862976


def test_the_calendar_is_asked_for_the_whole_season():
    rel = build.releases_from_tabs(SNAP["tabs"], "S27")
    assert build.calendar_range(rel, "S27") == (date(2027, 1, 1), date(2027, 6, 30))
    assert build.calendar_range([], "F27") == (date(2027, 7, 1), date(2027, 12, 31))
    # A tab dated outside the season stretches it.
    late = build.releases_from_tabs([{"gid": 1, "title": "JUL 3"}], "S27")
    assert build.calendar_range(late, "S27")[1] == date(2027, 7, 3)


# ------------------------------------------------------------------ INDEX
def test_every_index_cell_that_names_a_tab_becomes_a_link():
    plan = build.build(SNAP, "S27", ALL)
    # 114 RELEASE 1 cells, one of which is a colour, and 11 RELEASE 2 cells.
    assert len(plan.links) == 113 + 11
    rel = by_name(plan.releases)
    crop = sorted((k.slot, k.key, k.tab) for k in plan.links
                  if k.style_id == IDS["CROP BOYFRIEND CREW COTTON"])
    assert crop == [(1, rel["JAN 2-NH REPEATS"].key, "JAN 2-NH REPEATS"),
                    (2, rel["TBD-ESS NEW"].key, "TBD-ESS NEW")]


def test_a_value_that_is_not_a_tab_is_a_problem():
    plan = build.build(SNAP, "S27", ALL)
    assert {"kind": "release_not_a_tab", "row": 85, "style": "PERFECT TEE COTTON",
            "value": "DARKEST INDIGO"} in plan.problems


def test_index_names_that_drift_from_the_tab_still_match():
    plan = build.build(SNAP, "S27", ALL)
    rel = by_name(plan.releases)
    bumble = [k.key for k in plan.links if k.style_id == IDS["BUMBLE BEE CREW CHUNKY COTTON"]]
    assert bumble == [rel["TBD FEB 6 - BL"].key]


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
def test_without_a_calendar_the_tabs_are_the_releases():
    plan = build.build(SNAP, "S27", ALL, calendar=None)
    assert len(plan.releases) == 34 and all(r.calendar_id is None for r in plan.releases)


def test_the_calendar_says_which_releases_there_are():
    plan = build.build(SNAP, "S27", ALL, calendar=CAL)
    cal = [r for r in plan.releases if r.calendar_id]
    assert len(cal) == 23                       # every release item, once
    jan9 = by_name(plan.releases)["V DAY RELEASE / REPEATS AMERICANA RELEASE"]
    assert (jan9.key, jan9.date, jan9.tentative) == ("cal-4675", date(2027, 1, 9), False)
    # Its three tabs are one release, and their styles are all in it.
    assert jan9.tabs == ["JAN 9-VAL&AM REPEAT", "TBD JAN 9-VAL NEW", "JAN 9&10-TBD"]
    in_jan9 = [k for k in plan.links if k.key == "cal-4675"]
    assert {k.tab for k in in_jan9} == {"JAN 9-VAL&AM REPEAT", "TBD JAN 9-VAL NEW"}
    # HEART TEE is in two of those tabs; it is in the release once, as slot 1.
    heart = [k for k in in_jan9 if k.style_id == IDS["HEART TEE COTTON"]]
    assert [(k.slot, k.tab) for k in heart] == [(1, "JAN 9-VAL&AM REPEAT")]


def test_a_calendar_release_with_no_tab_is_still_a_release():
    plan = build.build(SNAP, "S27", ALL, calendar=CAL)
    game_day = by_name(plan.releases)["PRE-RELEASE GAME DAY"]
    assert game_day.date == date(2027, 6, 30) and game_day.tabs == []
    assert not [k for k in plan.links if k.key == game_day.key]


def test_a_tab_the_calendar_has_no_release_for_stands_alone():
    plan = build.build(SNAP, "S27", ALL, calendar=CAL)
    rel = by_name(plan.releases)
    assert rel["MAR 1-GD"].key == "tab-1829344941" and rel["MAR 1-GD"].calendar_id is None
    assert {"kind": "date_not_in_calendar", "release": "MAR 1-GD",
            "date": "2027-03-01"} in plan.problems


def test_a_sale_tab_on_a_calendar_sale_day_is_left_out():
    plan = build.build(SNAP, "S27", ALL, calendar=CAL)
    names = {r.name for r in plan.releases}
    assert "FEB 20&21-SALE" not in names and "JUN 5&6-SALE" not in names
    assert not [p for p in plan.problems if "SALE" in p.get("release", "")]


def test_undated_tabs_stay_and_everything_is_in_date_order():
    plan = build.build(SNAP, "S27", ALL, calendar=CAL)
    assert plan.releases[-1].name == "TBD-ESS NEW" and plan.releases[-1].date is None
    dated = [r.date for r in plan.releases if r.date]
    assert dated == sorted(dated)
    assert [r.sort_order for r in plan.releases] == list(range(len(plan.releases)))


def test_the_calendar_alone_needs_no_sheet():
    plan = build.build(None, "S27", ALL, calendar=CAL)
    assert len(plan.releases) == 23 and plan.links == [] and plan.problems == []


def test_two_calendar_releases_on_one_day():
    two = [{"id": "1", "type": "release", "date": "2027-01-02", "name": "A"},
           {"id": "2", "type": "release", "date": "2027-01-02", "name": "B"}]
    plan = build.build(SNAP, "S27", ALL, calendar=two)
    assert by_name(plan.releases)["A"].tabs == ["JAN 2-NH REPEATS"]
    assert {"kind": "two_calendar_releases", "release": "JAN 2-NH REPEATS",
            "date": "2027-01-02", "calendar_ids": ["1", "2"]} in plan.problems


def test_the_sheet_note_travels_with_the_style():
    plan = build.build(SNAP, "S27", ALL, calendar=CAL)
    notes = {k.style_id: k.sheet_note for k in plan.links if k.sheet_note}
    assert notes[IDS["ANCHOR BACK V COTTON"]] == "TBD STYLE & COLOR"
    assert notes[IDS["FLAG CREW COTTON"]] == "TBD SY"
    assert IDS["AMERICANA V COTTON"] not in notes


def test_a_calendar_release_keeps_its_collections():
    rel = by_name(build.build(None, "S27", ALL, calendar=CAL).releases)
    assert rel["EARLY BIRD RELEASE (LUCKY & EASTER)"].collections == ["LUCKY", "EASTER"]
    assert rel["RELEASE - TBD"].collections == []
