"""A fifth kind of account: superadmin, which may do what all the others may.

Asked for on 12 Dec 2026: "let's add a new role. super admin that has access
to all. so it's like the role before we apply to this role thing."

Before migration 0049 one shared password did everything. 0049 split that
into three jobs — the operator's panel, the editor's sections, the checker's
confirming — and since then no single account can carry a style from a new
card to a confirmed figure. This one can. What it may do is decided in
app/auth.py, where it is simply a member of every list; nothing here knows
that.

All this migration does is let the table hold the word. `users_role_known`
(0049) lists the roles a row may have, and a role the app will sign into a
token but the CHECK refuses is an account that can never be written.

No account is made here. Like every other, a superadmin is created with
`backend/scripts/seed_users.py`, so no password is in the repository.

Revision ID: 0052_superadmin
Revises: 0051_operation_actuals
Create Date: 2026-12-12
"""
from alembic import op

revision = "0052_superadmin"
down_revision = "0051_operation_actuals"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE users DROP CONSTRAINT users_role_known")
    op.execute("""
        ALTER TABLE users ADD CONSTRAINT users_role_known
            CHECK (role IN ('operator', 'editor', 'checker', 'guest',
                            'superadmin'))""")


def downgrade() -> None:
    # The old CHECK cannot go back on while a superadmin row exists. Those
    # accounts are turned OFF rather than given another role: any of the
    # three would be a guess at what the person is for, and a guess that
    # leaves them able to write. An account that is off keeps its name —
    # field_marks.confirmed_by still points at it — and is switched back on
    # by seeding it again with the role it should have.
    op.execute("""
        UPDATE users SET role = 'guest', active = false
         WHERE role = 'superadmin'""")
    op.execute("ALTER TABLE users DROP CONSTRAINT users_role_known")
    op.execute("""
        ALTER TABLE users ADD CONSTRAINT users_role_known
            CHECK (role IN ('operator', 'editor', 'checker', 'guest'))""")
