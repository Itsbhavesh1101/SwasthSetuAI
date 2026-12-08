"""Widen symptom checker columns and add tier/lowercase graph indexes for full-scale KG.

Revision ID: symptom_checker_scale_0014
Revises: symptom_checker_0013
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "symptom_checker_scale_0014"
down_revision: str | None = "symptom_checker_0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "doctor_diseases",
        "name",
        existing_type=sa.String(200),
        type_=sa.String(500),
        existing_nullable=False,
    )
    op.alter_column(
        "doctor_diseases",
        "initial",
        existing_type=sa.String(4),
        type_=sa.String(8),
        existing_nullable=False,
    )
    op.add_column(
        "doctor_diseases",
        sa.Column("tier", sa.Integer(), nullable=False, server_default="1"),
    )
    op.add_column(
        "doctor_diseases",
        sa.Column(
            "source_tag",
            sa.String(64),
            nullable=False,
            server_default="swasthyasetu_curated",
        ),
    )

    op.alter_column(
        "doctor_symptoms",
        "name",
        existing_type=sa.String(200),
        type_=sa.String(500),
        existing_nullable=False,
    )
    op.alter_column(
        "doctor_symptoms",
        "initial",
        existing_type=sa.String(4),
        type_=sa.String(8),
        existing_nullable=False,
    )
    op.add_column(
        "doctor_symptoms",
        sa.Column(
            "source_tag",
            sa.String(64),
            nullable=False,
            server_default="swasthyasetu_curated",
        ),
    )

    op.alter_column(
        "doctor_disease_symptoms",
        "symptom_name",
        existing_type=sa.String(200),
        type_=sa.String(500),
        existing_nullable=False,
    )
    op.alter_column(
        "doctor_assessment_logs",
        "top_disease_name",
        existing_type=sa.String(200),
        type_=sa.String(500),
        existing_nullable=True,
    )

    op.create_index(
        "ix_doctor_diseases_tier_symptom_count",
        "doctor_diseases",
        ["tier", "symptom_count"],
    )
    op.create_index(
        "ix_doctor_symptom_parts_part_sym",
        "doctor_symptom_parts",
        ["part", "symptom_id"],
    )
    op.execute(
        "CREATE INDEX ix_doctor_symptoms_name_lower ON doctor_symptoms (lower(name))"
    )
    op.execute(
        "CREATE INDEX ix_doctor_disease_symptoms_name_lower "
        "ON doctor_disease_symptoms (lower(symptom_name))"
    )
    op.execute(
        "CREATE INDEX ix_doctor_diseases_name_lower ON doctor_diseases (lower(name))"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_doctor_diseases_name_lower")
    op.execute("DROP INDEX IF EXISTS ix_doctor_disease_symptoms_name_lower")
    op.execute("DROP INDEX IF EXISTS ix_doctor_symptoms_name_lower")
    op.drop_index("ix_doctor_symptom_parts_part_sym", table_name="doctor_symptom_parts")
    op.drop_index("ix_doctor_diseases_tier_symptom_count", table_name="doctor_diseases")

    op.alter_column(
        "doctor_assessment_logs",
        "top_disease_name",
        existing_type=sa.String(500),
        type_=sa.String(200),
        existing_nullable=True,
    )
    op.alter_column(
        "doctor_disease_symptoms",
        "symptom_name",
        existing_type=sa.String(500),
        type_=sa.String(200),
        existing_nullable=False,
    )
    op.drop_column("doctor_symptoms", "source_tag")
    op.alter_column(
        "doctor_symptoms",
        "initial",
        existing_type=sa.String(8),
        type_=sa.String(4),
        existing_nullable=False,
    )
    op.alter_column(
        "doctor_symptoms",
        "name",
        existing_type=sa.String(500),
        type_=sa.String(200),
        existing_nullable=False,
    )
    op.drop_column("doctor_diseases", "source_tag")
    op.drop_column("doctor_diseases", "tier")
    op.alter_column(
        "doctor_diseases",
        "initial",
        existing_type=sa.String(8),
        type_=sa.String(4),
        existing_nullable=False,
    )
    op.alter_column(
        "doctor_diseases",
        "name",
        existing_type=sa.String(500),
        type_=sa.String(200),
        existing_nullable=False,
    )
