"""The sheet's legend: a fill is the legend nearest it."""
from app.release_plan import legend


def test_a_fill_is_the_legend_nearest_it_and_notes_are_none():
    assert legend.from_fill("00B0F0") == "repeat"
    assert legend.from_fill("FFFFFF") == legend.from_fill("lt1") == "new"
    assert legend.from_fill("1EFF00") == "already_released"
    assert legend.from_fill("FFC000") == "future_release"
    assert legend.from_fill("B482DA") == "same_date"          # the sheet's other purple
    assert legend.from_fill("00FFFF") == "o4"
    # Yellow TBD notes, red CXL notes, grey dates: not a legend.
    assert legend.from_fill("FFFF00") is None
    assert legend.from_fill("FF0000") is None
    assert legend.from_fill("BFBFBF") is None
