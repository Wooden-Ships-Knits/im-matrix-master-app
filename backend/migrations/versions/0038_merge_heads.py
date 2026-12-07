"""Join the two 0034 lines.

feat/dev-environment added 0034_matrix_pricing; main went on from
0034_collection_sy to 0037. Both branch from 0033, touch different tables,
and are already applied in their own databases, so this revision only tells
Alembic they meet here. It changes nothing.

Revision ID: 0038_merge_heads
Revises: 0034_matrix_pricing, 0037_colorway_needs_photo
Create Date: 2026-12-04
"""

revision = "0038_merge_heads"
down_revision = ("0034_matrix_pricing", "0037_colorway_needs_photo")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
