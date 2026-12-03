"""The release plan syncs by itself, every RELEASE_PLAN_SYNC_MINUTES.

So the Blast Planner never reads a plan older than that because nobody
pressed Sync. A thread in the backend process, started with the app and
stopped with it; the advisory lock in store.season_lock keeps it from
meeting a Sync button pressed at the same moment, or another worker's timer.

A sync that fails is logged and recorded on the season (last_error, shown on
the page), and the last good plan stays — the next tick tries again.
"""
import logging
import threading

from ..settings import settings
from . import store, sync

log = logging.getLogger("im_master.release_plan")

# A short wait after start-up, so the first sync does not compete with the
# app coming up (migrations, the pool opening).
FIRST_AFTER_SECONDS = 15


def seasons() -> list[str]:
    """Every season with a sheet in RELEASE_PLAN_SHEETS, or synced before."""
    return sorted(set(settings.release_plan_sheet_map) | set(store.synced_seasons()))


def run_once() -> None:
    for code in seasons():
        try:
            sync.run(code)
        except sync.SyncError as exc:
            log.warning("release plan %s: sync failed (%s): %s", code, exc.status, exc)
        except Exception:  # noqa: BLE001 - one bad season must not stop the timer
            log.exception("release plan %s: sync failed", code)


def start(stop: threading.Event) -> threading.Thread | None:
    """Start the timer, or nothing when RELEASE_PLAN_SYNC_MINUTES is 0."""
    minutes = settings.release_plan_sync_minutes
    if minutes <= 0:
        return None

    def loop():
        if stop.wait(FIRST_AFTER_SECONDS):
            return
        while True:
            run_once()
            if stop.wait(minutes * 60):
                return

    thread = threading.Thread(target=loop, name="release-plan-sync", daemon=True)
    thread.start()
    return thread
