"""Join the Salesforce upload line to feat/dev-environment.

The Salesforce upload went on from 0037_colorway_needs_photo to
0039_im2sf_sample_part (the im2sf_* tables); feat/dev-environment went on to
0045_merge_release_plan (costing, spec, release_plan_*). They touch different
tables, so this revision only tells Alembic they meet here. It changes
nothing.

Revision ID: 0046_merge_sf_upload
Revises: 0039_im2sf_sample_part, 0045_merge_release_plan
Create Date: 2026-12-07
"""

revision = "0046_merge_sf_upload"
down_revision = ("0039_im2sf_sample_part", "0045_merge_release_plan")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
