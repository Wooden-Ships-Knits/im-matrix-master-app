"""Sources (spec §4.2, D2): the IM's product records, and the source each batch records."""
import pandas as pd
import pytest

from im2sf import batch as B
from im2sf.season import load_season
from im2sf.templates import build_templates

from app import sf_sources


def test_from_im_gives_the_records_the_batch_was_built_from(store, make_batch):
    d = make_batch(0)
    records, issues, _ = sf_sources.from_im(store.im, "F27")
    assert records and all("reps" in r for r in records)
    rebuilt = build_templates(records, load_season("F27"), issues)
    kept = B.load_templates(d)
    assert sorted(rebuilt) == sorted(kept)
    for collection, steps in kept.items():
        for step, frame in steps.items():
            pd.testing.assert_frame_equal(rebuilt[collection][step], frame)


def test_a_batch_records_its_source(store, make_batch):
    d = make_batch(0)
    assert "source" not in B.read_meta(d)   # the engine knows nothing of sources
    sf_sources.record_source(d, sf_sources.IM)
    assert B.read_meta(d)["source"] == "im"


def test_only_known_sources(tmp_path):
    with pytest.raises(ValueError):
        sf_sources.record_source(tmp_path, "pdm")
