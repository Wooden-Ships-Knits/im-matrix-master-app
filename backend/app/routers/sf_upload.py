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

Release 2 (2026-12-05): the reps samples — the "<COLLECTION> SAMPLE" groups, uploaded apart from the main products,
per group — and the season's reps sample list (app/sf_samples.py). The tables, keys, values and skipped rows take
?part=main|sample (the engine's UTAMA and SAMPLE, as UPLOADS FALL's ?part= did); Upload selected takes main products
only, and Upload samples is part sample with the groups chosen. Swatches are their own season (F27-SWATCH) and use
the same routes.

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
from .. import sf_jobs, sf_samples, sf_sources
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
# ?part= of the tables: the main products or the reps samples (UPLOADS FALL's utama / sample).
TABLE_PARTS = ("main", "sample")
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
    """Every upload attempt of a batch, oldest first: all products (upload_<n>/), selected (upload_pilihan_<n>/) and
    reps samples (upload_sample_<n>/, with the groups it sent)."""
    chosen, sample = B.pilihan_record(meta), B.sample_record(meta)
    records = (("main", [*(meta.get("upload_history") or []), meta.get("upload") or {}]),
               ("selected", [*(chosen.get("history") or []), chosen.get("upload") or {}]),
               ("sample", [*(sample.get("history") or []), sample.get("upload") or {}]))
    out = [{"part": part, **{k: a.get(k) for k in ("attempt", "files", "by", "started_at", "finished_at", "step",
                                                   "failed", "error", "sent", "collections")}}
           for part, found in records for a in found if a]
    return sorted(out, key=lambda a: a["started_at"] or "")


def dry_run_steps(d, part="main"):
    """The dry-run's counts per step and action of one part, the main products or the reps samples: its log's Log
    sheet counted the way its Ringkasan sheet counts every row (an action without its reason). Each part is uploaded
    on its own, so each confirm counts its own rows."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        log = pd.read_excel(path, sheet_name="Log") if path.exists() else pd.DataFrame()
        if log.empty:
            return []
        log = log[[in_part(c, part) for c in log["COLLECTION"]]]
        log = log.assign(AKSI=log["AKSI"].astype(str).str.replace(r" \(.*", "", regex=True))
        counts = log.groupby(["STEP", "AKSI"]).size().reset_index(name="JUMLAH")
        return [{k: clean(v) for k, v in r.items()} for r in counts.to_dict("records")]
    return cached(d, f"dry-run-steps-{part}", [path], compute)


def products_of(d):
    """The batch's collections and how many products it has (main products and reps samples)."""
    def compute():
        templates = B.load_templates(d)
        return {"collections": list(templates), "products": B.count_products(templates)}
    return cached(d, "products", [d / "templates.pkl"], compute)


def sample_info(d):
    """The batch's reps samples (the engine's sample_preview): total, held, held_list (each held sample with its
    product's blocking codes) and collections (per group: samples, held, dry-run inserts and updates, its last
    upload). Raises ValueError for a blocking finding not tied to a product (then every sample is suspect)."""
    return cached(d, "sample-preview", [d / "templates.pkl", d / "laporan_validasi.xlsx", d / "batch.json",
                                        d / "dryrun_upload_log.xlsx"], lambda: B.sample_preview(d))


def ready_groups(d):
    """The sample groups without a held sample: they can be uploaded (per group; user, 19 Nov 2026)."""
    try:
        return [g["collection"] for g in sample_info(d)["collections"] if not g["held"]]
    except ValueError:   # a blocking finding not tied to a product holds every group
        return []


# ---- who, which seasons -----------------------------------------------------------------------------------------

@router.get("/me")
def me():
    """Whether uploads are on (spec §6), and the seasons that have upload settings (seasons/<season>.json)."""
    seasons = []
    for path in sorted(seasons_dir().glob("*.json"), key=lambda p: p.stem):   # F27 before F27-SWATCH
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
    products = products_of(d)
    has_samples = any(B.is_sample(c) for c in products["collections"])
    edits = B.load_edits(d)
    _, keys, _ = view(d)
    sample_keys = {key for (c, _, _), key in keys.items() if B.is_sample(c)}
    edits_sample = sum(e["key"] in sample_keys for e in edits)
    return {**meta, **products, "id": d.name, "status": status, "is_latest": is_latest,
            "source": meta.get("source", sf_sources.IM), "im_name": im_name(meta), "kind": s.kind, "wip": s.wip,
            "edits": len(edits), "edits_main": len(edits) - edits_sample, "edits_sample": edits_sample,
            "dry_run_steps": dry_run_steps(d), "dry_run_steps_sample": dry_run_steps(d, "sample"),
            "attempts": attempts(meta),
            "sample": B.sample_record(meta), "has_samples": has_samples,
            "uploads_enabled": on,
            "can_edit": is_latest and status in B.EDITABLE,
            "can_upload": on and is_latest and status in B.UPLOADABLE and not s.wip,
            "can_upload_selected": on and is_latest and not s.wip and B.running_part(meta) is None and dry_run_clean,
            "can_upload_sample": (on and is_latest and not s.wip and has_samples and B.running_part(meta) is None
                                  and dry_run_clean and bool(ready_groups(d))),
            "upload_running": B.upload_running(d.parent),
            "not_in_im": B.edits_not_in_im(d.parent) if is_latest else []}


# ---- the Step 1–4 tables ----------------------------------------------------------------------------------------

def check_step(step):
    if step not in STEPS:
        raise HTTPException(422, "step must be step1, step2, step3 or step4")


def check_part(part):
    if part and part not in TABLE_PARTS:
        raise HTTPException(422, "part must be main or sample")


def in_part(collection, part):
    """Is a row of this collection in the part asked for ("": both)?"""
    return not part or B.is_sample(collection) == (part == "sample")


def view(d):
    """The batch's templates with its edits applied, the product key of every row, and the edited cells."""
    def compute():
        meta = B.read_meta(d)
        edits = B.load_edits(d)
        templates = B.load_templates(d)
        if edits:
            templates = apply_edits(templates, edits, B.batch_season(d, meta))
        keys = {}   # (collection, step, row label) -> key
        for key, p in index_products(templates).items():
            c = p["collection"]
            keys[(c, "step1", p["step1"])] = key
            for s in ("step2", "step4"):
                for label in p[s]:
                    keys[(c, s, label)] = key
            for label, _ in p["step3"]:
                keys[(c, "step3", label)] = key
        marks = {}   # (key, step, column, pricebook or None) -> edit
        for e in edits:
            for step, column in LINKED_CELLS.get(e["field"]) or [field_column(e["field"])]:
                book = e["pricebook"] if step == "step3" and e["field"] not in LINKED_CELLS else None
                marks[(e["key"], step, column, book)] = e
        return templates, keys, marks
    return cached(d, "view", [d / "templates.pkl", d / "edits.json"], compute)


def step_rows(d, step):
    """Every row of one step (edits applied), with its product key and edited cells."""
    def compute():
        templates, keys, marks = view(d)
        columns, items = [], []
        for c, steps in templates.items():
            df = steps[step]
            columns = list(df.columns)
            for label, rec in zip(df.index, df.to_dict("records")):
                key = keys.get((c, step, label))
                book = rec.get("PRICEBOOK2ID") if step == "step3" else None
                cell_edits = {}
                if key:
                    for col in columns:
                        e = marks.get((key, step, col, None)) or marks.get((key, step, col, book))
                        if e:
                            cell_edits[col] = e
                items.append({"_collection": c, "_key": key, "_pricebook": book, "_edits": cell_edits,
                              **{k: clean(v) for k, v in rec.items()}})
        kinds = {col: F.column_kind([r.get(col) for r in items]) for col in ["_collection", *columns]}
        return columns, items, kinds
    return cached(d, f"rows-{step}", [d / "templates.pkl", d / "edits.json"], compute)


def held_of(d):
    """Keys of the products with a blocking (BERAT) finding; None: all of them (a finding not tied to a product)."""
    def compute():
        try:
            return B.held_keys(d)
        except ValueError:
            return None
    return cached(d, "held", [d / "templates.pkl", d / "laporan_validasi.xlsx"], compute)


def upload_statuses(d):
    return cached(d, "upload-statuses", [d / B.PRODUCT_STATUS_FILE], lambda: B.product_statuses(d))


def selected_rows(d, step, q, edited, filters, skip=None, part=""):
    """The rows of ``part`` ("main", "sample", "": both) a search and the column filters leave, each with UPLOAD (the
    last upload of its product), ``_upload`` (that upload's record) and ``_held`` (its product has a blocking
    finding; a sample: its main product)."""
    columns, items, kinds = step_rows(d, step)
    if part:
        items = [r for r in items if in_part(r["_collection"], part)]
    held, statuses = held_of(d), upload_statuses(d)
    items = [{**r, UPLOAD_COLUMN: UPLOAD_LABEL.get((statuses.get(r["_key"]) or {}).get("status"), "belum"),
              "_upload": statuses.get(r["_key"]), "_held": held is None or r["_key"] in held} for r in items]
    columns, kinds = [UPLOAD_COLUMN, *columns], {**kinds, UPLOAD_COLUMN: "text"}
    if edited:
        items = [r for r in items if r["_edits"]]
    needle = q.strip().lower()
    if needle:
        items = [r for r in items if any(needle in str(v).lower() for k, v in r.items()
                                         if not k.startswith("_") or k == "_collection")]
    return columns, F.apply(items, filters, skip=skip), kinds


@router.get("/{season}/batches/{batch_id}/rows")
def rows(season: str, batch_id: str, step: str = "step1", q: str = "", edited: bool = False, filters: str = "",
         sort: str = "", page: int = 1, size: int = 50, part: str = ""):
    check_step(step)
    check_part(part)
    d = batch_dir(season, batch_id)
    columns, items, kinds = selected_rows(d, step, q, edited, F.parse(filters), part=part)
    items = F.sort(items, sort, lambda col: kinds.get(col, "text"))
    editable = [col for col in columns if col not in NOT_EDITABLE and col != UPLOAD_COLUMN]
    return {"columns": columns, "editable": editable, "kinds": kinds, **page_of(items, page, size)}


@router.get("/{season}/batches/{batch_id}/values")
def values(season: str, batch_id: str, column: str, step: str = "step1", q: str = "", edited: bool = False,
           filters: str = "", part: str = ""):
    """A column's values for its filter's tick list: under the other filters, and all of them (of the part)."""
    check_step(step)
    check_part(part)
    d = batch_dir(season, batch_id)
    _, all_items, kinds = selected_rows(d, step, "", False, {}, part=part)
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters), skip=column, part=part)
    kind = kinds.get(column, "text")

    def distinct(found):
        seen = {F.to_text(r.get(column)): r.get(column) for r in found}
        order = sorted(seen, key=(lambda t: (F.to_number(seen[t]) if seen[t] not in (None, "") else float("inf")))
                       if kind == "number" else (lambda t: (t == "", t.lower())))
        return order[:2000]
    return {"values": distinct(items), "universe": distinct(all_items), "kind": kind}


@router.get("/{season}/batches/{batch_id}/keys")
def keys(season: str, batch_id: str, step: str = "step1", q: str = "", edited: bool = False, filters: str = "",
         part: str = ""):
    """The products of the rows a search and the filters show ("Select all filtered"): their keys, the held ones
    left out and counted."""
    check_step(step)
    check_part(part)
    d = batch_dir(season, batch_id)
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters), part=part)
    found = {r["_key"]: r["_held"] for r in items if r["_key"]}
    return {"keys": [k for k, held in found.items() if not held], "held": sum(found.values())}


@router.get("/{season}/batches/{batch_id}/issues")
def issues(season: str, batch_id: str, level: str = "", code: str = "", q: str = "", page: int = 1,
           size: int = 50):
    """The build's findings (laporan_validasi.xlsx), each with its product's key, and counts per level and code
    (always of every finding)."""
    d = batch_dir(season, batch_id)
    path = d / "laporan_validasi.xlsx"
    df = cached(d, "issues", [path],
                lambda: pd.read_excel(path, sheet_name="Masalah") if path.exists() else pd.DataFrame())
    product_keys = cached(d, "issue-keys", [d / "templates.pkl"], lambda: {
        (c, name): f"{sku} | {family}"
        for c, steps in B.load_templates(d).items()
        for sku, family, name in zip(steps["step1"]["SKU__C"], steps["step1"]["FAMILY"], steps["step1"]["NAME"])})
    items = [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]
    for r in items:
        r["_key"] = product_keys.get((r.get("COLLECTION"), r.get("NAME")))
    if level:
        items = [r for r in items if r.get("JENIS") == level]
    if code:
        items = [r for r in items if r.get("KODE") == code]
    if q:
        items = [r for r in items if q.lower() in " ".join(str(v) for v in r.values()).lower()]
    counts = {}
    for r in df.to_dict("records"):
        counts.setdefault(r["JENIS"], {}).setdefault(r["KODE"], 0)
        counts[r["JENIS"]][r["KODE"]] += 1
    return {**page_of(items, page, size), "counts": counts}


@router.get("/{season}/batches/{batch_id}/skipped")
def skipped(season: str, batch_id: str, q: str = "", page: int = 1, size: int = 50, part: str = ""):
    """The dry-run's skipped rows (dilewati …), of the part asked for."""
    check_part(part)
    d = batch_dir(season, batch_id)
    path = d / "dryrun_upload_log.xlsx"
    log = cached(d, "skipped", [path],
                 lambda: pd.read_excel(path, sheet_name="Log") if path.exists() else pd.DataFrame())
    if log.empty:
        return page_of([], page, size)
    found = log[log["AKSI"].astype(str).str.startswith("dilewati")]
    items = [{k: clean(v) for k, v in r.items()} for r in found.to_dict("records")]
    items = [r for r in items if in_part(r.get("COLLECTION"), part)]
    if q:
        items = [r for r in items if q.lower() in str(r.get("KUNCI", "")).lower()]
    return page_of(items, page, size)


@router.get("/{season}/batches/{batch_id}/sample-preview")
def sample_preview(season: str, batch_id: str):
    """The batch's reps samples: per group, and the ones held by their main product's blocking finding."""
    d = batch_dir(season, batch_id)
    try:
        return sample_info(d)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


# ---- downloads and edits ----------------------------------------------------------------------------------------

class EditIn(BaseModel):
    step: str
    column: str
    key: str
    value: Any = None
    pricebook: str | None = None


def engine_error(exc):
    """A refusal of the engine: 409 for the state of the batch, 422 for the value sent."""
    return HTTPException(409 if isinstance(exc, B.BatchError) else 422, str(exc))


@router.get("/{season}/batches/{batch_id}/files/{name:path}")
def files(season: str, batch_id: str, name: str):
    """An xlsx of the batch: the validation report, a Step file, a dry-run or upload log. Never the stored IM."""
    d = batch_dir(season, batch_id)
    path = (d / name).resolve()
    if (not path.is_relative_to(d.resolve()) or path.suffix.lower() != ".xlsx" or not path.is_file()
            or path.name.lower().startswith(STORED_PREFIX)):
        raise HTTPException(404, "No such file")
    return FileResponse(path, filename=f"{batch_id} {path.name}")


@router.get("/{season}/batches/{batch_id}/edits")
def edits(season: str, batch_id: str):
    d = batch_dir(season, batch_id)
    return {"edits": B.load_edits(d), "log": B.read_edit_log(d.parent, batch=batch_id)}


@router.get("/{season}/batches/{batch_id}/edits.xlsx")
def edits_xlsx(season: str, batch_id: str):
    """The batch's edits (sheet Edit) and their log (sheet Log)."""
    d = batch_dir(season, batch_id)
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame(B.load_edits(d), columns=["id", "key", "field", "pricebook", "im_value", "value", "by", "at"]) \
            .to_excel(writer, sheet_name="Edit", index=False)
        pd.DataFrame(B.read_edit_log(d.parent, batch=batch_id)).to_excel(writer, sheet_name="Log", index=False)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": f'attachment; filename="{batch_id} edits.xlsx"'})


@router.put("/{season}/batches/{batch_id}/edits")
def put_edit(season: str, batch_id: str, body: EditIn):
    """Save one edit to this batch's upload (not the IM, not PDM's tables). The engine allows the newest batch
    only, while it is not uploading or fully uploaded."""
    d = batch_dir(season, batch_id)
    try:
        saved = B.save_edit(d, sf_jobs.OPERATOR, body.step, body.column, body.key, body.value, body.pricebook)
    except (B.BatchError, EditError) as exc:
        raise engine_error(exc) from None
    return {"edit": saved}


@router.delete("/{season}/batches/{batch_id}/edits/{edit_id}")
def delete_edit(season: str, batch_id: str, edit_id: str):
    """Revert to IM: cancel one edit."""
    d = batch_dir(season, batch_id)
    try:
        B.cancel_edit(d, sf_jobs.OPERATOR, edit_id)
    except (B.BatchError, EditError) as exc:
        raise engine_error(exc) from None
    return {"ok": True}


@router.get("/{season}/edit-log")
def edit_log(season: str, batch: str = "", sku: str = "", field: str = "", page: int = 1, size: int = 50):
    """Every edit of the season, newest first."""
    entries = B.read_edit_log(root_of(season), batch=batch or None, field=field or None)
    if sku:
        entries = [e for e in entries if sku.lower() in str(e.get("key", "")).lower()]
    return page_of(entries, page, size)


# ---- jobs -------------------------------------------------------------------------------------------------------

def save_im(source, name, folder, max_mb):
    """Copy an uploaded IM into ``folder`` under its own name and return the path. Raises ValueError, leaving
    nothing behind, for a name that is not .xlsx, an empty or too big file, or a file that is not a workbook (an
    .xlsx is a zip)."""
    name = Path(name or "").name.strip()
    if not name.lower().endswith(".xlsx"):
        raise ValueError("The IM must be an .xlsx file")
    limit = max_mb * 1024 * 1024
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / name
    size = 0
    try:
        with path.open("wb") as out:
            while chunk := source.read(1024 * 1024):
                if size == 0 and not chunk.startswith(b"PK\x03\x04"):
                    raise ValueError("This file is not an Excel workbook (.xlsx)")
                size += len(chunk)
                if size > limit:
                    raise ValueError(f"The IM is larger than {max_mb} MB")
                out.write(chunk)
        if size == 0:
            raise ValueError("The IM file is empty")
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return path


def job_out(job):
    """A job as the page sees it: the chosen keys counted, not listed; a running upload with the engine's step."""
    params = dict(job["params"] or {})
    if "keys" in params:
        params["keys"] = len(params["keys"] or [])
    out = {**job, "params": params}
    if job["kind"] == "upload" and job["status"] == "running" and job["batch_id"]:
        try:
            meta = B.read_meta(root_of(job["season"]) / job["batch_id"])
            if job["part"] == "selected":
                record = B.pilihan_record(meta)["upload"]
            elif job["part"] == "sample":
                record = B.sample_record(meta).get("upload") or {}
            else:
                record = meta.get("upload") or {}
            out["step"] = record.get("step")
        except (OSError, ValueError, HTTPException):
            out["step"] = None
    return out


def enqueue(season, kind, cleanup=None, **fields):
    """Queue a job, or 409 job_running while the season has one (``cleanup``: a staged folder to remove then)."""
    try:
        return job_out(sf_jobs.enqueue(season, kind, **fields))
    except sf_jobs.JobRunning:
        if cleanup is not None:
            shutil.rmtree(cleanup, ignore_errors=True)
        raise HTTPException(409, JOB_RUNNING) from None


@router.post("/{season}/im", status_code=202)
def upload_im(season: str, file: UploadFile = File(...)):
    """Upload IM: the workbook is checked and staged, and a create job makes the batch from it."""
    root = root_of(season)
    if sf_jobs.active(season):
        raise HTTPException(409, JOB_RUNNING)
    staged = uuid.uuid4().hex
    folder = root / ".uploads" / staged
    try:
        path = save_im(file.file, file.filename, folder, settings.im2sf_max_im_mb)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return {"job": enqueue(season, "create", cleanup=folder, params={"upload": staged, "im_name": path.name})}


@router.post("/{season}/rebuild", status_code=202)
def rebuild(season: str):
    """Process again: a new batch from the IM kept in the newest batch."""
    newest = B.latest_batch(root_of(season))
    stored = B.read_meta(newest).get("input_file") if newest else None
    if not stored or not (newest / stored).is_file():
        raise HTTPException(409, "There is no IM yet: upload one first")
    return {"job": enqueue(season, "rebuild", params={"upload": uuid.uuid4().hex, "from_batch": newest.name,
                                                      "im_name": stored.removeprefix(STORED_PREFIX)})}


@router.post("/{season}/batches/{batch_id}/retry-dry-run", status_code=202)
def retry_dry_run(season: str, batch_id: str):
    d = batch_dir(season, batch_id)
    if not B.is_latest(d) or not B.read_meta(d).get("dry_run_failed"):
        raise HTTPException(409, "Only the newest batch, after its dry-run failed, can retry it")
    return {"job": enqueue(season, "retry_dry_run", batch_id=batch_id)}


@router.get("/{season}/samples")
def sample_list(season: str):
    """The season's reps sample list in use: {list: {name, by, at, colours, styles}}, or {list: null} while it has
    none (nothing is seeded: user, 2026-12-05)."""
    season_of(season)
    return {"list": sf_samples.info(root_of(season))}


@router.post("/{season}/samples", status_code=202)
def upload_sample_list(season: str, file: UploadFile = File(...)):
    """Upload sample list: the JSON is checked and staged, and a sample_list job makes it the season's list, then
    makes the newest batch again with it (UPLOADS FALL's save_sample_list + rebuild, as one job)."""
    s = season_of(season)
    if s.kind != "product":
        raise HTTPException(409, f"{s.season} has no reps samples")
    root = root_of(season)
    if sf_jobs.active(season):
        raise HTTPException(409, JOB_RUNNING)
    staged = uuid.uuid4().hex
    folder = root / ".uploads" / staged
    try:
        found = sf_samples.check(file.file, file.filename, folder)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    job = enqueue(season, "sample_list", cleanup=folder, params={"upload": staged, "name": found["name"]})
    return {"job": job, "list": found}


@router.get("/jobs/{job_id}")
def job(job_id: int):
    found = sf_jobs.get(job_id)
    if found is None:
        raise HTTPException(404, f"No job {job_id}")
    return job_out(found)


@router.get("/{season}/jobs")
def jobs(season: str):
    """The season's jobs, newest first, and the one queued or running (None when the season is free)."""
    season_of(season)
    running = sf_jobs.active(season)
    return {"jobs": [job_out(j) for j in sf_jobs.for_season(season)], "active": job_out(running) if running else None}


# ---- the upload -------------------------------------------------------------------------------------------------

class KeysIn(BaseModel):
    keys: list[str]


class UploadIn(BaseModel):
    part: str = "main"              # "main": every main product; "selected": the main products in keys;
    keys: list[str] | None = None   # "sample": the reps samples of the groups in collections (None: every group)
    collections: list[str] | None = None
    confirm: bool = False


def dry_run_actions(d):
    """Product key -> the dry-run's Step 1 action ("akan insert", "akan update", …)."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        if not path.exists():
            return {}
        log = pd.read_excel(path, sheet_name="Log")
        step1 = log[log["STEP"] == B.STEP1_LABEL]
        return {B.product_key(k): a for k, a in zip(step1["KUNCI"], step1["AKSI"])}
    return cached(d, "dry-run-actions", [path], compute)


@router.post("/{season}/batches/{batch_id}/selected-preview")
def selected_preview(season: str, batch_id: str, body: KeysIn):
    """What "Upload selected" would send for these keys: counts for the confirmation."""
    d = batch_dir(season, batch_id)
    chosen = list(dict.fromkeys(body.keys))
    templates, _, _ = view(d)
    index = index_products(templates)
    known = [k for k in chosen if k in index]
    held, statuses, actions = held_of(d), upload_statuses(d), dry_run_actions(d)
    edited = {e["key"] for e in B.load_edits(d)}
    return {"total": len(known), "unknown": len(chosen) - len(known),
            "held": sum(held is None or k in held for k in known),
            "insert": sum(actions.get(k) == "akan insert" for k in known),
            "update": sum(actions.get(k) == "akan update" for k in known),
            "uploaded": sum((statuses.get(k) or {}).get("status") == "diupload" for k in known),
            "edits": sum(k in edited for k in known)}


@router.post("/{season}/batches/{batch_id}/upload", status_code=202)
def upload(season: str, batch_id: str, body: UploadIn | None = None):
    """Upload all (part main), the selected main products (part selected, keys) or the reps samples (part sample,
    collections) to Salesforce, as a job."""
    if not hold.uploads_enabled():   # the hold, layer 1: before anything else
        raise HTTPException(403, UPLOADS_OFF)
    body = body or UploadIn()
    s = season_of(season)
    d = batch_dir(season, batch_id)
    if body.part not in sf_jobs.PARTS:
        raise HTTPException(422, "part must be main, selected or sample")
    if body.keys is not None and body.part != "selected":
        raise HTTPException(422, "keys go with part selected only")
    if body.collections is not None and body.part != "sample":
        raise HTTPException(422, "collections go with part sample only")
    if not body.confirm:
        raise HTTPException(422, "Confirm that this batch was reviewed first")
    if s.wip:
        raise HTTPException(409, f"{s.season} is work in progress: uploads to Salesforce are not open yet")
    meta = B.read_meta(d)
    params = {}
    try:
        if body.part == "selected":
            params["keys"] = B.check_pilihan_uploadable(d, meta, body.keys)
            index = index_products(B.load_templates(d))
            if any(B.is_sample(index[k]["collection"]) for k in params["keys"]):
                raise HTTPException(422, "Reps samples go with Upload samples, not Upload selected")
        elif body.part == "sample":
            params["collections"] = B.check_sample_uploadable(d, meta, body.collections)
            if not params["collections"]:
                raise HTTPException(409, "This batch has no reps samples")
        else:
            B.check_uploadable(d, meta, wip=s.wip)
    except B.BatchError as exc:
        raise HTTPException(409, str(exc)) from None
    return {"job": enqueue(season, "upload", batch_id=batch_id, part=body.part, params=params)}
