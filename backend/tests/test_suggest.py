"""The similar styles suggested on ProtoTap (app/suggest.py). Pure functions
only: nothing here needs the database."""
from app import suggest


def row(id, name, season="F26", at=57, **kw):
    return {"id": id, "name": name, "season": season, "season_number": at, "product_id": kw.pop("product", id),
            "image_path": None, "based_body": "", "gauge": "", "yarn_type": "", "sleeve_category": "",
            "lebar_cm": None, "tinggi_cm": None, **kw}


FORM = {"name": "HEART TEST", "based_body": "Ava Crew Cotton", "yarn_type": "YCA", "gauge": ["3B", "3GG"],
        "sleeve_category": "Inset", "lebar_cm": 54, "tinggi_cm": 58}


def test_each_thing_shared_is_named_strongest_first():
    past = row(1, "HEART CREW COTTON", based_body="Ava Crew", gauge="3B+3GG+Stamp", sleeve_category="inset ",
               lebar_cm=55.5, tinggi_cm=57)
    got = suggest.compare(suggest.asked(FORM), past)
    assert got == {"on": ["base_body", "icons", "yarn", "gauge", "sleeve", "size"], "shared_icons": ["HEART"], "score": 13}


def test_an_empty_box_matches_nothing():
    assert suggest.compare(suggest.asked({}), row(1, "PLAIN CREW"))["on"] == []
    assert suggest.best({"gauge": [], "sleeve_category": "-"}, [row(1, "PLAIN CREW", sleeve_category="-")]) == []


def test_yarn_gauge_and_sleeve_only_together():
    alike = row(1, "PLAIN CREW COTTON", gauge="3B + 3GG", sleeve_category="Inset")
    assert [m["id"] for m in suggest.best(FORM, [alike])] == [1]
    assert suggest.best({**FORM, "sleeve_category": ""}, [alike]) == []


def test_the_base_body_comes_first_and_a_garment_once():
    rows = [row(1, "PLAIN CREW COTTON", gauge="3B + 3GG", sleeve_category="Inset"),
            row(2, "OLD AVA COTTON", "F25", 55, based_body="Ava Crew", product=9),
            row(3, "NEW AVA COTTON", "S26", 56, based_body="Ava Crew", product=9)]
    assert [m["id"] for m in suggest.best(FORM, rows)] == [3, 1]


def test_the_yarn_is_read_off_the_name_as_the_page_does():
    kind = suggest.yarn_kind
    assert [kind("A CREW COTTON"), kind("A MERCER"), kind("A CREW"), kind("A", "YST+Poodle"), kind("A COTTON", "YP")] == [
        "cotton", "mercer", "grassy", "poodle", "poodle"]
    blend = {"yarn_type": "YTX", "based_body": "Ava"}
    assert suggest.compare(suggest.asked(blend), row(1, "A", yarn_type="YTX"))["on"] == ["yarn"]
