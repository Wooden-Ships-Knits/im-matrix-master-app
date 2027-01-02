"""The Shoot Matrix: how each colour is to be photographed.

2 Jan 2027: "let's bring back shoot matrix". The circles, letters, stars and
notes the workbook draws on a picture, kept on the colour the picture is of
(repo.shoot_plan): {"kind", "models", "marks", "note"}, {} while nothing is
planned.

Revision ID: 0074_shoot_plan
Revises: 0073_other_tags
Create Date: 2027-01-02
"""
from alembic import op

revision = "0074_shoot_plan"
down_revision = "0073_other_tags"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE style_colorways ADD COLUMN shoot jsonb NOT NULL DEFAULT '{}'::jsonb")


def downgrade() -> None:
    op.execute("ALTER TABLE style_colorways DROP COLUMN shoot")
