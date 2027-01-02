"""Connecting a computer's Photo Station (frontend/src/pages/PhotoStationConnect.jsx).

Photo Station needs a key from its own server. Instead of a key sent by email
and pasted, the app opens that page here, somebody signed in says yes, and:

    POST /api/computers/connect   the yes: a ticket, good for a few minutes
    POST /api/computers/check     Photo Station's server, asking who said yes

The page sends the browser back to the app on the same computer, with the
ticket. The app hands it to its server with its verifier, and the server asks
here. PDM never sees a key, and keeps nothing.

The ticket is no use by itself. It is signed over the challenge, a SHA-256
whose verifier never left the computer that asked (PKCE, RFC 7636).

FOR EVERY ACCOUNT, NOT FOR GUESTS: a connected computer can change files in
the company's Dropbox, and a guest has given no name and no password. Nor for
the shared app password, which has no name on it either; and while that one
is still the example in .env.example, nobody connects anything.
"""
import hashlib
import hmac
import json
import re
import secrets
from base64 import urlsafe_b64decode, urlsafe_b64encode

from fastapi import APIRouter, Body, Depends, HTTPException

from .. import auth, users
from ..settings import settings

router = APIRouter(prefix="/api/computers", tags=["computers"])

CHALLENGE = re.compile(r"[A-Za-z0-9_-]{43}")   # a SHA-256, in URL-safe base64
LONGEST_NAME = 100
REFUSED = "That ticket is not good any more"


def _b64(raw: bytes) -> str:
    return urlsafe_b64encode(raw).rstrip(b"=").decode()


@router.post("/connect")
def connect(payload: dict = Body(...), who: dict = Depends(auth.require_writer)):
    """Yes, connect this computer: the ticket its Photo Station is waiting for."""
    challenge = payload.get("challenge")
    computer = payload.get("computer")
    if not (isinstance(challenge, str) and CHALLENGE.fullmatch(challenge)
            and isinstance(computer, str) and 0 < len(computer.strip()) <= LONGEST_NAME):
        raise HTTPException(400, "Open this page from Photo Station: press Connect there.")
    if settings.app_password_is_the_example:
        raise HTTPException(503, "Connecting is off until this site has its own APP_PASSWORD.")
    # What the computer gets outlasts this session, so the account is looked
    # at now and not as it was at sign-in: one turned off, or made a guest,
    # since then connects nothing.
    account = users.find(who["username"])
    if account is None or account["role"] not in auth.WRITERS:
        raise HTTPException(403, "This account cannot connect a computer. Sign in with your own.")
    said = json.dumps({"challenge": challenge, "computer": computer.strip(),
                       "person": who["username"], "nonce": secrets.token_urlsafe(8)})
    return {"ticket": auth.sealed("connect", _b64(said.encode()))}


@router.post("/check")
def check(payload: dict = Body(...)):
    """Whose ticket this is. Open to the guard in main.py; the ticket and its verifier are the check."""
    ticket, verifier = payload.get("ticket"), payload.get("verifier")
    if not (isinstance(ticket, str) and isinstance(verifier, str)):
        raise HTTPException(403, REFUSED)
    sealed = auth.unsealed("connect", ticket)
    if sealed is None:
        raise HTTPException(403, REFUSED)
    said = json.loads(urlsafe_b64decode(sealed + "=" * (-len(sealed) % 4)))
    challenge = _b64(hashlib.sha256(verifier.encode("utf-8", "replace")).digest())
    if not hmac.compare_digest(challenge, said["challenge"]):
        raise HTTPException(403, REFUSED)
    return {"computer": said["computer"], "person": said["person"]}
