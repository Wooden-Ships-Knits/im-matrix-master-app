"""One sync: read the sheet (and the calendar, when there is one), build the
plan, store it. A failure before the store leaves the last good plan where it
was and records why; a calendar failure does not stop the sync at all."""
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
    src = store.source(se["id"])
    if not src:
        raise SyncError(400, f"No release-plan sheet is linked to {se['code']} yet")
    if snapshot is None:
        try:
            snapshot = sheet.read(src["spreadsheet_id"])
        except sheet.SheetError as exc:
            store.save_error(se["id"], str(exc))
            raise SyncError(exc.status, str(exc)) from exc

    span = build.calendar_range(build.releases_from_tabs(snapshot.get("tabs") or [], se["code"]))
    items = error = None
    if calendar.configured() and span:
        try:
            items = calendar.release_items(*span)
        except calendar.CalendarError as exc:
            error = str(exc)

    try:
        plan = build.build(snapshot, se["code"], store.season_styles(se["id"]),
                           calendar=items, calendar_error=error,
                           previous=store.previous_calendar(se["id"]))
    except build.NotAReleasePlan as exc:
        store.save_error(se["id"], str(exc))
        raise SyncError(422, str(exc)) from exc
    store.save_plan(se["id"], plan)
    return store.page(se["code"])
