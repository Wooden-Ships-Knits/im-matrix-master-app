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
import logging
from concurrent.futures import ThreadPoolExecutor

from .. import photos
from ..settings import settings
from . import build, calendar, dropbox, sheet, store, view
from . import doubles as rules

log = logging.getLogger("im_master.release_plan")

# How many new double photos one read copies into PDM's photos; the rest
# wait for the next (pending). A season's shoot comes in over weeks, a few
# dozen photos at a time, so this keeps up — and a first read of a whole
# season catches up over an afternoon instead of holding one sync for hours.
DOUBLES_PER_READ = 60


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
    """Bring a season's double photos up to date from Dropbox: list what
    changed in the shoot's folder since last time (all of it, the first
    time), work out the doubles and their styles (doubles.plan), and copy
    the new ones — Dropbox's large thumbnail, shrunk like every PDM upload —
    into <season>/doubles/ in PDM's photos.

    Returns {photos, copied, pending, failed}; None when Dropbox is not set
    up, there is no such season, or another read of it is under way. A
    failure is recorded on the season and the photos already copied stay.
    """
    from ..routers.uploads import shrink  # noqa: PLC0415 - the one resize every upload gets

    se = store.season(code)
    if not se or not dropbox.configured():
        return None
    with store.doubles_lock(se["id"]) as mine:
        if not mine:
            return None
        folder = dropbox.season_folder(se["code"])
        state = store.dropbox_state(se["id"]) or {}
        try:
            full = not (state.get("cursor") and state.get("folder") == folder)
            if not full:
                try:
                    entries, cursor = dropbox.changes(state["cursor"])
                except dropbox.CursorReset:
                    full = True
            if full:
                entries, cursor = dropbox.list_folder(folder)
        except dropbox.DropboxError as exc:
            store.dropbox_error(se["id"], folder, str(exc))
            raise SyncError(502, str(exc)) from exc
        store.dropbox_listed(se["id"], folder,
                             [e for e in entries if e["tag"] == "deleted" or rules.parse(e["name"])],
                             cursor, full)

        styles = store.season_style_colours(se["id"])
        names = {s["id"]: s["name"] for s in styles}
        found, unknown = rules.plan(store.dropbox_files(se["id"]), se["code"], styles)
        have = store.double_paths(se["id"])
        todo = [d for d in found if d.content_hash not in have]

        def copy(d):
            stored, ext = shrink(dropbox.photo(d.path, d.size))
            name = rules.photo_name(se["code"], [names[i] for i in d.styles], d.shot,
                                    d.content_hash, ext)
            photos.put(name, stored, {".jpg": "image/jpeg", ".png": "image/png",
                                      ".webp": "image/webp"}.get(ext, "application/octet-stream"))
            return f"/uploads/{name}"

        copied, failed = {}, []
        with ThreadPoolExecutor(4) as pool:
            batch = todo[:DOUBLES_PER_READ]
            for d, done in zip(batch, pool.map(lambda d: _attempt(copy, d), batch)):
                if isinstance(done, Exception):
                    failed.append(f"{d.path}: {done}")
                else:
                    copied[d.content_hash] = done
        store.save_doubles(se["id"], found, copied, len(todo) - len(copied), unknown,
                           f"{len(failed)} double photo(s) could not be copied; first: {failed[0]}"
                           if failed else None)
        if failed:
            log.warning("release plan %s: %d double photos not copied, e.g. %s",
                        se["code"], len(failed), failed[0])
        return {"photos": sum(1 for d in found if d.content_hash in have or d.content_hash in copied),
                "copied": len(copied), "pending": len(todo) - len(copied), "failed": len(failed)}


def _attempt(fn, arg):
    """fn(arg), or the exception it raised: one photo that will not copy
    must not stop the others."""
    try:
        return fn(arg)
    except Exception as exc:  # noqa: BLE001 - Dropbox, Pillow or the bucket: reported per photo
        return exc
