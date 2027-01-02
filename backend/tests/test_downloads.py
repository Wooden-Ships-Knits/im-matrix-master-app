"""The Photo Station installers: which is offered, to whom, and for how long."""
import pytest
from fastapi.testclient import TestClient

from app import auth
from app.main import app
from app.settings import settings

READ_TOKEN = "blast-planner:s3cret"
BASE = "/api/downloads/photo-station"


@pytest.fixture
def folder(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "downloads_dir", str(tmp_path))
    monkeypatch.setattr(settings, "read_tokens", READ_TOKEN)
    return tmp_path


@pytest.fixture
def client(folder):
    return TestClient(app)


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def operator():
    return bearer(auth.issue(auth.OPERATOR)["token"])


def test_the_newest_of_each_by_number_not_by_text(client, folder, operator):
    for name in ("Photo-Station-0.9.0-Mac.dmg", "Photo-Station-0.11.0-Mac.dmg",
                 "Photo-Station-0.10.0-Windows-Setup.exe", "Photo-Station-0.12.0-Windows.zip",
                 "notes.txt"):
        (folder / name).write_bytes(b"12345")
    assert client.get(BASE, headers=operator).json() == {
        "mac": {"name": "Photo-Station-0.11.0-Mac.dmg", "version": "0.11.0", "size": 5},
        "windows": {"name": "Photo-Station-0.10.0-Windows-Setup.exe", "version": "0.10.0", "size": 5}}


def test_an_empty_or_absent_folder_offers_nothing(client, folder, operator, monkeypatch):
    nothing = {"mac": None, "windows": None}
    assert client.get(BASE, headers=operator).json() == nothing
    assert client.get(f"{BASE}/mac/link", headers=operator).status_code == 404
    assert client.get(f"{BASE}/linux/link", headers=operator).status_code == 404
    monkeypatch.setattr(settings, "downloads_dir", str(folder / "gone"))
    assert client.get(BASE, headers=operator).json() == nothing


def test_the_link_saves_the_file_whole_and_uncompressed(client, folder, operator):
    body = b"photo station " * 5000
    (folder / "Photo-Station-0.11.0-Mac.dmg").write_bytes(body)
    url = client.get(f"{BASE}/mac/link", headers=operator).json()["url"]
    r = client.get(url, headers={"Accept-Encoding": "gzip"})   # no Authorization
    assert r.status_code == 200 and r.content == body
    assert r.headers["content-length"] == str(len(body))
    assert r.headers["content-disposition"] == 'attachment; filename="Photo-Station-0.11.0-Mac.dmg"'


@pytest.mark.parametrize("path", [BASE, f"{BASE}/mac/link"])
def test_only_an_operator_may_ask(client, folder, path):
    (folder / "Photo-Station-0.11.0-Mac.dmg").write_bytes(b"x")
    assert client.get(path).status_code == 401
    assert client.get(path, headers=bearer(auth.issue(auth.GUEST)["token"])).status_code == 403
    assert client.get(path, headers=bearer(READ_TOKEN)).status_code == 401


def test_a_ticket_is_for_one_file_and_a_few_minutes(client, folder, monkeypatch):
    mac, windows = "Photo-Station-0.11.0-Mac.dmg", "Photo-Station-0.11.0-Windows-Setup.exe"
    for name in (mac, windows):
        (folder / name).write_bytes(b"x")
    get = lambda name, ticket: client.get(f"/api/downloads/file/{name}", params={"ticket": ticket}).status_code  # noqa: E731
    good = auth.ticket(mac)
    assert get(mac, good) == 200
    assert get(windows, good) == 403
    for bad in ("", "x", "9999999999.abc", ".", good + "0", "é.é"):
        assert get(mac, bad) == 403, bad
    now = auth.time.time()
    monkeypatch.setattr(auth.time, "time", lambda: now + auth.TICKET_SECONDS + 5)
    assert get(mac, good) == 403


def test_a_ticket_does_not_reach_other_files_or_sign_anyone_in(client, folder):
    (folder / "secret.txt").write_bytes(b"x")
    assert client.get("/api/downloads/file/secret.txt",
                      params={"ticket": auth.ticket("secret.txt")}).status_code == 404
    assert client.get("/api/meta", headers=bearer(auth.ticket("secret.txt"))).status_code == 401
