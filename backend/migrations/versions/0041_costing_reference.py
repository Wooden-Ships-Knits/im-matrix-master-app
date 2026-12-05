"""The reference rows costing needs, on a database that was never seeded with them.

A database built from 0001 and seed_s27.py has them already. The VM's does
not: it was loaded from MATRIX MASTER and holds one size (S/M, sort order 0)
and no operations of its own. With nothing to match, load_costing.py skips
every X/S, M/L and X/L weight and every operation's minutes ("unknown
operation"), and v_style_costing has no standard minutes to add.

What this adds, only where the code is missing:

  * sizes X/S, S/M, M/L, X/L, as 0001 seeds them. An existing size keeps its
    id; the four get 0001's sort order and suffix so X/S sorts before S/M.
  * the fifteen operations seed_s27.py writes: nine applied to every style at
    their standard minutes (the IM's own, $FP$55 onwards), six only where a
    style has them. An operation that exists keeps its minutes.

seed_s27.py itself is not the way to do it on a live database: it also makes
S27 the current season and overwrites S27's rates.

Revision ID: 0041_costing_reference
Revises: 0040_spec_sheets
Create Date: 2026-12-05
"""
from alembic import op

revision = "0041_costing_reference"
down_revision = "0040_spec_sheets"
branch_labels = None
depends_on = None

SIZES = [("X/S", "XS", 1), ("S/M", "SM", 2), ("M/L", "ML", 3), ("X/L", "XL", 4)]

# seed_s27.OPERATIONS: (code, name, standard minutes, applies to every style)
OPERATIONS = [
    ("CEK_POLA", "Cek pola", 16, True), ("LINK", "Link", 26, True),
    ("QC_LINK", "QC link", 4, True), ("FINISHING", "Finishing", 22, True),
    ("QC_FINISHING", "QC finishing", 2, True),
    ("LABEL_SEWING", "Label sewing: logo & content", 2, True),
    ("STEAM", "Steam", 5, True), ("QC_PRE", "QC pre", 6, True),
    ("QC_FINAL", "QC final", 5, True),
    ("SOSOK", "Sosok", None, False), ("CLEANING_YARN", "Cleaning yarn", None, False),
    ("SERVICE_INTARSIA", "Service intarsia", None, False),
    ("EMBRO_STAMP", "Embro / stamp", None, False), ("CUCI_SCREEN", "Cuci screen", None, False),
    ("JEMUR", "Jemur", None, False),
]


def upgrade():
    for code, suffix, order in SIZES:
        op.execute(
            "INSERT INTO sizes (code, label_suffix, sort_order) "
            f"VALUES ('{code}', '{suffix}', {order}) "
            "ON CONFLICT (code) DO UPDATE SET sort_order = EXCLUDED.sort_order, "
            "label_suffix = COALESCE(sizes.label_suffix, EXCLUDED.label_suffix)")
    for i, (code, name, minutes, applies) in enumerate(OPERATIONS):
        m = "NULL" if minutes is None else minutes
        op.execute(
            "INSERT INTO operations (code, name, default_minutes, rate_basis, "
            "applies_by_default, sort_order) "
            f"VALUES ('{code}', '{name}', {m}, 'standard', {str(applies).lower()}, {i}) "
            "ON CONFLICT (code) DO NOTHING")


def downgrade():
    # Reference rows, referenced by style_sizes and style_operations once
    # loaded: nothing is removed.
    pass
