"""Merge the numbered colours into the colour they stand for.

"BLUSH CHAMPAGNE 2" is BLUSH CHAMPAGNE knitted in a similar yarn when the
first ran short. The PLM packets do not have the numbers, and the
user asked on 29 Dec 2026 for the app not to have them either: "automatically
merge into Blush Champagne". New sales already go to the base colour
(app/sales/text.py); this does the colours that were on the styles.

Sales are added up per channel and period. The base keeps its own band,
warehouse, photo and yarns: those came from the packets.

NOT MERGED HERE: a numbered colour with yarn lines of its own. Its recipe is
the one thing the base does not have, and what happens to it is still to be
decided.

INDIGO STRIPED 2 (HADLEY 3/4 SLEEVE V COTTON, S25) has no INDIGO STRIPED on
its style. The style's colour is INDIGO STRIPE, so it goes there.

What is taken away is kept whole in merged_colorways, sales included.

Revision ID: 0063_merge_numbered
Revises: 0062_merge_deleted_knit
Create Date: 2026-12-29
"""
from alembic import op

revision = "0063_merge_numbered"
down_revision = "0062_merge_deleted_knit"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE merged_colorways (
            id         bigserial PRIMARY KEY,
            style_id   bigint NOT NULL,
            colorway   text NOT NULL,
            merged_into text NOT NULL,
            merged_at  timestamptz NOT NULL DEFAULT now(),
            data       jsonb NOT NULL
        )""")
    op.execute(r"""
        CREATE TEMP TABLE numbered ON COMMIT DROP AS
        SELECT n.id, n.style_id, n.ws_tag_color AS name,
               b.id AS base_id, b.ws_tag_color AS base
          FROM style_colorways n
          JOIN styles s ON s.id = n.style_id AND s.locked_at IS NULL
          JOIN style_colorways b
            ON b.style_id = n.style_id
           AND b.ws_tag_color = CASE n.ws_tag_color
                 WHEN 'INDIGO STRIPED 2' THEN 'INDIGO STRIPE'
                 ELSE regexp_replace(n.ws_tag_color, '\s+[2-9](?=/|$)', '', 'g')
               END
         WHERE n.ws_tag_color ~ '\s[2-9](/|$)'
           AND n.photo_url IS NULL
           AND NOT EXISTS (SELECT 1 FROM colorway_yarns y WHERE y.colorway_id = n.id)
           AND NOT EXISTS (SELECT 1 FROM style_operations o WHERE o.colorway_id = n.id)
           AND NOT EXISTS (SELECT 1 FROM yarn_proposals p WHERE p.colorway_id = n.id)
    """)
    op.execute("""
        INSERT INTO merged_colorways (style_id, colorway, merged_into, data)
        SELECT m.style_id, m.name, m.base, jsonb_build_object(
                 'style_colorways', to_jsonb(c),
                 'style_sales', (SELECT coalesce(jsonb_agg(to_jsonb(l)), '[]')
                                   FROM style_sales l WHERE l.colorway_id = m.id))
          FROM numbered m JOIN style_colorways c ON c.id = m.id
    """)
    op.execute("""
        INSERT INTO style_sales (style_id, colorway_id, season_id, channel, quantity,
                                 period_start, period_end, source_style, source_color, fetched_at)
        SELECT l.style_id, m.base_id, l.season_id, l.channel, sum(l.quantity),
               l.period_start, l.period_end, min(l.source_style), min(l.source_color),
               max(l.fetched_at)
          FROM style_sales l JOIN numbered m ON m.id = l.colorway_id
         GROUP BY l.style_id, m.base_id, l.season_id, l.channel, l.period_start, l.period_end
        ON CONFLICT (colorway_id, channel, period_start, period_end)
              WHERE colorway_id IS NOT NULL
        DO UPDATE SET quantity = style_sales.quantity + EXCLUDED.quantity
    """)
    # Takes its old sales rows with it; they were added to the base above.
    op.execute("DELETE FROM style_colorways c USING numbered m WHERE c.id = m.id")


def downgrade() -> None:
    # The copies stay readable in a dump; sales fetched since cannot be split.
    op.execute("DROP TABLE merged_colorways")
