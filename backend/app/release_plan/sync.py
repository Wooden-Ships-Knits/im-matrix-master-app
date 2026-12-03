"""One sync: the Marketing Calendar's releases, the styles the season's sheet
puts in them, and the colour photos the bucket has; built, then stored whole.

The sheet is the one RELEASE_PLAN_SHEETS names for the season — nobody pastes
a link. A season without one is synced from the calendar alone, and a
machine without the calendar from the sheet alone.

A failure to read the sheet or the calendar leaves the last good plan where it
was and records why. A failure to list the photos does not stop the sync.
"""
from .. import photos
from ..settings import settings
from . import build, calendar, sheet, store


class SyncError(Exception):
    """A sync that did not happen, with the HTTP status to answer with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def run(code: str, snapshot: dict | None = None) -> dict:
    """Sync one season and return its page.

    `snapshot` stands in for reading Google — a saved read, for scripts and
    tests. The routes never pass it.
    """
    se = store.season(code)
    if not se:
        raise SyncError(404, f"No season {code}")
    sheet_id = settings.release_plan_sheet_map.get(se["code"])
    if not sheet_id and snapshot is None and not calendar.configured():
        raise SyncError(400, f"Nothing to sync for {se['code']}: set RELEASE_PLAN_SHEETS "
                             "or the Marketing Calendar")
    store.set_source(se["id"], sheet_id)
    src = store.source(se["id"]) or {}

    def fail(status, message):
        store.save_error(se["id"], message)
        return SyncError(status, message)

    if snapshot is None and sheet_id:
        try:
            snapshot = sheet.read(sheet_id)
        except sheet.SheetError as exc:
            raise fail(exc.status, str(exc)) from exc

    items = None
    if calendar.configured():
        tabs = build.releases_from_tabs((snapshot or {}).get("tabs") or [], se["code"])
        try:
            items = calendar.release_items(*build.calendar_range(tabs, se["code"]))
        except calendar.CalendarError as exc:
            raise fail(502, str(exc)) from exc

    try:
        plan = build.build(snapshot, se["code"], store.season_styles(se["id"]), calendar=items)
    except build.NotAReleasePlan as exc:
        raise fail(422, str(exc)) from exc

    # The colour photos are in the bucket under <season>/colours/, named for
    # the style and colour; which ones exist is read here, once per sync.
    try:
        found = photos.names(f"{se['code'].lower()}/colours/")
    except Exception as exc:  # noqa: BLE001 - any storage failure: keep the last list
        found = src.get("colour_photos") or []
        plan.problems.append({"kind": "photos_unreachable", "message": str(exc)})
    store.save_plan(se["id"], plan, found)
    return store.page(se["code"])
