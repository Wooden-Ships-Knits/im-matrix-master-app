"""Double photos: which Dropbox files are doubles, whose styles they show,
and which copy of a frame a style keeps. Names are the shoot's own (S26)."""
from app.release_plan import doubles

KATE = {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK", "BREAKER WHITE"]}
DAISY = {"id": 12, "name": "MINI DAISY V COTTON", "colours": ["CHERRY PASTILLE", "CAPRICE PINK"]}
JULIA = {"id": 13, "name": "JULIA CREW LIGHTWEIGHT", "colours": ["HALF MOON", "PURE SNOW"]}
BALLET = {"id": 14, "name": "BALLET 3/4 SLEEVE TOP COTTON",
          "colours": ["QUAYSIDE GRAY", "BREAKER WHITE"]}
LOBSTER = {"id": 15, "name": "LOBSTER STRIPED CREW COTTON",
           "colours": ["DARKEST INDIGO/WHITE/RED", "WHITE"]}
STYLES = [KATE, DAISY, JULIA, BALLET, LOBSTER]
ROOT = "/Web Admin/Photos/26SPRING"


def f(path, h, size=8_000_000):
    return {"path_display": f"{ROOT}/{path}", "path_lower": f"{ROOT}/{path}".lower(),
            "name": path.rsplit("/", 1)[-1], "content_hash": h, "size": size}


def test_a_double_is_a_photo_with_a_d_before_its_shot():
    assert doubles.parse("S26 KATE STRIPED V CT CAPRICE PINK D M0117 - CC.jpg") == \
        ("S26 KATE STRIPED V CT CAPRICE PINK", "M0117")
    assert doubles.parse("S26 BALLET 3 4 SLEEVE TOP CT QUAYSIDE GRAY T D 4906.JPG") == \
        ("S26 BALLET 3 4 SLEEVE TOP CT QUAYSIDE GRAY T", "4906")
    assert doubles.parse("S26 ANCHOR RAGLAN CT DARKEST INDIGO S D (S) 4410.jpg")[1] == "4410"
    # Single photos, raw files, macOS shadows and handles are not.
    assert doubles.parse("S27 [SY-AV] BEACH V COTTON KHAKI H0012.JPG") is None
    assert doubles.parse("S26 KATE STRIPED V CT CAPRICE PINK D M0117.CR3") is None
    assert doubles.parse("._S26 KATE STRIPED V CT CAPRICE PINK D M0117.jpg") is None
    assert doubles.parse("S26 KATE D @someone 4410.jpg") is None


def test_the_style_is_the_nearest_season_folder():
    assert doubles.style_folder(f"{ROOT}/S26 BEACH/S26-ANCHOR RAGLAN COTTON (S)/x.jpg") \
        == ("S26", "ANCHOR RAGLAN COTTON")
    assert doubles.style_folder(
        f"{ROOT}/S26 LAKE - REVIEWED/S26-KEY WEST CREW COTTON/NEED EDITING/x.jpg") \
        == ("S26", "KEY WEST CREW COTTON")
    assert doubles.style_folder("/Photos/26FALL/F26 X/F26-FLAG V TEE COTTON/x.jpg") \
        == ("F26", "FLAG V TEE COTTON")
    assert doubles.style_folder(f"{ROOT}/S26 BEACH/x.jpg") is None


def test_the_colour_is_the_last_of_the_styles_colours_the_name_spells():
    assert doubles.colour_in("S26 KATE STRIPED V CT CAPRICE PINK", KATE["colours"]) \
        == "CAPRICE PINK"
    # Names lose the '/': DARKEST INDIGO/WHITE/RED is spelled with spaces.
    assert doubles.colour_in("S26 LOBSTER STRIPED CR CT DARKEST INDIGO WHITE RED",
                             LOBSTER["colours"]) == "DARKEST INDIGO/WHITE/RED"
    # A colour word in the style's name is not the colour.
    assert doubles.colour_in("S26 PINK LEMONADE V CT BREAKER WHITE", ["PINK", "BREAKER WHITE"]) \
        == "BREAKER WHITE"
    assert doubles.colour_in("S26 KATE STRIPED V CT SUNSET RED", KATE["colours"]) is None


def test_one_photo_in_two_style_folders_is_one_double_of_both():
    found, unknown = doubles.plan([
        f("S26 BLOSSOM/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT CAPRICE PINK D M0117.jpg",
          "h1"),
        f("S26 BLOSSOM/S26-MINI DAISY V COTTON/S26 MINI DAISY V CT CHERRY PASTILLE D M0117.jpg",
          "h1"),
    ], "S26", STYLES)
    assert unknown == []
    assert len(found) == 1
    d = found[0]
    assert (d.content_hash, d.shot) == ("h1", "M0117")
    assert d.styles == {11: ["CAPRICE PINK"], 12: ["CHERRY PASTILLE"]}
    assert d.path.endswith("s26 kate striped v ct caprice pink d m0117.jpg")


def test_two_colours_of_one_style_on_one_photo():
    found, _ = doubles.plan([
        f("S26 ESSENTIALS/S26-JULIA CREW LIGHTWEIGHT/S26 JULIA CR LW HALF MOON D M0725.jpg", "h2"),
        f("S26 ESSENTIALS/S26-JULIA CREW LIGHTWEIGHT/S26 JULIA CR LW PURE SNOW D M0725.jpg", "h2"),
    ], "S26", STYLES)
    assert [d.styles for d in found] == [{13: ["HALF MOON", "PURE SNOW"]}]


def test_folder_names_without_the_slash_still_find_the_style():
    found, _ = doubles.plan([
        f("S26 X/S26-BALLET 3 4 SLEEVE TOP COTTON/S26 BALLET 3 4 SLEEVE TOP CT QUAYSIDE GRAY T D "
          "4906.jpg", "h3"),
    ], "S26", STYLES)
    assert found[0].styles == {14: ["QUAYSIDE GRAY"]}


def test_a_style_keeps_the_best_copy_of_a_frame():
    raw = "S26 ESSENTIALS/S26-JULIA CREW LIGHTWEIGHT/S26 JULIA CR LW PURE SNOW D M0725.jpg"
    cc = ("S26 ESSENTIALS - REVIEWED/S26-JULIA CREW LIGHTWEIGHT/"
          "S26 JULIA CR LW PURE SNOW D M0725 - CC.jpg")
    todo = ("S26 ESSENTIALS - REVIEWED/S26-JULIA CREW LIGHTWEIGHT/NEED EDITING/"
            "S26 JULIA CR LW PURE SNOW D M0725.jpg")
    found, _ = doubles.plan([f(raw, "raw"), f(cc, "cc"), f(todo, "todo")], "S26", STYLES)
    assert [d.content_hash for d in found] == ["cc"]


def test_a_copy_kept_by_one_style_and_not_another_shows_only_where_it_is_best():
    # The raw frame is in both styles' folders; the corrected one only in KATE's.
    found, _ = doubles.plan([
        f("A/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT CAPRICE PINK D M0117.jpg", "raw"),
        f("A/S26-MINI DAISY V COTTON/S26 MINI DAISY V CT CAPRICE PINK D M0117.jpg", "raw"),
        f("A/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT CAPRICE PINK D M0117 - CC.jpg", "cc"),
    ], "S26", STYLES)
    assert {d.content_hash: sorted(d.styles) for d in found} == {"cc": [11], "raw": [12]}


def test_folders_that_are_no_style_of_the_season_are_reported_once():
    found, unknown = doubles.plan([
        f("A/S26-OLD NAME CREW COTTON/S26 OLD NAME CR CT RED D M0001.jpg", "h4"),
        f("A/S26-OLD NAME CREW COTTON/S26 OLD NAME CR CT BLUE D M0002.jpg", "h5"),
        f("A/S26 KATE STRIPED V CT CAPRICE PINK D M0003.jpg", "h6"),   # in no style folder
    ], "S26", STYLES)
    assert found == []
    assert unknown == ["OLD NAME CREW COTTON"]


def test_two_styles_of_one_name_are_told_apart_by_the_colour():
    a = {"id": 21, "name": "MARINA CREW MERCER", "colours": ["PALE SHALE"]}
    b = {"id": 22, "name": "MARINA CREW MERCER", "colours": ["SEA GLASS"]}
    found, _ = doubles.plan([
        f("A/S26-MARINA CREW MERCER/S26 MARINA CR MERCER SEA GLASS D M0009.jpg", "h7"),
        f("A/S26-MARINA CREW MERCER/S26 MARINA CR MERCER NAVY D M0010.jpg", "h8"),
    ], "S26", [a, b])
    by = {d.content_hash: d.styles for d in found}
    assert by["h7"] == {22: ["SEA GLASS"]}
    assert by["h8"] == {21: [], 22: []}          # no colour to go by: both


def test_the_copy_in_the_bucket_is_named_for_its_styles_and_frame():
    assert doubles.photo_name("S27", ["KATE STRIPED V COTTON", "MINI DAISY V COTTON"], "M0117",
                              "0123456789abcdef", ".jpg") \
        == "s27/doubles/kate-striped-v-cotton+mini-daisy-v-cotton-m0117-0123456789.jpg"


def test_corrected_copies_in_folders_count_as_corrected():
    found, _ = doubles.plan([
        f("S27 X/S27-JULIA CREW LIGHTWEIGHT/S27 JULIA CR LW PURE SNOW D H0010.jpg", "raw"),
        f("S27 X/S27-JULIA CREW LIGHTWEIGHT/WOODEN SHIPS CC/S27 JULIA CR LW PURE SNOW D H0010.jpg",
          "cc"),
    ], "S27", STYLES)
    assert [d.content_hash for d in found] == ["cc"]
    found, _ = doubles.plan([
        f("S27 X/S27-JULIA CREW LIGHTWEIGHT/NEED EDITING/S27 JULIA CR LW PURE SNOW D H0011.jpg",
          "todo"),
        f("S27 X/S27-JULIA CREW LIGHTWEIGHT/BATCH EDITED BY WEB TEAM/"
          "S27 JULIA CR LW PURE SNOW D H0011.jpg", "edited"),
    ], "S27", STYLES)
    assert [d.content_hash for d in found] == ["edited"]


def test_pictures_of_other_seasons_and_old_designs_are_not_this_release():
    for folder in ("Possible to Recolor for S26", "PAST SEASON IMAGES", "OLD DESIGN",
                   "CANCEL FROM S26", "HOLD FROM S25", "NOT POSSIBLE TO RECOLOR"):
        found, _ = doubles.plan([
            f(f"A/S26-KATE STRIPED V COTTON/{folder}/S26 KATE STRIPED V CT CAPRICE PINK D M0117.jpg",
              "h"),
        ], "S26", STYLES)
        assert found == [], folder


def test_a_repeats_doubles_come_from_the_season_it_was_new():
    # S27's FLAG V TEE COTTON (id 31) ran in F26 as FLAG V TEE; its alias is that name.
    s27 = [{"id": 31, "name": "FLAG V TEE COTTON", "colours": ["FLAG"]},
           {"id": 31, "name": "FLAG V TEE", "colours": ["FLAG"]},
           {"id": 32, "name": "LOBSTER ROLL CREW COTTON", "colours": ["DARKEST INDIGO/REAL RED"]}]
    found, unknown = doubles.plan([
        {"path_display": "/Photos/26FALL/F26 AM/F26-FLAG V TEE/F26 FLAG V TEE CT FLAG D M0117.jpg",
         "path_lower": "/photos/26fall/a/f26 flag v tee ct flag d m0117.jpg", "name":
         "F26 FLAG V TEE CT FLAG D M0117.jpg", "content_hash": "f26", "size": 1},
        {"path_display": "/Photos/26SPRING/S26 AM/S26-LOBSTER ROLL CREW COTTON/"
                         "S26 LOBSTER ROLL CR CT DARKEST INDIGO REAL RED D M0117.jpg",
         "path_lower": "/photos/26spring/b/x d m0117.jpg", "name":
         "S26 LOBSTER ROLL CR CT DARKEST INDIGO REAL RED D M0117.jpg", "content_hash": "s26", "size": 1},
        # An S26 style that did not come back is not "unknown" for S27.
        {"path_display": "/Photos/26SPRING/S26 AM/S26-GONE CREW COTTON/S26 GONE CR CT RED D M0001.jpg",
         "path_lower": "/photos/26spring/c/y d m0001.jpg", "name": "S26 GONE CR CT RED D M0001.jpg",
         "content_hash": "gone", "size": 1},
    ], "S27", s27)
    # Same frame number in two shoots: two pictures, not two copies of one.
    assert {(d.shoot, d.shot, d.content_hash): d.styles for d in found} == {
        ("F26", "M0117", "f26"): {31: ["FLAG"]},
        ("S26", "M0117", "s26"): {32: ["DARKEST INDIGO/REAL RED"]}}
    assert unknown == []


def test_a_repeat_colour_takes_the_latest_shoots_best_single_photo():
    kate = [{"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK", "BREAKER WHITE"]}]
    files = [
        f("S26 X/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT CAPRICE PINK M0042.jpg", "s26raw"),
        f("S26 X/S26-KATE STRIPED V COTTON/WOODEN SHIPS CC/S26 KATE STRIPED V CT CAPRICE PINK M0042.jpg",
          "s26cc"),
        {**f("x/F25-KATE STRIPED V COTTON/F25 KATE STRIPED V CT CAPRICE PINK M0001.jpg", "f25"),
         "path_display": "/Photos/25FALL/F25 X/F25-KATE STRIPED V COTTON/F25 KATE STRIPED V CT CAPRICE PINK M0001.jpg"},
        # A double, the season's own shoot and a colour nobody asked for are not taken.
        f("S26 X/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT CAPRICE PINK D M0050.jpg", "double"),
        {**f("x", "own"), "name": "S27 KATE STRIPED V CT CAPRICE PINK H0001.jpg",
         "path_display": "/Photos/27SPRING/S27 X/S27-KATE STRIPED V COTTON/S27 KATE STRIPED V CT CAPRICE PINK H0001.jpg"},
        f("S26 X/S26-KATE STRIPED V COTTON/S26 KATE STRIPED V CT BREAKER WHITE M0044.jpg", "white"),
    ]
    got = doubles.repeat_photos(files, "S27", kate, {(11, "CAPRICE PINK")})
    assert [(p.style_id, p.colour, p.content_hash, p.shoot) for p in got] == \
        [(11, "CAPRICE PINK", "s26cc", "S26")]
    assert doubles.is_single("S26 KATE STRIPED V CT CAPRICE PINK M0042.jpg")
    assert not doubles.is_single("S26 KATE STRIPED V CT CAPRICE PINK D M0050.jpg")
    assert doubles.shoot_order("S26") < doubles.shoot_order("F26") < doubles.shoot_order("S27")
    assert doubles.repeat_photo_name("S27", "BALLET 3/4 SLEEVE TOP COTTON", "ALMOND BUTTER", "0123456789ab") \
        == "s27/repeats/ballet-3-4-sleeve-top-cotton_almond-butter-0123456789.jpg"
