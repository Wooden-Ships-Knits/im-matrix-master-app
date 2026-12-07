"""The timer that syncs the release plan by itself."""
import threading

from app.release_plan import auto, store, sync
from app.settings import settings


def test_it_syncs_the_seasons_with_a_sheet_and_the_ones_synced_before(monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sheets", "S27:abc")
    monkeypatch.setattr(store, "synced_seasons", lambda: ["F26", "S27"])
    assert auto.seasons() == ["F26", "S27"]


def test_one_failing_season_does_not_stop_the_others(monkeypatch):
    monkeypatch.setattr(auto, "seasons", lambda: ["F26", "S27", "F27"])
    done = []

    def run(code):
        if code == "F26":
            raise sync.SyncError(502, "The sheet is not shared with x@y")
        if code == "S27":
            raise RuntimeError("database went away")
        done.append(code)
    monkeypatch.setattr(sync, "run", run)
    read = []

    def doubles(code):
        read.append(code)
        if code == "F27":
            raise sync.SyncError(502, "Dropbox answered 401")
    monkeypatch.setattr(sync, "doubles", doubles)
    auto.run_once()
    assert done == ["F27"]
    # The double photos are read for every season, whatever its sync did.
    assert read == ["F26", "S27", "F27"]


def test_zero_minutes_is_off(monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sync_minutes", 0)
    assert auto.start(threading.Event()) is None


def test_the_timer_syncs_then_stops_when_asked(monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sync_minutes", 5)
    monkeypatch.setattr(auto, "FIRST_AFTER_SECONDS", 0)
    ran, stop = threading.Event(), threading.Event()
    monkeypatch.setattr(auto, "run_once", ran.set)
    thread = auto.start(stop)
    assert ran.wait(2), "the first sync did not run"
    stop.set()
    thread.join(2)
    assert not thread.is_alive()
