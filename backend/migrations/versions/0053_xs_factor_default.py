"""A new style grades X/S at 0.92 of S/M, not 0.90.

Asked for on 16 Dec 2026: "let's make 0.92x as default for x/s size".

Only the column default changes. Every style already stored keeps the factor
it has: 0005 matched each one to its own weights, and a style at 0.90 is
there because its IM row grades that way.

Revision ID: 0053_xs_factor_default
Revises: 0052_superadmin
Create Date: 2026-12-16
"""
from alembic import op

revision = "0053_xs_factor_default"
down_revision = "0052_superadmin"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE styles ALTER COLUMN xs_weight_factor SET DEFAULT 0.92")


def downgrade() -> None:
    op.execute("ALTER TABLE styles ALTER COLUMN xs_weight_factor SET DEFAULT 0.9")
