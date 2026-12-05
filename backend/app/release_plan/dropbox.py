"""Reading the shoot's photos from Dropbox.

Read only: list a folder (recursively, every page), ask what changed in it
since the last listing, and fetch a photo.
Signed in with the app's refresh token — an access token lasts four hours
and is fetched again when it runs out, so the app never holds a token that
can expire under it.

The Photos folder is a shared folder in the team space; it is addressed by
its namespace id (settings.dropbox_photos_root, "ns:<id>"), which Dropbox
accepts anywhere a path goes, so it reads the same whoever's account the
token is.
"""
import json
import threading
import time

from ..settings import settings

TOKEN_URL = "https://api.dropboxapi.com/oauth2/token"
API = "https://api.dropboxapi.com/2"
CONTENT = "https://content.dropboxapi.com/2"
TIMEOUT = 30

_lock = threading.Lock()
_token = {"value": None, "until": 0.0}


class DropboxError(Exception):
    """Dropbox could not be read. `summary` is Dropbox's own error_summary
    ("path/not_found/..", "reset/.."), when it gave one."""

    def __init__(self, message, summary=""):
        super().__init__(message)
        self.summary = summary


def configured() -> bool:
    return bool(settings.dropbox_app_key and settings.dropbox_app_secret
                and settings.dropbox_refresh_token)


def season_folder(season: str) -> str:
    """S27 -> "ns:<id>/27SPRING", F27 -> "ns:<id>/27FALL": the shoot's layout."""
    code = str(season).strip().upper()
    return f"{settings.dropbox_photos_root.rstrip('/')}/{code[1:]}{'SPRING' if code[0] == 'S' else 'FALL'}"


def _access_token() -> str:
    import requests  # noqa: PLC0415

    with _lock:
        if _token["value"] and time.time() < _token["until"]:
            return _token["value"]
        try:
            r = requests.post(TOKEN_URL, timeout=TIMEOUT, data={
                "grant_type": "refresh_token", "refresh_token": settings.dropbox_refresh_token,
                "client_id": settings.dropbox_app_key, "client_secret": settings.dropbox_app_secret})
        except requests.RequestException as exc:
            raise DropboxError(f"Dropbox did not answer: {exc}") from exc
        if r.status_code != 200:
            raise DropboxError(f"Dropbox refused the app's sign-in ({r.status_code}): "
                               f"{r.text[:200]}")
        body = r.json()
        _token["value"] = body["access_token"]
        # A minute early, so a call never starts with a token about to die.
        _token["until"] = time.time() + int(body.get("expires_in", 14400)) - 60
        return _token["value"]


def _call(endpoint, payload) -> dict:
    import requests  # noqa: PLC0415

    try:
        r = requests.post(f"{API}/{endpoint}", json=payload, timeout=TIMEOUT,
                          headers={"Authorization": f"Bearer {_access_token()}"})
    except requests.RequestException as exc:
        raise DropboxError(f"Dropbox did not answer: {exc}") from exc
    if r.status_code != 200:
        try:
            summary = r.json().get("error_summary", "") if r.status_code == 409 else ""
        except ValueError:
            summary = ""
        raise DropboxError(f"Dropbox answered {r.status_code} to {endpoint}: {r.text[:200]}",
                           summary)
    return r.json()


class CursorReset(DropboxError):
    """The saved cursor is no good any more: list the folder again."""


FIELDS = ("name", "path_display", "path_lower", "content_hash", "size")


def _entries(page) -> list[dict]:
    """A page's files and deletions, as {tag, name, path_display, path_lower,
    content_hash, size}. Folders themselves are left out; a deleted folder
    is not (it takes its files with it)."""
    return [{"tag": e[".tag"], **{k: e.get(k) for k in FIELDS}}
            for e in page["entries"] if e.get(".tag") in ("file", "deleted")]


def list_folder(path) -> tuple[list[dict], str | None]:
    """Every file under `path`, recursively, and the cursor that later asks
    for what changed since. A folder that is not there: nothing, no cursor."""
    try:
        page = _call("files/list_folder", {"path": path, "recursive": True, "limit": 2000})
    except DropboxError as exc:
        if exc.summary.startswith("path/not_found"):
            return [], None
        raise
    entries = _entries(page)
    while page.get("has_more"):
        page = _call("files/list_folder/continue", {"cursor": page["cursor"]})
        entries += _entries(page)
    return [e for e in entries if e["tag"] == "file"], page["cursor"]


def changes(cursor) -> tuple[list[dict], str]:
    """What was added, changed or deleted since the cursor, and the next
    cursor. Raises CursorReset when Dropbox wants the folder listed again."""
    entries = []
    while True:
        try:
            page = _call("files/list_folder/continue", {"cursor": cursor})
        except DropboxError as exc:
            if exc.summary.startswith("reset"):
                raise CursorReset(str(exc), exc.summary) from exc
            raise
        entries += _entries(page)
        cursor = page["cursor"]
        if not page.get("has_more"):
            return entries, cursor


# Dropbox makes a thumbnail of a photo up to 20 MB; bigger ones are fetched
# whole. The largest size there is, which is still more than the app keeps.
THUMB_LIMIT = 20 * 1024 * 1024


def photo(path, size=None) -> bytes:
    """A photo to keep a copy of: Dropbox's own large thumbnail of it (a few
    hundred KB, where the shoot's JPEGs are 8 MB and up), or the file itself
    when Dropbox will not make one."""
    import requests  # noqa: PLC0415

    if size is None or size <= THUMB_LIMIT:
        try:
            r = requests.post(f"{CONTENT}/files/get_thumbnail_v2", timeout=120, headers={
                "Authorization": f"Bearer {_access_token()}",
                "Dropbox-API-Arg": json.dumps({
                    "resource": {".tag": "path", "path": path}, "format": "jpeg",
                    "size": "w2048h1536", "mode": "fitone_bestfit"})})
        except requests.RequestException as exc:
            raise DropboxError(f"Dropbox did not answer: {exc}") from exc
        if r.status_code == 200:
            return r.content
    return download(path)


def download(path) -> bytes:
    import requests  # noqa: PLC0415

    try:
        r = requests.post(f"{CONTENT}/files/download", timeout=120, headers={
            "Authorization": f"Bearer {_access_token()}",
            "Dropbox-API-Arg": json.dumps({"path": path})})
    except requests.RequestException as exc:
        raise DropboxError(f"Dropbox did not answer: {exc}") from exc
    if r.status_code != 200:
        raise DropboxError(f"Dropbox answered {r.status_code} to a download: {r.text[:200]}")
    return r.content
