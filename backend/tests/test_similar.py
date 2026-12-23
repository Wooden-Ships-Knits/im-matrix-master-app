"""The similar-style matching and the base-body groups (app/similar.py).

Pure functions only: nothing here needs the database.
"""
from app import similar


def test_one_body_written_several_ways_is_one_body():
    key = similar.body_key
    assert key("Lobster Striped Crew") == key("Lobster Striped Crew Cotton")
    assert key("Ava Raglan Chunky Crew") == key("Ava Raglan Crew Chunky")
    assert key("STC") == key("STC - 1 cm") == key("STC -1 cm") == key("STC Cotton")
    assert key("Tasha Top + 4cm") == key("Tasha Top")
    assert key("Lobster Crew \n(without bottom rib)") == key("Lobster Crew")
    # A different body stays different.
    assert key("Mini Cameron Crew Chunky") != key("Medium Cameron Crew Chunky")


def test_an_empty_or_placeholder_body_is_no_body():
    for blank in (None, "", "  ", "N", "-", "?"):
        assert similar.body_key(blank) == ""


def test_construction_is_its_parts_in_any_order():
    key = similar.construction_key
    assert key("Jersey + Rib + Intarsia") == key("Jersey + Intarsia + Rib")
    assert key("jersey + intarsia + rib") == key("Jersey + Intarsia + Rib")
    assert key("Jersey + Intarsia") != key("Jersey + Intarsia + Rib")
    assert key("N") == frozenset()


def test_the_icon_is_what_the_name_says_besides_the_garment():
    assert similar.icons_of("HEART CREW LIGHTWEIGHT") == ["HEART"]
    assert similar.icons_of("MINI STARFISH PRINTED CREW CHUNKY COTTON") == ["STARFISH"]
    assert similar.icons_of("FLAG BACK BUTTON CARDI CHUNKY COTTON") == ["FLAG"]
    assert similar.icons_of("OH CRAB! CREW COTTON") == ["CRAB"]
    # Plurals are the same icon.
    assert similar.icons_of("SKULLS 3/4 SLEEVE CREW") == similar.icons_of("SKULL CREW")
    assert similar.icons_of("CREW CHUNKY COTTON") == []


def _style(**kw):
    base = {"based_body": "", "matrix_construction": "", "name": "",
            "has_zipper": False, "has_buttons": False}
    base.update(kw)
    base["_body"] = similar.body_key(base["based_body"])
    base["_con"] = similar.construction_key(base["matrix_construction"])
    base["icons"] = similar.icons_of(base["name"])
    return base


def test_compare_names_what_two_styles_share():
    me = _style(based_body="STC", matrix_construction="Jersey + Intarsia",
                name="HEART CREW LIGHTWEIGHT")
    other = _style(based_body="STC Cotton", matrix_construction="Intarsia + Jersey",
                   name="TEQUILA HEART CREW COTTON")
    got = similar.compare(me, other)
    assert got["on"] == ["base_body", "construction", "icons"]
    assert got["shared_icons"] == ["HEART"]
    assert got["score"] == 4 + 2 + 2


def test_a_trim_counts_only_when_both_have_it():
    me = _style(based_body="Park Button Cardi", has_buttons=True)
    both = _style(based_body="Park Button Cardi", has_buttons=True)
    neither_me = _style(based_body="Perfect Tee")
    neither = _style(based_body="Perfect Tee")
    assert "buttons" in similar.compare(me, both)["on"]
    # Two styles without buttons are not alike for it.
    assert "buttons" not in similar.compare(neither_me, neither)["on"]
    # One with and one without says so: a trim moves the price.
    assert similar.compare(me, _style(based_body="Park Button Cardi"))["differs"] == ["buttons"]


def test_bottom_rib_is_yes_no_or_not_known():
    rib = similar.rib_key
    assert rib("Y") == rib("y ") == rib("Rib 2x2 8.5 cm") == "Y"
    assert rib("N") == rib("no") == "N"
    # A length typed in the wrong box says nothing about the rib.
    assert rib("T: 59 cm") == rib("?") == rib(None) == rib("") == ""


def test_packing_counts_the_rib_only_when_both_say():
    def pk(rib, **kw):
        s = _style(**kw)
        s["_rib"] = similar.rib_key(rib)
        return s
    me = pk("N", based_body="STC", matrix_construction="Jersey + Intarsia")
    same = pk("N", based_body="STC Cotton", matrix_construction="Jersey + Intarsia")
    got = similar.compare_packing(me, same)
    assert got["on"] == ["base_body", "construction", "ribbing"]
    assert got["score"] == 7
    # Not written down on one of them: neither a match nor a difference.
    unknown = similar.compare_packing(me, pk("", based_body="STC"))
    assert unknown["on"] == ["base_body"] and unknown["differs"] == []
    # One with a rib and one without is named.
    assert similar.compare_packing(me, pk("Y", based_body="STC"))["differs"] == ["ribbing"]
