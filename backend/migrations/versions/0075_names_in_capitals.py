"""Every name in capitals.

31 Dec 2026, on the base bodies: "some are like all caps, some are not ... I
prefer all caps". 2 Jan 2027: "every name must be capslock". The names of
styles and colours were already; the base bodies and the similar styles were
kept as the workbook has them.

Held by the database and not by each screen, because they come in by many
roads: the style editor, the IM sheet, ProtoTap, an import, a style taken back
out of CXL. The trigger's name sorts before style_lock_guard's, so a locked
style saved again in small letters is not taken for a change.

Revision ID: 0075_names_in_capitals
Revises: 0074_shoot_plan
Create Date: 2027-01-02
"""
from alembic import op

revision = "0075_names_in_capitals"
down_revision = "0074_shoot_plan"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(r"""
        CREATE FUNCTION names_in_capitals() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          NEW.style_name := upper(NEW.style_name);
          NEW.style_name_sy := upper(NEW.style_name_sy);
          NEW.based_body := upper(btrim(regexp_replace(NEW.based_body, '\s+', ' ', 'g')));
          -- One to a line, so its lines stay.
          NEW.similar_style_past := upper(NEW.similar_style_past);
          RETURN NEW;
        END $$""")
    op.execute("""
        CREATE TRIGGER names_in_capitals BEFORE INSERT OR UPDATE ON styles
          FOR EACH ROW EXECUTE FUNCTION names_in_capitals()""")
    # A locked style's names are the same names: the spelling changes, not
    # what was signed off.
    for table in ("styles", "field_marks", "style_prototypes"):
        op.execute(f"ALTER TABLE {table} DISABLE TRIGGER style_lock_guard")
    op.execute(r"""
        UPDATE styles SET style_name = style_name
         WHERE style_name <> upper(style_name) OR style_name_sy <> upper(style_name_sy)
            OR based_body <> upper(btrim(regexp_replace(based_body, '\s+', ' ', 'g')))
            OR similar_style_past <> upper(similar_style_past)""")
    # An approval is taken at a value (repo.SIMILAR_PENDING), and what a
    # prototype said is compared with the style (repo.BODY_TEMPORARY).
    op.execute("""
        UPDATE field_marks SET value = upper(value)
         WHERE field IN ('similar_style_past', 'based_body') AND value <> upper(value)""")
    op.execute(r"""
        UPDATE style_prototypes
           SET detail = jsonb_set(detail, '{temporary,based_body}', to_jsonb(
                 upper(btrim(regexp_replace(detail->'temporary'->>'based_body', '\s+', ' ', 'g')))))
         WHERE detail->'temporary'->>'based_body' IS NOT NULL""")
    for table in ("styles", "field_marks", "style_prototypes"):
        op.execute(f"ALTER TABLE {table} ENABLE TRIGGER style_lock_guard")
    op.execute("UPDATE products SET display_name = upper(display_name) WHERE display_name <> upper(display_name)")
    op.execute("UPDATE product_identifiers SET value = upper(value)"
               " WHERE kind = 'style_name' AND value <> upper(value)")


def downgrade() -> None:
    # The small letters are in the workbooks; they are not put back.
    op.execute("DROP TRIGGER names_in_capitals ON styles")
    op.execute("DROP FUNCTION names_in_capitals()")
