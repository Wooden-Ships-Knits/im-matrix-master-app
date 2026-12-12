"""Accounts: who exists, and whether a password is theirs.

Passwords are never stored and never compared as text. What is kept is a
PBKDF2-HMAC-SHA256 digest over 200,000 rounds with 16 random bytes of salt per
user, written as

    pbkdf2_sha256$<rounds>$<salt b64>$<hash b64>

The rounds live in the string, so raising the cost later does not strand the
rows already written — `verify` reads whatever each row was made with.

Nothing here decides what a role may do. That is auth.py, which has the one
copy of those rules.
"""
import hashlib
import hmac
import os
from base64 import b64decode, b64encode

from psycopg.rows import dict_row

from .db import pool, transaction

ROUNDS = 200_000
ALGO = "pbkdf2_sha256"

# Four jobs, and the account that is all of them (12 Dec 2026). The order
# is the order they are listed to a person, which is also most-trusted
# last — see auth.py for what each may do.
ROLES = ("guest", "operator", "editor", "checker", "superadmin")


def hash_password(password: str, *, rounds: int = ROUNDS) -> str:
    """A storable digest of a password. A fresh salt every call."""
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, rounds)
    return (f"{ALGO}${rounds}${b64encode(salt).decode()}"
            f"${b64encode(digest).decode()}")


def verify(password: str, stored: str) -> bool:
    """Whether `password` is the one `stored` was made from.

    compare_digest rather than ==, so a wrong password takes the same time
    however much of it was right. A row written by some other scheme, or
    truncated, is a no rather than an exception: a broken row must not be a
    way in, and it must not be a 500 either.
    """
    try:
        algo, rounds, salt, digest = stored.split("$")
        if algo != ALGO:
            return False
        want = b64decode(digest)
        got = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), b64decode(salt), int(rounds))
    except Exception:
        return False
    return hmac.compare_digest(got, want)


def find(username: str) -> dict | None:
    """An active account by name, or None. Names are matched lower-cased."""
    name = (username or "").strip().lower()
    if not name:
        return None
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "SELECT username, password_hash, role FROM users"
                " WHERE username = %s AND active", (name,))
            return cur.fetchone()


def upsert(username: str, password: str, role: str) -> None:
    """Create the account or set its password and role. Used by the seeder."""
    name = (username or "").strip().lower()
    if not name:
        raise ValueError("A user needs a name")
    if role not in ROLES:
        raise ValueError(f"{role!r} is not a role — expected one of "
                         + ", ".join(ROLES))
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO users (username, password_hash, role)"
                " VALUES (%s, %s, %s)"
                " ON CONFLICT (username) DO UPDATE"
                " SET password_hash = EXCLUDED.password_hash,"
                "     role = EXCLUDED.role, active = true",
                (name, hash_password(password), role))


# The shortest password the app will take. A floor, not a policy: the
# accounts this was built for are shorter than any real rule would allow and
# they are the ones the team already knows, so the floor is where
# scripts/seed_users.py put it. Raise both together.
MIN_PASSWORD = 6


def set_password(username: str, password: str) -> bool:
    """Set an existing account's password. False if there is no account.

    The role is not touched: this is somebody changing their own password,
    not an administrator changing what they may do. Inactive accounts are
    left alone — an account that has been turned off is not one somebody
    should be able to type their way back into.
    """
    name = (username or "").strip().lower()
    if not name:
        return False
    if len(password or "") < MIN_PASSWORD:
        raise ValueError(f"Use at least {MIN_PASSWORD} characters")
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET password_hash = %s"
                " WHERE username = %s AND active",
                (hash_password(password), name))
            return cur.rowcount == 1


def listing() -> list[dict]:
    """Every account and its role. Never the hash."""
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT username, role, active FROM users"
                        " ORDER BY username")
            return [dict(r) for r in cur.fetchall()]
