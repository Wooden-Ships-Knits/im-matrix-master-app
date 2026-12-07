"""How the release plan reads: photos, links, the date range, the API body."""
from datetime import date, datetime, timezone

import pytest

from app.release_plan import view

SID = "19p31inHf4FXH5ycHN_OhxXFVd2MJ7a3x2dijmeU9bjQ"

ROW = {  # one release as store.releases() returns it
    "id": 7, "key": "cal-4675", "calendar_id": "4675", "sheet_gid": None,
    "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE",
    "collections": ["VDAY", "AMERICANA"],
    "date": date(2027, 1, 9), "end_date": None, "tentative": False, "cancelled": False,
    "season": "S27", "season_id": 3,
    "styles": [{"slot": 1, "release_collection": "AMERICANA", "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                "collection": "AMERICANA", "photo_url": "/uploads/s27/a.jpg",
                "colors": [{"name": "NAVY", "photo_url": "/uploads/s27/a.jpg"},
                           {"name": "BREAKER WHITE", "photo_url": None}]}],
}


def test_the_main_photo_is_a_colours_only_when_its_name_says_so():
    # ARDEN's main photo is named for its sample colour: that colour gets it.
    arden = [{"name": "BREAKER WHITE", "photo_url": None, "first": True},
             {"name": "SOFT APRICOT", "photo_url": None, "first": False}]
    out = view.colour_photos("/uploads/s27/arden-cropped-crew-cotton_soft-apricot.jpg", arden,
                             {}, "ARDEN CROPPED CREW COTTON", 1)
    assert out == [{"name": "BREAKER WHITE", "photo_url": None},
                   {"name": "SOFT APRICOT",
                    "photo_url": "/uploads/s27/arden-cropped-crew-cotton_soft-apricot.jpg"}]


def test_a_main_photo_that_names_no_colour_is_nobodys():
    # CYNTHIA's main photo is pink (PINK TOFFEE) and named for the style
    # alone. It used to be handed to the first colour, CORNISH BLUE.
    cynthia = [{"name": "CORNISH BLUE", "photo_url": None, "first": True},
               {"name": "PINK TOFFEE", "photo_url": None, "first": False}]
    out = view.colour_photos("/uploads/s27/cynthia-half-sleeve-top-cotton.jpg", cynthia,
                             {}, "CYNTHIA HALF SLEEVE TOP COTTON", 734)
    assert [c["photo_url"] for c in out] == [None, None]
    # Nor is one uploaded in PDM under a random name.
    assert view.colour_photos("/uploads/734-a1b2c3.jpg", cynthia, {},
                              "CYNTHIA HALF SLEEVE TOP COTTON", 734)[0]["photo_url"] is None


def test_a_colours_own_photo_still_wins():
    colors = [{"name": "RED", "photo_url": "/uploads/r.jpg", "first": True}]
    assert view.colour_photos("/uploads/s27/x_red.jpg", colors, {}, "X", 1)[0]["photo_url"] \
        == "/uploads/r.jpg"


def test_slug_spells_names_as_the_bucket_does():
    assert view.slug("BALLET 3/4 SLEEVE TOP COTTON") == "ballet-3-4-sleeve-top-cotton"
    assert view.slug("OH CRAB! CREW COTTON") == "oh-crab-crew-cotton"
    assert view.slug("BREAKER WHITE/KHAKI") == "breaker-white-khaki"


def test_colour_photos_come_from_the_bucket_by_name():
    files = view.colour_files(["s27/colours/beach-v-cotton_mykonos-breaker-white.jpg",
                               "s27/colours/marina-crew-mercer_pale-shale_743.jpg",
                               "s27/colours/marina-crew-mercer_pale-shale.jpg"])
    colors = [{"name": "BREAKER WHITE/KHAKI", "photo_url": None, "first": True},
              {"name": "MYKONOS/BREAKER WHITE", "photo_url": None, "first": False}]
    assert view.colour_photos("/uploads/s27/main.jpg", colors, files,
                              "BEACH V COTTON", 9) == [
        {"name": "BREAKER WHITE/KHAKI", "photo_url": None},
        {"name": "MYKONOS/BREAKER WHITE",
         "photo_url": "/uploads/s27/colours/beach-v-cotton_mykonos-breaker-white.jpg"}]
    # Two MARINA CREW MERCERs in one season: the file with the id is this one's.
    assert view.bucket_photo(files, "MARINA CREW MERCER", "PALE SHALE", 743) \
        == "/uploads/s27/colours/marina-crew-mercer_pale-shale_743.jpg"
    assert view.bucket_photo(files, "MARINA CREW MERCER", "PALE SHALE", 99) \
        == "/uploads/s27/colours/marina-crew-mercer_pale-shale.jpg"
    # A photo uploaded on the SY-AV sheet wins over one found by name.
    own = [{"name": "MYKONOS/BREAKER WHITE", "photo_url": "/uploads/own.jpg", "first": False}]
    assert view.colour_photos(None, own, files, "BEACH V COTTON", 9)[0]["photo_url"] == "/uploads/own.jpg"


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
            "id": "S27:cal-4675", "season": "S27",
            "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE",
            "calendar_id": "4675", "collections": ["VDAY", "AMERICANA"],
            "date": "2027-01-09", "end_date": None, "tentative": False, "cancelled": False,
            "styles": [{
                "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                "collection": "AMERICANA", "slot": 1, "release_collection": "AMERICANA",
                "photo_url": "https://pdm.example.com/uploads/s27/a.jpg",
                "release_photo": None,
                "colors": [
                    {"name": "NAVY", "photo_url": "https://pdm.example.com/uploads/s27/a.jpg"},
                    {"name": "BREAKER WHITE", "photo_url": None}],
                "double_photos": [],
            }],
        }],
    }
    assert view.api_body([], None, "", datetime(2026, 12, 3, tzinfo=timezone.utc))["synced_at"] is None


def test_a_release_photo_is_the_photo_of_the_colour_it_was_tagged_with():
    colors = [{"name": "NAVY", "photo_url": "/uploads/own.jpg", "first": True},
              {"name": "RED", "photo_url": None, "first": False}]
    tagged = {"NAVY": "/uploads/s27/release-plan/group.jpg"}
    out = view.colour_photos(None, colors, {}, "X", 1, tagged)
    assert [c["photo_url"] for c in out] == ["/uploads/s27/release-plan/group.jpg", None]


def test_release_photo_names_are_readable_and_unique():
    a = view.release_photo_name("S27", ["BEACH V COTTON", "HEART TEE COTTON"], "abc123")
    assert a == "s27/release-plan/beach-v-cotton+heart-tee-cotton-abc123.jpg"
    many = view.release_photo_name("S27", [f"STYLE {n}" for n in range(9)], "t")
    assert many.startswith("s27/release-plan/style-0+style-1+style-2+6-more-t")


def test_a_release_photo_keeps_the_type_it_was_stored_as():
    assert view.release_photo_name("S27", ["X"], "t", ".png") == "s27/release-plan/x-t.png"


def test_a_style_goes_under_the_collection_that_contains_its_own():
    assert view.pick_collection("BEACH", ["ESSENTIALS", "BEACH + LAKE"]) == "BEACH + LAKE"
    assert view.pick_collection("AMERICANA", ["VDAY", "AMERICANA"]) == "AMERICANA"
    # The only collection, when nothing matches.
    assert view.pick_collection("SPRING ONE", ["BLOSSOM"]) == "BLOSSOM"
    # Several, none matching: none ("Other").
    assert view.pick_collection("SPRING ONE", ["LUCKY", "EASTER"]) == ""
    assert view.pick_collection(None, []) == ""


def test_a_repeat_colour_photo_comes_after_the_teams_own():
    colours = [{"name": "FLAG", "photo_url": None}, {"name": "NAVY", "photo_url": None}]
    files = view.colour_files(["s27/colours/flag-v-tee-cotton_flag.jpg"])
    out = view.colour_photos(None, colours, files, "FLAG V TEE COTTON", 1, None,
                             {"FLAG": "/uploads/s27/repeats/x.jpg", "NAVY": "/uploads/s27/repeats/y.jpg"})
    assert out == [{"name": "FLAG", "photo_url": "/uploads/s27/colours/flag-v-tee-cotton_flag.jpg"},
                   {"name": "NAVY", "photo_url": "/uploads/s27/repeats/y.jpg"}]
