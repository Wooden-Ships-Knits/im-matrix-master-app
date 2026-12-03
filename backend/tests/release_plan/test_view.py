"""How the release plan reads: photos, links, the date range, the API body."""
from datetime import date, datetime, timezone

import pytest

from app.release_plan import view

SID = "19p31inHf4FXH5ycHN_OhxXFVd2MJ7a3x2dijmeU9bjQ"

ROW = {  # one release as store.releases() returns it
    "id": 7, "sheet_gid": 429862976, "name": "JAN 9-VAL&AM REPEAT",
    "date": date(2027, 1, 9), "end_date": None, "tentative": False, "cancelled": False,
    "calendar_ids": ["18339"], "calendar_names": ["V DAY RELEASE / REPEATS AMERICANA RELEASE"],
    "season": "S27", "season_id": 3,
    "styles": [{"slot": 1, "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                "collection": "AMERICANA", "photo_url": "/uploads/s27/a.jpg",
                "colors": [{"name": "NAVY", "photo_url": "/uploads/s27/a.jpg"},
                           {"name": "BREAKER WHITE", "photo_url": None}]}],
}


def test_colour_photos_follow_photo_js():
    colors = [{"name": "NAVY", "photo_url": None},
              {"name": "RED", "photo_url": "/uploads/r.jpg"},
              {"name": "WHITE", "photo_url": None}]
    assert view.colour_photos("/uploads/main.jpg", colors) == [
        {"name": "NAVY", "photo_url": "/uploads/main.jpg"},
        {"name": "RED", "photo_url": "/uploads/r.jpg"},
        {"name": "WHITE", "photo_url": None}]
    assert view.colour_photos(None, colors)[0]["photo_url"] is None


def test_absolute():
    assert view.absolute("/uploads/s27/a.jpg", "https://pdm.example.com/") \
        == "https://pdm.example.com/uploads/s27/a.jpg"
    assert view.absolute("/uploads/a.jpg", "") == "/uploads/a.jpg"
    assert view.absolute(None, "https://pdm.example.com") is None
    assert view.absolute("https://cdn.example.com/x.jpg", "https://pdm.example.com") \
        == "https://cdn.example.com/x.jpg"


@pytest.mark.parametrize("frm,to", [
    (None, "2027-01-01"), ("2027-01-01", None), ("2027-01-01", "nope"),
    ("2027-02-01", "2027-01-01"), ("2027-01-01", "2028-02-06"),
])
def test_bad_ranges(frm, to):
    with pytest.raises(view.InvalidRange):
        view.parse_range(frm, to)


def test_good_range_and_the_400_day_edge():
    assert view.parse_range("2027-01-01", "2027-06-30") == (date(2027, 1, 1), date(2027, 6, 30))
    assert view.parse_range("2027-01-01", "2028-02-05")[1] == date(2028, 2, 5)


def test_sheet_id_from_a_link_or_bare():
    assert view.sheet_id(f"https://docs.google.com/spreadsheets/d/{SID}/edit?gid=910823523#gid=910823523") == SID
    assert view.sheet_id(f"  {SID} ") == SID
    assert view.sheet_id("https://example.com/not-a-sheet") is None
    assert view.sheet_id("") is None
    assert view.sheet_url(SID) == f"https://docs.google.com/spreadsheets/d/{SID}/edit"


def test_api_body():
    body = view.api_body([ROW], datetime(2026, 12, 3, 1, 50, 12, tzinfo=timezone.utc),
                         "https://pdm.example.com",
                         datetime(2026, 12, 3, 2, 15, tzinfo=timezone.utc))
    assert body == {
        "generated_at": "2026-12-03T02:15:00Z",
        "synced_at": "2026-12-03T01:50:12Z",
        "date_time_zone": "America/New_York",
        "releases": [{
            "id": "S27:429862976", "season": "S27", "name": "JAN 9-VAL&AM REPEAT",
            "calendar_names": ["V DAY RELEASE / REPEATS AMERICANA RELEASE"],
            "date": "2027-01-09", "end_date": None, "tentative": False, "cancelled": False,
            "styles": [{
                "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                "collection": "AMERICANA", "slot": 1,
                "photo_url": "https://pdm.example.com/uploads/s27/a.jpg",
                "colors": [
                    {"name": "NAVY", "photo_url": "https://pdm.example.com/uploads/s27/a.jpg"},
                    {"name": "BREAKER WHITE", "photo_url": None}],
            }],
        }],
    }
    assert view.api_body([], None, "", datetime(2026, 12, 3, tzinfo=timezone.utc))["synced_at"] is None
