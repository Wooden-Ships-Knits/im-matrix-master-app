"""Reading a release-plan spreadsheet from Google Sheets.

Two requests: the tab list, and INDEX. Nothing below row 4 of a release tab
is data — it is pictures over the grid — and row 4's year is stale
(build.py), so nothing else is read.

Signed in as a service account: RELEASE_PLAN_CREDENTIALS, or the photos'
GCS_CREDENTIALS when that is empty, which is the pdm-photos account. The sheet
has to be shared with it and the Sheets API enabled in its project; when
either is missing, the message says exactly which.

google-auth is imported inside the functions, as photos.py does with the
storage client: it comes with google-cloud-storage, but a module that needs
it only for a sync should not stop the app starting without it.
"""
import json
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote

from ..settings import settings

SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly"
API = "https://sheets.googleapis.com/v4/spreadsheets"
TIMEOUT = 20


class SheetError(Exception):
    """A read that failed, with the HTTP status the sync answers with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def key_path() -> str:
    return settings.release_plan_credentials or settings.gcs_credentials


def _account():
    """(session, client_email, project_id) for the service account."""
    path = key_path()
    if not path or not Path(path).is_file():
        raise SheetError(503, "Release plan credentials are not set up")
    return _signed_in(path, Path(path).stat().st_mtime)


@lru_cache(maxsize=4)
def _signed_in(path, _mtime):
    """One session per key, kept: its access token lasts an hour and renews
    itself, so a sync every few minutes does not sign in every time (that was
    a second of every sync). A replaced key file has a new mtime, and so a
    new session."""
    info = json.loads(Path(path).read_text())
    from google.auth.transport.requests import AuthorizedSession  # noqa: PLC0415
    from google.oauth2 import service_account  # noqa: PLC0415

    creds = service_account.Credentials.from_service_account_info(info, scopes=[SCOPE])
    return (AuthorizedSession(creds), info.get("client_email", "the service account"),
            info.get("project_id", "?"))


def explain(status, body, email, project) -> str:
    """Google's refusal, as what somebody has to do about it."""
    err = (body or {}).get("error") or {}
    message = err.get("message") or ""
    reasons = {d.get("reason") for d in err.get("details") or [] if isinstance(d, dict)}
    if status == 403 and ("SERVICE_DISABLED" in reasons
                          or "has not been used in project" in message):
        return f"Enable the Google Sheets API in project {project}"
    if status in (403, 404):
        return f"The sheet is not shared with {email}"
    return f"Google Sheets answered {status}: {message or 'no message'}"


def _get(session, url, params, email, project) -> dict:
    import requests  # noqa: PLC0415
    from google.auth.exceptions import GoogleAuthError  # noqa: PLC0415

    try:
        r = session.get(url, params=params, timeout=TIMEOUT)
    except GoogleAuthError as exc:
        raise SheetError(502, f"The service account key was refused: {exc}") from exc
    except requests.RequestException as exc:
        raise SheetError(502, f"Google Sheets did not answer: {exc}") from exc
    try:
        body = r.json()
    except ValueError:
        body = {}
    if r.status_code != 200:
        raise SheetError(502, explain(r.status_code, body, email, project))
    return body


def read(spreadsheet_id) -> dict:
    """{title, tabs: [{gid, title}], index: [[cell, …], …]}"""
    session, email, project = _account()
    # The two requests do not depend on each other, so they go together.
    with ThreadPoolExecutor(2) as both:
        meta = both.submit(_get, session, f"{API}/{spreadsheet_id}",
                           {"fields": "properties.title,sheets.properties(sheetId,title)"},
                           email, project)
        index = both.submit(_get, session,
                            f"{API}/{spreadsheet_id}/values/{quote('INDEX!A1:E', safe='')}",
                            {}, email, project)
        meta, index = meta.result(), index.result()
    return {"title": (meta.get("properties") or {}).get("title", ""),
            "tabs": [{"gid": s["properties"]["sheetId"], "title": s["properties"]["title"]}
                     for s in meta.get("sheets") or []],
            "index": index.get("values") or []}


DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly"


def export_xlsx(spreadsheet_id) -> bytes:
    """The whole spreadsheet as Excel exports it — the only way to read the
    boxes over a release tab's grid (legend.read_labels). Over a hundred MB
    for S27, with its pictures: a minute or so, read now and then, never on
    the timer. Needs read access to the file through Drive, which sharing the
    sheet with the account already gives."""
    import requests  # noqa: PLC0415
    from google.auth.transport.requests import AuthorizedSession  # noqa: PLC0415
    from google.oauth2 import service_account  # noqa: PLC0415

    path = key_path()
    if not path or not Path(path).is_file():
        raise SheetError(503, "Release plan credentials are not set up")
    info = json.loads(Path(path).read_text())
    session = AuthorizedSession(service_account.Credentials.from_service_account_info(
        info, scopes=[DRIVE_SCOPE]))
    try:
        r = session.get(f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}/export",
                        params={"format": "xlsx"}, timeout=600)
    except requests.RequestException as exc:
        raise SheetError(502, f"Google did not answer: {exc}") from exc
    if r.status_code != 200 or not r.content.startswith(b"PK"):
        raise SheetError(502, f"Google answered {r.status_code} to the export of the sheet")
    return r.content
