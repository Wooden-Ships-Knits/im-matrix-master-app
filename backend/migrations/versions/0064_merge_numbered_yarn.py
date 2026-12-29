"""Merge the last ten numbered colours, and the sales left under a number.

0063 left out the numbered colours with yarn lines of their own: ten in S27,
INDIGO COAST HEATHER 2 knitted in TWILIGHT SKY. The PLM packet has none of
them, and the user settled it on 29 Dec 2026: "if the packet dont contain
this colorway with number then you dont put it". The base keeps its recipe,
which is the packet's. The other recipe is kept in merged_colorways.

And sales stored on a style without a colour, because its base colour was
not there yet when they were fetched (WILD LILAC 2 on LUCIE V COTTON), go to
the base now that it is.

Revision ID: 0064_merge_numbered_yarn
Revises: 0063_merge_numbered
Create Date: 2026-12-29
"""
from alembic import op

revision = "0064_merge_numbered_yarn"
down_revision = "0063_merge_numbered"
branch_labels = None
depends_on = None

BASE = r"regexp_replace(%s, '\s+[2-9](?=/|$)', '', 'g')"


def upgrade() -> None:
    # A colour that has more than the base does (a photo, an operation, a
    # recipe where the base has none) is not one of the ten: left alone.
    op.execute(rf"""
        CREATE TEMP TABLE numbered_yarn ON COMMIT DROP AS
        SELECT n.id, n.style_id, n.ws_tag_color AS name,
               b.id AS base_id, b.ws_tag_color AS base
          FROM style_colorways n
          JOIN styles s ON s.id = n.style_id AND s.locked_at IS NULL
          JOIN style_colorways b
            ON b.style_id = n.style_id AND b.ws_tag_color = {BASE % 'n.ws_tag_color'}
         WHERE n.ws_tag_color ~ '\s[2-9](/|$)'
           AND n.photo_url IS NULL
           AND EXISTS (SELECT 1 FROM colorway_yarns y WHERE y.colorway_id = b.id)
           AND NOT EXISTS (SELECT 1 FROM style_operations o WHERE o.colorway_id = n.id)
           AND NOT EXISTS (SELECT 1 FROM yarn_proposals p WHERE p.colorway_id = n.id)
    """)
    op.execute("""
        INSERT INTO merged_colorways (style_id, colorway, merged_into, data)
        SELECT m.style_id, m.name, m.base, jsonb_build_object(
                 'style_colorways', to_jsonb(c),
                 'colorway_yarns', (SELECT coalesce(jsonb_agg(to_jsonb(y) ORDER BY y.slot), '[]')
                                      FROM colorway_yarns y WHERE y.colorway_id = m.id),
                 'style_sales', (SELECT coalesce(jsonb_agg(to_jsonb(l)), '[]')
                                   FROM style_sales l WHERE l.colorway_id = m.id))
          FROM numbered_yarn m JOIN style_colorways c ON c.id = m.id
    """)
    op.execute(rf"""
        CREATE TEMP TABLE numbered_sales ON COMMIT DROP AS
        SELECT l.id, m.base_id FROM style_sales l JOIN numbered_yarn m ON m.id = l.colorway_id
        UNION ALL
        SELECT l.id, b.id
          FROM style_sales l
          JOIN styles s ON s.id = l.style_id AND s.season_id = l.season_id
          JOIN style_colorways b
            ON b.style_id = l.style_id
           AND b.ws_tag_color = {BASE % 'upper(btrim(l.source_color))'}
         WHERE l.colorway_id IS NULL
           AND upper(btrim(l.source_color)) ~ '\s[2-9](/|$)'
    """)
    op.execute("""
        INSERT INTO style_sales (style_id, colorway_id, season_id, channel, quantity,
                                 period_start, period_end, source_style, source_color, fetched_at)
        SELECT l.style_id, m.base_id, l.season_id, l.channel, sum(l.quantity),
               l.period_start, l.period_end, min(l.source_style), min(l.source_color),
               max(l.fetched_at)
          FROM style_sales l JOIN numbered_sales m ON m.id = l.id
         GROUP BY l.style_id, m.base_id, l.season_id, l.channel, l.period_start, l.period_end
        ON CONFLICT (colorway_id, channel, period_start, period_end)
              WHERE colorway_id IS NOT NULL
        DO UPDATE SET quantity = style_sales.quantity + EXCLUDED.quantity
    """)
    op.execute("DELETE FROM style_sales l USING numbered_sales m WHERE l.id = m.id")
    op.execute("DELETE FROM style_colorways c USING numbered_yarn m WHERE c.id = m.id")


def downgrade() -> None:
    # As 0063: what was merged stays merged, its copy is in merged_colorways.
    pass
