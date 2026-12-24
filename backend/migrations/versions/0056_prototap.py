"""ProtoTap: a style recorded while it is still a prototype.

From the 20 Dec 2026 meeting (a new sweater is entered on the tablet while
it is being developed, under a temporary name) and Paola's reviews of
ProtoTap on 18 and 19 Dec 2026, when it was still in the Time Test app.

The style is an ordinary row in `styles`: the Matrix, the IM Sheet and the
style editor read it like any other. This table says it began as a
prototype, and keeps what only the prototype knows:

  temporary_name  what it was called before it had a final name
  name_final      somebody has given it its final name. The two may be the
                  same words, which is why it is not worked out from them
  test_color      which of the style's colours is the one that was tested
  detail          minutes per knitted panel, grams per yarn before and
                  after, and the weight of the panels with their waste. The
                  style holds only what these add up to. Also what it said
                  for the fields that come in as temporary (base body,
                  similar style, Lebar, Tinggi)
  final_at        the team considers the prototype final

The style lock (0055) covers it like every other table of a style.

Revision ID: 0056_prototap
Revises: 0055_style_lock
Create Date: 2026-12-24
"""
from alembic import op

revision = "0056_prototap"
down_revision = "0055_style_lock"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE style_prototypes (
          style_id       bigint PRIMARY KEY REFERENCES styles(id) ON DELETE CASCADE,
          temporary_name text        NOT NULL CHECK (btrim(temporary_name) <> ''),
          name_final     boolean     NOT NULL DEFAULT false,
          test_color     text,
          detail         jsonb       NOT NULL DEFAULT '{}'::jsonb,
          final_at       timestamptz,
          final_by       text,
          created_at     timestamptz NOT NULL DEFAULT now(),
          created_by     text,
          updated_at     timestamptz NOT NULL DEFAULT now(),
          updated_by     text
        )""")
    op.execute("""
        CREATE TRIGGER style_lock_guard
          BEFORE INSERT OR UPDATE OR DELETE ON style_prototypes
          FOR EACH ROW EXECUTE FUNCTION style_child_lock_guard('style_id')""")


def downgrade() -> None:
    op.execute("DROP TABLE style_prototypes")
