"""Create integrated fitness tracker, meal plan, grocery list, and meal photo tables.

Revision ID: fitness_tracker_0012
Revises: patient_aadhaar_0011
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "fitness_tracker_0012"
down_revision: str | None = "patient_aadhaar_0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "fitness_profiles",
        sa.Column("patient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("goal_choice", sa.String(32), nullable=False),
        sa.Column("diet_preference", sa.String(32), nullable=False),
        sa.Column("intensity_choice", sa.String(32), nullable=False),
        sa.Column("target_weight_kg", sa.Numeric(5, 2), nullable=True),
        sa.Column("activity_multiplier", sa.Numeric(4, 2), nullable=True),
        sa.Column("water_goal_ml", sa.Integer(), nullable=False),
        sa.Column("step_goal", sa.Integer(), nullable=False),
        sa.Column("glucose_unit", sa.String(16), nullable=False),
        sa.Column("measurement_system", sa.String(16), nullable=False),
        sa.Column("caffeine_sensitivity", sa.String(16), nullable=False),
        sa.Column("bedtime_hour", sa.Integer(), nullable=False),
        sa.Column("custom_calorie_goal", sa.Integer(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["patients.id"],
            name=op.f("fk_fitness_profiles_patient_id_patients"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("patient_id", name=op.f("pk_fitness_profiles")),
    )

    op.create_table(
        "fitness_entries",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("patient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("measured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("entry_type", sa.String(32), nullable=False),
        sa.Column("meal_type", sa.String(32), nullable=True),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("photo_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("calories", sa.Numeric(8, 2), nullable=True),
        sa.Column("protein_grams", sa.Numeric(7, 2), nullable=True),
        sa.Column("carbs_grams", sa.Numeric(7, 2), nullable=True),
        sa.Column("fat_grams", sa.Numeric(7, 2), nullable=True),
        sa.Column("fiber_grams", sa.Numeric(7, 2), nullable=True),
        sa.Column("exercise_type", sa.String(120), nullable=True),
        sa.Column("exercise_duration_minutes", sa.Integer(), nullable=True),
        sa.Column("water_ml", sa.Integer(), nullable=True),
        sa.Column("sleep_hours", sa.Numeric(4, 2), nullable=True),
        sa.Column("sleep_quality", sa.Integer(), nullable=True),
        sa.Column("stress_level", sa.Integer(), nullable=True),
        sa.Column("steps", sa.Integer(), nullable=True),
        sa.Column("glucose_value", sa.Numeric(6, 2), nullable=True),
        sa.Column("glucose_reading_type", sa.String(32), nullable=True),
        sa.Column("insulin_units", sa.Numeric(6, 2), nullable=True),
        sa.Column("insulin_type", sa.String(32), nullable=True),
        sa.Column("medication_name", sa.String(120), nullable=True),
        sa.Column("medication_dosage", sa.String(64), nullable=True),
        sa.Column("weight_kg", sa.Numeric(6, 2), nullable=True),
        sa.Column("bp_systolic", sa.Integer(), nullable=True),
        sa.Column("bp_diastolic", sa.Integer(), nullable=True),
        sa.Column("a1c_value", sa.Numeric(4, 2), nullable=True),
        sa.Column(
            "entry_metadata",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "water_ml IS NULL OR water_ml >= 0",
            name=op.f("ck_fitness_entries_water_ml_non_negative"),
        ),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["patients.id"],
            name=op.f("fk_fitness_entries_patient_id_patients"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fitness_entries")),
    )
    op.create_index(
        op.f("ix_fitness_entries_patient_date"),
        "fitness_entries",
        ["patient_id", "local_date"],
    )

    op.create_table(
        "fitness_meal_plans",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("patient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("diet_type", sa.String(32), nullable=False),
        sa.Column("duration_days", sa.Integer(), nullable=False),
        sa.Column("target_daily_calories", sa.Integer(), nullable=False),
        sa.Column("macro_ratios", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["patients.id"],
            name=op.f("fk_fitness_meal_plans_patient_id_patients"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fitness_meal_plans")),
    )
    op.create_index(op.f("ix_fitness_meal_plans_patient_id"), "fitness_meal_plans", ["patient_id"])

    op.create_table(
        "fitness_meals",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("meal_plan_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("day_number", sa.Integer(), nullable=False),
        sa.Column("meal_type", sa.String(32), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("ingredients", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("instructions", sa.Text(), nullable=False),
        sa.Column("calories", sa.Integer(), nullable=False),
        sa.Column("protein_grams", sa.Numeric(7, 2), nullable=False),
        sa.Column("carbs_grams", sa.Numeric(7, 2), nullable=False),
        sa.Column("fat_grams", sa.Numeric(7, 2), nullable=False),
        sa.Column("prep_minutes", sa.Integer(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["meal_plan_id"],
            ["fitness_meal_plans.id"],
            name=op.f("fk_fitness_meals_meal_plan_id_fitness_meal_plans"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fitness_meals")),
    )

    op.create_table(
        "fitness_grocery_items",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("meal_plan_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("patient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("quantity", sa.String(120), nullable=False),
        sa.Column("category", sa.String(64), nullable=False),
        sa.Column("days", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("is_checked", sa.Boolean(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["meal_plan_id"],
            ["fitness_meal_plans.id"],
            name=op.f("fk_fitness_grocery_items_meal_plan_id_fitness_meal_plans"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["patients.id"],
            name=op.f("fk_fitness_grocery_items_patient_id_patients"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fitness_grocery_items")),
    )

    op.create_table(
        "fitness_meal_photos",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("patient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("mime_type", sa.String(64), nullable=False),
        sa.Column("object_key", sa.String(512), nullable=False),
        sa.Column("sha256_digest", sa.String(64), nullable=False),
        sa.Column("byte_size", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["patients.id"],
            name=op.f("fk_fitness_meal_photos_patient_id_patients"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fitness_meal_photos")),
        sa.UniqueConstraint("object_key", name=op.f("uq_fitness_meal_photos_object_key")),
    )


def downgrade() -> None:
    op.drop_table("fitness_meal_photos")
    op.drop_table("fitness_grocery_items")
    op.drop_table("fitness_meals")
    op.drop_index(op.f("ix_fitness_meal_plans_patient_id"), table_name="fitness_meal_plans")
    op.drop_table("fitness_meal_plans")
    op.drop_index(op.f("ix_fitness_entries_patient_date"), table_name="fitness_entries")
    op.drop_table("fitness_entries")
    op.drop_table("fitness_profiles")
