"""Other: words a style is looked up by that its name does not say.

31 Dec 2026: "not all of our sweaters that have a theme say the name in the
name of the theme ... I think we might want an other attribute". FAIR ISLE,
FLAG, CAR: several to a style, kept one to a line (repo.tag_list).

Revision ID: 0073_other_tags
Revises: 0072_assistant
Create Date: 2027-01-02
"""
from alembic import op

revision = "0073_other_tags"
down_revision = "0072_assistant"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN other_tags text")


def downgrade() -> None:
    op.execute("ALTER TABLE styles DROP COLUMN other_tags")
