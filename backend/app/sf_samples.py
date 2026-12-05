"""The season's reps sample list (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §3, Release 2).

The list is the JSON made from the season's MATRIX MASTER: per style its sheet and colour groups, the colours above
the black line being the reps samples (im2sf/samples.py). A season has one list in use, next to its batches:
<IM2SF_DATA_DIR>/<season>/daftar_sample.json, with daftar_sample.meta.json beside it (name, by, at, colours,
styles). Every build reads it (im2sf/build.py sample_list_path) and keeps a copy in the batch.

The UPLOADS FALL dashboard stored a new list at once and then rebuilt the newest batch (dashboard/api/app.py
save_sample_list). Here the two are one job, kind sample_list: the API checks the file and stages it in
<season>/.uploads/<id>/ (check), the worker makes it the season's list (store), then processes the newest batch again.
So the list never changes under a build that is running, and one job per season holds for it as for any job.

A season has no list until an operator uploads one (user, 2026-12-05): nothing is seeded, and until then a build
has no reps samples (the warning DAFTAR_SAMPLE_BELUM_ADA).
"""
import json
import os
import shutil
from pathlib import Path

from im2sf import batch as B
from im2sf.samples import SAMPLE_LIST, SAMPLE_LIST_META, SampleListError, load_sample_list

MAX_MB = 5            # as UPLOADS FALL (MAX_SAMPLE_LIST_BYTES); the F27 list is 0.2 MB
STAGED = SAMPLE_LIST  # the staged file's name in its .uploads/<id>/ folder
EMPTY = "The sample list has no colours above the black line"


def summary(entries):
    """How big a list is: its colours (the reps samples it names) and styles."""
    return {"colours": len(entries), "styles": len({(e["sheet"], e["style"]) for e in entries})}


def check(source, name, folder, max_mb=MAX_MB):
    """Stage an uploaded sample list as ``folder``/daftar_sample.json and check it. Returns {name, colours,
    styles}. Raises ValueError, leaving nothing behind, for a name that is not .json, a file over ``max_mb`` MB, or a
    file that is not a sample list (the engine's SampleListError, in its words)."""
    name = Path(name or "").name.strip()
    if not name.lower().endswith(".json"):
        raise ValueError("The sample list must be a .json file")
    limit = max_mb * 1024 * 1024
    data = source.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"The sample list is larger than {max_mb} MB")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / STAGED
    try:
        path.write_bytes(data)
        entries = load_sample_list(path)
        if not entries:
            raise ValueError(EMPTY)
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return {"name": name, **summary(entries)}


def store(staged, root, name, by, now=None):
    """Make the staged list the season's list in use (``root``: the season's folder) and write its meta. Returns the
    meta. Checked again first: a file that is not a sample list raises SampleListError and changes nothing."""
    entries = load_sample_list(staged)
    if not entries:
        raise SampleListError(EMPTY)
    meta = {"name": name, "by": by, "at": B.now_text(now), **summary(entries)}
    root.mkdir(parents=True, exist_ok=True)
    os.replace(staged, root / SAMPLE_LIST)   # .uploads/ is inside root: the same disk, so this is atomic
    tmp = root / f".{SAMPLE_LIST_META}.tmp"
    tmp.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, root / SAMPLE_LIST_META)
    return meta


def info(root):
    """The season's list in use, {name, by, at, colours, styles}, or None while it has none."""
    if not (root / SAMPLE_LIST).is_file():
        return None
    try:
        return json.loads((root / SAMPLE_LIST_META).read_text(encoding="utf-8"))
    except (OSError, ValueError):   # a list put there by hand
        return {"name": SAMPLE_LIST}
