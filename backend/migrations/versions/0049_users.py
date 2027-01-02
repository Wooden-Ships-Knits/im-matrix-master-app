"""Named accounts, so the app can tell people apart.

Until now there was ONE password and two roles: whoever typed it was
"operator", whoever did not was "guest". That keeps people out; it cannot say
who did anything. `done_by` on the checklist is typed in by hand for exactly
that reason.

Four jobs now, and they are different jobs:

    operator  reads everything, fills in the style panel, and may NOT touch
              the data inside the editor's sections
    editor    the same, plus the sections: this is the person entering
    checker   the same as editor, plus confirming what the editor entered
    guest     reads, and nothing else

No password goes in this file, and none goes in the repository. The table is
created empty and `backend/scripts/seed_users.py` writes the rows, taking each
password from the environment or a prompt. A hash of "dani123" committed here
would be worth no more than the word itself — the passwords are short and
guessable, so the hash would fall to a wordlist in seconds.

Hashes are PBKDF2-HMAC-SHA256, 200,000 rounds, with 16 random bytes of salt
per user, stored as

    pbkdf2_sha256$<rounds>$<salt b64>$<hash b64>

which is the stdlib and no new dependency. The rounds are in the string so a
stored hash can be read back after the cost is raised.

Revision ID: 0049_users
Revises: 0048_colorway_links
Create Date: 2026-12-08
"""
from alembic import op

revision = "0049_users"
down_revision = "0048_colorway_links"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE users (
            username      text PRIMARY KEY,
            password_hash text NOT NULL,
            role          text NOT NULL,
            active        boolean NOT NULL DEFAULT true,
            created_at    timestamptz NOT NULL DEFAULT now(),
            CONSTRAINT users_role_known
                CHECK (role IN ('operator', 'editor', 'checker', 'guest')),
            -- Lower case, no spaces: the name is typed at a sign-in box, and
            -- "Dani " and "dani" being two accounts is a support call.
            CONSTRAINT users_name_plain
                CHECK (username = lower(btrim(username)) AND username <> '')
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE users")
