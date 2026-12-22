"""A lock on a style: while it is on, nothing about the style changes.

Asked for on 22 Dec 2026: "we need a switch to lock a style editor so
information about that style neither can be deleted or edited. and when the
switch turns it back to editable there will be a pop up to ask if we are
sure to make the information editable for this style". The pop-up is the
style editor's; this is the half that holds whichever screen, script or
future route the change comes from.

Kept in the DATABASE, not on the routes. A style is written from the style
editor, the Matrix, the IM Sheet, the photo uploads and the importers, and a
check on each route is a check the next route forgets. A trigger cannot be
forgotten.

What a lock stops:
  * any change to the style's own row, apart from the columns in FREE;
  * deleting the style (and so its season, while it holds a locked style);
  * adding, changing or removing its colourways, their yarn lines, its
    sizes, measurements, trims, operations and timed minutes, its confirmed
    fields and its colour links.

What it leaves alone, on purpose (FREE, and the tables not guarded here):
  * where the card sits — matrix_order, matrix_parked, syav_order,
    av000_order. Arranging a sheet moves a whole block of cards at once, and
    a locked style in the middle of a block must not stop the rest moving;
  * product_id: merging two garments re-points every style that shares one,
    which is bookkeeping, not an edit to this style;
  * the checklist ticks (style_steps), the release plan, sales, and copying
    the style into another season — none of those change the style itself.

Locking and unlocking go through the same UPDATE as everything else: a row
that WAS locked may change only its lock and the FREE columns, so taking the
lock off is one statement and nothing can ride along with it.

The refusal carries SQLSTATE SL423 and the style's name in its message;
main.py turns it into a 423 the screens show as it is.

Revision ID: 0055_style_lock
Revises: 0054_im_sheet_header_colors
Create Date: 2026-12-22
"""
from alembic import op

revision = "0055_style_lock"
down_revision = "0054_im_sheet_header_colors"
branch_labels = None
depends_on = None

# Tables that hang off a style by its id, and which of their columns name
# one. colorway_links names two styles; a link is refused if either is locked.
STYLE_CHILDREN = {
    "style_colorways": ("style_id",),
    "style_sizes": ("style_id",),
    "style_measurements": ("style_id",),
    "style_trims": ("style_id",),
    "style_operations": ("style_id",),
    "style_operation_actuals": ("style_id",),
    "field_marks": ("style_id",),
    "colorway_links": ("style_id", "other_style_id"),
}

MESSAGE = "% is locked. Unlock it in the style editor to change it."


def upgrade() -> None:
    op.execute("""
        ALTER TABLE styles
          ADD COLUMN locked_at timestamptz,
          ADD COLUMN locked_by text""")

    # The style's own row.
    op.execute(f"""
        CREATE FUNCTION style_lock_guard() RETURNS trigger
        LANGUAGE plpgsql AS $$
        DECLARE
          free text[] := ARRAY['locked_at', 'locked_by',
                               'matrix_order', 'matrix_parked',
                               'syav_order', 'av000_order',
                               'product_id', 'updated_at', 'version'];
        BEGIN
          IF OLD.locked_at IS NULL THEN
            RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
          END IF;
          IF TG_OP = 'DELETE'
             OR (to_jsonb(NEW) - free) IS DISTINCT FROM (to_jsonb(OLD) - free)
          THEN
            RAISE EXCEPTION '{MESSAGE}', OLD.style_name
              USING ERRCODE = 'SL423';
          END IF;
          RETURN NEW;
        END $$""")
    op.execute("""
        CREATE TRIGGER style_lock_guard
          BEFORE UPDATE OR DELETE ON styles
          FOR EACH ROW EXECUTE FUNCTION style_lock_guard()""")

    # A table that names its style. The trigger's arguments are the columns
    # that do; the old row and the new one are both checked, so a row can be
    # neither moved off a locked style nor onto one.
    op.execute(f"""
        CREATE FUNCTION style_child_lock_guard() RETURNS trigger
        LANGUAGE plpgsql AS $$
        DECLARE
          col  text;
          sid  bigint;
          name text;
        BEGIN
          FOREACH col IN ARRAY TG_ARGV LOOP
            FOR sid IN
              SELECT (r ->> col)::bigint
                FROM (VALUES (CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END),
                             (CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END)) v(r)
               WHERE r IS NOT NULL
            LOOP
              SELECT style_name INTO name FROM styles
               WHERE id = sid AND locked_at IS NOT NULL;
              IF FOUND THEN
                RAISE EXCEPTION '{MESSAGE}', name USING ERRCODE = 'SL423';
              END IF;
            END LOOP;
          END LOOP;
          RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
        END $$""")
    for table, cols in STYLE_CHILDREN.items():
        args = ", ".join(f"'{c}'" for c in cols)
        op.execute(f"""
            CREATE TRIGGER style_lock_guard
              BEFORE INSERT OR UPDATE OR DELETE ON {table}
              FOR EACH ROW EXECUTE FUNCTION style_child_lock_guard({args})""")

    # The yarn lines hang off a colourway, not a style.
    op.execute(f"""
        CREATE FUNCTION colorway_child_lock_guard() RETURNS trigger
        LANGUAGE plpgsql AS $$
        DECLARE
          cid  bigint;
          name text;
        BEGIN
          FOR cid IN
            SELECT (r ->> 'colorway_id')::bigint
              FROM (VALUES (CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END),
                           (CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END)) v(r)
             WHERE r IS NOT NULL
          LOOP
            SELECT s.style_name INTO name
              FROM style_colorways c JOIN styles s ON s.id = c.style_id
             WHERE c.id = cid AND s.locked_at IS NOT NULL;
            IF FOUND THEN
              RAISE EXCEPTION '{MESSAGE}', name USING ERRCODE = 'SL423';
            END IF;
          END LOOP;
          RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
        END $$""")
    op.execute("""
        CREATE TRIGGER style_lock_guard
          BEFORE INSERT OR UPDATE OR DELETE ON colorway_yarns
          FOR EACH ROW EXECUTE FUNCTION colorway_child_lock_guard()""")


def downgrade() -> None:
    op.execute("DROP TRIGGER style_lock_guard ON colorway_yarns")
    for table in STYLE_CHILDREN:
        op.execute(f"DROP TRIGGER style_lock_guard ON {table}")
    op.execute("DROP TRIGGER style_lock_guard ON styles")
    op.execute("DROP FUNCTION colorway_child_lock_guard()")
    op.execute("DROP FUNCTION style_child_lock_guard()")
    op.execute("DROP FUNCTION style_lock_guard()")
    op.execute("ALTER TABLE styles DROP COLUMN locked_by, DROP COLUMN locked_at")
