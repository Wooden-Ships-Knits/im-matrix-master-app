"""Tests for the build stage.

Run: python -m pytest tests -q
The F26 regression test needs ex/F26 IM MASTER.xlsx and the FALL templates in
the folders 1–4 next to this project; it is skipped when they are missing.
"""
import json
from pathlib import Path

import openpyxl
import pandas as pd
import pytest

import im2sf.build as build_module
from im2sf.build import build, skip_error_products
from im2sf.templates import PRICEBOOK_COLUMNS, STEP1_COLUMNS, STEP4_COLUMNS, step4_columns

# backend/: the package and its seasons sit two folders up from this file (UPLOADS FALL had tests/ at the root)
PROJECT = Path(__file__).resolve().parents[2]
TEMPLATES = PROJECT.parent
F27 = json.loads((PROJECT / "seasons" / "F27.json").read_text())

BOM = [h for n in range(1, 12) for h in (f"C{n}Y%", f"C{n} ENDS", "COLOR 4" if n == 4 else f"COLOR{n}")]
HEADERS = [
    "CAT", "SEASON", "CONTENT", "GAUCE", "STYLE", "#", "WHS", "DESCRIPTION",
    "FINAL FINISHING CATEGORY", "CONSTRUCTION", "COMPOSITION & CARE LABEL", *BOM,
    "WS TAG COLOR\n(Note - Tag color untuk style striped hanya STRIPE tanpa D)", "WHS",
    "DISTRIBUTION WT ", "MINUTES PER PC PER MACHINE IN PROD LINE", "ACTUAL WT LBS / ITEM",
    "FINISHED VOLUMETRIC LBS / ITEM", "CEK POLA", "LINK", "QC LINK", "FINISHING", "QC FINISHING",
    "LABEL SEWING: LOGO & CONTENT", "STEAM", "QC PRE", "STAMP", "QC FINAL",
    "RECEIVING COST IN BALI TO UPDATE IN SF", "DUTY CATEG", "TARIFF CATEGORY",
    "WHLS LINE PRICE - USA", "Packing Volume (ener in SF)", "REPS COLOR",
]


LINK_25 = "=(25/60)*($FF$53*$FF$52)"


def product(style, size, color, number=903, gauge=2, price=70, whs=None, link=LINK_25, stamp=None, c1="0.5"):
    row = {h: None for h in HEADERS}
    row.update({
        "CAT": "K", "SEASON": 59, "CONTENT": "Y", "GAUCE": gauge, "STYLE": "W", "#": number,
        "DESCRIPTION": f"{style} - {size}", "CONSTRUCTION": "MACHINE KNIT",
        "COMPOSITION & CARE LABEL": "XBIG76A12M12W GRE-XS", "C1Y%": c1, "C1 ENDS": 3, "COLOR1": "YST BLACK",
        "DISTRIBUTION WT ": 0.4, "MINUTES PER PC PER MACHINE IN PROD LINE": 54, "LINK": link, "STAMP": stamp,
        "WHLS LINE PRICE - USA": price, "Packing Volume (ener in SF)": 0.7,
    })
    row[HEADERS[HEADERS.index("DISTRIBUTION WT ") - 2]] = color   # WS TAG COLOR
    row[HEADERS[HEADERS.index("DISTRIBUTION WT ") - 1]] = whs     # second WHS
    return row


def status(style, size, label, finishing=None, number=903):
    row = product(style, size, None, number=number)
    suffix = f" - {finishing}" if finishing else ""
    row["DESCRIPTION"] = f"{style} - {size} - {label}{suffix}"
    if finishing:
        row["FINAL FINISHING CATEGORY"] = finishing
    return row


def label(text):
    row = {h: None for h in HEADERS}
    row["DESCRIPTION"] = text
    return row


# The WHS column a colour row gets when a test does not say otherwise: the one matching its status row.
LABEL_WHS = {"000 ONLY": "000", "BOTH WHS": "BOTH", "SHOPIFY ONLY": "SY"}


def style_block(style, label_text, colors, finishing="FAH", whs=None, **kw):
    rows = []
    for size in ("X/S", "S/M", "M/L", "X/L"):
        rows += [product(style, size, c, whs=(whs or {}).get(c, LABEL_WHS.get(label_text)), **kw) for c in colors]
        rows.append(status(style, size, label_text, finishing if size == "M/L" else None, kw.get("number", 903)))
    return rows


def write_im(path, rows, headers=HEADERS, sheet="F27", junk=True):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = sheet
    if junk:
        ws.append(["IM MASTER F27"])      # junk above the header, like the real IM
        ws.append([])
    ws.append(headers)
    for row in rows:
        ws.append([row.get(h) for h in headers])
    wb.save(path)


def season_file(tmp_path, **overrides):
    data = {**F27, "collections": {"ESSENTIALS": ["COTTON"], "FALL": ["FALL", "HALLOWEEN"]}, "families": {},
            "pricebooks": {"standard_id": F27["pricebooks"]["standard_id"],  # F26-style: every status priced
                           "collections": {"ESSENTIALS": "F27 - Essentials", "FALL": "F27 - Fall"}},
            **overrides}
    path = tmp_path / "TEST.json"
    path.write_text(json.dumps(data))
    return path


def sample_rows():
    return (
        style_block("ALIANA CARDI COTTON", "BOTH WHS", ["BLACK", "OLIVE / CHARCOAL"], number=105,
                    whs={"BLACK": "000"})
        + [label("COTTON"), label("ESSENTIALS -")]
        + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
        + [label("FALL")]
        + style_block("BOO CREW CHUNKY", "SHOPIFY ONLY", ["BLACK"], number=12, gauge="2J", c1="x",
                      stamp="=((2+2)/60)*($FP$53*$FP$52)")
        + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
        + [label("HALLOWEEN"), label("FALL")]
        + [label("WS COLLECTION")]
        + [label("SPOOKY")]  # after the stop marker: ignored
    )


@pytest.fixture
def built(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    return build(season_file(tmp_path), im, output_root=tmp_path / "out")


def test_synthetic_build_passes(built):
    assert built.ok, built.issues.frame().to_string()
    assert list(built.templates) == ["ESSENTIALS", "FALL"]


def test_style_with_dashes_stays_whole(built):
    step1 = built.templates["FALL"]["step1"]
    jack = step1[step1["STYLE__C"].str.startswith("JACK")].iloc[0]
    assert jack["NAME"] == "JACK-O-LANTERN CREW CHUNKY-PURE SNOW/CANDY CORN-X/S"
    assert jack["STYLE__C"] == "JACK-O-LANTERN CREW CHUNKY"
    assert jack["SKU__C"] == "K59Y2W903-PURE SNOW/CANDY CORN-X/S"


def test_step1_rules(built):
    step1 = built.templates["ESSENTIALS"]["step1"]
    assert list(step1.columns) == STEP1_COLUMNS
    assert step1["NAME"].tolist()[:4] == [f"ALIANA CARDI COTTON-BLACK-{s}" for s in ("X/S", "S/M", "M/L", "X/L")]
    olive = step1[step1["NAME"] == "ALIANA CARDI COTTON-OLIVE/CHARCOAL-X/S"].iloc[0]
    black = step1[step1["NAME"] == "ALIANA CARDI COTTON-BLACK-X/S"].iloc[0]
    assert (olive["DESCRIPTION"], olive["SHOPIFY__C"]) == ("000+Shopify", "Y")
    assert (black["DESCRIPTION"], black["SHOPIFY__C"]) == ("000 Only", None)  # WHS mark wins
    assert olive["FINISHINGCATEGORY__C"] == "FAH"  # from the M/L status row, applied to every size
    assert olive["PRODUCTCODE"] == "K59Y2W105" and olive["FAMILY"] == "F27 - ESSENTIALS"
    assert olive["ISACTIVE"] is True and olive["ISDELETED"] is False


def test_pricebooks(built):
    fall = built.templates["FALL"]
    assert list(fall["step2"].columns) == PRICEBOOK_COLUMNS
    assert set(fall["step2"]["PRICEBOOK2ID"]) == {F27["pricebooks"]["standard_id"]}
    step3 = fall["step3"]
    # BOO is Shopify Only: in the collection pricebook, not in Wholesale.
    assert step3[step3["PRICEBOOK2ID"] == "F27 Wholesale"]["NAME"].str.startswith("JACK").all()
    assert len(step3[step3["PRICEBOOK2ID"] == "F27 - Fall"]) == len(fall["step2"]) == 8


def test_duplicate_listing_merges_subgroups(built):
    step4 = built.templates["FALL"]["step4"]
    jack = step4[step4["STYLE__C"].str.startswith("JACK")]
    assert len(jack) == 4
    assert set(jack["SUBGROUP__C"]) == {"FALL/HALLOWEEN"}


def test_step4_rules(built):
    step4 = built.templates["FALL"]["step4"]
    assert list(step4.columns) == step4_columns(40)   # F27 sends BOM1–40 (user, 19 Nov 2026)
    boo = step4[step4["NAME"] == "BOO CREW CHUNKY-BLACK-X/S"].iloc[0]
    assert boo["KUGO2P__PRODUCTCODE__C"] == "K59Y2JW012"
    assert boo["BOM1QTY__C"] == 0            # a yarn with C1Y% "x" is a repeat: 0, not its ply (20 Nov 2026)
    assert boo["LT_K3GB__C"] == 54           # gauge 2J counts as 2
    assert boo["LT_LK1__C"] == 25            # number in front of /60 in the formula
    assert boo["LT_EMB__C"] == 4             # "(2+2)/60" is summed
    assert boo["LT_FIN__C"] is None          # empty cell stays empty
    assert boo["LT_LK2__C"] is None
    assert boo["BOMHT__C"] == "#3 HORSE/#4 DESERT"
    jack = step4[step4["STYLE__C"].str.startswith("JACK")].iloc[0]
    assert jack["BOM1QTY__C"] == pytest.approx(0.5 * 0.4)


def test_output_files_and_report(built):
    files = sorted(p.relative_to(built.run_dir).as_posix() for p in built.run_dir.rglob("*.xlsx"))
    assert "Step_1/Upload Product ESSENTIALS.xlsx" in files
    assert "Step_4/Upload Additional Product Info FALL.xlsx" in files
    assert "laporan_validasi.xlsx" in files
    saved = pd.read_excel(built.run_dir / "Step_3" / "Upload Pricebook FALL.xlsx")
    assert list(saved.columns) == PRICEBOOK_COLUMNS


def test_minutes_from_formula_shapes():
    from im2sf.reader import minutes_from_formula
    assert minutes_from_formula("=(16/60)*($FE$53*$FE$52)") == 16
    assert minutes_from_formula("=((4+6)/60)*($FP$53*$FP$52)") == 10
    assert minutes_from_formula("=(6+8)/60*($FP$53*$FP$52)") == 14
    assert minutes_from_formula("=(2.5/60)*($FL$53*$FL$52)") == 2.5
    assert minutes_from_formula("=+CQ55+7") is None


def test_typed_number_without_multiplier_is_a_warning(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    for row in rows:
        if row.get("LINK") == LINK_25:
            row["LINK"] = 16046   # a value instead of the formula; no rows 52/53 above the header here
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert result.ok
    assert "LT_TIDAK_TERBACA" in set(result.issues.frame()["KODE"])
    assert result.templates["FALL"]["step4"]["LT_LK1__C"].isna().all()


def test_duplicate_price_column_is_an_error(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    headers = HEADERS + ["WHLS LINE PRICE - USA"]
    write_im(im, sample_rows(), headers)   # the second column repeats the same header
    # A plain name (F27.json now pins the first column, HJ) leaves the choice open.
    unpinned = {**F27["columns"], "price": ["WHLS LINE PRICE - USA"]}
    result = build(season_file(tmp_path, columns=unpinned), im, output_root=tmp_path / "out")
    assert not result.ok
    found = result.issues.frame()
    assert "KOLOM_GANDA" in set(found["KODE"])

    columns = {**F27["columns"], "price": [{"name": "WHLS LINE PRICE - USA", "nth": 2}]}
    picked = build(season_file(tmp_path, columns=columns), im, output_root=tmp_path / "out2")
    assert "KOLOM_GANDA" not in set(picked.issues.frame()["KODE"])


def test_finishing_is_read_from_column_o_per_style(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = (style_block("ALIANA CARDI COTTON", "BOTH WHS", ["BLACK"], number=105, finishing=None)
            + style_block("BRYCE CREW COTTON", "000 ONLY", ["NAVY"], number=106, finishing="FAH-000 & FAF-SY")
            + [label("COTTON"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    step1 = result.templates["ESSENTIALS"]["step1"].set_index("NAME")["FINISHINGCATEGORY__C"]
    # Written as is, the X/L row takes the value above it.
    assert step1["BRYCE CREW COTTON-NAVY-X/S"] == step1["BRYCE CREW COTTON-NAVY-X/L"] == "FAH-000 & FAF-SY"
    # A style without a value is not filled in yet: it stays empty and is reported.
    assert step1[step1.index.str.startswith("ALIANA")].isna().all()
    found = result.issues.frame()
    assert set(found[found["KODE"] == "FINISHING_KOSONG"]["NAME"].str[:6]) == {"ALIANA"}
    assert result.templates["FALL"]["step1"]["FINISHINGCATEGORY__C"].eq("FAF").all()


def two_ml_blocks(style, colors, first, second, number, prices=(70, 70), faf_minutes=None):
    """A style whose M/L is costed twice (FAF block, then FAH block), like the F27 IM.

    faf_minutes: factory finishing time, only in the FAF block (the FAH block leaves it empty).
    """
    rows = []
    for size, finishing, cell, price in (("X/S", None, None, 70), ("S/M", None, None, 70),
                                         ("M/L", "FAF", first, prices[0]), ("M/L", "FAH", second, prices[1]),
                                         ("X/L", None, None, 70)):
        for c in colors:
            row = product(style, size, c, number=number, price=price, whs="BOTH")
            if faf_minutes and finishing == "FAF":
                row["FINISHING"] = f"=({faf_minutes}/60)*($FF$53*$FF$52)"
            rows.append(row)
        row = status(style, size, "BOTH WHS", finishing, number)
        row["FINAL FINISHING CATEGORY"] = cell
        rows.append(row)
    return rows


def test_finishing_per_style_joins_both_ml_blocks(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = (two_ml_blocks("FOOTBALL CREW COTTON", ["NAVY"], "FAF-000", "FAH-SY", 101)
            + two_ml_blocks("ARIA V CHUNKY COTTON", ["BLACK"], "FAF-SY", "FAH-000", 102)
            + two_ml_blocks("AUBREY CREW CHUNKY COTTON", ["RED"], None, "FAH", 103)
            + two_ml_blocks("CAYENNE CREW COTTON", ["TAN"], "FAF", None, 104)
            + two_ml_blocks("CHLOE CREW COTTON", ["PINK"], "FAF", "X", 107)
            + [label("COTTON"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    step1 = result.templates["ESSENTIALS"]["step1"]
    finishing = step1.groupby("STYLE__C")["FINISHINGCATEGORY__C"].agg(lambda s: sorted(set(s)))
    # Both M/L blocks filled: joined with " & ", the 000 part first; every size gets it.
    assert finishing["FOOTBALL CREW COTTON"] == ["FAF-000 & FAH-SY"]
    assert finishing["ARIA V CHUNKY COTTON"] == ["FAH-000 & FAF-SY"]
    # One block filled: the whole style takes it, whichever block it is in.
    assert finishing["AUBREY CREW CHUNKY COTTON"] == ["FAH"]
    assert finishing["CAYENNE CREW COTTON"] == ["FAF"]
    # A cell without FAF/FAH is reported and left out.
    assert finishing["CHLOE CREW COTTON"] == ["FAF"]
    found = result.issues.frame()
    assert "FINISHING_TIDAK_DIKENAL" in set(found["KODE"])
    assert "FINISHING_KOSONG" not in set(found["KODE"])


def test_doubled_ml_takes_the_chosen_finishing_block(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = (two_ml_blocks("THEODORA CARDI CHUNKY COTTON", ["GRAY"], None, "FAH", 101, prices=(67, 66))
            + two_ml_blocks("GABBY CREW COTTON", ["TAN"], "FAF", None, 102, prices=(63, 58))
            + two_ml_blocks("ARIA V CHUNKY COTTON", ["BLACK"], "FAF-SY", "FAH-000", 103, prices=(65, 66))
            + two_ml_blocks("CHARLOTTE CREW COTTON", ["PINK"], None, None, 104, prices=(65, 63))
            + two_ml_blocks("FOOTBALL CREW COTTON", ["NAVY"], "FAF-000", "FAH-SY", 105, faf_minutes=20)
            + [label("COTTON"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    price = result.templates["ESSENTIALS"]["step2"].set_index("NAME")["UnitPrice"]
    # Only one block chosen in column O: the M/L comes from that block.
    assert price["THEODORA CARDI CHUNKY COTTON-GRAY-M/L"] == 66
    assert price["GABBY CREW COTTON-TAN-M/L"] == 63
    # Both blocks chosen: the 000 block, and a price gap between them is reported.
    assert price["ARIA V CHUNKY COTTON-BLACK-M/L"] == 66
    # Nothing chosen yet: the first block, still an error as before.
    assert price["CHARLOTTE CREW COTTON-PINK-M/L"] == 65
    found = result.issues.frame()
    bad = found[found["KODE"] == "PRODUK_GANDA_BEDA_NILAI"]["NAME"]
    assert list(bad) == ["CHARLOTTE CREW COTTON-PINK-M/L"]
    assert list(found[found["KODE"] == "FINISHING_DUA_BLOK_BEDA"]["NAME"]) == ["ARIA V CHUNKY COTTON-BLACK-M/L"]
    # FOOTBALL: FAF-000 is the 000 block, so its factory finishing time is kept.
    lt = result.templates["ESSENTIALS"]["step4"].set_index("NAME")["LT_FIN__C"]
    assert lt["FOOTBALL CREW COTTON-NAVY-M/L"] == 20
    # A different finishing time alone is expected and not reported.
    assert "FOOTBALL" not in " ".join(found[found["KODE"] == "FINISHING_DUA_BLOK_BEDA"]["NAME"])


def test_fah_block_takes_the_finishing_time_of_the_faf_rows(tmp_path):
    # PPIC (18 Nov 2026): a FAH row leaves FINISHING empty; its time is the FAF one (column FINISHING).
    im = tmp_path / "F27 IM.xlsx"
    theodora = two_ml_blocks("THEODORA CARDI CHUNKY COTTON", ["GRAY"], None, "FAH", 101)
    for row in theodora:
        if row["DESCRIPTION"].split(" - ")[1] != "M/L":
            row["FINISHING"] = "=(25/60)*($FF$53*$FF$52)"
    rows = (two_ml_blocks("ARIA V CHUNKY COTTON", ["BLACK"], "FAF-SY", "FAH-000", 102, faf_minutes=20)
            + theodora
            + two_ml_blocks("AUBREY CREW CHUNKY COTTON", ["RED"], None, "FAH", 103)
            + two_ml_blocks("CHARLOTTE CREW COTTON", ["PINK"], None, None, 104)
            + [label("COTTON"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    lt = result.templates["ESSENTIALS"]["step4"].set_index("NAME")["LT_FIN__C"]
    # Both blocks chosen, the FAH-000 block is used: the time of its FAF block.
    assert lt["ARIA V CHUNKY COTTON-BLACK-M/L"] == 20
    # Only the FAH block: the time of the other sizes of that colour.
    assert lt["THEODORA CARDI CHUNKY COTTON-GRAY-M/L"] == 25
    # No FAF time anywhere: stays empty and is reported.
    assert lt["AUBREY CREW CHUNKY COTTON-RED-M/L"] is None
    found = result.issues.frame()
    assert list(found[found["KODE"] == "LT_FIN_FAH_KOSONG"]["NAME"].str[:6].unique()) == ["AUBREY"]
    # Not a FAH row: left as the IM has it.
    assert lt["CHARLOTTE CREW COTTON-PINK-M/L"] is None


def test_finishing_ignores_the_description_suffix(tmp_path):
    # Only FINAL FINISHING CATEGORY counts: a block labelled "- FAF" in DESCRIPTION
    # that holds FAH in column O is a FAH block.
    im = tmp_path / "F27 IM.xlsx"
    rows = (two_ml_blocks("TARA RAILS T NECK CHUNKY", ["GRAY"], "FAH", None, 101, prices=(69, 67))
            + [label("COTTON"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    step1 = result.templates["ESSENTIALS"]["step1"]
    assert set(step1["FINISHINGCATEGORY__C"]) == {"FAH"}
    price = result.templates["ESSENTIALS"]["step2"].set_index("NAME")["UnitPrice"]
    assert price["TARA RAILS T NECK CHUNKY-GRAY-M/L"] == 69


def test_without_collection_pricebooks_step3_is_wholesale_only(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows(), HEADERS)
    pricebooks = {**F27["pricebooks"], "collections": {}}
    result = build(season_file(tmp_path, pricebooks=pricebooks), im, output_root=tmp_path / "out")
    for steps in result.templates.values():
        assert set(steps["step3"]["PRICEBOOK2ID"]) <= {"F27 Wholesale"}
        assert len(steps["step2"]) > 0


def test_f27_prices_only_000_products_in_standard_and_wholesale(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    samples = sample_list(tmp_path, [("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"])])
    result = build(season_file(tmp_path, pricebooks=F27["pricebooks"]), im, output_root=tmp_path / "out",
                   samples_path=samples)
    fall = result.templates["FALL"]
    # BOO is Shopify Only: still a product, but no standard price and so no price at all.
    assert fall["step1"]["NAME"].str.startswith("BOO").sum() == 4
    for step in ("step2", "step3"):
        assert fall[step]["NAME"].str.startswith("JACK").all(), step
    assert len(fall["step2"]) == len(fall["step3"]) == 4
    assert set(fall["step3"]["PRICEBOOK2ID"]) == {"F27 Wholesale"}
    assert len(result.templates["ESSENTIALS"]["step2"]) == len(result.templates["ESSENTIALS"]["step3"]) == 8
    # The reps sample of BOO is still priced, in Standard and Wholesale.
    sample = result.templates["FALL SAMPLE"]
    assert len(sample["step2"]) == 1 and list(sample["step3"]["PRICEBOOK2ID"]) == ["F27 Wholesale"]


def test_unknown_priced_status_stops(tmp_path):
    from im2sf.season import SeasonError, load_season
    pricebooks = {**F27["pricebooks"], "priced_statuses": ["000 only"]}
    with pytest.raises(SeasonError, match="priced_statuses"):
        load_season(season_file(tmp_path, pricebooks=pricebooks))


def test_missing_required_column_stops(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows(), [h if h != "WHLS LINE PRICE - USA" else "PRICE?" for h in HEADERS])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert result.fatal and not result.templates
    message = result.issues.frame().iloc[-1]["PESAN"]
    assert "price" in message and "WHLS LINE PRICE - USA" in message
    assert not (result.run_dir / "Step_1").exists()


def test_unknown_group_header_stops(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    rows.insert(rows.index(next(r for r in rows if r["DESCRIPTION"] == "COTTON")), label("NEW GROUP"))
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert result.fatal
    assert "NEW GROUP" in result.issues.frame().iloc[-1]["PESAN"]


def test_conflicting_duplicate_is_an_error(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99), status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert not result.ok
    found = result.issues.frame()
    assert "price" in found[found["KODE"] == "PRODUK_GANDA_BEDA_NILAI"].iloc[0]["PESAN"]


def reference_header(folder, name):
    path = TEMPLATES / folder / name
    if not path.exists():
        pytest.skip(f"template tidak ada: {path}")
    return list(pd.read_excel(path, nrows=0).columns)


def test_columns_match_reference_templates():
    assert reference_header("1. Upload Product", "Template Upload Product Fall.xlsx") == STEP1_COLUMNS
    assert reference_header("2. Upload Standard Pricebook", "Template Upload Standard Pricebook Fall.xlsx") == PRICEBOOK_COLUMNS
    assert reference_header("3. Upload Pricebook", "Template Upload Pricebook Fall.xlsx") == PRICEBOOK_COLUMNS
    assert reference_header("4. Upload Additional Product Info", "Template Additional Product Info Fall.xlsx") == STEP4_COLUMNS


@pytest.mark.slow
def test_f26_matches_fall_template(tmp_path):
    im = PROJECT / "ex" / "F26 IM MASTER.xlsx"
    template = TEMPLATES / "1. Upload Product" / "Template Upload Product Fall.xlsx"
    if not im.exists() or not template.exists():
        pytest.skip("F26 IM atau template FALL tidak ada")
    result = build(Path(__file__).resolve().parent / "fixtures" / "F26.json", im, output_root=tmp_path)
    ours = result.templates["FALL"]["step1"]
    reference = pd.read_excel(template)
    reference["NAME"] = reference["NAME"].str.replace(r"\s*/\s*", "/", regex=True)
    merged = ours.merge(reference, on="NAME", suffixes=("", "_t"))
    assert len(merged) >= 0.99 * len(reference)
    for column in ("STYLE__C", "FAMILY", "FINISHINGCATEGORY__C"):
        same = merged[column].fillna("") == merged[f"{column}_t"].fillna("")
        assert same.mean() >= 0.98, column
    # Four styles got a new style number (#) in the IM after the template was made.
    codes = merged["PRODUCTCODE"] == merged["PRODUCTCODE_t"]
    assert set(merged.loc[~codes, "STYLE__C"]) == {
        "CROPPED DESERTSCAPE CREW LIGHTWEIGHT", "HEART BACK CARDI CHUNKY",
        "PETRA FAIR ISLE TOP COTTON", "SKULL BACK CARDI CHUNKY",
    }
    # DESCRIPTION differs for whole styles whose status changed in the IM after the template was made.
    assert (merged["DESCRIPTION"] == merged["DESCRIPTION_t"]).mean() >= 0.93

    prices = pd.read_excel(TEMPLATES / "2. Upload Standard Pricebook" / "Template Upload Standard Pricebook Fall.xlsx")
    prices["NAME"] = prices["NAME"].str.replace(r"\s*/\s*", "/", regex=True)
    merged = result.templates["FALL"]["step2"].merge(prices, on="NAME", suffixes=("", "_t"))
    assert (merged["UnitPrice"].astype(float) == merged["UnitPrice_t"].astype(float)).all()


def names_in(steps):
    return {step: set(df["NAME"]) for step, df in steps.items()}


def test_skip_error_products_drops_a_bad_product_from_every_step(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert not result.ok

    clean, skipped = skip_error_products(result.templates, result.issues)
    bad = "ALIANA CARDI COTTON-BLACK-X/S"
    assert ("ESSENTIALS", bad) in skipped
    for step, names in names_in(clean["ESSENTIALS"]).items():
        assert bad not in names, step
        assert "ALIANA CARDI COTTON-OLIVE/CHARCOAL-X/S" in names, step
    assert names_in(clean["FALL"]) == names_in(result.templates["FALL"])


def test_skip_error_products_drops_every_product_sharing_a_sku(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = (style_block("ALIANA CARDI COTTON", "BOTH WHS", ["BLACK"], number=105)
            + style_block("BRYCE CREW COTTON", "BOTH WHS", ["BLACK"], number=105)   # same code, same colour
            + [label("COTTON"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert "SKU_GANDA" in set(result.issues.frame()["KODE"])

    clean, skipped = skip_error_products(result.templates, result.issues)
    assert {("ESSENTIALS", "ALIANA CARDI COTTON-BLACK-X/S"), ("ESSENTIALS", "BRYCE CREW COTTON-BLACK-X/S")} <= skipped
    assert clean["ESSENTIALS"]["step1"].empty
    assert len(clean["FALL"]["step1"]) == 4


def test_skip_error_products_refuses_an_error_not_tied_to_a_product(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows(), HEADERS + ["WHLS LINE PRICE - USA"])
    unpinned = {**F27["columns"], "price": ["WHLS LINE PRICE - USA"]}
    result = build(season_file(tmp_path, columns=unpinned), im, output_root=tmp_path / "out")
    with pytest.raises(ValueError, match="KOLOM_GANDA"):
        skip_error_products(result.templates, result.issues)


def test_skipping_error_products_is_refused_for_production():
    from im2sf.__main__ import main
    assert main(["run", "--season", "F27", "--target", "production", "--lewati-berat"]) == 2


def test_build_keeps_the_copy_it_reads(tmp_path, monkeypatch):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    original = im.read_bytes()
    seen, real = [], build_module.read_im

    def read_then_replace(path, *args, **kwargs):
        seen.append(Path(path))
        result = real(path, *args, **kwargs)
        newer = sample_rows()
        newer[0] = {**newer[0], "WHLS LINE PRICE - USA": 99}
        write_im(im, newer)                                      # a newer IM lands under the same name mid-build
        return result

    monkeypatch.setattr(build_module, "read_im", read_then_replace)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    stored = result.run_dir / "input - F27 IM.xlsx"
    assert seen == [stored]                                      # the IM is read from the copy in the run folder
    assert stored.read_bytes() == original                       # and the copy is the file the templates came from
    assert im.read_bytes() != original


COLOR = HEADERS[HEADERS.index("DISTRIBUTION WT ") - 2]


def sample_list(tmp_path, colours, name="daftar.json"):
    """A reps sample list like the MATRIX MASTER JSON: colours = [(sheet, style, colorway, yarns)]."""
    styles = {}
    for sheet, style, colorway, yarns in colours:
        item = styles.setdefault((sheet, style), {"style": style, "sheet": sheet, "color_above_black_line": [],
                                                  "color_between_black_and_red_line": [], "color_below_red_line": []})
        item["color_above_black_line"].append({"colorway": colorway, "yarns": yarns, "font_color": "NEW COLOR"})
    path = tmp_path / name
    path.write_text(json.dumps({"source": "F27 MATRIX MASTER", "styles": list(styles.values())}))
    return path


def set_yarns(rows, style, color, yarns):
    """Give every colour row of one style + colour its BOM yarns (COLOR1, COLOR2, ...)."""
    for row in rows:
        if row[COLOR] == color and row["DESCRIPTION"].startswith(f"{style} - "):
            for n, yarn in enumerate(yarns, 1):
                row["COLOR 4" if n == 4 else f"COLOR{n}"] = yarn
    return rows


def test_sample_list_on_s_m_makes_a_sample_product(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    samples = sample_list(tmp_path, [("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"])])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert result.ok, result.issues.frame().to_string()
    assert (result.run_dir / "daftar_sample.json").is_file()

    # A Shopify Only product still gets its sample, priced like a 000 product (user, 18 Nov 2026), with a warning.
    boo = result.templates["FALL SAMPLE"]
    assert list(boo["step1"]["NAME"]) == ["BOO CREW CHUNKY-BLACK-S/M"]   # only S/M, not X/S, M/L, X/L
    row = boo["step1"].iloc[0]
    # SHOPIFY__C follows the product, as the S27 flow did (user, 17 Nov 2026): BOO is Shopify Only.
    assert (row["DESCRIPTION"], row["SHOPIFY__C"], row["FAMILY"]) == ("SAMPLE", "Y", "F27 - FALL")
    assert row["SKU__C"].endswith("-S/M-S")
    assert set(boo["step3"]["PRICEBOOK2ID"]) == {"F27 - Fall", "F27 Wholesale"}
    assert list(boo["step4"]["SIZE__C"]) == ["S/M"]
    assert "REPS_SHOPIFY_ONLY" in set(result.issues.frame()["KODE"])


def test_sample_colours_match_by_yarns_in_order_without_trims(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708", "YCA SNOW - 528", "XBP 729 2 CM-DARK ROAST"])
    set_yarns(rows, "ALIANA CARDI COTTON", "OLIVE / CHARCOAL", ["YCA SNOW - 528", "YCA BLACK - 1708"])
    write_im(im, rows)
    samples = sample_list(tmp_path, [
        ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK/SNOW", ["YCA BLACK - 1708", "YCA SNOW - 528"]),
    ])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert result.ok, result.issues.frame().to_string()
    # Same yarns, other order: only BLACK (the button is not a yarn).
    assert list(result.templates["ESSENTIALS SAMPLE"]["step1"]["NAME"]) == ["ALIANA CARDI COTTON-BLACK-S/M"]
    product = result.templates["ESSENTIALS"]["step1"].set_index("NAME").loc["ALIANA CARDI COTTON-BLACK-S/M"]
    sample = result.templates["ESSENTIALS SAMPLE"]["step1"].iloc[0]
    assert sample["SKU__C"] == product["SKU__C"] + "-S"
    assert product["SHOPIFY__C"] is None and sample["SHOPIFY__C"] is None   # ALIANA BLACK is 000 Only
    essentials = result.templates["ESSENTIALS SAMPLE"]
    assert list(essentials["step2"]["UnitPrice"]) == [70]
    assert set(essentials["step3"]["PRICEBOOK2ID"]) == {"F27 - Essentials", "F27 Wholesale"}


def test_a_longer_yarn_list_matches_the_bom_slots_the_im_has_and_a_name_without_yarns(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708", "YCA SNOW - 528"])
    set_yarns(rows, "ALIANA CARDI COTTON", "OLIVE / CHARCOAL", ["YCA OLIVE - 1", "YCA CHARCOAL - 2"])
    write_im(im, rows)
    samples = sample_list(tmp_path, [
        # The stripe lists more yarns than the IM reads (11 BOM slots); the start is the same.
        ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "STRIPE", ["YCA BLACK - 1708", "YCA SNOW - 528"] + ["YCA RED - 3"] * 12),
        # No yarn codes: the colour name against WS TAG COLOR.
        ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "OLIVE/CHARCOAL", ["OLIVE/CHARCOAL"]),
    ])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    names = sorted(result.templates["ESSENTIALS SAMPLE"]["step1"]["NAME"])
    assert names == ["ALIANA CARDI COTTON-BLACK-S/M", "ALIANA CARDI COTTON-OLIVE/CHARCOAL-S/M"]


def test_sample_list_findings(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    samples = sample_list(tmp_path, [
        ("ESSENTIALS COTTON", "NOT IN THE IM CREW", "RED", ["YCA RED - 3"]),
        ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "PINK", ["YCA PINK - 9"]),
        ("SWIM", "ALIANA CARDI COTTON", "BLACK", ["YST BLACK"]),
        ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "YST BLACK", ["YST BLACK"]),   # BLACK and OLIVE share it
    ])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    found = result.issues.frame()
    assert list(found["KODE"]).count("SAMPLE_TIDAK_KETEMU") == 3
    assert "SAMPLE_GANDA" in set(found["KODE"])
    assert "ESSENTIALS SAMPLE" not in result.templates
    assert result.ok   # warnings only


def test_without_a_sample_list_there_are_no_samples(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    assert "DAFTAR_SAMPLE_BELUM_ADA" in set(result.issues.frame()["KODE"])
    assert not any(c.endswith(" SAMPLE") for c in result.templates)


def test_the_season_sample_list_is_used_by_default_and_a_broken_one_is_an_error(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    season = season_file(tmp_path)
    (tmp_path / "out" / "F27").mkdir(parents=True)
    sample_list(tmp_path / "out" / "F27", [("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"])], "daftar_sample.json")
    result = build(season, im, output_root=tmp_path / "out")
    assert list(result.templates["FALL SAMPLE"]["step1"]["NAME"]) == ["BOO CREW CHUNKY-BLACK-S/M"]

    broken = tmp_path / "broken.json"
    broken.write_text("{\"styles\": 3}")
    bad = build(season, im, output_root=tmp_path / "out2", samples_path=broken)
    assert "DAFTAR_SAMPLE_RUSAK" in set(bad.issues.frame()["KODE"]) and not bad.ok


def test_samples_follow_their_product_when_errors_are_skipped(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "S/M", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "S/M", "BOTH WHS", number=105)]
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708"])
    write_im(im, rows)
    samples = sample_list(tmp_path, [("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708"])])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert not result.ok
    clean, skipped = skip_error_products(result.templates, result.issues)
    for step, names in names_in(clean["ESSENTIALS SAMPLE"]).items():
        assert "ALIANA CARDI COTTON-BLACK-S/M" not in names, step




def swatch_season(tmp_path):
    return season_file(tmp_path, season="F27 SWATCH", kind="swatch", wip=True, family_prefix="F27 - ",
                       pricebooks={"standard_id": F27["pricebooks"]["standard_id"], "wholesale": "F27 Wholesale",
                                   "collections": {}, "priced_statuses": ["000 Only", "000+Shopify"]})


LT_SCALE = 1.6 * 37606.74219653179   # rows 52 × 53 of the F27 IM process columns


def swatch_row(style, color, whs, number=105, minutes_link=25):
    """A row of the SWATCH sheet: DESCRIPTION is the style alone, one row per colour, values not formulas."""
    row = product(style, "X/S", color, number=number, whs=whs, link=minutes_link / 60 * LT_SCALE)
    row["DESCRIPTION"] = style
    return row


def test_swatch_sheet_has_one_row_per_colour_without_size_or_status_rows(tmp_path):
    im = tmp_path / "F27 IM SWATCH.xlsx"
    rows = [swatch_row("ALIANA CARDI COTTON", "BLACK", "000"),
            swatch_row("ALIANA CARDI COTTON", "OLIVE / CHARCOAL", "BOTH WHS"),
            swatch_row("BALLET TOP COTTON", None, None, number=207),   # colour not filled in yet
            label("COTTON"), label("ESSENTIALS"),
            swatch_row("JACK-O-LANTERN CREW CHUNKY", "PURE SNOW/CANDY CORN", "000", number=12),
            label("HALLOWEEN"), label("FALL"), label("WS COLLECTION")]
    write_im(im, rows, sheet="SWATCH", junk=False)
    season = season_file(tmp_path, season="F27 SWATCH", kind="swatch", wip=True, family_prefix="F27 - ",
                         sheet="SWATCH", layout="per_colour", lt_scale=LT_SCALE,
                         pricebooks={"standard_id": F27["pricebooks"]["standard_id"], "wholesale": "F27 Wholesale",
                                     "collections": {}, "priced_statuses": ["000 Only", "000+Shopify"]})
    result = build(season, im, output_root=tmp_path / "out")
    found = result.issues.frame()
    assert "NAMA_RUSAK" not in set(found["KODE"])
    # The row without a colour cannot become a swatch and is reported.
    assert list(found[found["KODE"] == "KOLOM_WAJIB_KOSONG"]["BARIS EXCEL"]) == [4]
    step1 = result.templates["ESSENTIALS"]["step1"]
    assert list(step1["NAME"]) == ["ALIANA CARDI COTTON-BLACK", "ALIANA CARDI COTTON-OLIVE/CHARCOAL"]
    assert list(step1["SKU__C"]) == ["SWATCH59Y2W105-BLACK", "SWATCH59Y2W105-OLIVE/CHARCOAL"]
    assert list(result.templates["ESSENTIALS"]["step4"]["SUBGROUP__C"]) == ["COTTON", "COTTON"]
    assert list(result.templates["FALL"]["step1"]["FAMILY"]) == ["F27 - FALL"]
    # Status from the WHS column of each colour; both are priced.
    assert list(result.templates["ESSENTIALS"]["step2"]["NAME"]) == list(step1["NAME"])
    step4 = result.templates["ESSENTIALS"]["step4"].iloc[0]
    assert step4["SIZE__C"] is None
    assert step4["LT_LK1__C"] == 25   # the shown value turned back into minutes with the season's lt_scale


def test_swatch_bom_qty_is_the_kg_in_front_of_the_formula(tmp_path):
    # Swatch IM of 19 Nov 2026 (sheet MAPPING SALESFORCE, user 17 Nov): CnY% is "=x/SWATCH WEIGHT" with x the kg of
    # that yarn in the swatch, SWATCH WEIGHT is "=<DISTRIBUTION WT>*5%", the file has no saved formula results and
    # fills empty number cells with 0. BOMnQTY__C = x.
    headers = HEADERS + ["SWATCH WEIGHT"]
    dw = openpyxl.utils.get_column_letter(headers.index("DISTRIBUTION WT ") + 1)
    aliana = swatch_row("ALIANA CARDI COTTON", "BLACK", "000")
    aliana.update({"C1Y%": "=0.009602/0.01855", "C1 ENDS": 1, "COLOR1": "YCA TWILIGHT SKY - 701",
                   "C2Y%": "=0.008948/0.01855", "C2 ENDS": 1, "COLOR2": "YCA DARKEST INDIGO - 583",
                   "C3Y%": "X", "C3 ENDS": 3, "COLOR3": "XBP 729 2 CM-DARK ROAST",
                   "C4Y%": 0, "C4 ENDS": 0, "C5Y%": 0, "C5 ENDS": 0, "COLOR5": "YCA PINK - 2",
                   "DISTRIBUTION WT ": 0.371, "SWATCH WEIGHT": f"={dw}2*5%"})
    olive = swatch_row("ALIANA CARDI COTTON", "OLIVE", "000")   # a share typed as a number: share × swatch weight
    olive.update({"C1Y%": 1, "COLOR1": "YCA OLIVE - 1", "C2Y%": "X", "C2 ENDS": 1, "COLOR2": "XZIPAB-208-25",
                  "C3Y%": "X", "C3 ENDS": "X", "COLOR3": "STAMP-SNOW", "DISTRIBUTION WT ": 0.4, "SWATCH WEIGHT": f"={dw}3*5%"})
    im = tmp_path / "F27 IM SWATCH.xlsx"
    write_im(im, [aliana, olive, label("COTTON"), label("ESSENTIALS"), label("WS COLLECTION")], headers=headers,
             sheet="SWATCH", junk=False)
    season = season_file(tmp_path, season="F27 SWATCH", kind="swatch", family_prefix="F27 - ", sheet="SWATCH",
                         layout="per_colour", lt_scale=LT_SCALE, collections={"ESSENTIALS": ["COTTON"]},
                         columns={**F27["columns"], "swatch_weight": ["SWATCH WEIGHT"]},
                         pricebooks={"standard_id": F27["pricebooks"]["standard_id"], "wholesale": "F27 Wholesale",
                                     "collections": {}, "priced_statuses": ["000 Only", "000+Shopify"]})
    result = build(season, im, output_root=tmp_path / "out")
    step4 = result.templates["ESSENTIALS"]["step4"].set_index("NAME")
    black, olive = step4.loc["ALIANA CARDI COTTON-BLACK"], step4.loc["ALIANA CARDI COTTON-OLIVE"]
    assert (black["BOM1QTY__C"], black["BOM2QTY__C"]) == (0.009602, 0.008948)
    # User 19 Nov 2026: a swatch has no buttons or zippers, so those BOM lines are left out; a stamp stays, at 0.
    assert black["BOM3__C"] is None and black["BOM3QTY__C"] is None
    assert olive["BOM2__C"] is None and olive["BOM2QTY__C"] is None
    assert (olive["BOM3__C"], olive["BOM3QTY__C"]) == ("STAMP-SNOW", 0)
    assert black["BOM4QTY__C"] is None and black["BOM4__C"] is None   # the 0 of an empty slot is not sent
    assert black["BOM5QTY__C"] is None   # a named yarn with Y% 0 is left empty, without a warning (user, 19 Nov 2026)
    assert olive["BOM1QTY__C"] == pytest.approx(0.02)   # 1 × 5% × 0.4
    assert "BOM_SWATCH_TANPA_QTY" not in set(result.issues.frame()["KODE"])


def test_a_swatch_yarn_without_a_readable_qty_is_reported(tmp_path):
    headers = HEADERS + ["SWATCH WEIGHT"]
    row = swatch_row("ALIANA CARDI COTTON", "BLACK", "000")
    row.update({"C1Y%": "=SUM(A1:A2)", "COLOR1": "YCA TWILIGHT SKY - 701"})
    im = tmp_path / "F27 IM SWATCH.xlsx"
    write_im(im, [row, label("COTTON"), label("ESSENTIALS"), label("WS COLLECTION")], headers=headers,
             sheet="SWATCH", junk=False)
    season = season_file(tmp_path, season="F27 SWATCH", kind="swatch", family_prefix="F27 - ", sheet="SWATCH",
                         layout="per_colour", lt_scale=LT_SCALE, collections={"ESSENTIALS": ["COTTON"]},
                         columns={**F27["columns"], "swatch_weight": ["SWATCH WEIGHT"]},
                         pricebooks={"standard_id": F27["pricebooks"]["standard_id"], "wholesale": "F27 Wholesale",
                                     "collections": {}, "priced_statuses": ["000 Only", "000+Shopify"]})
    result = build(season, im, output_root=tmp_path / "out")
    found = result.issues.frame()
    assert list(found[found["KODE"] == "BOM_SWATCH_TANPA_QTY"]["JENIS"]) == ["PERINGATAN"]
    assert result.templates["ESSENTIALS"]["step4"].iloc[0]["BOM1QTY__C"] is None


def test_swatch_im_gives_one_swatch_per_style_and_colour_without_size_priced_like_products(tmp_path):
    im = tmp_path / "F27 SWATCH IM.xlsx"
    rows = sample_rows()
    for row in rows:   # the S/M row carries its own weight, the other sizes another one
        row["ACTUAL WT LBS / ITEM"] = 0.9 if row["DESCRIPTION"].endswith(" - S/M") else 0.5
    write_im(im, rows)
    result = build(swatch_season(tmp_path), im, output_root=tmp_path / "out")
    assert result.ok, result.issues.frame().to_string()
    assert result.run_dir.parent.name == "F27 SWATCH"   # its own batch folder
    assert list(result.templates) == ["ESSENTIALS", "FALL"]   # no SAMPLE groups
    step1 = result.templates["ESSENTIALS"]["step1"]
    assert list(step1["NAME"]) == ["ALIANA CARDI COTTON-BLACK", "ALIANA CARDI COTTON-OLIVE/CHARCOAL"]
    row = step1.iloc[0]
    assert (row["PRODUCTCODE"], row["SKU__C"]) == ("SWATCH59Y2W105", "SWATCH59Y2W105-BLACK")
    assert (row["DESCRIPTION"], row["SHOPIFY__C"], row["FAMILY"]) == ("SWATCH", None, "F27 - ESSENTIALS")
    assert row["FINISHINGCATEGORY__C"] == "FAH"
    # Prices as for products (PPIC, 16 Nov 2026): 000 Only / 000+Shopify get Standard + F27 Wholesale,
    # Shopify Only (BOO) gets none; the price is the S/M row's.
    names = lambda step: {c: list(t[step]["NAME"]) for c, t in result.templates.items()}
    assert names("step2") == {"ESSENTIALS": ["ALIANA CARDI COTTON-BLACK", "ALIANA CARDI COTTON-OLIVE/CHARCOAL"],
                              "FALL": ["JACK-O-LANTERN CREW CHUNKY-PURE SNOW/CANDY CORN"]}
    assert names("step3") == names("step2")
    assert set(result.templates["ESSENTIALS"]["step3"]["PRICEBOOK2ID"]) == {"F27 Wholesale"}
    products = build(season_file(tmp_path, pricebooks={**F27["pricebooks"], "wholesale": "F27 Wholesale"}), im,
                     output_root=tmp_path / "out2").templates["ESSENTIALS"]["step2"].set_index("NAME")["UnitPrice"]
    assert list(result.templates["ESSENTIALS"]["step2"]["UnitPrice"]) == [products["ALIANA CARDI COTTON-BLACK-S/M"],
                                                                         products["ALIANA CARDI COTTON-OLIVE/CHARCOAL-S/M"]]
    step4 = result.templates["ESSENTIALS"]["step4"].iloc[0]
    assert step4["SIZE__C"] is None
    assert step4["KUGO2P__STANDARDPRICE__C"] == products["ALIANA CARDI COTTON-BLACK-S/M"]
    boo = result.templates["FALL"]["step4"].set_index("NAME").loc["BOO CREW CHUNKY-BLACK"]
    assert boo["KUGO2P__STANDARDPRICE__C"] is not None   # Shopify Only keeps the IM price in Step 4, like products
    assert step4["ITEM_ACTUAL_WEIGHT__C"] == 0.9   # the S/M row
    codes = set(result.issues.frame()["KODE"])
    assert not codes & {"PRODUK_TANPA_HARGA", "DAFTAR_SAMPLE_BELUM_ADA", "PRODUK_GANDA_BEDA_NILAI"}


def test_f27_status_comes_only_from_the_whs_column(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = style_block("ALIANA CARDI COTTON", "BOTH WHS", ["BLACK", "OLIVE", "NAVY", "TAN"], number=105,
                       whs={"BLACK": "000", "OLIVE": "BOTH WHS", "NAVY": "", "TAN": "MAYBE"})
    rows += [label("COTTON"), label("ESSENTIALS")]
    rows += style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
    rows += [label("HALLOWEEN"), label("FALL")]
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    status = result.templates["ESSENTIALS"]["step1"].set_index("NAME")["DESCRIPTION"]
    assert status["ALIANA CARDI COTTON-BLACK-X/S"] == "000 Only"        # not the BOTH WHS of its status row
    assert status["ALIANA CARDI COTTON-OLIVE-X/S"] == "000+Shopify"     # "BOTH WHS" written in the WHS column
    assert status["ALIANA CARDI COTTON-NAVY-X/S"] is None               # empty: no status, the row label is not used
    found = result.issues.frame()
    kosong = found[found["KODE"] == "STATUS_KOSONG"]
    assert set(kosong["JENIS"]) == {"BERAT"} and kosong["NAME"].str.contains("NAVY").all()
    tidak = found[found["KODE"] == "WHS_TIDAK_DIKENAL"]
    assert set(tidak["JENIS"]) == {"BERAT"} and tidak["NAME"].str.contains("TAN").all()
    assert not result.ok


def test_essentials_family_is_split_by_subgroup(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = (style_block("ALIANA CARDI COTTON", "BOTH WHS", ["BLACK"], number=105) + [label("COTTON")]
            + style_block("BRYCE CREW CHUNKY", "000 ONLY", ["NAVY"], number=106) + [label("GRASSY"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])
    write_im(im, rows)
    season = season_file(tmp_path, collections={"ESSENTIALS": ["COTTON", "GRASSY"], "FALL": ["FALL", "HALLOWEEN"]},
                         families={"ESSENTIALS": {"COTTON": "ESSENTIALS COTTON", "GRASSY": "ESSENTIALS GRASSY"}})
    result = build(season, im, output_root=tmp_path / "out")
    assert result.ok, result.issues.frame().to_string()
    step1 = result.templates["ESSENTIALS"]["step1"].groupby("STYLE__C")["FAMILY"].agg(set)
    assert step1["ALIANA CARDI COTTON"] == {"F27 - ESSENTIALS COTTON"}
    assert step1["BRYCE CREW CHUNKY"] == {"F27 - ESSENTIALS GRASSY"}
    assert set(result.templates["ESSENTIALS"]["step4"]["KUGO2P__PRODUCTFAMILY__C"]) == {
        "F27 - ESSENTIALS COTTON", "F27 - ESSENTIALS GRASSY"}
    assert set(result.templates["FALL"]["step1"]["FAMILY"]) == {"F27 - FALL"}   # other collections unchanged


def essentials_split_rows():
    """ALIANA in COTTON and BRYCE in GRASSY (both ESSENTIALS), JACK-O-LANTERN in FALL."""
    return (style_block("ALIANA CARDI COTTON", "BOTH WHS", ["BLACK"], number=105) + [label("COTTON")]
            + style_block("BRYCE CREW CHUNKY", "000 ONLY", ["NAVY"], number=106) + [label("GRASSY"), label("ESSENTIALS")]
            + style_block("JACK-O-LANTERN CREW CHUNKY", "000 ONLY", ["PURE SNOW/CANDY CORN"], finishing="FAF")
            + [label("HALLOWEEN"), label("FALL")])


def essentials_split_season(tmp_path):
    return season_file(tmp_path, collections={"ESSENTIALS": ["COTTON", "GRASSY"], "FALL": ["FALL", "HALLOWEEN"]},
                       families={"ESSENTIALS": {"COTTON": "ESSENTIALS COTTON", "GRASSY": "ESSENTIALS GRASSY"}})


ESSENTIALS_SPLIT_SAMPLES = [("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YST BLACK"]),
                            ("ESSENTIALS GRASSY", "BRYCE CREW CHUNKY", "NAVY", ["YST BLACK"]),
                            ("FALL", "JACK-O-LANTERN CREW CHUNKY", "PURE SNOW/CANDY CORN", ["YST BLACK"])]


def test_essentials_samples_get_one_group_per_family(tmp_path):
    # User, 19 Nov 2026: the reps sample choice splits Essentials as its Family does (Cotton and Grassy apart).
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, essentials_split_rows())
    samples = sample_list(tmp_path, ESSENTIALS_SPLIT_SAMPLES)
    result = build(essentials_split_season(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert result.ok, result.issues.frame().to_string()
    groups = [c for c in result.templates if c.endswith(" SAMPLE")]
    assert groups == ["ESSENTIALS COTTON SAMPLE", "ESSENTIALS GRASSY SAMPLE", "FALL SAMPLE"]
    cotton, grassy = result.templates["ESSENTIALS COTTON SAMPLE"], result.templates["ESSENTIALS GRASSY SAMPLE"]
    assert list(cotton["step1"]["NAME"]) == ["ALIANA CARDI COTTON-BLACK-S/M"]
    assert set(cotton["step1"]["FAMILY"]) == {"F27 - ESSENTIALS COTTON"}
    assert list(grassy["step1"]["NAME"]) == ["BRYCE CREW CHUNKY-NAVY-S/M"]
    assert set(grassy["step4"]["KUGO2P__PRODUCTFAMILY__C"]) == {"F27 - ESSENTIALS GRASSY"}
    assert list(grassy["step2"]["NAME"]) == ["BRYCE CREW CHUNKY-NAVY-S/M"]
    assert list(result.templates["FALL SAMPLE"]["step1"]["NAME"]) == ["JACK-O-LANTERN CREW CHUNKY-PURE SNOW/CANDY CORN-S/M"]


def test_a_family_sample_group_still_follows_its_product_when_errors_are_skipped(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    rows = essentials_split_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "S/M", "BLACK", number=105, price=99, whs="BOTH"),
                status("ALIANA CARDI COTTON", "S/M", "BOTH WHS", number=105)]
    write_im(im, rows)
    samples = sample_list(tmp_path, ESSENTIALS_SPLIT_SAMPLES)
    result = build(essentials_split_season(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert not result.ok
    clean, _ = skip_error_products(result.templates, result.issues)
    for step, names in names_in(clean["ESSENTIALS COTTON SAMPLE"]).items():
        assert "ALIANA CARDI COTTON-BLACK-S/M" not in names, step
    assert set(clean["ESSENTIALS GRASSY SAMPLE"]["step1"]["NAME"]) == {"BRYCE CREW CHUNKY-NAVY-S/M"}


def test_the_sample_comes_from_the_row_of_the_sample_list_and_another_row_does_not_hold_it(tmp_path):
    # IN THE TREES (F27): the same tag colour twice, a 000 version and an SY version with other yarns.
    # The sample list names the 000 yarns, so the sample is that row even when the SY row comes first.
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708"])
    sy = product("ALIANA CARDI COTTON", "S/M", "BLACK", number=105, whs="SY")
    sy.update({"COLOR1": "YCA BLACK - 1708", "COLOR2": "YST PURE RED - 577"})
    rows[:0] = [sy, status("ALIANA CARDI COTTON", "S/M", "SHOPIFY ONLY", number=105)]
    write_im(im, rows)
    samples = sample_list(tmp_path, [("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708"])])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    found = result.issues.frame()
    name = "ALIANA CARDI COTTON-BLACK-S/M"
    assert "PRODUK_GANDA_BEDA_NILAI" in set(found[found["NAME"] == name]["KODE"])   # the main product stays held
    note = found[found["KODE"] == "SAMPLE_DARI_BARIS_DAFTAR"]
    assert len(note) == 1 and note.iloc[0]["JENIS"] == "PERINGATAN" and note.iloc[0]["NAME"] == name

    sample = result.templates["ESSENTIALS SAMPLE"]
    assert list(sample["step4"]["BOM1__C"]) == ["YCA BLACK - 1708"] and list(sample["step4"]["BOM2__C"]) == [None]
    clean, skipped = skip_error_products(result.templates, result.issues)
    assert ("ESSENTIALS", name) in skipped and name not in set(clean["ESSENTIALS"]["step1"]["NAME"])
    assert all(name in names for names in names_in(clean["ESSENTIALS SAMPLE"]).values())


def test_sample_match_leaves_buttons_and_stamps_out_on_both_sides_and_a_yarn_without_code_matches_by_name(tmp_path):
    # F27: the IM BOM has STAMP-… and XBP buttons between the yarns; the MATRIX list sometimes names a
    # button, never a stamp, and writes a yarn without its code (CHRISTMAS TREE: BJ RED GINGER).
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK",
              ["YCA BLACK - 1708", "STAMP-SNOW", "YCA SNOW - 528", "XBP 005 2 CM-PEARL", "BJ RED GINGER - 933"])
    set_yarns(rows, "ALIANA CARDI COTTON", "OLIVE / CHARCOAL", ["YCA OLIVE - 1", "YCA SNOW - 528"])
    write_im(im, rows)
    samples = sample_list(tmp_path, [("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK/SNOW",
                                      ["YCA BLACK - 1708", "XBP 005 2 CM-PEARL", "YCA SNOW - 528", "BJ RED GINGER"])])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert result.ok, result.issues.frame().to_string()
    sample = result.templates["ESSENTIALS SAMPLE"]
    assert list(sample["step1"]["NAME"]) == ["ALIANA CARDI COTTON-BLACK-S/M"]
    assert list(sample["step4"]["BOM2__C"]) == ["STAMP-SNOW"]   # stamps and buttons stay in the BOM


def test_sample_match_ignores_the_embro_note_and_stray_quotes_the_list_adds_to_a_yarn(tmp_path):
    # MATRIX list of 19 Nov: an embroidery yarn is written "YST RED GINGER - 719 - EMBRO JELUJUR 2PLY"
    # (the IM keeps the embro note in ENDS), and a colour can carry stray quotes ("YST BLACK - 1708 …").
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1708", "YCA SNOW - 528"])
    set_yarns(rows, "ALIANA CARDI COTTON", "OLIVE / CHARCOAL", ["YCA OLIVE - 1", "YCA SNOW - 528"])
    write_im(im, rows)
    samples = sample_list(tmp_path, [("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK/SNOW",
                                      ['"YCA BLACK - 1708', 'YCA SNOW - 528 - EMBRO RANTAI 2PLY"'])])
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out", samples_path=samples)
    assert result.ok, result.issues.frame().to_string()
    assert list(result.templates["ESSENTIALS SAMPLE"]["step1"]["NAME"]) == ["ALIANA CARDI COTTON-BLACK-S/M"]


def test_link_goes_to_lk1_or_lk2_by_gauge_as_s27_did(tmp_path):
    # F27 follows the S27 flow (user, 17 Nov 2026): LINK of gauge 1/2/3/8/9 in LT_LK1, of 4/5/7 in LT_LK2,
    # other gauges have no LINK column. F26 (template) put every LINK in LT_LK1.
    im = tmp_path / "F27 IM.xlsx"
    rows = (style_block("FOUR CREW", "000 ONLY", ["RED"], number=201, gauge="4I")
            + style_block("SIX CREW", "000 ONLY", ["RED"], number=202, gauge=6) + sample_rows())
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    step4 = result.templates["ESSENTIALS"]["step4"].set_index("NAME")
    four, six = step4.loc["FOUR CREW-RED-S/M"], step4.loc["SIX CREW-RED-S/M"]
    aliana = step4.loc["ALIANA CARDI COTTON-BLACK-S/M"]           # gauge 2
    assert (four["LT_LK1__C"], four["LT_LK2__C"]) == (None, 25)
    assert (aliana["LT_LK1__C"], aliana["LT_LK2__C"]) == (25, None)
    # Gauge 6 (BERKSHIRE, F27): machine minutes in LT_K6GB (user, 18 Nov 2026), LINK in LT_LK2 (SOP: LK2 = 5gg, 6gg brother, 6gg, 7gg).
    assert (six["LT_K6GB__C"], six["LT_LK1__C"], six["LT_LK2__C"]) == (54, None, 25)
    found = result.issues.frame()
    assert not set(found["KODE"]) & {"LINK_TANPA_KOLOM", "GAUGE_TIDAK_DIKENAL"}

    f26_rule = build(season_file(tmp_path, link_by_gauge=False), im, output_root=tmp_path / "out2")
    four = f26_rule.templates["ESSENTIALS"]["step4"].set_index("NAME").loc["FOUR CREW-RED-S/M"]
    assert (four["LT_LK1__C"], four["LT_LK2__C"]) == (25, None)


def test_buttons_and_zippers_take_their_count_from_ends_and_stamps_with_x_send_zero(tmp_path):
    # User, 19 Nov 2026: a button (XBP…) or zipper (XZIP…) is counted by its ENDS, which must be a whole number;
    # a stamp (STAMP…) written Y% = X and ENDS = X is sent as 0, like the F26 template and S26–S27.
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    for row in rows:
        if row["DESCRIPTION"] == "BOO CREW CHUNKY - S/M" and row[COLOR]:
            row.update({
                "C2Y%": 5, "C2 ENDS": "X", "COLOR2": "XBP 005 2 CM-PEARL",          # count in the wrong column
                "C3Y%": "x", "C3 ENDS": 3, "COLOR3": "XBP 729 2 CM-DARK ROAST",
                "C4Y%": 1, "C4 ENDS": "X", "COLOR 4": "XZIPAB-571-25 CM-ALMOND",    # zipper written like a yarn
                "C5Y%": 0.5, "C5 ENDS": 1, "COLOR5": "XZIPAB-208-25 CM-BLUE",       # ENDS is whole: Y% is ignored
                "C6Y%": "x", "C6 ENDS": "X", "COLOR6": "STAMP-SNOW",
                "C7Y%": "X", "C7 ENDS": "x", "COLOR7": "STAMP - BLACK",
                "C8Y%": "x", "C8 ENDS": 2.5, "COLOR8": "XBP 1",
            })
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    boo = result.templates["FALL"]["step4"].set_index("NAME").loc["BOO CREW CHUNKY-BLACK-S/M"]
    assert boo["BOM1QTY__C"] == 0                      # yarn with Y% x: 0 (20 Nov 2026)
    assert boo["BOM2QTY__C"] is None
    assert boo["BOM3QTY__C"] == 3
    assert boo["BOM4QTY__C"] is None
    assert boo["BOM5QTY__C"] == 1
    assert (boo["BOM6QTY__C"], boo["BOM7QTY__C"]) == (0, 0)
    assert boo["BOM8QTY__C"] is None
    found = result.issues.frame()
    wrong = found[found["KODE"] == "KANCING_RESLETING_ENDS_SALAH"]
    assert list(wrong["NAME"]) == ["BOO CREW CHUNKY-BLACK-S/M"]
    message = wrong["PESAN"].iloc[0]
    assert "BOM2" in message and "BOM4" in message and "BOM8" in message and "BOM3" not in message


def test_a_repeated_yarn_written_x_sends_zero_not_its_ply(tmp_path):
    # User, 20 Nov 2026: a yarn that already has its % in another slot is written again with Y% = X and its ply in
    # ENDS (PUMPKIN TRUCK CREW CHUNKY); its weight is in that other slot, so its qty is 0, not the ply. A yarn with X
    # whose colour has no % anywhere on the row is warned: its weight is counted nowhere.
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    for row in rows:
        if row["DESCRIPTION"] == "BOO CREW CHUNKY - S/M" and row[COLOR]:
            row.update({
                "C1Y%": 0.9, "C1 ENDS": 2, "COLOR1": "YST BLACK - 1708",
                "C2Y%": "x", "C2 ENDS": 2, "COLOR2": "YST  black - 1708",       # the same yarn again
                "C3Y%": "X", "C3 ENDS": 1, "COLOR3": "YCA RED - 1",             # no % anywhere: warned
                "C4Y%": "x", "C4 ENDS": 2, "COLOR 4": "XLABEL 1",               # not a yarn: ENDS, as before
            })
    write_im(im, rows)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    boo = result.templates["FALL"]["step4"].set_index("NAME").loc["BOO CREW CHUNKY-BLACK-S/M"]
    assert boo["BOM1QTY__C"] == pytest.approx(0.9 * 0.4)
    assert boo["BOM2QTY__C"] == 0                         # matched despite the spacing and case
    assert boo["BOM3QTY__C"] == 0
    assert boo["BOM4QTY__C"] == 2
    found = result.issues.frame()
    lost = found[(found["KODE"] == "BENANG_X_TANPA_PERSEN") & (found["NAME"] == "BOO CREW CHUNKY-BLACK-S/M")]
    assert len(lost) == 1
    assert "BOM3" in lost["PESAN"].iloc[0] and "BOM2" not in lost["PESAN"].iloc[0]


def test_bom_slots_go_up_to_bom40(tmp_path):
    # F27 sends BOM1–40 (user, 19 Nov 2026; was BOM1–18 like the S27 flow); the F26 template stopped at BOM11.
    extra = [h for n in range(12, 42) for h in (f"C{n}Y%", f"C{n} ENDS", f"COLOR{n}")]
    im = tmp_path / "F27 IM.xlsx"
    rows = sample_rows()
    for row in rows:
        if row["DESCRIPTION"] == "BOO CREW CHUNKY - S/M" and row[COLOR]:
            row.update({"C12Y%": 0.5, "COLOR12": "YST RED - 1", "C32Y%": "x", "C32 ENDS": 2, "COLOR32": "XBP 1",
                        "C41Y%": 0.1, "COLOR41": "YST BLUE - 2"})
    write_im(im, rows, headers=HEADERS + extra)
    result = build(season_file(tmp_path), im, output_root=tmp_path / "out")
    step4 = result.templates["FALL"]["step4"]
    assert list(step4.columns) == step4_columns(40)
    boo = step4.set_index("NAME").loc["BOO CREW CHUNKY-BLACK-S/M"]
    assert (boo["BOM12__C"], boo["BOM12QTY__C"]) == ("YST RED - 1", pytest.approx(0.5 * 0.4))
    assert (boo["BOM32__C"], boo["BOM32QTY__C"]) == ("XBP 1", 2)
    assert "BOM41__C" not in step4.columns
    found = result.issues.frame()
    assert list(found[found["KODE"] == "BOM_LEBIH_DARI_BATAS"]["NAME"]) == ["BOO CREW CHUNKY-BLACK-S/M"]

    f26 = build(season_file(tmp_path, bom_slots=11), im, output_root=tmp_path / "out2")
    assert list(f26.templates["FALL"]["step4"].columns) == STEP4_COLUMNS
