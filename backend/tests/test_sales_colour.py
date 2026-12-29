"""A substitute colour sells as the colour it stands in for (app/sales/text.py)."""
from app.sales.text import base_colour, sales_colour


def test_the_number_goes_wherever_it_stands():
    assert base_colour("OAT HEATHER 2") == "OAT HEATHER"
    assert base_colour("INDIGO COAST HEATHER 2/ALMOND BUTTER") == "INDIGO COAST HEATHER/ALMOND BUTTER"
    assert base_colour("INKY NIGHT 4/CERULEAN 3") == "INKY NIGHT/CERULEAN"
    assert base_colour("BREAKER WHITE STRIPE 2") == "BREAKER WHITE STRIPE"


def test_other_numbers_stay():
    for colour in ("OAT HEATHER", "14-RED GINGER/PURE SNOW", "", "PANTONE 19"):
        assert base_colour(colour) == colour


def test_the_base_wins_and_nothing_is_lost():
    colours = {"OAT HEATHER": 1, "OAT HEATHER 2": 2, "LATTE 2": 3}
    assert sales_colour(colours, "OAT HEATHER 2") == 1
    assert sales_colour(colours, "OAT HEATHER") == 1
    assert sales_colour(colours, "LATTE 2") == 3
    assert sales_colour(colours, "KHAKI") is None
