"""The Salesforce upload, per season (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §5).

The UPLOADS FALL dashboard's API (dashboard/api/app.py) rewritten as a PDM router. It reads the batch store
(<IM2SF_DATA_DIR>/<season>/, the engine's files), saves edits through the engine, and queues jobs. It never builds,
dry-runs or uploads itself: those are jobs (app/sf_jobs.py), answered at once with 202 and run by the worker
(app/im2sf_worker.py).

Every route needs an operator, reads included (prices and costs): a guest gets 403, not 401, so PDM's client does
not sign them out (it clears the session on any 401). PDM has no accounts, so the engine's user fields get the
word "operator".

The upload hold, layer 1 (spec §6): POST …/upload answers 403 uploads_off unless IM2SF_UPLOADS_ENABLED is true,
read on every call (im2sf.hold), before anything else. The worker (layer 2) and the engine (layer 3) refuse on
their own.

Engine messages (BatchError, EditError) and status words pass through as the engine wrote them; their English is
the page's (spec §7, Plan D). Routes are plain `def`: the engine blocks on file locks, so they run in FastAPI's
threadpool.
"""
import io
import re
import shutil
import threading
import uuid
from collections import OrderedDict
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

from im2sf import batch as B
from im2sf import hold
from im2sf.edits import NOT_EDITABLE, EditError, apply_edits, field_column, index_products
from im2sf.season import SeasonError, load_season, seasons_dir
from im2sf.upload import py

from .. import sf_filters as F
from .. import sf_jobs, sf_sources
from ..auth import require_operator
from ..settings import settings

router = APIRouter(prefix="/api/sf", tags=["salesforce upload"], dependencies=[Depends(require_operator)])

STEPS = ("step1", "step2", "step3", "step4")
STORED_PREFIX = "input - "   # the engine keeps the IM in the batch as "input - <name>"
SEASON_NAME = re.compile(r"[A-Z0-9][A-Z0-9-]*")
BATCH_NAME = re.compile(r"\d{4}-\d{2}-\d{2}_\d{6}")
LINKED_CELLS = {
    "price": [("step2", "UnitPrice"), ("step3", "UnitPrice"), ("step4", "KUGO2P__STANDARDPRICE__C")],
    "status": [("step1", "DESCRIPTION"), ("step1", "SHOPIFY__C")],
    "name": [(s, "NAME") for s in STEPS],
}
# The UPLOAD column of the tables: the last upload of each product (status_produk.json).
UPLOAD_COLUMN = "UPLOAD"
UPLOAD_LABEL = {"diupload": "sudah", "gagal": "gagal", "dilewati": "dilewati", "terputus": "terputus"}
UPLOADS_OFF = {"error": sf_jobs.UPLOADS_OFF, "code": "uploads_off"}
JOB_RUNNING = {"error": sf_jobs.JOB_RUNNING, "code": "job_running"}
CACHE_SIZE = 32

_cache = OrderedDict()   # (batch folder, kind) -> (stamp, value)
_cache_lock = threading.Lock()


def season_of(season):
    """The season's upload settings (seasons/<season>.json), or 404."""
    if not SEASON_NAME.fullmatch(season) or not (seasons_dir() / f"{season}.json").is_file():
        raise HTTPException(404, f"No upload settings for {season} yet")
    try:
        return load_season(season)
    except SeasonError as exc:
        raise HTTPException(422, str(exc)) from None


def root_of(season):
    """The season's folder in the batch store, e.g. /app/data/im2sf/F27."""
    return Path(settings.im2sf_data_dir) / season_of(season).season


def batch_dir(season, batch_id):
    d = root_of(season) / batch_id
    if not BATCH_NAME.fullmatch(batch_id) or not (d / "batch.json").is_file():
        raise HTTPException(404, f"No batch {batch_id}")
    return d


def cached(d, kind, stamp_files, compute):
    """compute(), kept until one of stamp_files changes; the least recently used entries go first."""
    stamp = tuple(f.stat().st_mtime_ns if f.exists() else 0 for f in stamp_files)
    key = (str(d), kind)
    with _cache_lock:
        hit = _cache.get(key)
        if hit and hit[0] == stamp:
            _cache.move_to_end(key)
            return hit[1]
    value = compute()
    with _cache_lock:
        _cache[key] = (stamp, value)
        _cache.move_to_end(key)
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return value


def clean(value):
    value = py(value)
    return value.isoformat() if hasattr(value, "isoformat") else value


def page_of(items, page, size):
    size = max(1, min(int(size), 500))
    page = max(1, int(page))
    return {"total": len(items), "page": page, "size": size, "items": items[(page - 1) * size: page * size]}


def im_name(meta):
    """The name of the IM a batch was built from, as it was uploaded."""
    return (meta.get("input_file") or "").removeprefix(STORED_PREFIX) or None


def attempts(meta):
    """Every upload attempt of a batch, oldest first: all products (upload_<n>/), selected (upload_pilihan_<n>/)."""
    chosen = B.pilihan_record(meta)
    records = (("main", [*(meta.get("upload_history") or []), meta.get("upload") or {}]),
               ("selected", [*(chosen.get("history") or []), chosen.get("upload") or {}]))
    out = [{"part": part, **{k: a.get(k) for k in ("attempt", "files", "by", "started_at", "finished_at", "step",
                                                   "failed", "error", "sent")}}
           for part, found in records for a in found if a]
    return sorted(out, key=lambda a: a["started_at"] or "")


def dry_run_steps(d):
    """The dry-run's counts per step and action (its log's Ringkasan sheet)."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        if not path.exists():
            return []
        df = pd.read_excel(path, sheet_name="Ringkasan")
        return [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]
    return cached(d, "dry-run-steps", [path], compute)


def products_of(d):
    """The batch's collections and how many products it has."""
    def compute():
        templates = B.load_templates(d)
        return {"collections": list(templates), "products": B.count_products(templates)}
    return cached(d, "products", [d / "templates.pkl"], compute)


# ---- who, which seasons -----------------------------------------------------------------------------------------

@router.get("/me")
def me():
    """Whether uploads are on (spec §6), and the seasons that have upload settings (seasons/<season>.json)."""
    seasons = []
    for path in sorted(seasons_dir().glob("*.json")):
        try:
            s = load_season(path)
        except SeasonError as exc:
            seasons.append({"season": path.stem, "error": str(exc)})
            continue
        seasons.append({"season": path.stem, "name": s.season, "kind": s.kind, "wip": s.wip})
    return {"uploads_enabled": hold.uploads_enabled(), "seasons": seasons}


# ---- batches ----------------------------------------------------------------------------------------------------

@router.get("/{season}/batches")
def batches(season: str):
    """The season's batches, newest first; an open batch that is not the newest is usang (Outdated)."""
    root = root_of(season)
    out = []
    for b in B.list_batches(root):
        out.append({"id": b["id"], "status": b["status"], "created_at": b.get("created_at"),
                    "created_by": b.get("created_by"), "target": b.get("target"),
                    "source": b.get("source", sf_sources.IM), "im_name": im_name(b), "dry_run": b.get("dry_run"),
                    "blocking": b.get("blocking"), "error": b.get("error"), "attempts": attempts(b)})
    return {"batches": out, "upload_running": B.upload_running(root)}


@router.get("/{season}/batches/latest")
def latest(season: str):
    d = B.latest_batch(root_of(season))
    if d is None:
        raise HTTPException(404, "No batch yet: upload an IM")
    return detail(season, d.name)


@router.get("/{season}/batches/{batch_id}")
def detail(season: str, batch_id: str):
    """The batch card: the engine's batch.json, plus what the page decides on."""
    s = season_of(season)
    d = batch_dir(season, batch_id)
    meta = B.read_meta(d)
    is_latest = B.is_latest(d)
    status = B.effective_status(d, meta, B.latest_batch(d.parent))
    dry_run_clean = (not meta.get("error") and not meta.get("dry_run_failed")
                     and "PRICEBOOK" not in (meta.get("blocking") or []))
    on = hold.uploads_enabled()
    return {**meta, **products_of(d), "id": d.name, "status": status, "is_latest": is_latest,
            "source": meta.get("source", sf_sources.IM), "im_name": im_name(meta), "kind": s.kind, "wip": s.wip,
            "edits": len(B.load_edits(d)), "dry_run_steps": dry_run_steps(d), "attempts": attempts(meta),
            "uploads_enabled": on,
            "can_edit": is_latest and status in B.EDITABLE,
            "can_upload": on and is_latest and status in B.UPLOADABLE and not s.wip,
            "can_upload_selected": on and is_latest and not s.wip and B.running_part(meta) is None and dry_run_clean,
            "upload_running": B.upload_running(d.parent),
            "not_in_im": B.edits_not_in_im(d.parent) if is_latest else []}
