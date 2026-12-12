"""Create an account, or set its password.

No password is in this repository, and none should be. Run it inside the
backend container, where the database is reachable:

    docker compose exec backend python -m scripts.seed_users --list
    docker compose exec backend python -m scripts.seed_users dani editor
    docker compose exec -e PW=... backend \\
        python -m scripts.seed_users dani editor --password-env PW

With no --password-env it asks, and what is typed is not echoed and does not
reach the shell's history. --password-env reads the value from a variable
instead, for setting several accounts in a row from a script; the variable is
cleared as soon as it is read, so nothing further in the process can see it.

The password itself is never printed, never logged and never stored — what
goes in the table is a PBKDF2 digest (app/users.py).

Roles, and what they may do, are in app/auth.py:

    operator  everything but the editor's sections
    editor    that, and the sections
    checker   that, and confirming what the editor entered
    guest     reading only — an account is not needed for it
    superadmin  all of it: the panel, the sections, confirming, the Matrix
              and the release plan. Give it to as few people as will do.
"""
import argparse
import getpass
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import users  # noqa: E402  (after the path is set)
from app.db import pool  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("username", nargs="?", help="lower case, no spaces")
    ap.add_argument("role", nargs="?", choices=users.ROLES)
    ap.add_argument("--password-env", metavar="VAR",
                    help="read the password from this environment variable"
                         " instead of asking")
    ap.add_argument("--list", action="store_true",
                    help="show the accounts and their roles, then stop")
    args = ap.parse_args()

    pool.open()

    if args.list:
        rows = users.listing()
        if not rows:
            print("No accounts yet.")
        for r in rows:
            print(f"{r['username']:<12} {r['role']:<9}"
                  f"{'' if r['active'] else '  (inactive)'}")
        return 0

    if not args.username or not args.role:
        ap.error("a username and a role are needed (or --list)")

    if args.password_env:
        password = os.environ.pop(args.password_env, "")
        if not password:
            print(f"{args.password_env} is empty or unset.", file=sys.stderr)
            return 1
    else:
        password = getpass.getpass(f"Password for {args.username}: ")
        if password != getpass.getpass("Again: "):
            print("Those did not match.", file=sys.stderr)
            return 1

    # A floor, not a policy. Six because the accounts this was first run for
    # are shorter than that would usually allow and they are the ones the
    # team already knows; raise it when the passwords are changed. The
    # number lives in app/users.py, so the seeder and the change-password
    # screen cannot drift into two different floors.
    if len(password) < users.MIN_PASSWORD:
        print(f"Use at least {users.MIN_PASSWORD} characters.", file=sys.stderr)
        return 1

    users.upsert(args.username, password, args.role)
    print(f"{args.username} is set, as {args.role}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
