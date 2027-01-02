"""Connecting a computer's Photo Station: who may say yes, and what their yes is good for."""
import hashlib
from base64 import urlsafe_b64encode

import pytest
from fastapi.testclient import TestClient

from app import auth, users
from app.main import app
from app.settings import settings

READ_TOKEN = "blast-planner:s3cret"
VERIFIER = "v" * 43
CHALLENGE = urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()
ASK = {"challenge": CHALLENGE, "computer": "STUDIO-PC"}


@pytest.fixture
def accounts(monkeypatch):
    """The accounts there are now, in place of the database."""
    found = {f"some-{role}": role for role in auth.ROLES}
    monkeypatch.setattr(settings, "read_tokens", READ_TOKEN)
    monkeypatch.setattr(settings, "app_password", "a password of this site's own")
    monkeypatch.setattr(users, "find", lambda name: {"username": name, "role": found[name]} if name in found else None)
    return found


@pytest.fixture
def client(accounts):
    return TestClient(app)


def signed_in(role, name=None):
    return {"Authorization": f"Bearer {auth.issue(role, name or f'some-{role}')['token']}"}


def connect(client, headers, **ask):
    return client.post("/api/computers/connect", headers=headers, json={**ASK, **ask})


def check(client, ticket, verifier=VERIFIER):
    return client.post("/api/computers/check", json={"ticket": ticket, "verifier": verifier})   # no Authorization


@pytest.mark.parametrize("role", [auth.OPERATOR, auth.EDITOR, auth.CHECKER, auth.SUPERADMIN])
def test_every_account_can_connect_a_computer(client, role):
    answer = connect(client, signed_in(role))
    assert answer.status_code == 200
    who = check(client, answer.json()["ticket"])
    assert who.status_code == 200 and who.json() == {"computer": "STUDIO-PC", "person": f"some-{role}"}


def test_a_guest_cannot_nor_anyone_not_signed_in(client):
    guest = {"Authorization": f"Bearer {auth.issue(auth.GUEST)['token']}"}
    assert connect(client, guest).status_code == 403
    assert connect(client, signed_in(auth.GUEST)).status_code == 403   # an account made with the guest role
    assert connect(client, {}).status_code == 401
    assert connect(client, {"Authorization": f"Bearer {READ_TOKEN}"}).status_code == 403


def test_an_account_closed_since_it_signed_in_cannot(client, accounts):
    dani = signed_in(auth.EDITOR, "dani")
    assert connect(client, dani).status_code == 403   # no such account any more
    accounts["dani"] = auth.GUEST
    assert connect(client, dani).status_code == 403   # a guest's now
    accounts["dani"] = auth.CHECKER
    assert connect(client, dani).status_code == 200


def test_the_shared_password_is_nobodys_account(client):
    """routers/auth.py signs it in as "operator", with no row in users."""
    assert connect(client, signed_in(auth.OPERATOR, auth.OPERATOR)).status_code == 403


@pytest.mark.parametrize("password", ["operator123", ""])
def test_nothing_is_connected_while_the_password_is_the_example(client, monkeypatch, password):
    monkeypatch.setattr(settings, "app_password", password)
    assert connect(client, signed_in(auth.SUPERADMIN)).status_code == 503


def test_knowing_the_app_password_is_not_enough_to_sign(client, monkeypatch):
    """Anybody can have a guest's token, and try passwords against its signature."""
    monkeypatch.setattr(settings, "postgres_password", "the-database's")
    real = auth.issue(auth.GUEST)["token"]
    assert auth.read(real) == auth.GUEST
    monkeypatch.setattr(settings, "postgres_password", "a guess")
    forged = auth.issue(auth.SUPERADMIN, "sri")["token"]
    ticket = connect(client, signed_in(auth.EDITOR)).json()["ticket"]
    monkeypatch.setattr(settings, "postgres_password", "the-database's")
    assert auth.read(forged) is None and check(client, ticket).status_code == 403


@pytest.mark.parametrize("ask", [{"challenge": ""}, {"challenge": CHALLENGE + "x"}, {"challenge": None},
                                 {"computer": ""}, {"computer": "  "}, {"computer": 5}, {"computer": "x" * 101}])
def test_a_page_not_opened_by_photo_station_gives_nothing(client, ask):
    assert connect(client, signed_in(auth.OPERATOR), **ask).status_code == 400


def test_a_ticket_needs_its_verifier_and_a_few_minutes(client, monkeypatch):
    ticket = connect(client, signed_in(auth.EDITOR)).json()["ticket"]
    text, expires, signature = ticket.split(".")
    other = connect(client, signed_in(auth.EDITOR), computer="ANOTHER").json()["ticket"].split(".")[0]
    for bad in ("", "x", "..", f"{text}.{expires}", f"{text}.9999999999.{signature}", f"{other}.{expires}.{signature}",
                ticket + "0", "é.1.é", None, 5):
        assert check(client, bad).status_code == 403, bad
    for wrong in ("", "w" * 43, CHALLENGE, None, 5):
        assert check(client, ticket, wrong).status_code == 403, wrong
    assert client.post("/api/computers/check", json={}).status_code == 403
    assert check(client, ticket).status_code == 200
    now = auth.time.time()
    monkeypatch.setattr(auth.time, "time", lambda: now + auth.TICKET_SECONDS + 5)
    assert check(client, ticket).status_code == 403


def test_a_ticket_is_for_this_and_nothing_else(client):
    ticket = connect(client, signed_in(auth.OPERATOR)).json()["ticket"]
    assert client.get("/api/meta", headers={"Authorization": f"Bearer {ticket}"}).status_code == 401
    assert auth.unsealed("another-use", ticket) is None
    session = auth.issue(auth.OPERATOR, "connect")
    signature = auth.urlsafe_b64decode(session["token"]).decode().rsplit(":", 1)[1]
    assert check(client, f"operator.{session['expires']}.{signature}").status_code == 403
