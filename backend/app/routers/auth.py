"""Signing in.

A username and a password, matched against `users`. Guests ask for neither.
See app/auth.py for what each role may then do.

The shared app password still works, as the operator account, so a browser
somebody had open before the accounts arrived is not locked out mid-season
and the deploy does not have to be timed. It is a way in with no name on it,
which is the thing the accounts exist to end — take it out once everybody has
signed in with their own.
"""
import hmac

from fastapi import APIRouter, Body, Header, HTTPException

from .. import auth, users
from ..settings import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(payload: dict = Body(...)):
    """Exchange a username and password for a session.

    One message for every failure. "No such user" and "wrong password" are
    two different sentences that together tell somebody which half to keep
    working on.

    The password is checked even when the account does not exist, against a
    hash of nothing, so a name that exists and a name that does not take the
    same time to turn away.
    """
    given_name = str(payload.get("username") or "").strip()
    given_pass = str(payload.get("password") or "")

    account = users.find(given_name)
    if account is not None:
        if users.verify(given_pass, account["password_hash"]):
            return auth.issue(account["role"], account["username"])
        raise HTTPException(401, "That username and password do not match")

    # No account of that name. Before the accounts existed there was one
    # shared password and no username at all, so a password alone — or that
    # password under the name "operator" — is still taken as the operator.
    if hmac.compare_digest(given_pass, settings.app_password) \
            and given_name in ("", auth.OPERATOR):
        return auth.issue(auth.OPERATOR, auth.OPERATOR)

    # Spend the same work on a name that does not exist as on one that does,
    # so the reply does not time out the difference.
    users.verify(given_pass, "pbkdf2_sha256$200000$" + "A" * 24 + "$" + "A" * 44)
    raise HTTPException(401, "That username and password do not match")


@router.post("/guest")
def guest():
    """A session that can read and nothing else."""
    return auth.issue(auth.GUEST)


@router.get("/me")
def me(authorization: str | None = Header(default=None)):
    """Who the caller's token says it is, for the page to check on load."""
    who = auth.whoami(
        (authorization or "").removeprefix("Bearer ").strip() or None)
    if who is None:
        return {"role": None, "username": None}
    return {"role": who["role"], "username": who["username"]}
