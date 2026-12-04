"""One sync: the Marketing Calendar's releases and the colour photos the
bucket has, stored whole. Which styles are in which release is the board's
(placed in PDM by drag and drop), so a sync does not touch it.

The sheet named in RELEASE_PLAN_SHEETS is read in two cases only: once, to
fill the board the first time (`seed`), and on a machine with no calendar,
where its tabs stand in for the releases.

A failure to read the calendar (or that sheet) leaves the last good plan
where it was and records why. A failure to list the photos does not stop
the sync.

The double photos (`doubles`) are read from Dropbox after it, on their own:
copying new ones can take a minute, and the releases should not wait for it.
"""
import hashlib
import logging
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor

from .. import photos
from ..settings import settings
from . import build, calendar, dropbox, legend, sheet, store, view
from . import doubles as rules

log = logging.getLogger("im_master.release_plan")

class SyncError(Exception):
    """A sync that did not happen, with the HTTP status to answer with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def run(code: str, snapshot: dict | None = None) -> dict:
    """Sync one season and return its page.

    `snapshot` stands in for reading Google on a machine without the
    calendar — a saved read, for scripts and tests. The routes never pass it.
    """
    se = store.season(code)
    if not se:
        raise SyncError(404, f"No season {code}")
    sheet_id = settings.release_plan_sheet_map.get(se["code"])
    use_calendar = calendar.configured()
    if not use_calendar and not sheet_id and snapshot is None:
        raise SyncError(400, f"Nothing to sync for {se['code']}: set the Marketing Calendar "
                             "or RELEASE_PLAN_SHEETS")
    store.set_source(se["id"], sheet_id)
    src = store.source(se["id"]) or {}

    def fail(status, message):
        store.save_error(se["id"], message)
        return SyncError(status, message)

    with store.season_lock(se["id"]), ThreadPoolExecutor(3) as reads:
        calendar_read = (reads.submit(calendar.release_items, *build.season_window(se["code"]))
                         if use_calendar else None)
        sheet_read = (reads.submit(sheet.read, sheet_id)
                      if not use_calendar and snapshot is None and sheet_id else None)
        photos_read = reads.submit(photos.names, f"{se['code'].lower()}/colours/")

        items = None
        if calendar_read:
            try:
                items = calendar_read.result()
            except calendar.CalendarError as exc:
                raise fail(502, str(exc)) from exc
            snapshot = None              # the releases are the calendar's alone
        elif sheet_read:
            try:
                snapshot = sheet_read.result()
            except sheet.SheetError as exc:
                raise fail(exc.status, str(exc)) from exc

        try:
            plan = build.build(snapshot, se["code"],
                               store.season_styles(se["id"]) if snapshot else [],
                               calendar=items)
        except build.NotAReleasePlan as exc:
            raise fail(422, str(exc)) from exc

        # The colour photos are in the bucket under <season>/colours/, named
        # for the style and colour; which ones exist is read once per sync.
        try:
            found = photos_read.result()
        except Exception as exc:  # noqa: BLE001 - any storage failure: keep the last list
            found = src.get("colour_photos") or []
            plan.problems.append({"kind": "photos_unreachable", "message": str(exc)})
        store.save_plan(se["id"], plan, found)
    return store.page(se["code"])


def seed(code: str, snapshot: dict | None = None, force: bool = False) -> dict:
    """Fill the board once from the sheet's INDEX: each style on the
    calendar release its tab falls on, under the collection that fits it
    (view.pick_collection); a tab with no calendar release goes to "No date
    yet". Refused when the board already has placements, unless `force`."""
    se = store.season(code)
    if not se:
        raise SyncError(404, f"No season {code}")
    if store.placements_count(se["id"]) and not force:
        raise SyncError(409, f"The {se['code']} board already has styles on it")
    if snapshot is None:
        sheet_id = settings.release_plan_sheet_map.get(se["code"])
        if not sheet_id:
            raise SyncError(400, f"No release-plan sheet for {se['code']} in RELEASE_PLAN_SHEETS")
        try:
            snapshot = sheet.read(sheet_id)
        except sheet.SheetError as exc:
            raise SyncError(exc.status, str(exc)) from exc
    items = None
    if calendar.configured():
        try:
            items = calendar.release_items(*build.season_window(se["code"]))
        except calendar.CalendarError as exc:
            raise SyncError(502, str(exc)) from exc
    try:
        plan = build.build(snapshot, se["code"], store.season_styles(se["id"]), calendar=items)
    except build.NotAReleasePlan as exc:
        raise SyncError(422, str(exc)) from exc
    releases = {r.key: r for r in plan.releases}
    collection_of = store.style_collections(se["id"])
    placements = []
    for k in plan.links:
        r = releases[k.key]
        if r.calendar_id:
            placements.append((r.key, view.pick_collection(collection_of.get(k.style_id),
                                                           r.collections), k.style_id))
        else:
            placements.append((store.UNSCHEDULED, "", k.style_id))
    store.seed(se["id"], placements)
    return {"placed": store.placements_count(se["id"]),
            "unscheduled": sum(1 for p in placements if p[0] == store.UNSCHEDULED),
            "problems": [p for p in plan.problems
                         if p["kind"] in ("style_not_found", "release_not_a_tab",
                                          "style_ambiguous", "date_not_in_calendar")]}


def doubles(code: str) -> dict | None:
    """Bring a season's photos from the shoots' Dropbox up to date: its
    double photos, and its repeat styles' single photos from earlier shoots.

    The folders read: the season's own shoot (27SPRING), and the shoots of
    every earlier season its repeat styles ran in (26FALL, 26SPRING, …) — a
    repeat's photos were taken the season it was new, and the folders are
    not moved to the new season. Each folder is asked what changed since its
    cursor (all of it the first time, or when the season's repeats change).
    The doubles and their styles are worked out (doubles.plan), and for each
    repeat colour PDM has no photo of, its single photo from an earlier shoot
    (doubles.repeat_photos). New ones are copied — Dropbox's large thumbnail,
    shrunk like every PDM upload — into <season>/repeats/ and
    <season>/doubles/, RELEASE_PLAN_DOUBLES_PER_SYNC at a time: repeat
    colours first, then doubles of the styles on the board.

    Returns the counts; None when Dropbox is not set up, there is no such
    season, the season is not being planned (no sheet, nothing on its board),
    or another read of it is under way. A folder that cannot be read is
    recorded and the others still count; what was copied before stays.
    """
    from ..routers.uploads import shrink  # noqa: PLC0415 - the one resize every upload gets

    se = store.season(code)
    if not se or not dropbox.configured():
        return None
    # Only a season being planned: one with a sheet, or styles on its board.
    # Last season's plan does not need its shoot read every five minutes.
    if se["code"] not in settings.release_plan_sheet_map and not store.placements_count(se["id"]):
        return None
    with store.doubles_lock(se["id"]) as mine:
        if not mine:
            return None
        styles, earlier = store.double_styles(se["id"])
        own_ids = {s["id"] for s in store.season_style_colours(se["id"])}
        names = {}
        for s in styles:                   # the season's own name first
            names.setdefault(s["id"], s["name"])
        # The single photos worth keeping: in a repeat's folder of an earlier
        # shoot, under any name it ran under. A change here lists again.
        repeat_names = {view.slug(s["name"]) for s in styles[len(own_ids):]}
        wanted = hashlib.sha1("\n".join(sorted(repeat_names)).encode()).hexdigest()[:16]

        def keep(e):
            if e["tag"] == "deleted" or rules.parse(e["name"]):
                return {**e, "kind": "double"}
            if rules.is_single(e["name"]):
                found_in = rules.style_folder(e["path_display"])
                if found_in and found_in[0] != se["code"] and view.slug(found_in[1]) in repeat_names:
                    return {**e, "kind": "single"}
            return None

        folders = [dropbox.season_folder(c) for c in [se["code"], *earlier]]
        cursors = store.dropbox_cursors(se["id"])
        problems = []
        for folder in folders:
            seen = cursors.get(folder) or {}
            try:
                full = not seen.get("cursor") or seen.get("wanted") != wanted
                if not full:
                    try:
                        entries, cursor = dropbox.changes(seen["cursor"])
                    except dropbox.CursorReset:
                        full = True
                if full:
                    entries, cursor = dropbox.list_folder(folder)
            except dropbox.DropboxError as exc:
                problems.append(f"{folder.rsplit('/', 1)[-1]}: {exc}")
                continue
            store.dropbox_listed(se["id"], folder, [k for k in map(keep, entries) if k],
                                 cursor, full, wanted)
        if len(problems) == len(folders):
            store.dropbox_error(se["id"], "; ".join(problems))
            raise SyncError(502, "; ".join(problems))

        found, unknown = rules.plan(store.dropbox_files(se["id"], folders), se["code"], styles)
        repeats = rules.repeat_photos(store.dropbox_files(se["id"], folders, "single"),
                                      se["code"], styles, store.photo_gaps(se["id"]))
        have = store.double_paths(se["id"])
        have_r = store.repeat_hashes(se["id"])
        planned = store.placed_style_ids(se["id"])
        todo_r = sorted((p for p in repeats if have_r.get((p.style_id, p.colour)) != p.content_hash),
                        key=lambda p: p.style_id not in planned)
        # The styles on the board first: a backlog of thousands (a repeat's
        # whole earlier shoot) copies what is planned before the rest.
        todo = sorted((d for d in found if d.content_hash not in have),
                      key=lambda d: not (set(d.styles) & planned))

        def put(name, stored, ext):
            photos.put(name, stored, {".jpg": "image/jpeg", ".png": "image/png",
                                      ".webp": "image/webp"}.get(ext, "application/octet-stream"))
            return f"/uploads/{name}"

        def copy(item):
            stored, ext = shrink(dropbox.photo(item.path, item.size))
            if isinstance(item, rules.RepeatPhoto):
                return put(rules.repeat_photo_name(se["code"], names[item.style_id], item.colour,
                                                   item.content_hash, ext), stored, ext)
            return put(rules.photo_name(se["code"], [names[i] for i in item.styles], item.shot,
                                        item.content_hash, ext), stored, ext)

        copied, copied_r, failed = {}, {}, []
        batch = (todo_r + todo)[:max(0, settings.release_plan_doubles_per_sync)]
        with ThreadPoolExecutor(4) as pool:
            for item, done in zip(batch, pool.map(lambda i: _attempt(copy, i), batch)):
                if isinstance(done, Exception):
                    failed.append(f"{item.path}: {done}")
                elif isinstance(item, rules.RepeatPhoto):
                    copied_r[(item.style_id, item.colour)] = done
                else:
                    copied[item.content_hash] = done
        if failed:
            problems.append(f"{len(failed)} photo(s) could not be copied; first: {failed[0]}")
            log.warning("release plan %s: %d photos from Dropbox not copied, e.g. %s",
                        se["code"], len(failed), failed[0])
        pending = len(todo) - len(copied) + len(todo_r) - len(copied_r)
        store.save_repeat_photos(se["id"], repeats, copied_r)
        store.save_doubles(se["id"], found, copied, pending, unknown, "; ".join(problems) or None)
        return {"photos": sum(1 for d in found if d.content_hash in have or d.content_hash in copied),
                "copied": len(copied),
                "repeat_photos": sum(1 for p in repeats
                                     if (p.style_id, p.colour) in copied_r
                                     or have_r.get((p.style_id, p.colour)) == p.content_hash),
                "repeat_copied": len(copied_r),
                "pending": pending, "failed": len(failed),
                "folders": [f.rsplit("/", 1)[-1] for f in folders]}


def legend_from_sheet(code: str) -> dict:
    """Copy the legend of every colour box on the sheet's release tabs onto
    the board: the whole workbook is fetched (the boxes are shapes the Sheets
    API cannot see), each box's style and colour matched to the season's
    (repeats under their earlier names too), and its fill read as a legend
    (legend.marks). Boxes set by hand on the board stay. Runs in the
    background (the route starts it); its state is kept on the season."""
    se = store.season(code)
    if not se:
        raise SyncError(404, f"No season {code}")
    sheet_id = settings.release_plan_sheet_map.get(se["code"])
    if not sheet_id:
        raise SyncError(400, f"No release-plan sheet for {se['code']} in RELEASE_PLAN_SHEETS")
    now = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    started = now()
    store.set_legend_state(se["id"], {"status": "running", "started_at": started})
    try:
        snapshot = sheet.read(sheet_id)
        items = calendar.release_items(*build.season_window(se["code"])) if calendar.configured() else None
        plan = build.build(snapshot, se["code"], store.season_styles(se["id"]), calendar=items)
        tab_release = {}
        for r in plan.releases:
            for t in r.tabs:
                tab_release[build.norm(t)] = r.key if r.calendar_id else store.UNSCHEDULED
        by_date = {}
        for r in plan.releases:
            if r.calendar_id and r.date:
                by_date.setdefault(r.date.isoformat(), r.key)
        styles, _ = store.double_styles(se["id"])
        labels = legend.read_labels(sheet.export_xlsx(sheet_id))
        found, missed = legend.marks(labels, se["code"], tab_release, by_date, styles)
        kept = store.replace_sheet_marks(se["id"], found)
    except (sheet.SheetError, calendar.CalendarError, build.NotAReleasePlan) as exc:
        state = {"status": "failed", "started_at": started, "finished_at": now(), "error": str(exc)}
        store.set_legend_state(se["id"], state)
        return state
    except Exception as exc:  # noqa: BLE001 - recorded on the page, not lost in a thread
        log.exception("release plan %s: copying the legend from the sheet failed", se["code"])
        state = {"status": "failed", "started_at": started, "finished_at": now(), "error": str(exc)}
        store.set_legend_state(se["id"], state)
        return state
    state = {"status": "done", "started_at": started, "finished_at": now(),
             "boxes": len(found), "kept": kept, "missed": missed}
    store.set_legend_state(se["id"], state)
    return state


def _attempt(fn, arg):
    """fn(arg), or the exception it raised: one photo that will not copy
    must not stop the others."""
    try:
        return fn(arg)
    except Exception as exc:  # noqa: BLE001 - Dropbox, Pillow or the bucket: reported per photo
        return exc
