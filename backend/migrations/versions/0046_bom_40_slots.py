"""A colourway's BOM holds 40 lines, not 21.

The table was cut to the IM, which has 21 colour slots (COLOR1..COLOR21).
Salesforce has 40 (BOM1..BOM40 on kugo2p__AdditionalProductDetail__c), and
some colourways use more than 21 there: in F27, BANFF WRAP CARDI CHUNKY's
BROWN BRICK MULTI and HUDSON BAY MULTI (31 each), RIHANNA STRIPED CARDI
CHUNKY COTTON's BLUSH CHAMPAGNE STRIPE (29) and MERRY EVERYTHING MOCK T NECK
CHUNKY's WAXED LODEN/PURE SNOW (22). The BOM backfill from Salesforce had to
leave those four empty rather than cut them short.

Only the CHECK changes; every line keeps its slot. The save's own limit is
repo.BOM_SLOTS.

downgrade puts 21 back, and fails rather than drop lines if a colourway
uses a slot above 21 by then.

Revision ID: 0046_bom_40_slots
Revises: 0045_merge_release_plan
Create Date: 2026-12-07
"""
from alembic import op

revision = "0046_bom_40_slots"
down_revision = "0045_merge_release_plan"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE colorway_yarns
            DROP CONSTRAINT colorway_yarns_slot_check,
            ADD CONSTRAINT colorway_yarns_slot_check CHECK (slot BETWEEN 1 AND 40)
    """)


def downgrade():
    op.execute("""
        ALTER TABLE colorway_yarns
            DROP CONSTRAINT colorway_yarns_slot_check,
            ADD CONSTRAINT colorway_yarns_slot_check CHECK (slot BETWEEN 1 AND 21)
    """)
