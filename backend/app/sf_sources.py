"""Where a batch's products come from (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.2, D2).

Release 1 has one source, the IM workbook. Every batch records its source in its batch.json ("source": "im"),
next to the IM's name the engine already keeps ("input_file"). Release 5 adds from_pdm(season): it must return
records of the same shape as from_im, so nothing after "source → product records" changes.

from_im is what the engine's build() does before it makes the templates: read the IM (reader.read_im), place the
reader's findings in their collections, then mark the reps samples from the season's sample list
(samples.mark_samples). In Release 1 build() still reads the IM itself, because the engine moved over unchanged
(D1; tests/im2sf/test_parity.py); from_im is the seam, held to the same records by
tests/sf_upload/test_sf_sources.py: its records make exactly the templates a batch holds.
"""
from pathlib import Path

from im2sf import batch as B
from im2sf.build import fill_collections, sample_list_path
from im2sf.reader import read_im
from im2sf.samples import SampleListError, load_sample_list, mark_samples
from im2sf.season import load_season
from im2sf.validation import BERAT, Issues

from .settings import settings

IM = "im"
SOURCES = (IM,)


def from_im(path, season, samples_path=None):
    """(records, issues, info) of the IM at ``path`` for ``season`` (a season name or file, as the engine takes
    it): one record per colour row, the reps samples marked from ``samples_path``, else the season's current list
    in the batch store. A finding that stops the read (a missing column …) raises validation.BuildError, as in
    build()."""
    season = load_season(season)
    issues = Issues()
    records, info = read_im(Path(path), season, issues, season.bom_slots)
    fill_collections(issues, records)
    if season.kind == "product":   # swatches have no reps samples
        entries = None
        samples = sample_list_path(season, settings.im2sf_data_dir, samples_path)
        if samples is not None:
            try:
                entries = load_sample_list(samples)
            except SampleListError as exc:
                issues.add(BERAT, "DAFTAR_SAMPLE_RUSAK", str(exc))
                entries = []
        mark_samples(records, entries, list(season.collections), issues)
    return records, issues, info


def record_source(batch_dir, source):
    """Write the batch's source into its batch.json, under the engine's batch lock."""
    if source not in SOURCES:
        raise ValueError(f"Unknown source: {source}")
    with B.batch_lock(batch_dir):
        meta = B.read_meta(batch_dir)
        meta["source"] = source
        B.write_meta(batch_dir, meta)
