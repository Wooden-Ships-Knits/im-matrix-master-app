"""The time test's door: who it opens to, and what goes through it.

The last tests write to a database, a style of their own that they remove:

    docker compose exec -T -e TIME_TEST_DB_TESTS=1 backend \\
        python -m pytest tests/test_time_test.py -q
"""
import os

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from app import repo, time_test
from app.db import pool, transaction
from app.main import app
from app.settings import settings

READ, WRITE = "time-test:reads", "time-test:writes"
URL = "/api/time-test/styles/7/actuals"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(settings, "read_tokens", READ)
    monkeypatch.setattr(settings, "time_test_token", WRITE)
    monkeypatch.setattr(time_test, "save", lambda style_id, payload: {"id": style_id})
    return TestClient(app)


def test_its_own_token_opens_it(client):
    r = client.put(URL, json={}, headers=bearer(WRITE))
    assert r.status_code == 200 and r.json() == {"id": 7}


@pytest.mark.parametrize("token", ["", READ, "time-test", "time-test:write", WRITE + "x", "é"])
def test_no_other_token_does(client, token):
    assert client.put(URL, json={}, headers={b"authorization": f"Bearer {token}".encode()}).status_code == 401


def test_nor_does_a_signed_in_person(client, monkeypatch):
    monkeypatch.setattr("app.auth.read", lambda token: "superadmin")
    assert client.put(URL, json={}, headers=bearer("x")).status_code == 401


def test_it_opens_nothing_else(client):
    for method, path in (("GET", "/api/styles"), ("GET", "/api/prototap"), ("PUT", "/api/styles/7"),
                         ("PUT", "/api/styles/7/operations"), ("DELETE", "/api/styles/7"),
                         ("GET", "/api/v1/release-plan")):
        assert client.request(method, path, headers=bearer(WRITE)).status_code == 401, path


def test_without_a_token_set_it_is_shut(client, monkeypatch):
    monkeypatch.setattr(settings, "time_test_token", "")
    for sent in ("", WRITE):
        assert client.put(URL, json={}, headers=bearer(sent)).status_code == 401


@pytest.mark.parametrize("payload", [
    [], {"minutes": {}}, {"panels": []}, {"panels": {"sleeve": 3}}, {"panels": {"kantong": -1}}, {"weights": {"S/M": "250 g"}},
    {"operations": {"LINK": "abc"}}, {"operations": {"LINK": True}}, {"operations": {"LINK": float("nan")}},
    {"recording": []}, {"recording": {"LINK": 3}}, {"recording": {"recording": {}}}, {"recording": {"panels": {"sleeve": 3}}},
    {"recording": {"weights": {"S/M": -1}}}])
def test_a_wrong_shape_is_refused_before_the_database(payload):
    with pytest.raises(ValueError):
        time_test.save(7, payload)


# ------------------------------------------------------------ on a database
db = pytest.mark.skipif(os.environ.get("TIME_TEST_DB_TESTS") != "1",
                        reason="set TIME_TEST_DB_TESTS=1 to run against the database")


@pytest.fixture
def style():
    pool.open(wait=True)
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM styles WHERE season_id IN (SELECT id FROM seasons WHERE code = 'S98')")
        cur.execute("DELETE FROM products WHERE first_season_id IN (SELECT id FROM seasons WHERE code = 'S98')")
        cur.execute("DELETE FROM seasons WHERE code = 'S98'")
        cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 98)")
    sid = repo.save_style({"name": "TIMED CREW", "season": "S98", "status": "active", "knit_front_min": 14,
                            "operations": [{"code": "LINK", "minutes": 33}, {"code": "SOSOK", "minutes": 4}]})
    yield sid
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("UPDATE styles SET locked_at = NULL, locked_by = NULL WHERE id = %s", (sid,))
        cur.execute("DELETE FROM styles WHERE id = %s", (sid,))
        cur.execute("DELETE FROM products WHERE first_season_id IN (SELECT id FROM seasons WHERE code = 'S98')")
        cur.execute("DELETE FROM seasons WHERE code = 'S98'")


def actuals(sid):
    s = repo.load_style(sid)
    return ({p["key"]: float(p["minutes"]) for p in s["knit_actuals"]},
            {o["code"]: float(o["actual_minutes"]) for o in s["operations"] if o["actual_minutes"] is not None})


def weights(sid):
    return {w["size"]: float(w["weight_kg"]) for w in repo.load_style(sid)["weight_actuals"]}


def saved_at(sid):
    with pool.connection() as conn:
        return conn.execute("SELECT updated_at FROM styles WHERE id = %s", (sid,)).fetchone()[0]


@db
def test_the_figures_go_beside_the_targets(style):
    before = repo.load_style(style)
    got = time_test.save(style, {"panels": {"penel_tangan": 17.829, "penel_depan": 16.5},
                                 "operations": {"LINK": 28.25, "SOSOK": 0, "NEVER HEARD OF": 1}})
    assert got == {"id": style, "changed": 4, "unknown": ["NEVER HEARD OF"]}
    assert actuals(style) == ({"penel_tangan": 17.83, "penel_depan": 16.5}, {"LINK": 28.25, "SOSOK": 0})
    after = repo.load_style(style)
    for s in (before, after):                                  # and nothing else of the style moved
        s.pop("knit_actuals")
        for o in s["operations"]:
            o.pop("actual_minutes")
    assert after == before and float(after["knit_minutes_dev"]) == 14


@db
def test_sent_twice_changes_nothing_and_null_takes_away(style):
    sent = {"panels": {"kantong": 3}, "operations": {"LINK": 28.25, "STEAM": 2}}
    time_test.save(style, sent)
    at = saved_at(style)
    assert time_test.save(style, sent)["changed"] == 0
    assert saved_at(style) == at
    assert time_test.save(style, {"operations": {"LINK": None}})["changed"] == 1
    assert actuals(style) == ({"kantong": 3}, {"STEAM": 2})


@db
def test_a_save_of_the_editor_leaves_them(style):
    time_test.save(style, {"panels": {"kantong": 3}, "operations": {"LINK": 28.25}})
    s = repo.load_style(style)
    s["operations"] = [{"code": o["code"], "minutes": o["override"]} for o in s["operations"]]
    repo.save_style(s, style)
    assert actuals(style) == ({"kantong": 3}, {"LINK": 28.25})


@db
def test_the_weight_stands_beside_the_one_that_costs(style):
    """28 Dec 2026: the average of the rep samples re-updates the weight, when somebody puts it there."""
    s = repo.load_style(style)
    s["sizes"] = [{"size": "S/M", "weight_kg": 0.24, "pcs_per_box": 40}]
    s["operations"] = [{"code": o["code"], "minutes": o["override"]} for o in s["operations"]]
    repo.save_style(s, style)
    with pool.connection() as conn:
        price = lambda: conn.execute("SELECT * FROM v_style_costing WHERE style_id = %s", (style,)).fetchall()  # noqa: E731
        was, costed = repo.load_style(style), price()
        assert costed and weights(style) == {}
        assert time_test.save(style, {"weights": {"S/M": 0.25}}) == {"id": style, "changed": 1, "unknown": []}
        at = saved_at(style)
        assert time_test.save(style, {"weights": {"S/M": 0.25}, "panels": {}})["changed"] == 0 and saved_at(style) == at
        assert weights(style) == {"S/M": 0.25} and price() == costed
        assert {**repo.load_style(style), "weight_actuals": []} == was
        s["name"] = "TIMED CREW TWO"
        repo.save_style(s, style)                              # the editor writes its sizes anew
        assert weights(style) == {"S/M": 0.25}
        with pytest.raises(ValueError, match="No size is called"):
            time_test.save(style, {"weights": {"M": 0.25}, "panels": {"kantong": 3}})
        assert actuals(style) == ({}, {})                      # all of a request, or nothing
        assert time_test.save(style, {"weights": {"S/M": None}})["changed"] == 1 and weights(style) == {}


def recording(sid):
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        return {p: {k: float(v) for k, v in x.items()} for p, x in time_test.recording_of(cur, sid).items() if x}


@db
def test_a_time_recording_is_no_actual(style):
    """28 Dec 2026: "it's not really a time test, it's just time recording"."""
    test = {"panels": {"penel_depan": 14.2}, "operations": {"LINK": 21.46}}
    first = {"panels": {"penel_depan": 11.17}, "operations": {"LINK": 22.05, "SOSOK": 0}, "weights": {"S/M": 0.25}}
    time_test.save(style, test)
    before = repo.load_style(style)
    assert time_test.save(style, {"recording": {**first, "operations": {**first["operations"], "NEVER HEARD OF": 1}}}) == {
        "id": style, "changed": 4, "unknown": ["NEVER HEARD OF"]}
    assert recording(style) == first and repo.load_style(style) == before     # neither over the other, nor beside a target
    at = saved_at(style)
    assert time_test.save(style, {"recording": first})["changed"] == 0 and saved_at(style) == at
    assert time_test.save(style, {"operations": {"LINK": None}, "recording": {"operations": {"SOSOK": None}}})["changed"] == 2
    assert actuals(style) == ({"penel_depan": 14.2}, {}) and recording(style)["operations"] == {"LINK": 22.05}
    with pytest.raises(ValueError, match="No size is called"):
        time_test.save(style, {"recording": {"weights": {"M": 0.25}}})


@db
def test_a_locked_style_refuses(style):
    repo.set_style_lock(style, True, "test")
    for part in ({"panels": {"kantong": 3}}, {"operations": {"LINK": 1}}, {"weights": {"S/M": 0.25}},
                 {"recording": {"weights": {"S/M": 0.25}}}):
        with pytest.raises(psycopg.Error, match="is locked"):
            time_test.save(style, part)
    with pytest.raises(LookupError):
        time_test.save(-1, {})
