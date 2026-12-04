"""One sync: the Marketing Calendar's releases and the colour photos the
bucket has, stored whole. Which styles are in which release is the board's
(placed in PDM by drag and drop), so a sync does not touch it.

The sheet named in RELEASE_PLAN_SHEETS is read in two cases only: once, to
fill the board the first time (`seed`), and on a machine with no calendar,
where its tabs stand in for the releases.

A failure to read the calendar (or that sheet) leaves the last good plan
where it was and records why. A failure to list the photos does not stop
the sync.
"""
from concurrent.futures import ThreadPoolExecutor

from .. import photos
from ..settings import settings
from . import build, calendar, sheet, store, view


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
