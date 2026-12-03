"""Tests for dashboard edits (no Salesforce)."""
import dataclasses

import pandas as pd
import pytest

from im2sf.edits import EditError, apply_edits, clean_value, current_value, index_products, resolve
from im2sf.season import load_season
from test_upload import FAMILY, NAME, SKU, STANDARD, templates


def test_linked_columns_resolve_to_one_field():
    assert resolve("step2", "UnitPrice") == ("price", None)
    assert resolve("step3", "UnitPrice", "F27 Wholesale") == ("price", None)
    assert resolve("step4", "KUGO2P__STANDARDPRICE__C") == ("price", None)
    assert resolve("step1", "DESCRIPTION") == ("status", None)
    assert resolve("step4", "NAME") == ("name", None)
    assert resolve("step4", "COLOR__C") == ("step4.COLOR__C", None)
    assert resolve("step3", "ISACTIVE", "F27 Wholesale") == ("step3.ISACTIVE", "F27 Wholesale")


@pytest.mark.parametrize("step,column", [
    ("step1", "SKU__C"), ("step1", "FAMILY"), ("step1", "ID"), ("step1", "SHOPIFY__C"),
    ("step1", "PRODUCTCODE"), ("step3", "PRICEBOOK2ID"), ("step4", "KUGO2P__PRODUCTFAMILY__C"),
])
def test_keys_ids_and_derived_columns_are_not_editable(step, column):
    with pytest.raises(EditError):
        resolve(step, column)


def test_unknown_column_and_step3_row_without_pricebook_are_refused():
    with pytest.raises(EditError):
        resolve("step1", "NOT_A_COLUMN")
    with pytest.raises(EditError):
        resolve("step3", "ISACTIVE")
    with pytest.raises(EditError):
        resolve("step9", "NAME")


def test_values_are_checked_and_normalised():
    assert clean_value("price", "65") == 65
    assert isinstance(clean_value("price", "65"), int)
    assert clean_value("price", "64,5") == 64.5
    assert clean_value("status", "Shopify Only") == "Shopify Only"
    assert clean_value("step2.ISACTIVE", "FALSE") is False
    assert clean_value("step4.COLOR__C", "  BLACK ") == "BLACK"
    assert clean_value("step4.COLOR__C", "") is None


@pytest.mark.parametrize("field,value,expected", [
    ("status", " 000 Only", "000 Only"),
    ("step2.ISACTIVE", "YA", True),
    ("step2.ISACTIVE", "0", False),
    ("step1.STYLE__C", "X" * 50, "X" * 50),
    ("step4.BOMLM__C", "X" * 20, "X" * 20),
    ("name", "X" * 80, "X" * 80),
])
def test_boundary_values_are_accepted(field, value, expected):
    assert clean_value(field, value) == expected


@pytest.mark.parametrize("field,value", [
    ("price", "abc"), ("price", 0), ("price", ""), ("price", "-5"), ("price", "nan"), ("price", "inf"),
    ("status", "Online"), ("name", ""), ("name", "X" * 81),
    ("step1.STYLE__C", "X" * 51), ("step4.BOMLM__C", "X" * 21),
    ("step4.LT_FIN__C", "lama"), ("step4.LT_FIN__C", "-inf"),
    ("step4.PACKING_VOLUME__C", "-1"),
    ("step2.ISACTIVE", ""), ("step2.ISACTIVE", "yes"),
])
def test_invalid_values_are_refused(field, value):
    with pytest.raises(EditError):
        clean_value(field, value)


@pytest.mark.parametrize("field,value,message", [
    ("price", "abc", "Harga harus berupa angka"),
    ("price", "-5", "Harga tidak boleh negatif"),
    ("price", 0, "Harga harus lebih dari 0"),
    ("name", "", "Nama tidak boleh kosong"),
    ("name", "X" * 81, "Nama maksimal 80 karakter"),
    ("status", "Online", "Status gudang harus salah satu dari"),
    ("step4.PACKING_VOLUME__C", "-1", "PACKING_VOLUME__C tidak boleh negatif"),
    ("step2.ISACTIVE", "", "ISACTIVE harus TRUE atau FALSE"),
])
def test_error_messages_use_field_labels(field, value, message):
    with pytest.raises(EditError, match=message):
        clean_value(field, value)


F27 = load_season("F27")
# F26-style: every status priced, plus a collection pricebook (F27 has neither).
SEASON = dataclasses.replace(F27, pricebooks={**F27.pricebooks, "collections": {"ESSENTIALS": "F27 - Essentials"},
                                              "priced_statuses": None})
KEY = f"{SKU} | {FAMILY}"


def edit(field, value, pricebook=None):
    return {"key": KEY, "field": field, "pricebook": pricebook, "value": value}


def rows(t, step):
    return t["ESSENTIALS"][step].to_dict("records")


def test_price_edit_changes_every_linked_price_and_leaves_the_input_alone():
    original = templates(price=72)
    original["ESSENTIALS"]["step4"].at[0, "KUGO2P__STANDARDPRICE__C"] = 72
    edited = apply_edits(original, [edit("price", 65)], SEASON)
    assert [r["UnitPrice"] for r in rows(edited, "step2") + rows(edited, "step3")] == [65, 65, 65]
    assert rows(edited, "step4")[0]["KUGO2P__STANDARDPRICE__C"] == 65
    assert rows(original, "step2")[0]["UnitPrice"] == 72
    assert rows(original, "step4")[0]["KUGO2P__STANDARDPRICE__C"] == 72


def test_status_edit_moves_the_product_out_of_and_back_into_wholesale():
    shop = apply_edits(templates(status="000+Shopify"), [edit("status", "Shopify Only")], SEASON)
    assert rows(shop, "step1")[0]["SHOPIFY__C"] == "Y"
    assert [r["PRICEBOOK2ID"] for r in rows(shop, "step3")] == ["F27 - Essentials"]
    only = apply_edits(shop, [edit("status", "000 Only")], SEASON)
    assert rows(only, "step1")[0]["SHOPIFY__C"] is None
    assert sorted(r["PRICEBOOK2ID"] for r in rows(only, "step3")) == ["F27 - Essentials", "F27 Wholesale"]
    assert {r["UnitPrice"] for r in rows(only, "step3")} == {72}


def test_name_edit_renames_the_product_in_every_step():
    edited = apply_edits(templates(), [edit("name", "ALIANA CARDI COTTON-BLACK-X/S")], SEASON)
    for step in ("step1", "step2", "step3", "step4"):
        assert {r["NAME"] for r in rows(edited, step)} == {"ALIANA CARDI COTTON-BLACK-X/S"}


def test_price_then_status_then_name_in_one_batch_stay_consistent():
    edits = [edit("name", "NEW NAME-BLACK-X/S"), edit("status", "Shopify Only"), edit("price", 60)]
    edited = apply_edits(templates(status="000 Only"), edits, SEASON)
    assert [(r["PRICEBOOK2ID"], r["UnitPrice"], r["NAME"]) for r in rows(edited, "step3")] == [
        ("F27 - Essentials", 60, "NEW NAME-BLACK-X/S")]


def test_plain_fields_change_only_their_cell():
    edited = apply_edits(templates(), [edit("step4.COLOR__C", "JET BLACK"),
                                       edit("step3.ISACTIVE", False, "F27 Wholesale")], SEASON)
    assert rows(edited, "step4")[0]["COLOR__C"] == "JET BLACK"
    assert [(r["PRICEBOOK2ID"], r["ISACTIVE"]) for r in rows(edited, "step3")] == [
        ("F27 - Essentials", True), ("F27 Wholesale", False)]


def test_price_for_a_product_without_price_adds_its_price_rows():
    unpriced = templates()
    unpriced["ESSENTIALS"]["step4"].at[0, "KUGO2P__STANDARDPRICE__C"] = 72
    for step in ("step2", "step3"):
        unpriced["ESSENTIALS"][step] = unpriced["ESSENTIALS"][step].iloc[0:0]
    edited = apply_edits(unpriced, [edit("price", 70)], SEASON)
    assert rows(edited, "step4")[0]["KUGO2P__STANDARDPRICE__C"] == 70
    assert [(r["PRICEBOOK2ID"], r["UnitPrice"], r["NAME"]) for r in rows(edited, "step2")] == [(STANDARD, 70, NAME)]
    assert sorted(r["PRICEBOOK2ID"] for r in rows(edited, "step3")) == ["F27 - Essentials", "F27 Wholesale"]


def test_row_edit_on_a_wholesale_row_removed_by_a_status_edit_is_skipped():
    edits = [edit("step3.ISACTIVE", False, "F27 Wholesale"), edit("status", "Shopify Only")]
    edited = apply_edits(templates(status="000+Shopify"), edits, SEASON)
    assert [(r["PRICEBOOK2ID"], r["ISACTIVE"]) for r in rows(edited, "step3")] == [("F27 - Essentials", True)]


def test_row_edit_runs_after_a_status_edit_that_adds_its_wholesale_row():
    shop_only = templates(status="Shopify Only")
    shop_only["ESSENTIALS"]["step3"] = shop_only["ESSENTIALS"]["step3"].iloc[:1]  # no Wholesale row
    edits = [edit("step3.ISACTIVE", False, "F27 Wholesale"), edit("status", "000 Only")]
    edited = apply_edits(shop_only, edits, SEASON)
    assert [(r["PRICEBOOK2ID"], r["ISACTIVE"]) for r in rows(edited, "step3")] == [
        ("F27 - Essentials", True), ("F27 Wholesale", False)]


def f27_templates(status):
    """One product as the F27 build makes it: Standard + Wholesale for 000, no price row for Shopify Only."""
    t = templates(status=status)
    steps = t["ESSENTIALS"]
    steps["step4"].at[0, "KUGO2P__STANDARDPRICE__C"] = 72
    steps["step3"] = steps["step3"][steps["step3"]["PRICEBOOK2ID"] == "F27 Wholesale"]
    if status == "Shopify Only":
        steps["step2"], steps["step3"] = steps["step2"].iloc[0:0], steps["step3"].iloc[0:0]
    return t


def test_f27_status_edit_to_shopify_only_drops_the_standard_and_wholesale_price():
    edited = apply_edits(f27_templates("000 Only"), [edit("status", "Shopify Only")], F27)
    assert rows(edited, "step1")[0]["SHOPIFY__C"] == "Y"
    assert rows(edited, "step2") == [] and rows(edited, "step3") == []
    assert rows(edited, "step4")[0]["KUGO2P__STANDARDPRICE__C"] == 72


def test_f27_status_edit_from_shopify_only_adds_both_prices_from_step4():
    edits = [edit("price", 65), edit("status", "000+Shopify")]
    edited = apply_edits(f27_templates("Shopify Only"), edits, F27)
    assert [(r["PRICEBOOK2ID"], r["UnitPrice"]) for r in rows(edited, "step2")] == [(STANDARD, 65)]
    assert [(r["PRICEBOOK2ID"], r["UnitPrice"]) for r in rows(edited, "step3")] == [("F27 Wholesale", 65)]


def test_f27_price_edit_on_shopify_only_adds_no_price_rows():
    edited = apply_edits(f27_templates("Shopify Only"), [edit("price", 65)], F27)
    assert rows(edited, "step2") == [] and rows(edited, "step3") == []
    assert rows(edited, "step4")[0]["KUGO2P__STANDARDPRICE__C"] == 65


def test_f27_status_edit_between_000_statuses_keeps_the_prices():
    edited = apply_edits(f27_templates("000 Only"), [edit("status", "000+Shopify")], F27)
    assert [r["PRICEBOOK2ID"] for r in rows(edited, "step2") + rows(edited, "step3")] == [STANDARD, "F27 Wholesale"]


def test_f27_row_edit_on_a_standard_price_removed_by_a_status_edit_is_skipped():
    edits = [edit("step2.ISACTIVE", False), edit("status", "Shopify Only")]
    edited = apply_edits(f27_templates("000 Only"), edits, F27)
    assert rows(edited, "step2") == []


OTHER = "OTHER CARDI-BLACK-X/S"
OTHER_KEY = f"OTHER | {FAMILY}"


def two_products():
    """templates() with a second product (SKU OTHER) in the same collection."""
    t = templates()
    for step, df in t["ESSENTIALS"].items():
        second = df.copy()
        second["NAME"] = OTHER
        if step == "step1":
            second["SKU__C"] = "OTHER"
        t["ESSENTIALS"][step] = pd.concat([df, second], ignore_index=True).astype(object)
    return t


def test_renaming_to_another_products_name_is_refused():
    with pytest.raises(EditError, match=f"Nama {OTHER} sudah dipakai produk lain di collection ESSENTIALS"):
        apply_edits(two_products(), [edit("name", OTHER)], SEASON)


def test_swapping_two_product_names_in_one_call_works():
    swap = [edit("name", OTHER), {**edit("name", NAME), "key": OTHER_KEY}]
    edited = apply_edits(two_products(), swap, SEASON)
    assert [r["NAME"] for r in rows(edited, "step1")] == [OTHER, NAME]
    assert [r["NAME"] for r in rows(edited, "step2")] == [OTHER, NAME]
    assert [r["NAME"] for r in rows(edited, "step3")] == [OTHER, OTHER, NAME, NAME]
    assert [r["NAME"] for r in rows(edited, "step4")] == [OTHER, NAME]


def test_duplicate_names_already_in_the_im_do_not_block_other_edits():
    t = two_products()
    t["ESSENTIALS"]["step1"].at[1, "NAME"] = NAME
    edited = apply_edits(t, [edit("step1.STYLE__C", "NEW STYLE")], SEASON)
    assert rows(edited, "step1")[0]["STYLE__C"] == "NEW STYLE"


@pytest.mark.parametrize("field", ["step9.NAME", "step4.NOT_A_COLUMN", "bogus"])
def test_unknown_step_or_column_is_refused(field):
    with pytest.raises(EditError):
        apply_edits(templates(), [edit(field, "x")], SEASON)


def test_current_value_of_an_unknown_product_is_refused():
    t = templates()
    with pytest.raises(EditError):
        current_value(t, index_products(t), {**edit("price", None), "key": "NOPE | F27 - ESSENTIALS"})


def test_current_value_reads_what_the_im_gives():
    t = templates(price=72)
    index = index_products(t)
    assert current_value(t, index, edit("price", None)) == 72
    assert current_value(t, index, edit("status", None)) == "000+Shopify"
    assert current_value(t, index, edit("step3.ISACTIVE", None, "F27 Wholesale")) is True


def test_unknown_product_is_refused():
    with pytest.raises(EditError):
        apply_edits(templates(), [{**edit("price", 60), "key": "NOPE | F27 - ESSENTIALS"}], SEASON)
