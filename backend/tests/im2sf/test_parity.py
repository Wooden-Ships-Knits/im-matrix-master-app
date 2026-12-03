"""Spec §11: the same IM, built here, gives exactly the templates UPLOADS FALL built (batch 2026-11-23_155233).

Skipped unless that batch is mounted at /parity:
  COMPOSE_FILE=docker-compose.yml:docker-compose.dev.yml docker compose run --rm --no-deps \
    -v "<UPLOADS FALL>/IM_to_Salesforce/Output/F27/2026-11-23_155233:/parity:ro" backend \
    sh -c "pip install -q pytest==8.4.2 && python -m pytest tests/im2sf/test_parity.py -q"
"""
from pathlib import Path

import pandas as pd
import pytest

from im2sf.build import build

BATCH = Path("/parity")
pytestmark = pytest.mark.skipif(not (BATCH / "templates.pkl").exists(), reason="UF batch not mounted at /parity")


def test_same_im_same_templates(tmp_path):
    im = next(BATCH.glob("input - *.xlsx"))
    result = build(BATCH / "F27.json", im, output_root=tmp_path, samples_path=BATCH / "daftar_sample.json")
    theirs = pd.read_pickle(BATCH / "templates.pkl")
    assert sorted(result.templates) == sorted(theirs)
    for collection, steps in theirs.items():
        assert sorted(result.templates[collection]) == sorted(steps)
        for step, frame in steps.items():
            pd.testing.assert_frame_equal(result.templates[collection][step], frame, check_dtype=True)
