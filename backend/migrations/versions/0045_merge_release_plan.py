"""Join the release plan line to feat/dev-environment.

The release plan went on from 0034_release_plan to 0044 off 0033;
feat/dev-environment went on to 0041_costing_reference. Both branch from
0033, touch different tables (release_plan_* against costing, spec and the
SY-AV columns), and are already applied in their own databases, so this
revision only tells Alembic they meet here. It changes nothing.

Revision ID: 0045_merge_release_plan
Revises: 0041_costing_reference, 0044_release_plan_cell_notes
Create Date: 2026-12-05
"""

revision = "0045_merge_release_plan"
down_revision = ("0041_costing_reference", "0044_release_plan_cell_notes")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
