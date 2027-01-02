"""Installers for the Photo Station page (frontend/src/pages/PhotoStation.jsx).

The files are in a folder on the machine (DOWNLOADS_DIR in .env, mounted
read-only at settings.downloads_dir), put there by hand, under the names its
releases give them:

    Photo-Station-0.20.0-Mac.dmg
    Photo-Station-0.20.0-Windows-Setup.exe

The newest version of each is the one offered, so a new installer is copied
in and nothing is edited or restarted.

NOT FOR GUESTS. "Continue as guest" asks for no password, so anything a guest
may download is public, and these are not.

A browser saving a file sends no Authorization header, and reading 80MB into
the page first would lose the browser's own progress bar. So the page asks for
a link, and the link carries its own proof for a few minutes (auth.ticket).
"""
import re
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from .. import auth
from ..settings import settings

router = APIRouter(prefix="/api/downloads", tags=["downloads"])

PLATFORMS = {"Mac.dmg": "mac", "Windows-Setup.exe": "windows"}
NAME = re.compile(r"Photo-Station-(\d+)\.(\d+)\.(\d+)-(Mac\.dmg|Windows-Setup\.exe)")


def newest() -> dict:
    """{"mac": {...} | None, "windows": {...} | None}, the highest version of each."""
    found = {platform: None for platform in PLATFORMS.values()}
    folder = Path(settings.downloads_dir)
    if not folder.is_dir():
        return found
    best = {}
    for path in folder.iterdir():
        match = NAME.fullmatch(path.name)
        if not match or path.is_symlink() or not path.is_file():
            continue
        # As numbers: 0.9.0 is older than 0.11.0, and sorts after it as text.
        version = tuple(int(n) for n in match.groups()[:3])
        platform = PLATFORMS[match[4]]
        if platform not in best or version > best[platform]:
            best[platform] = version
            found[platform] = {"name": path.name,
                               "version": ".".join(str(n) for n in version),
                               "size": path.stat().st_size}
    return found


@router.get("/photo-station", dependencies=[Depends(auth.require_operator)])
def photo_station():
    """The newest installer for each kind of computer, or null where there is none."""
    return newest()


@router.get("/photo-station/{platform}/link", dependencies=[Depends(auth.require_operator)])
def link(platform: str):
    """An address the browser can save that installer from, good for a few minutes."""
    offered = newest().get(platform)
    if offered is None:
        raise HTTPException(404, "That installer is not here yet")
    name = offered["name"]
    return {"url": f"/api/downloads/file/{name}?ticket={quote(auth.ticket(name))}"}


@router.get("/file/{name}")
def file(name: str, ticket: str = ""):
    """The installer itself. Open to the guard in main.py; the ticket is the check."""
    if not auth.ticket_ok(name, ticket):
        raise HTTPException(403, "This download link has expired. Go back and press Download again.")
    path = Path(settings.downloads_dir) / name
    if not NAME.fullmatch(name) or path.is_symlink() or not path.is_file():
        raise HTTPException(404, "That installer is not here any more")
    return FileResponse(path, media_type="application/octet-stream", filename=name, headers={
        # Already compressed. Saying so keeps GZipMiddleware from squeezing it
        # again, which would also drop the length the progress bar needs.
        "Content-Encoding": "identity",
        "Cache-Control": "private, no-store",
    })
