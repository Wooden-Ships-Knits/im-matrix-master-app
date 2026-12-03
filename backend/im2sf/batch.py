"""Review batches for the PPIC dashboard.

A batch is one build run folder (Output/<season>/<date-time>/) plus:
    batch.json      status, target, IM hash, dry-run counts, upload record
    templates.pkl   the reviewed data; edits and the upload start from exactly this
    dryrun_*        dry-run log and payloads
    edits.json      current edits (they change only this batch's upload, never the IM)
    edit_log.jsonl  every edit save and cancel, append-only
    batch.lock      held while one writer changes the edits or switches the batch to sedang_upload
    upload_<n>/     upload attempt n: upload_log.xlsx, payload_step*.json and, when it failed, upload_error.txt.
                    The log rows are the record of what was actually sent. The payload files are what was
                    *planned* for each step (listed before they are sent, so a record Salesforce rejected is
                    in them too). An attempt that was interrupted (process killed) may have no such folder at
                    all: it is created only when the attempt's files are saved. batch.json "upload" is the
                    latest attempt ("attempt", "files" = that folder), "upload_history" the earlier ones,
                    oldest first.
    upload_sample_<n>/  the same for attempt n of the reps sample upload (batch.json "sample").
    upload_pilihan_<n>/ the same for attempt n of an upload of chosen products (batch.json "pilihan"), plus
                    produk_dipilih.json, the keys that were chosen (written when the attempt starts)
    status_produk.json  per product key the outcome of the last official upload that sent it: {"status": diupload |
                    gagal | dilewati | terputus, "files": the attempt's folder, "by", "at"}; a sandbox trial is not
                    recorded
The main products and the reps samples (the "<COLLECTION> SAMPLE" groups) are uploaded separately: the main
upload sends no samples and keeps "status" / "upload" / "upload_history"; the sample upload sends only samples
and keeps its own record in "sample": {"status": belum | ditahan | sedang_upload | diupload | sebagian_gagal,
"held": n, "upload": {...}, "history": [...]}. The samples are held (ditahan) while any of them belongs to a
product with a BERAT finding (PPIC, 16 Nov 2026); BERAT findings on products without a sample do not hold them.
Chosen products (PILIHAN; user, 20 Nov 2026) are main products or samples picked one by one in the dashboard. They
may go while the batch is held, as long as none of them has a BERAT finding (a sample counts as held when its
product has one); the batch status does not change, the attempt keeps its own record in "pilihan" (same shape as
"sample", without "held" / "collections").
and, next to the batches in the season folder:
    create.lock     held by a create (build + dry-run): one at a time
    upload.lock     held by an upload and, for its whole run, by a create: they never overlap
Both are flocks, which the OS drops when a process dies; the files stay.
Only the newest batch can be edited or uploaded; older open ones are "usang". A batch left in sedang_upload
by a dead upload is found by mark_interrupted (run by every upload and create) and becomes sebagian_gagal.
"""
import fcntl
import hashlib
import json
import logging
import os
import re
import time
import traceback
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

import pandas as pd

from .build import PROJECT_DIR, build, skip_error_products
from .edits import EditError, apply_edits, clean_value, current_value, index_products, resolve
from .samples import SAMPLE_LIST
from .pricebooks import BLOCKING, CREATED, DUPLICATE, INACTIVE, MISSING, ensure_pricebooks
from .season import load_season
from .templates import SAMPLE_SUFFIX, sample_collection
from .upload import STEPS, UploadLog, same, upload
from .validation import BERAT, autofit

logger = logging.getLogger(__name__)

DITAHAN, SIAP, SEDANG, DIUPLOAD, SEBAGIAN, USANG = (
    "ditahan", "siap_review", "sedang_upload", "diupload", "sebagian_gagal", "usang")
BELUM = "belum"   # reps samples not uploaded yet
UTAMA, SAMPLE = "utama", "sample"   # the two parts of a batch that are uploaded separately
PILIHAN = "pilihan"   # products chosen one by one (main products or samples), uploaded on their own
CHOSEN_FILE = "produk_dipilih.json"
PRODUCT_STATUS_FILE = "status_produk.json"
OPEN = {DITAHAN, SIAP}
UPLOADABLE = {SIAP, SEBAGIAN}
LOCK = "upload.lock"
LOCK_WAIT = 1.0   # seconds a create or upload waits for upload.lock; upload_running() holds it for an instant
INTERRUPTED = "Upload terputus di tengah jalan (proses berhenti)"
STEP1_LABEL = STEPS["step1"][0]


class BatchError(Exception):
    pass


def now_text(now=None):
    return (now or datetime.now()).isoformat(timespec="seconds")


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_meta(batch_dir):
    return json.loads((Path(batch_dir) / "batch.json").read_text(encoding="utf-8"))


def write_meta(batch_dir, meta):
    path = Path(batch_dir) / "batch.json"
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(meta, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def batch_dirs(root):
    root = Path(root)
    return sorted(d for d in root.iterdir() if (d / "batch.json").is_file()) if root.is_dir() else []


def latest_batch(root):
    dirs = batch_dirs(root)
    return dirs[-1] if dirs else None


def effective_status(batch_dir, meta, latest):
    return USANG if meta["status"] in OPEN and Path(batch_dir) != latest else meta["status"]


def batch_status(batch_dir):
    batch_dir = Path(batch_dir)
    return effective_status(batch_dir, read_meta(batch_dir), latest_batch(batch_dir.parent))


def list_batches(root):
    """Newest first: [{"id", "dir", **batch.json, "status": effective status}]."""
    dirs = batch_dirs(root)
    latest = dirs[-1] if dirs else None
    out = []
    for d in reversed(dirs):
        meta = read_meta(d)
        out.append({**meta, "id": d.name, "dir": d, "status": effective_status(d, meta, latest)})
    return out


def load_templates(batch_dir):
    return pd.read_pickle(Path(batch_dir) / "templates.pkl")


def batch_season(batch_dir, meta):
    """The season settings copied into the batch when it was built."""
    return load_season(Path(batch_dir) / meta["season_file"])


def newest_input(input_dir):
    input_dir = Path(input_dir)
    files = [p for p in input_dir.glob("*.xlsx") if not p.name.startswith("~$")] if input_dir.is_dir() else []
    return max(files, key=lambda p: p.stat().st_mtime) if files else None


def is_new_input(root, input_dir=PROJECT_DIR / "Input"):
    """True when Input/ holds an IM whose content differs from the newest batch."""
    path = newest_input(input_dir)
    if path is None:
        return False
    latest = latest_batch(root)
    return latest is None or sha256(path) != read_meta(latest)["input_sha256"]


def is_sample(collection):
    return str(collection).endswith(SAMPLE_SUFFIX)


def only_part(templates, part):
    """The collections of one part: UTAMA (main products) or SAMPLE (the "<COLLECTION> SAMPLE" groups)."""
    return {c: steps for c, steps in templates.items() if is_sample(c) == (part == SAMPLE)}


def sample_record(meta):
    return meta.get("sample") or {"status": BELUM, "upload": {}, "history": []}


def sample_collections(templates):
    """The sample groups ("<COLLECTION> SAMPLE") that hold at least one sample, in template order."""
    return [c for c, steps in only_part(templates, SAMPLE).items() if len(steps["step1"])]


def chosen_sample_collections(templates, collections):
    """``collections`` (None: every sample group) as the batch's group names; a name may leave out " SAMPLE" and
    is not case sensitive, and a collection whose samples are split by Family ("ESSENTIALS") means all its groups.
    Raises BatchError for a name the batch has no samples for, or an empty choice."""
    groups = sample_collections(templates)
    if collections is None:
        return groups
    mains = [c for c in templates if not is_sample(c)]
    chosen = []
    for name in collections:
        key = " ".join(str(name).split()).upper()
        group = key if key.endswith(SAMPLE_SUFFIX) else key + SAMPLE_SUFFIX
        found = [group] if group in groups else [g for g in groups if key in mains and sample_collection(g, mains) == key]
        if not found:
            raise BatchError(f"Collection {group} tidak ada di reps sample batch ini")
        chosen += [g for g in found if g not in chosen]
    if not chosen:
        raise BatchError("Pilih minimal satu collection reps sample")
    return chosen


def pilihan_record(meta):
    return meta.get("pilihan") or {"status": BELUM, "upload": {}, "history": []}


def running_part(meta):
    """The part of this batch whose upload is marked as running (UTAMA, SAMPLE, PILIHAN), or None."""
    for part, status in ((UTAMA, meta["status"]), (SAMPLE, sample_record(meta)["status"]),
                         (PILIHAN, pilihan_record(meta)["status"])):
        if status == SEDANG:
            return part
    return None


def held_keys(batch_dir):
    """The keys of the products that cannot be chosen: a BERAT finding names them (or their main product, for a
    sample). Raises ValueError for a BERAT finding that is not tied to a product (then every product is suspect)."""
    templates = load_templates(batch_dir)
    clean, _ = skip_error_products(templates, load_issues(batch_dir))
    return set(index_products(templates)) - set(index_products(clean))


def chosen_products(templates, keys):
    """The templates of the products with these keys only (every step, as the upload links them by NAME)."""
    index = index_products(templates)
    names = {}
    for key in keys:
        p = index[key]
        names.setdefault(p["collection"], set()).add(templates[p["collection"]]["step1"].loc[p["step1"], "NAME"])
    return {c: {step: df[df["NAME"].isin(names[c])].reset_index(drop=True) for step, df in steps.items()}
            for c, steps in templates.items() if c in names}


def product_key(log_key):
    """The product key ("SKU | FAMILY") of an upload log KUNCI (Step 3 adds the pricebook)."""
    return " | ".join(str(log_key).split(" | ")[:2])


def product_statuses(batch_dir):
    path = Path(batch_dir) / PRODUCT_STATUS_FILE
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}


def write_product_statuses(batch_dir, entries):
    """Merge ``entries`` ({key: {...}}) into status_produk.json. Only uploads (holding upload.lock) write it."""
    statuses = {**product_statuses(batch_dir), **entries}
    path = Path(batch_dir) / PRODUCT_STATUS_FILE
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(statuses, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def record_products(batch_dir, keys, rows, record, failed=False):
    """Store the outcome of one attempt (``record``: its batch.json entry) for each product it sent: gagal when a
    row of it failed (every product when the attempt stopped after writing: ``failed``), dilewati when a row of it
    was skipped, else diupload."""
    actions = {}
    for row in rows:
        actions.setdefault(product_key(row["KUNCI"]), []).append(str(row["AKSI"]))
    entries = {}
    for key in keys:
        found = actions.get(key, [])
        status = ("gagal" if failed or "gagal" in found
                  else "dilewati" if not found or any(a.startswith("dilewati") for a in found) else "diupload")
        entries[key] = {"status": status, "files": record.get("files"), "by": record.get("by"),
                        "at": record.get("finished_at")}
    write_product_statuses(batch_dir, entries)


def record_from_log(batch_dir, record):
    """Fill status_produk.json from the saved log of an attempt made before the file existed."""
    log = pd.read_excel(Path(batch_dir) / record["files"] / "upload_log.xlsx", sheet_name="Log")
    rows = log.to_dict("records")
    keys = list(dict.fromkeys(product_key(r["KUNCI"]) for r in rows))
    record_products(batch_dir, keys, rows, record, failed=bool(record.get("error")))


def chosen_keys_of(batch_dir, record):
    """The keys an upload of chosen products sent (its produk_dipilih.json); [] when the file is missing."""
    path = Path(batch_dir) / (record.get("files") or "-") / CHOSEN_FILE
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else []


def held_samples_or_all(templates, issues):
    """held_sample_names, or every sample when a BERAT finding is not tied to a product (then all are suspect)."""
    try:
        return held_sample_names(templates, issues)
    except ValueError:
        return sample_names(templates)


def overall_sample_status(record, groups):
    """The status of the reps samples as a whole from the status of each group (user, 19 Nov 2026): sebagian_gagal
    when one group is, diupload when every group of the batch is, else belum."""
    done = {c: r["status"] for c, r in (record.get("collections") or {}).items()}
    if SEBAGIAN in done.values():
        return SEBAGIAN
    return DIUPLOAD if groups and all(done.get(c) == DIUPLOAD for c in groups) else BELUM


def dry_run_counts(log, check, part=UTAMA):
    step1 = [r["AKSI"] for r in log.rows if r["STEP"] == STEP1_LABEL and is_sample(r["COLLECTION"]) == (part == SAMPLE)]
    return {
        "insert": step1.count("akan insert"),
        "update": step1.count("akan update"),
        "skipped": sum(a.startswith("dilewati") for a in step1),
        "pricebooks_to_create": sum(r["status"] == MISSING for r in check.rows if r["pricebook"] != "Standard Price Book"),
    }


def bad_pricebooks(check):
    """Pricebook problems the upload cannot fix by itself (missing ones it creates)."""
    return [f"{r['pricebook']}: {r['status']}" for r in check.rows
            if r["status"] in (INACTIVE, DUPLICATE) or (r["pricebook"] == "Standard Price Book" and r["status"] == MISSING)]


@contextmanager
def file_lock(path, timeout, busy):
    """Hold an flock on ``path`` (created if missing) for the with-block, waiting up to ``timeout``
    seconds (0: one try) and then raising BatchError(busy). The OS drops an flock when the process
    dies, so a crash or kill never leaves it stuck; the file itself stays (deleting it would break
    waiting locks)."""
    deadline = time.monotonic() + timeout
    fd = os.open(path, os.O_CREAT | os.O_RDWR)
    try:
        while True:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    raise BatchError(busy) from None
                time.sleep(0.05)
        yield
    finally:
        os.close(fd)


@contextmanager
def create_lock(path):
    """One create per season at a time; a second create is refused, not queued."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with file_lock(path, 0, "Batch sedang dibuat, tunggu sebentar"):
        yield


@contextmanager
def batch_lock(batch_dir, timeout=30):
    """One writer per batch at a time (an edit, or the switch to sedang_upload when an upload starts). Both are
    quick, so a second writer waits its turn, up to ``timeout`` seconds.

    NOT reentrant: a second take in the same call chain (even in the same thread) waits for the first
    and times out, so never call a function that takes this lock from inside the with-block.
    Nothing is created unless ``batch_dir`` is a batch folder."""
    batch_dir = Path(batch_dir)
    if not (batch_dir / "batch.json").is_file():
        raise BatchError(f"Batch {batch_dir.name} tidak ada")
    with file_lock(batch_dir / "batch.lock", timeout, "Batch sedang dipakai, coba lagi"):
        yield


def create_batch(season_name, target, connect, input_path=None, output_root=PROJECT_DIR / "Output", now=None,
                 input_dir=PROJECT_DIR / "Input", created_by=None, samples_path=None):
    """Build + dry-run against ``target`` and record the result as a batch. Returns the batch folder.
    Refused (BatchError) while an upload runs (after waiting up to LOCK_WAIT seconds for it), and at once while
    another create runs.

    Without ``input_path`` the newest IM in ``input_dir`` is used: the same file is_new_input looks at.
    ``created_by``: who uploaded the IM in the dashboard (None from the command line).
    ``samples_path``: the reps sample list; default the season's current list (see build).
    """
    settings = load_season(season_name)
    root = Path(output_root) / settings.season
    with create_lock(root / "create.lock"):
        # Lock order is create, then upload (upload_batch never takes create.lock). Holding the upload lock for the
        # whole create keeps the dry-run from reading a Salesforce that an upload is half-way through writing.
        with file_lock(root / LOCK, LOCK_WAIT, "Upload sedang berjalan; batch baru dibuat setelah upload selesai"):
            mark_interrupted(root)
            return build_and_dry_run(settings, target, connect, input_path, output_root, now, input_dir, created_by,
                                     samples_path)


def stop_reasons(berat, limit=3):
    """Messages of the BERAT findings for the dashboard, the one that stopped the build first.

    A fatal finding is always the last one added, after any row findings, so it leads; repeats are dropped."""
    ordered = [berat[-1], *berat[:-1]] if berat else []
    return list(dict.fromkeys(i["PESAN"] for i in ordered))[:limit]


def build_and_dry_run(settings, target, connect, input_path, output_root, now, input_dir, created_by=None,
                      samples_path=None):
    input_path = Path(input_path) if input_path else newest_input(input_dir)
    result = build(settings.path, input_path, output_root, now, input_dir, samples_path)
    run_dir = result.run_dir
    # The settings copied into the batch are the ones the upload will use.
    season = load_season(run_dir / settings.path.name)
    stored = run_dir / f"input - {input_path.name}" if input_path else None
    if stored is not None and not stored.exists():
        stored = None
    berat = [i for i in result.issues.items if i["JENIS"] == BERAT]
    meta = {
        "season": season.season, "season_file": season.path.name, "created_at": now_text(now), "created_by": created_by,
        "input_file": stored.name if stored else None, "input_sha256": sha256(stored) if stored else None,
        "target": target, "status": DITAHAN, "blocking": sorted({i["KODE"] for i in berat}), "pricebooks": [],
        "dry_run": {}, "dry_run_failed": False, "upload": {}, "error": None,
        "samples_file": SAMPLE_LIST if (run_dir / SAMPLE_LIST).is_file() else None,
        "sample": {"status": BELUM, "held": 0, "upload": {}, "history": []},
    }
    held = held_samples_or_all(result.templates, result.issues)
    if held:
        meta["sample"]["held"] = len(held)
        if {c for c, _ in held} >= set(sample_collections(result.templates)):   # no group can go
            meta["sample"]["status"] = DITAHAN
    pd.to_pickle(result.templates, run_dir / "templates.pkl")
    if result.fatal:
        messages = "; ".join(stop_reasons(berat))
        meta["error"] = f"{messages} (lihat laporan_validasi.xlsx)" if messages else "Build tidak bisa jalan (lihat laporan_validasi.xlsx)"
        write_meta(run_dir, meta)
        return run_dir
    dry_run_into(meta, run_dir, season, result.templates, connect)
    write_meta(run_dir, meta)
    return run_dir


def dry_run_into(meta, run_dir, season, templates, connect):
    """Pricebook check + dry-run upload against meta["target"], and its outcome in ``meta`` (not written here).

    The one place that decides what a dry run means for a batch, used by the create and by retry_dry_run:
    - it failed (login, network or Salesforce error): dry_run_failed is True, "error" says why, the traceback is in
      dryrun_error.txt, status stays ditahan. Everything else in ``meta`` is left as it was.
    - it ran: dry_run_failed is False, pricebooks and dry_run counts are filled, an earlier dryrun_error.txt is
      removed, and the status is ditahan while anything blocks, else siap_review. The BERAT codes of the build stay
      in "blocking"; only "PRICEBOOK" is recomputed (a pricebook problem the upload cannot fix by itself).
    """
    try:
        sf, _ = connect(meta["target"])
        check = ensure_pricebooks(sf, season, apply=False)
        ids = {r["pricebook"]: r["id"] or f"<pricebook baru: {r['pricebook']}>" for r in check.rows}
        log = upload(sf, season, templates, ids, apply=False)
        log.save(run_dir, prefix="dryrun_")
    except Exception as exc:  # login, network or Salesforce errors: show them on the dashboard
        (run_dir / "dryrun_error.txt").write_text(traceback.format_exc(), encoding="utf-8")
        meta["error"] = f"Dry-run gagal: {exc!r}"
        meta["dry_run_failed"] = True
        return
    (run_dir / "dryrun_error.txt").unlink(missing_ok=True)
    meta["dry_run_failed"] = False
    meta["error"] = None
    meta["pricebooks"] = check.rows
    meta["dry_run"] = dry_run_counts(log, check, UTAMA)
    meta["dry_run_sample"] = dry_run_counts(log, check, SAMPLE)
    blocking = set(meta["blocking"]) - {"PRICEBOOK"}
    problems = bad_pricebooks(check)
    if problems:
        blocking.add("PRICEBOOK")
        meta["error"] = "Pricebook bermasalah: " + "; ".join(problems)
    meta["blocking"] = sorted(blocking)
    meta["status"] = DITAHAN if blocking else SIAP


def retry_dry_run(batch_dir, connect, now=None):
    """Run the pricebook check and the dry-run upload again for a batch whose dry run failed (Salesforce
    maintenance, a network blip), on the batch's own templates.pkl, season copy and target (batch.json "target").
    The result goes into the same folder and batch.json, with the same pricebooks / dry_run / blocking / status /
    error logic as a create; no new batch is made, so a long outage does not fill the history. Returns batch.json.

    Only the newest batch with dry_run_failed set (status ditahan) is retried; anything else is a BatchError, as is
    a create or an upload that is running. Lock order is the one of create_batch: create.lock, upload.lock, then
    the batch lock. The batch lock is held during the dry run, so an edit save waits for it (up to its own timeout).
    Dashboard edits are not part of a dry run, here or in a create: the counts are of the IM data alone."""
    batch_dir = Path(batch_dir)
    if not (batch_dir / "batch.json").is_file():
        raise BatchError(f"Batch {batch_dir.name} tidak ada")
    root = batch_dir.parent
    with create_lock(root / "create.lock"):
        with file_lock(root / LOCK, LOCK_WAIT, "Upload sedang berjalan; dry-run diulang setelah upload selesai"):
            with batch_lock(batch_dir):
                meta = read_meta(batch_dir)
                if not is_latest(batch_dir):
                    raise BatchError("Hanya batch terbaru yang bisa dry-run ulang")
                if meta["status"] != DITAHAN or not meta.get("dry_run_failed"):
                    raise BatchError(f"Batch berstatus {meta['status']}; dry-run tidak perlu diulang")
                dry_run_into(meta, batch_dir, batch_season(batch_dir, meta), load_templates(batch_dir), connect)
                meta["dry_run_retried_at"] = now_text(now)
                write_meta(batch_dir, meta)
    return meta


EDITABLE = {DITAHAN, SIAP, SEBAGIAN}


def load_edits(batch_dir):
    path = Path(batch_dir) / "edits.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []


def write_edits(batch_dir, edits):
    path = Path(batch_dir) / "edits.json"
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(edits, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def append_log(batch_dir, entry):
    path = Path(batch_dir) / "edit_log.jsonl"
    line = (json.dumps(entry, ensure_ascii=False, default=str) + "\n").encode("utf-8")
    with open(path, "ab+") as fh:
        # A write that was cut short leaves no newline; start a new line so this entry stays readable.
        fh.seek(0, os.SEEK_END)
        if fh.tell():
            fh.seek(-1, os.SEEK_END)
            if fh.read(1) != b"\n":
                line = b"\n" + line
        fh.write(line)


def log_lines(batch_dir):
    """The log entries of a batch in order; lines that are not an entry (a cut-short write) are skipped."""
    path = Path(batch_dir) / "edit_log.jsonl"
    if not path.exists():
        return []
    entries = []
    for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").split("\n"), 1):   # not splitlines: it also splits on U+2028
        if not line.strip():
            continue
        try:
            entry = json.loads(line)
        except ValueError:
            entry = None
        if isinstance(entry, dict):
            entries.append(entry)
        else:
            logger.warning("Baris log rusak dilewati: %s baris %d", path, number)
    return entries


def next_edit_id(batch_dir, edits):
    """One more than the highest id ever used: in edits.json or in the log (old entries without id count as 0)."""
    used = [int(m.group(1)) for x in (*edits, *log_lines(batch_dir)) if (m := re.fullmatch(r"e(\d+)", str(x.get("id"))))]
    return f"e{max(used, default=0) + 1}"


def is_latest(batch_dir):
    batch_dir = Path(batch_dir)
    return batch_dir == latest_batch(batch_dir.parent)


def check_editable(batch_dir):
    """Only the newest batch, and only while it is not uploading or fully uploaded."""
    if not is_latest(batch_dir):
        raise BatchError("Hanya batch terbaru yang bisa diedit")
    status = batch_status(batch_dir)
    if status not in EDITABLE:
        raise BatchError(f"Batch berstatus {status}; tidak bisa diedit")
    running = running_part(read_meta(batch_dir))
    if running == SAMPLE:
        raise BatchError("Upload reps sample sedang berjalan; batch tidak bisa diedit")
    if running == PILIHAN:
        raise BatchError("Upload terpilih sedang berjalan; batch tidak bisa diedit")


def check_edits(batch_dir, edits, templates=None):
    """Raises EditError unless all ``edits`` apply to the batch's templates together."""
    apply_edits(load_templates(batch_dir) if templates is None else templates, edits,
                batch_season(batch_dir, read_meta(batch_dir)))


def target_of(edit):
    return edit["key"], edit["field"], edit["pricebook"]


def save_edit(batch_dir, user, step, column, key, value, pricebook=None, now=None):
    """Store one edit for this batch's upload. Returns the edit, or None when nothing is stored:
    the value equals the IM (and the edit that held another value, if any, is removed).
    Saving the value an edit already has changes nothing and returns that edit."""
    batch_dir = Path(batch_dir)
    with batch_lock(batch_dir):
        check_editable(batch_dir)
        field, pricebook = resolve(step, column, pricebook)
        value = clean_value(field, value)
        templates = load_templates(batch_dir)
        index = index_products(templates)
        if key not in index:
            raise EditError(f"Produk {key} tidak ada di batch ini")
        edit = {"key": key, "field": field, "pricebook": pricebook, "value": value}
        im_value = current_value(templates, index, edit)
        edits = load_edits(batch_dir)
        previous = [e for e in edits if target_of(e) == target_of(edit)]
        if previous and same(value, previous[0]["value"]):
            return previous[0]
        back_to_im = same(value, im_value)
        if back_to_im and not previous:
            return None   # nothing to store, nothing to remove, nothing to log
        others = [e for e in edits if e not in previous]
        check_edits(batch_dir, others + [edit], templates)   # raises if it cannot apply with the other edits
        at = now_text(now)
        entry = {"at": at, "by": user, "batch": batch_dir.name, "key": key, "field": field, "pricebook": pricebook,
                 "before": previous[0]["value"] if previous else im_value, "after": value}
        saved = None
        if back_to_im:
            entry.update(action="kembali ke IM", id=previous[0]["id"])
        else:
            saved = {"id": next_edit_id(batch_dir, edits), **edit, "im_value": im_value, "by": user, "at": at}
            others.append(saved)
            entry.update(action="simpan", id=saved["id"])
        write_edits(batch_dir, others)
        append_log(batch_dir, entry)
        return saved


def cancel_edit(batch_dir, user, edit_id, now=None):
    """Remove one edit (back to the IM value) and log it. Refused, with nothing changed, when the
    edits that remain could no longer be applied without it."""
    batch_dir = Path(batch_dir)
    with batch_lock(batch_dir):
        check_editable(batch_dir)
        edits = load_edits(batch_dir)
        found = [e for e in edits if e["id"] == edit_id]
        if not found:
            raise BatchError(f"Edit {edit_id} tidak ada")
        e, remaining = found[0], [x for x in edits if x["id"] != edit_id]
        try:
            check_edits(batch_dir, remaining)
        except EditError as exc:
            raise EditError(f"Edit {edit_id} tidak bisa dibatalkan: {exc} — batalkan dulu edit yang bergantung padanya") from None
        write_edits(batch_dir, remaining)
        append_log(batch_dir, {"at": now_text(now), "by": user, "batch": batch_dir.name, "action": "batal", "id": edit_id,
                               "key": e["key"], "field": e["field"], "pricebook": e["pricebook"],
                               "before": e["value"], "after": e["im_value"]})


def read_edit_log(root, batch=None, user=None, key=None, field=None):
    """Every edit log entry of the season, newest first, optionally filtered."""
    # Batches oldest first and each log in append order, so the position breaks ties within a second.
    entries = list(enumerate(x for d in batch_dirs(root) for x in log_lines(d)))
    wanted = {"batch": batch, "by": user, "key": key, "field": field}
    entries = [(i, x) for i, x in entries if all(v is None or x.get(k) == v for k, v in wanted.items())]
    return [x for _, x in sorted(entries, key=lambda e: (e[1].get("at", ""), e[0]), reverse=True)]


def mark_interrupted(root):
    """Turn every batch left in sedang_upload into sebagian_gagal ("terputus").

    Call it while holding upload.lock: then no upload is running, so a sedang_upload batch belongs to a process
    that died. It may have written to Salesforce, so it is sebagian_gagal, which can be uploaded again (if it is
    still the newest batch) and which edits_not_in_im keeps an eye on."""
    for d in batch_dirs(root):
        first = read_meta(d)
        if not running_part(first):
            continue
        with batch_lock(d, timeout=5):
            meta = read_meta(d)
            if meta["status"] == SEDANG:
                upload = meta.get("upload", {})
                meta["status"] = upload.get("before", DITAHAN) if upload.get("trial") else SEBAGIAN
                meta["upload"] = {**meta.get("upload", {}), "error": INTERRUPTED, "interrupted": True}
            record = sample_record(meta)
            if record["status"] == SEDANG:
                record["status"] = SEBAGIAN
                record["upload"] = {**record.get("upload", {}), "error": INTERRUPTED, "interrupted": True}
                done = record.setdefault("collections", {})
                for group in record["upload"].get("collections") or []:
                    done[group] = {"status": SEBAGIAN, "attempt": record["upload"].get("attempt"),
                                   "finished_at": None}
                meta["sample"] = record
            chosen = pilihan_record(meta)
            if chosen["status"] == SEDANG:
                chosen["status"] = SEBAGIAN
                chosen["upload"] = {**chosen.get("upload", {}), "error": INTERRUPTED, "interrupted": True}
                meta["pilihan"] = chosen
                up = chosen["upload"]
                write_product_statuses(d, {k: {"status": "terputus", "files": up.get("files"), "by": up.get("by"),
                                                "at": None} for k in chosen_keys_of(d, up)})
            write_meta(d, meta)


def upload_running(root):
    """True while an upload (or a create, which also holds upload.lock) is running in the season folder ``root``."""
    path = Path(root) / LOCK
    if not path.exists():
        return False
    try:
        with file_lock(path, 0, "sibuk"):
            return False
    except BatchError:
        return True


def mark_edited(log, edits):
    """Flag upload log rows of products that carry a dashboard edit (column DIEDIT)."""
    keys = {e["key"] for e in edits}
    for row in log.rows:
        row["DIEDIT"] = "ya" if " | ".join(str(row["KUNCI"]).split(" | ")[:2]) in keys else ""


def check_sample_uploadable(batch_dir, meta, collections=None):
    """Raises BatchError unless the reps samples of the chosen groups can be uploaded: the newest batch (the main
    products may still be held), whose build and dry-run ran without a pricebook problem, with no sample in those
    groups whose product has a BERAT finding (a held sample in another group does not count; user, 19 Nov 2026),
    still holding the IM that was reviewed, and not uploading anything right now. Returns the chosen groups
    (``collections`` None: every group)."""
    if not is_latest(batch_dir):
        raise BatchError("Batch ini sudah usang; hanya batch terbaru yang bisa di-upload")
    if running_part(meta):
        raise BatchError("Upload lain di batch ini sedang berjalan")
    if meta.get("error") or meta.get("dry_run_failed") or "PRICEBOOK" in meta["blocking"]:
        raise BatchError(f"Reps sample tidak bisa di-upload: {meta.get('error') or 'pricebook belum siap'}")
    templates = load_templates(batch_dir)
    chosen = chosen_sample_collections(templates, collections)
    try:
        held = held_sample_names(templates, load_issues(batch_dir))
    except ValueError as exc:
        raise BatchError(f"Reps sample ditahan: {exc}") from None
    held = [(c, n) for c, n in held if c in chosen]
    if held:
        groups = ", ".join(sorted({c for c, _ in held}))
        raise BatchError(f"Reps sample ditahan: {len(held)} sample produk utamanya bermasalah berat ({groups}); "
                         "perbaiki di IM lalu buat batch baru, atau pilih collection lain")
    check_stored_im(batch_dir, meta)
    return chosen


def check_pilihan_uploadable(batch_dir, meta, keys):
    """Raises BatchError unless the products with these keys can be uploaded on their own (user, 20 Nov 2026): the
    newest batch, held or not, whose build and dry-run ran without a pricebook problem, nothing uploading in it, every
    key a product of the batch and none of them with a BERAT finding (a sample: its product), still holding the IM
    that was reviewed. Returns the keys without repeats, in the order given."""
    if not is_latest(batch_dir):
        raise BatchError("Batch ini sudah usang; hanya batch terbaru yang bisa di-upload")
    if running_part(meta):
        raise BatchError("Upload lain di batch ini sedang berjalan")
    if meta.get("error") or meta.get("dry_run_failed") or "PRICEBOOK" in meta["blocking"]:
        raise BatchError(f"Upload terpilih tidak bisa: {meta.get('error') or 'pricebook belum siap'}")
    chosen = list(dict.fromkeys(keys or []))
    if not chosen:
        raise BatchError("Pilih minimal satu produk")
    index = index_products(load_templates(batch_dir))
    unknown = [k for k in chosen if k not in index]
    if unknown:
        raise BatchError(f"{len(unknown)} produk tidak ada di batch ini: {', '.join(unknown[:3])}"
                         + (" …" if len(unknown) > 3 else ""))
    try:
        held = held_keys(batch_dir)
    except ValueError as exc:
        raise BatchError(f"Upload terpilih ditahan: {exc}") from None
    bad = [k for k in chosen if k in held]
    if bad:
        raise BatchError(f"{len(bad)} produk terpilih bermasalah berat ({', '.join(bad[:3])}"
                         + (" …" if len(bad) > 3 else "") + "); hapus dari pilihan atau perbaiki di IM")
    check_stored_im(batch_dir, meta)
    return chosen


def check_stored_im(batch_dir, meta):
    stored = Path(batch_dir) / meta["input_file"] if meta.get("input_file") else None
    if stored is None or not stored.is_file():
        raise BatchError("File IM di batch tidak ada; buat batch baru")
    if sha256(stored) != meta["input_sha256"]:
        raise BatchError("File IM di batch berubah setelah direview; buat batch baru")


def check_uploadable(batch_dir, meta, input_dir=None, trial=False, wip=False):
    """Raises BatchError unless this is the newest batch, in an uploadable status, still holding the
    IM that was reviewed, with no newer IM waiting in ``input_dir`` (None: not checked; the dashboard takes the IM
    as an upload, so a newer IM is already a newer batch).

    ``trial``: a sandbox trial of a batch held by BERAT findings (see trial_templates); only a held sandbox batch
    whose build and dry-run both ran qualifies. ``wip``: the season is WIP (swatches): no real upload, so a trial
    is also open for a batch that is ready (siap_review / sebagian_gagal), still only on sandbox."""
    if not is_latest(batch_dir):
        raise BatchError("Batch ini sudah usang; hanya batch terbaru yang bisa di-upload")
    status = meta["status"]
    if trial:
        if meta["target"] != "sandbox":
            raise BatchError("Uji coba hanya untuk batch sandbox")
        if status != DITAHAN and not (wip and status in UPLOADABLE):
            raise BatchError(f"Uji coba hanya untuk batch ditahan; batch ini {status}, pakai upload biasa")
        if meta.get("error") or meta.get("dry_run_failed") or "PRICEBOOK" in meta["blocking"]:
            raise BatchError(f"Batch ini tidak bisa diuji coba: {meta.get('error') or 'pricebook belum siap'}")
    elif status not in UPLOADABLE:
        reason = f": {meta['error']}" if status == DITAHAN and meta.get("error") else ""
        raise BatchError(f"Batch berstatus {status}; tidak bisa di-upload{reason}")
    if sample_record(meta)["status"] == SEDANG:
        raise BatchError("Upload reps sample sedang berjalan; tunggu sampai selesai")
    if pilihan_record(meta)["status"] == SEDANG:
        raise BatchError("Upload terpilih sedang berjalan; tunggu sampai selesai")
    check_stored_im(batch_dir, meta)
    newer = newest_input(input_dir) if input_dir is not None else None
    if newer is not None and sha256(newer) != meta["input_sha256"]:
        raise BatchError("Ada IM baru di Input/; review batch terbaru dulu")


def load_issues(batch_dir):
    """The build's findings from laporan_validasi.xlsx (sheet Masalah), as validation.Issues.items rows."""
    df = pd.read_excel(Path(batch_dir) / "laporan_validasi.xlsx", sheet_name="Masalah")
    rows = df.astype(object).where(df.notna(), None).to_dict("records")

    class Found:
        items = rows
    return Found


def trial_templates(batch_dir, templates, edits, season):
    """(templates, edits, skipped) for a sandbox trial: the products with a BERAT finding (and their samples) are
    left out first, by the NAMEs the build reported, then the edits of the products still there are applied."""
    return part_without_errors(batch_dir, templates, edits, season, UTAMA)


def part_without_errors(batch_dir, templates, edits, season, part):
    """(templates, edits, skipped) of one part with the products that have a BERAT finding left out (a sample
    goes when its product goes), by the NAMEs the build reported, then the edits of what is still there applied.
    ``skipped``: the left-out (collection, NAME) of that part. Raises ValueError for a BERAT finding that is not
    tied to a product."""
    clean, skipped = skip_error_products(templates, load_issues(batch_dir))
    clean = only_part(clean, part)
    kept = index_products(clean)
    edits = [e for e in edits if e["key"] in kept]
    names = {(c, n) for c, steps in only_part(templates, part).items() for n in steps["step1"]["NAME"]}
    left = {(c, n) for c, steps in clean.items() for n in steps["step1"]["NAME"]}
    return apply_edits(clean, edits, season), edits, names - left


def count_products(templates):
    return sum(len(s["step1"]) for s in templates.values())


def sample_names(templates):
    return {(c, n) for c, steps in only_part(templates, SAMPLE).items() for n in steps["step1"]["NAME"]}


def held_sample_names(templates, issues):
    """The (collection, NAME) of the samples whose product has a BERAT finding: they hold the sample upload.
    Raises ValueError for a BERAT finding that is not tied to a product."""
    clean, _ = skip_error_products(templates, issues)
    return sample_names(templates) - sample_names(clean)


def trial_preview(batch_dir):
    """How many main products a sandbox trial sends and leaves out; raises ValueError if it cannot run at all."""
    meta = read_meta(batch_dir)
    templates = only_part(load_templates(batch_dir), UTAMA)
    clean, _, skipped = trial_templates(batch_dir, templates, load_edits(batch_dir), batch_season(batch_dir, meta))
    return {"sent": count_products(clean), "skipped": count_products(templates) - count_products(clean),
            "skipped_names": len(skipped)}


def sample_preview(batch_dir):
    """The reps samples of a batch and the ones that hold the sample upload (their product has a BERAT finding).
    Raises ValueError for a BERAT finding that is not tied to a product."""
    full = load_templates(batch_dir)
    issues = load_issues(batch_dir)
    held = held_sample_names(full, issues)
    return {"total": count_products(only_part(full, SAMPLE)), "held": len(held), "held_list": skipped_rows(held, issues),
            "collections": sample_groups(batch_dir, full, held)}


def sample_groups(batch_dir, templates, held):
    """One row per sample group: its samples, the held ones, the dry-run Step 1 inserts and updates, and the
    status of its last upload (user, 19 Nov 2026)."""
    path = Path(batch_dir) / "dryrun_upload_log.xlsx"
    log = pd.read_excel(path, sheet_name="Log") if path.is_file() else pd.DataFrame(columns=["STEP", "COLLECTION", "AKSI"])
    step1 = log[log["STEP"] == STEP1_LABEL]
    done = sample_record(read_meta(batch_dir)).get("collections") or {}
    rows = []
    for group in sample_collections(templates):
        actions = list(step1.loc[step1["COLLECTION"] == group, "AKSI"])
        rows.append({"collection": group, "total": len(templates[group]["step1"]),
                     "held": sum(c == group for c, _ in held),
                     "insert": actions.count("akan insert"), "update": actions.count("akan update"),
                     "status": (done.get(group) or {}).get("status", BELUM),
                     "finished_at": (done.get(group) or {}).get("finished_at")})
    return rows


def skipped_rows(skipped, issues):
    """The left-out products with their BERAT codes; a sample shows the codes of its product."""
    collections = {i["COLLECTION"] for i in issues.items if i["COLLECTION"]}

    def product_of(c, n):
        return (sample_collection(c, collections) if is_sample(c) else c), n

    wanted = {product_of(c, n) for c, n in skipped}
    codes = {}
    for item in issues.items:
        if item["JENIS"] == BERAT and (item["COLLECTION"], item["NAME"]) in wanted:
            codes.setdefault((item["COLLECTION"], item["NAME"]), set()).add(item["KODE"])
    return [{"COLLECTION": c, "NAME": n, "KESALAHAN": ", ".join(sorted(codes.get(product_of(c, n), {"SKU_GANDA"})))}
            for c, n in sorted(skipped)]


def save_skipped_products(path, skipped, issues):
    rows = skipped_rows(skipped, issues)
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        pd.DataFrame(rows, columns=["COLLECTION", "NAME", "KESALAHAN"]).to_excel(writer, index=False)
        autofit(writer.sheets["Sheet1"])


def save_attempt_files(batch_dir, record, log, edits, error_trace=None):
    """Write what attempt n sent into its own folder (``record["files"]``: upload_<n>/ or upload_sample_<n>/). A
    finished attempt always gets its log; one that stopped (``error_trace``) gets the traceback and, only if it sent
    anything before stopping, the partial log."""
    files = Path(batch_dir) / record["files"]
    files.mkdir(exist_ok=True)
    if error_trace:
        (files / "upload_error.txt").write_text(error_trace, encoding="utf-8")
    if not error_trace or log.rows or log.payloads:
        mark_edited(log, edits)
        log.save(files)


def upload_batch(batch_dir, user, connect, input_dir=None, now=None, trial=False, part=UTAMA, collections=None,
                 keys=None):
    """Upload one part of exactly the reviewed batch (templates.pkl plus its edits) to the Salesforce target the
    batch was dry-run against (batch.json "target", never the current default). Returns batch.json.

    ``part``: UTAMA, the main products (every collection but the SAMPLE groups), or SAMPLE, only the reps samples.
    They are uploaded separately and each keeps its own record: UTAMA in "status" / "upload" / "upload_history"
    (folders upload_<n>/), SAMPLE in "sample" (folders upload_sample_<n>/); one never changes the other's status.

    One upload at a time for the season folder (flock on upload.lock, which a create also holds; it waits up to
    LOCK_WAIT seconds, so a passing upload_running() probe does not make it refuse). With the upload
    lock held, any batch still in sedang_upload is a dead upload (mark_interrupted). Under the batch lock the batch
    is checked, its edits are read and applied to a copy of the templates, and the status becomes sedang_upload, so
    no edit can follow; the upload itself runs without the batch lock. The outcome is written to batch.json before
    the attempt's files are saved. Earlier attempts stay in the history and their own folders.

    In an attempt's folder the log rows are what was actually sent; the payload_step*.json files are what was planned
    for each step. The folder of an attempt that was interrupted (process killed) may not exist at all.

    ``trial`` (UTAMA only): a sandbox trial of a held batch. The products with a BERAT finding are left out (listed
    in upload_<n>/produk_dilewati.xlsx), the record says "trial", and the batch goes back to ditahan whatever
    happens: a trial never counts as the batch's upload.

    SAMPLE may run while the main products are held. ``collections`` (SAMPLE only; user, 19 Nov 2026) chooses the
    sample groups to send, None = every group; a chosen group may not hold a sample whose product has a BERAT
    finding (check_sample_uploadable). Each group keeps its status in "sample" "collections" and the attempt records
    the groups it sent; the status of the samples as a whole follows the groups (overall_sample_status).

    PILIHAN sends only the products with ``keys`` (main products and/or samples; user, 20 Nov 2026), also while
    the batch is held, but none with a BERAT finding (check_pilihan_uploadable). The batch and sample statuses do not
    change; the attempt is recorded in "pilihan" (folders upload_pilihan_<n>/, with produk_dipilih.json).

    Every attempt but a trial stores the outcome per product in status_produk.json (record_products).

    Raises BatchError for a refusal or a stop. Edits that no longer apply to the templates raise EditError, before
    anything is changed. A BatchError "Upload selesai tapi log gagal disimpan" means the upload itself finished and
    is on record in batch.json (status, counts); only its files are missing.
    """
    if part not in (UTAMA, SAMPLE, PILIHAN):
        raise BatchError(f"Bagian upload tidak dikenal: {part}")
    if trial and part != UTAMA:
        raise BatchError("Uji coba hanya untuk produk utama")
    if collections is not None and part != SAMPLE:
        raise BatchError("Pilihan collection hanya untuk reps sample")
    if keys is not None and part != PILIHAN:
        raise BatchError("Pilihan produk hanya untuk upload terpilih")
    batch_dir = Path(batch_dir)
    if not (batch_dir / "batch.json").is_file():
        raise BatchError(f"Batch {batch_dir.name} tidak ada")
    root = batch_dir.parent
    with file_lock(root / LOCK, LOCK_WAIT, "Upload atau pembuatan batch lain sedang berjalan; tunggu sebentar"):
        mark_interrupted(root)   # before our own batch lock: that one is not reentrant
        with batch_lock(batch_dir):
            meta = read_meta(batch_dir)
            if part == SAMPLE:
                chosen = check_sample_uploadable(batch_dir, meta, collections)
            elif part == PILIHAN:
                chosen = check_pilihan_uploadable(batch_dir, meta, keys)
            else:
                check_uploadable(batch_dir, meta, input_dir, trial, wip=batch_season(batch_dir, meta).wip)
            edits = load_edits(batch_dir)
            season = batch_season(batch_dir, meta)
            if season.wip and not trial:   # WIP: only the sandbox trial (checked above) is open
                raise BatchError(f"{season.season} masih WIP: aturan produknya belum final, upload ke Salesforce "
                                 "belum dibuka")
            full = load_templates(batch_dir)
            skipped = set()
            if trial:
                try:
                    templates, edits, skipped = part_without_errors(batch_dir, full, edits, season, part)
                except ValueError as exc:
                    raise BatchError(f"Uji coba tidak bisa jalan: {exc}") from None
            elif part == PILIHAN:   # local; a failure changes nothing
                templates = chosen_products(apply_edits(full, edits, season), chosen)
                edits = [e for e in edits if e["key"] in set(chosen)]
            else:
                # local; a failure changes nothing
                templates = only_part(apply_edits(full, edits, season), part)
                if part == SAMPLE:
                    templates = {c: steps for c, steps in templates.items() if c in chosen}
                if part == SAMPLE and not count_products(templates):
                    raise BatchError("Tidak ada reps sample di batch ini (daftar sample belum ada atau tidak cocok)")
            started = {"by": user, "started_at": now_text(now), "step": "pricebook", "edits": len(edits)}
            if part == SAMPLE:
                record = sample_record(meta)
                before = record["status"]
                if record.get("upload"):
                    record.setdefault("history", []).append(record["upload"])
                attempt = len(record.get("history", [])) + 1
                record["status"] = SEDANG
                record["upload"] = {"attempt": attempt, "files": f"upload_sample_{attempt}", **started,
                                    "sent": count_products(templates), "collections": chosen}
                meta["sample"] = record
                upload_record = record["upload"]
            elif part == PILIHAN:
                record = pilihan_record(meta)
                before = record["status"]
                if record.get("upload"):
                    record.setdefault("history", []).append(record["upload"])
                attempt = len(record.get("history", [])) + 1
                record["status"] = SEDANG
                record["upload"] = {"attempt": attempt, "files": f"upload_pilihan_{attempt}", **started,
                                    "sent": count_products(templates)}
                meta["pilihan"] = record
                upload_record = record["upload"]
            else:
                before = meta["status"]   # siap_review or sebagian_gagal (ditahan for a trial, or any of them in WIP)
                if meta.get("upload"):
                    meta.setdefault("upload_history", []).append(meta["upload"])
                attempt = len(meta.get("upload_history", [])) + 1
                meta["status"] = SEDANG
                meta["upload"] = {"attempt": attempt, "files": f"upload_{attempt}", **started}
                if trial:
                    main = only_part(full, UTAMA)
                    meta["upload"].update(trial=True, before=before, sent=count_products(templates),
                                          skipped=count_products(main) - count_products(templates))
                upload_record = meta["upload"]
            write_meta(batch_dir, meta)
            if trial:   # bookkeeping: a failure here must not leave the batch in sedang_upload
                try:
                    (batch_dir / upload_record["files"]).mkdir(exist_ok=True)
                    save_skipped_products(batch_dir / upload_record["files"] / "produk_dilewati.xlsx", skipped,
                                          load_issues(batch_dir))
                except Exception as exc:
                    logger.warning("produk_dilewati.xlsx %s tidak tersimpan: %r", batch_dir, exc)
            if part == PILIHAN:   # bookkeeping too: what was chosen, for an attempt that dies on the way
                try:
                    (batch_dir / upload_record["files"]).mkdir(exist_ok=True)
                    (batch_dir / upload_record["files"] / CHOSEN_FILE).write_text(json.dumps(chosen), encoding="utf-8")
                except Exception as exc:
                    logger.warning("%s %s tidak tersimpan: %r", CHOSEN_FILE, batch_dir, exc)
        sent_keys = list(index_products(templates))

        def set_status(value):
            if part == SAMPLE:
                meta["sample"]["status"] = value
            elif part == PILIHAN:
                meta["pilihan"]["status"] = value
            else:
                meta["status"] = value

        def record_outcome(failed=False):
            """status_produk.json for the products of this attempt; a failure here must not hide the outcome."""
            if trial:
                return
            try:
                record_products(batch_dir, sent_keys, log.rows, upload_record, failed=failed)
            except Exception as exc:
                logger.warning("%s %s tidak tersimpan: %r", PRODUCT_STATUS_FILE, batch_dir, exc)

        def set_groups(failed_groups):
            """SAMPLE: each sent group diupload, or sebagian_gagal when it is in ``failed_groups``; the samples as a
            whole then follow the groups."""
            done = meta["sample"].setdefault("collections", {})
            for group in chosen:
                done[group] = {"status": SEBAGIAN if group in failed_groups else DIUPLOAD, "attempt": attempt,
                               "finished_at": now_text(now)}
            set_status(overall_sample_status(meta["sample"], sample_collections(full)))

        log, wrote = UploadLog(True), False   # wrote: something may have reached Salesforce

        def on_step(label):
            nonlocal wrote
            wrote = True
            upload_record["step"] = label
            write_meta(batch_dir, meta)

        try:
            sf, _ = connect(meta["target"])
            check = ensure_pricebooks(sf, season, apply=True)
            upload_record["pricebooks"] = check.rows
            wrote = any(r["status"] == CREATED for r in check.rows)
            if not check.ok:
                raise BatchError("Pricebook belum siap: " + "; ".join(
                    f"{r['pricebook']} {r['status']}" for r in check.rows if r["status"] in BLOCKING))
            upload(sf, season, templates, check.ids, apply=True, on_step=on_step, log=log)
        except Exception as exc:
            trace = traceback.format_exc()
            if part == SAMPLE and wrote:
                set_groups(set(chosen))
            else:
                set_status(before if trial or not wrote else SEBAGIAN)
            upload_record.update(error=repr(exc), finished_at=now_text(now))
            write_meta(batch_dir, meta)
            if wrote:
                record_outcome(failed=True)
            try:   # what was sent before it stopped; a failure here must not hide the real error
                save_attempt_files(batch_dir, upload_record, log, edits, trace)
            except Exception as save_exc:
                logger.warning("Berkas upload %s tidak tersimpan: %r", batch_dir, save_exc)
                upload_record["log_error"] = repr(save_exc)
                write_meta(batch_dir, meta)
            raise BatchError(f"Upload berhenti: {exc}") from exc
        # The outcome of the real write goes into batch.json first; the files are bookkeeping after it.
        if part == SAMPLE:
            set_groups({r["COLLECTION"] for r in log.rows if r["AKSI"] == "gagal"})
        else:
            set_status(before if trial else SEBAGIAN if log.failed else DIUPLOAD)
        upload_record.update(step="selesai", finished_at=now_text(now), failed=log.failed, error=None,
                             counts=log.counts().to_dict("records"))
        write_meta(batch_dir, meta)
        record_outcome()
        try:
            save_attempt_files(batch_dir, upload_record, log, edits)
        except Exception as exc:
            logger.warning("Berkas upload %s tidak tersimpan: %r", batch_dir, exc)
            upload_record["log_error"] = repr(exc)
            write_meta(batch_dir, meta)
            raise BatchError(f"Upload selesai tapi log gagal disimpan: {exc}") from exc
    return meta


def edits_not_in_im(root):
    """Edits of the last uploaded batch whose value the newest batch's IM still does not have.

    The edits live only in their own batch, so a new IM that repeats the old value would undo them at the next
    upload unless PPIC edits them again. "Uploaded" includes a partly failed or interrupted upload. [] when no
    such batch is older than the newest batch."""
    batches = list_batches(root)
    previous = next((b for b in batches[1:] if b["status"] in (DIUPLOAD, SEBAGIAN, SEDANG)), None)
    if previous is None:
        return []
    templates = load_templates(batches[0]["dir"])
    index = index_products(templates)
    out = []
    for e in load_edits(previous["dir"]):
        if e["key"] not in index:
            continue
        now_value = current_value(templates, index, e)
        if not same(now_value, e["value"]):
            out.append({"batch": previous["id"], "key": e["key"], "field": e["field"], "pricebook": e["pricebook"],
                        "value": e["value"], "im_value_now": now_value})
    return out
