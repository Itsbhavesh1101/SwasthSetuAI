"""Create Symptom Checker knowledge graph and assessment log tables.

Revision ID: symptom_checker_0013
Revises: fitness_tracker_0012
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "symptom_checker_0013"
down_revision: str | None = "fitness_tracker_0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "doctor_diseases",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("initial", sa.String(4), nullable=False),
        sa.Column("parts", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("departments", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("sex_scope", sa.String(16), nullable=False),
        sa.Column("age_scope", sa.String(16), nullable=False),
        sa.Column("urgency", sa.String(16), nullable=False),
        sa.Column("intro", sa.Text(), nullable=False),
        sa.Column("cause", sa.Text(), nullable=False),
        sa.Column("symptom_summary", sa.Text(), nullable=False),
        sa.Column("diagnose", sa.Text(), nullable=False),
        sa.Column("cure", sa.Text(), nullable=False),
        sa.Column("prevent", sa.Text(), nullable=False),
        sa.Column("complication", sa.Text(), nullable=False),
        sa.Column("ayurvedic_note", sa.Text(), nullable=False),
        sa.Column("symptom_list", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("symptom_count", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_doctor_diseases")),
        sa.UniqueConstraint("name", name=op.f("uq_doctor_diseases_name")),
    )
    op.create_index(op.f("ix_doctor_diseases_initial"), "doctor_diseases", ["initial"])

    op.create_table(
        "doctor_symptoms",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("initial", sa.String(4), nullable=False),
        sa.Column("parts", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("departments", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("aliases", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("intro", sa.Text(), nullable=False),
        sa.Column("cause", sa.Text(), nullable=False),
        sa.Column("examine", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_doctor_symptoms")),
        sa.UniqueConstraint("name", name=op.f("uq_doctor_symptoms_name")),
    )
    op.create_index(op.f("ix_doctor_symptoms_initial"), "doctor_symptoms", ["initial"])

    op.create_table(
        "doctor_disease_symptoms",
        sa.Column("disease_id", sa.Integer(), nullable=False),
        sa.Column("symptom_id", sa.Integer(), nullable=False),
        sa.Column("symptom_name", sa.String(200), nullable=False),
        sa.ForeignKeyConstraint(
            ["disease_id"],
            ["doctor_diseases.id"],
            name="fk_doctor_disease_symptoms_disease_id",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["symptom_id"],
            ["doctor_symptoms.id"],
            name="fk_doctor_disease_symptoms_symptom_id",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "disease_id", "symptom_id", name=op.f("pk_doctor_disease_symptoms")
        ),
    )
    op.create_index(
        "ix_doctor_disease_symptoms_name",
        "doctor_disease_symptoms",
        ["symptom_name"],
    )

    op.create_table(
        "doctor_symptom_parts",
        sa.Column("part", sa.String(64), nullable=False),
        sa.Column("symptom_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["symptom_id"],
            ["doctor_symptoms.id"],
            name="fk_doctor_symptom_parts_symptom_id",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("part", "symptom_id", name=op.f("pk_doctor_symptom_parts")),
    )

    op.create_table(
        "doctor_assessment_logs",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("patient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("sex", sa.String(16), nullable=False),
        sa.Column("age", sa.Integer(), nullable=False),
        sa.Column("selected_symptoms", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("top_disease_name", sa.String(200), nullable=True),
        sa.Column("urgency", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["patients.id"],
            name=op.f("fk_doctor_assessment_logs_patient_id_patients"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_doctor_assessment_logs")),
    )
    op.create_index(
        "ix_doctor_assessment_logs_patient_created",
        "doctor_assessment_logs",
        ["patient_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_doctor_assessment_logs_patient_created", table_name="doctor_assessment_logs")
    op.drop_table("doctor_assessment_logs")
    op.drop_table("doctor_symptom_parts")
    op.drop_index("ix_doctor_disease_symptoms_name", table_name="doctor_disease_symptoms")
    op.drop_table("doctor_disease_symptoms")
    op.drop_index(op.f("ix_doctor_symptoms_initial"), table_name="doctor_symptoms")
    op.drop_table("doctor_symptoms")
    op.drop_index(op.f("ix_doctor_diseases_initial"), table_name="doctor_diseases")
    op.drop_table("doctor_diseases")
