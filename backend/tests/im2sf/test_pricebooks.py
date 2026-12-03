"""Tests for the season pricebook check (no Salesforce connection)."""
import dataclasses

from im2sf.pricebooks import CREATED, DUPLICATE, FAILED, FOUND, INACTIVE, MISSING, ensure_pricebooks
from im2sf.season import load_season, title_case

F27 = load_season("F27")
# F26-style: a pricebook per collection besides Wholesale (F27 itself has none).
SEASON = dataclasses.replace(F27, pricebooks={
    **F27.pricebooks, "collections": {c: f"F27 - {title_case(c)}" for c in F27.collections}})
STANDARD = {"Id": "01s90000000I8B4AAK", "Name": "Standard Price Book", "IsActive": True, "IsStandard": True}


def book(name, sf_id, active=True):
    return {"Id": sf_id, "Name": name, "IsActive": active, "IsStandard": False}


class FakeSF:
    def __init__(self, records):
        self.records = records
        self.created = []
        self.Pricebook2 = self

    def query_all(self, soql):
        return {"records": self.records}

    def create(self, data):
        self.created.append(data)
        return {"success": True, "id": f"01sNEW{len(self.created)}"}


def status(check, name):
    return next(r["status"] for r in check.rows if r["pricebook"] == name)


def test_dry_run_reports_missing_and_writes_nothing():
    sf = FakeSF([STANDARD])
    check = ensure_pricebooks(sf, SEASON)
    assert status(check, "Standard Price Book") == FOUND
    assert status(check, "F27 Wholesale") == MISSING
    assert not check.ok and sf.created == []


def test_apply_creates_only_missing_pricebooks():
    sf = FakeSF([STANDARD, book("F27 Wholesale", "01sW")])
    check = ensure_pricebooks(sf, SEASON, apply=True)
    assert status(check, "F27 Wholesale") == FOUND
    assert [c["Name"] for c in sf.created] == ["F27 - Essentials", "F27 - Game Day", "F27 - Fall", "F27 - Luxe"]
    assert all(c["IsActive"] for c in sf.created)
    assert status(check, "F27 - Fall") == CREATED
    assert check.ok and check.ids["F27 Wholesale"] == "01sW"


def test_f27_has_only_the_wholesale_pricebook():
    sf = FakeSF([STANDARD])
    check = ensure_pricebooks(sf, F27, apply=True)
    assert [c["Name"] for c in sf.created] == ["F27 Wholesale"]
    assert [r["pricebook"] for r in check.rows] == ["Standard Price Book", "F27 Wholesale"]


def test_name_match_ignores_case():
    sf = FakeSF([STANDARD, book("F27 wholesale", "01sW")])
    check = ensure_pricebooks(sf, SEASON, apply=True)
    assert status(check, "F27 Wholesale") == FOUND
    assert "F27 Wholesale" not in [c["Name"] for c in sf.created]


def test_duplicate_and_inactive_block_without_guessing():
    sf = FakeSF([STANDARD, book("F27 Wholesale", "01sA"), book("F27 Wholesale", "01sB"),
                 book("F27 - Fall", "01sF", active=False)])
    check = ensure_pricebooks(sf, SEASON, apply=True)
    assert status(check, "F27 Wholesale") == DUPLICATE
    assert status(check, "F27 - Fall") == INACTIVE
    assert not check.ok
    assert "F27 Wholesale" not in check.ids and "F27 Wholesale" not in [c["Name"] for c in sf.created]


def test_pricebook_names_follow_earlier_seasons(tmp_path):
    import json
    from pathlib import Path
    data = json.loads((Path(__file__).resolve().parent.parent / "seasons" / "F27.json").read_text())
    data["collections"] = {"ESSENTIALS COTTON": ["COTTON"], "GAME DAY": ["GRASSY & COTTON"]}
    data["families"] = {}

    def season(pricebooks):
        path = tmp_path / "S.json"
        path.write_text(json.dumps({**data, "pricebooks": pricebooks}))
        return load_season(path).pricebooks

    derived = season({"standard_id": "01s"})
    assert derived["wholesale"] == "F27 Wholesale"
    assert derived["collections"] == {"ESSENTIALS COTTON": "F27 - Essentials Cotton", "GAME DAY": "F27 - Game Day"}
    assert season({"standard_id": "01s", "collections": {}})["collections"] == {}
    written = {"ESSENTIALS COTTON": "X", "GAME DAY": "Y"}
    assert season({"standard_id": "01s", "wholesale": "W", "collections": written}) == \
        {"standard_id": "01s", "wholesale": "W", "collections": written}


def test_standard_id_mismatch_blocks():
    sf = FakeSF([{**STANDARD, "Id": "01sOTHER"}])
    check = ensure_pricebooks(sf, SEASON)
    assert status(check, "Standard Price Book") == MISSING
    assert not check.ok


def test_a_create_that_raises_is_a_failed_row_and_earlier_ones_still_count():
    class Flaky(FakeSF):
        def create(self, data):
            if self.created:
                raise RuntimeError("timeout")
            return super().create(data)

    sf = Flaky([STANDARD, book("F27 Wholesale", "01sW")])
    check = ensure_pricebooks(sf, SEASON, apply=True)
    assert status(check, "F27 - Essentials") == CREATED
    assert status(check, "F27 - Game Day") == FAILED
    row = next(r for r in check.rows if r["pricebook"] == "F27 - Game Day")
    assert "timeout" in row["note"] and row["id"] == ""
    assert not check.ok and "F27 - Essentials" in check.ids and "F27 - Game Day" not in check.ids


def test_swatch_season_is_priced_like_f27_products():
    # PPIC, 16 Nov 2026: swatches get the same pricebooks as products (Shopify Only none).
    swatch = load_season("F27-SWATCH")
    assert swatch.pricebooks["priced_statuses"] == F27.pricebooks["priced_statuses"]
    assert swatch.pricebooks["wholesale"] == F27.pricebooks["wholesale"]
