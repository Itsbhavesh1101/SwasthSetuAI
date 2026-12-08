"""PostgreSQL persistence, meal-photo validation, and optional Gemini vision adapter."""

from __future__ import annotations

import asyncio
import hashlib
import json
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from google import genai
from google.genai import types
from pydantic import SecretStr
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
    delete,
    select,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column, relationship, selectinload

from app.modules.fitness_tracker.contracts import SnapMealAnalysis
from app.modules.fitness_tracker.domain import (
    CaffeineSensitivity,
    DietType,
    FitnessEntry,
    FitnessEntryType,
    FitnessGroceryItem,
    FitnessMeal,
    FitnessMealPlan,
    FitnessProfile,
    FoodBreakdownItem,
    GlucoseUnit,
    GoalChoice,
    GroceryCategory,
    IntensityChoice,
    MealType,
    MeasurementSystem,
)
from app.shared.persistence import Base
from app.shared.storage import ObjectKey
from app.shared.types import OpaqueId, utc_now

MAX_MEAL_PHOTO_BYTES = 5 * 1024 * 1024


class FitnessProfileRecord(Base):
    __tablename__ = "fitness_profiles"

    patient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "patients.id",
            name="fk_fitness_profiles_patient_id_patients",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    goal_choice: Mapped[str] = mapped_column(String(32), nullable=False)
    diet_preference: Mapped[str] = mapped_column(String(32), nullable=False)
    intensity_choice: Mapped[str] = mapped_column(String(32), nullable=False)
    target_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    activity_multiplier: Mapped[Decimal | None] = mapped_column(Numeric(4, 2), nullable=True)
    water_goal_ml: Mapped[int] = mapped_column(Integer, nullable=False)
    step_goal: Mapped[int] = mapped_column(Integer, nullable=False)
    glucose_unit: Mapped[str] = mapped_column(String(16), nullable=False)
    measurement_system: Mapped[str] = mapped_column(String(16), nullable=False)
    caffeine_sensitivity: Mapped[str] = mapped_column(String(16), nullable=False)
    bedtime_hour: Mapped[int] = mapped_column(Integer, nullable=False)
    custom_calorie_goal: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class FitnessEntryRecord(Base):
    __tablename__ = "fitness_entries"
    __table_args__ = (
        Index("ix_fitness_entries_patient_date", "patient_id", "local_date"),
        CheckConstraint("water_ml IS NULL OR water_ml >= 0", name="water_ml_non_negative"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    patient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "patients.id",
            name="fk_fitness_entries_patient_id_patients",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    measured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(32), nullable=False)
    meal_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    photo_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    calories: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    protein_grams: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    carbs_grams: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    fat_grams: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    fiber_grams: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    exercise_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    exercise_duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    water_ml: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sleep_hours: Mapped[Decimal | None] = mapped_column(Numeric(4, 2), nullable=True)
    sleep_quality: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stress_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    steps: Mapped[int | None] = mapped_column(Integer, nullable=True)
    glucose_value: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    glucose_reading_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    insulin_units: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    insulin_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    medication_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    medication_dosage: Mapped[str | None] = mapped_column(String(64), nullable=True)
    weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    bp_systolic: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bp_diastolic: Mapped[int | None] = mapped_column(Integer, nullable=True)
    a1c_value: Mapped[Decimal | None] = mapped_column(Numeric(4, 2), nullable=True)
    entry_metadata: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class FitnessMealPlanRecord(Base):
    __tablename__ = "fitness_meal_plans"
    __table_args__ = (Index("ix_fitness_meal_plans_patient_id", "patient_id"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    patient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "patients.id",
            name="fk_fitness_meal_plans_patient_id_patients",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    diet_type: Mapped[str] = mapped_column(String(32), nullable=False)
    duration_days: Mapped[int] = mapped_column(Integer, nullable=False)
    target_daily_calories: Mapped[int] = mapped_column(Integer, nullable=False)
    macro_ratios: Mapped[dict[str, int]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    meals: Mapped[list[FitnessMealRecord]] = relationship(
        back_populates="meal_plan",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="FitnessMealRecord.day_number, FitnessMealRecord.sort_order",
    )
    grocery_items: Mapped[list[FitnessGroceryItemRecord]] = relationship(
        back_populates="meal_plan",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="FitnessGroceryItemRecord.sort_order",
    )


class FitnessMealRecord(Base):
    __tablename__ = "fitness_meals"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    meal_plan_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "fitness_meal_plans.id",
            name="fk_fitness_meals_meal_plan_id_fitness_meal_plans",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    day_number: Mapped[int] = mapped_column(Integer, nullable=False)
    meal_type: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    ingredients: Mapped[list[dict[str, str]]] = mapped_column(JSONB, nullable=False)
    instructions: Mapped[str] = mapped_column(Text, nullable=False)
    calories: Mapped[int] = mapped_column(Integer, nullable=False)
    protein_grams: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    carbs_grams: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    fat_grams: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    prep_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    meal_plan: Mapped[FitnessMealPlanRecord] = relationship(back_populates="meals")


class FitnessGroceryItemRecord(Base):
    __tablename__ = "fitness_grocery_items"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    meal_plan_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "fitness_meal_plans.id",
            name="fk_fitness_grocery_items_meal_plan_id_fitness_meal_plans",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    patient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "patients.id",
            name="fk_fitness_grocery_items_patient_id_patients",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    days: Mapped[list[int]] = mapped_column(JSONB, nullable=False)
    is_checked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    meal_plan: Mapped[FitnessMealPlanRecord] = relationship(back_populates="grocery_items")


class FitnessMealPhotoRecord(Base):
    __tablename__ = "fitness_meal_photos"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    patient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "patients.id",
            name="fk_fitness_meal_photos_patient_id_patients",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    mime_type: Mapped[str] = mapped_column(String(64), nullable=False)
    object_key: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    sha256_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    byte_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


def _to_float(val: Decimal | None) -> float | None:
    return None if val is None else float(val)


def _to_dec(val: float | None) -> Decimal | None:
    return None if val is None else Decimal(str(val))


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


class PostgresFitnessProfileRepository:
    async def get(self, session: AsyncSession, patient_id: OpaqueId) -> FitnessProfile | None:
        record = (
            await session.execute(
                select(FitnessProfileRecord).where(
                    FitnessProfileRecord.patient_id == patient_id.value
                )
            )
        ).scalar_one_or_none()
        if record is None:
            return None
        return FitnessProfile(
            patient_id=OpaqueId(record.patient_id),
            goal_choice=GoalChoice(record.goal_choice),
            diet_preference=DietType(record.diet_preference),
            intensity_choice=IntensityChoice(record.intensity_choice),
            target_weight_kg=_to_float(record.target_weight_kg),
            activity_multiplier=_to_float(record.activity_multiplier),
            water_goal_ml=record.water_goal_ml,
            step_goal=record.step_goal,
            glucose_unit=GlucoseUnit(record.glucose_unit),
            measurement_system=MeasurementSystem(record.measurement_system),
            caffeine_sensitivity=CaffeineSensitivity(record.caffeine_sensitivity),
            bedtime_hour=record.bedtime_hour,
            custom_calorie_goal=record.custom_calorie_goal,
            updated_at=_utc(record.updated_at),
        )

    async def save(self, session: AsyncSession, profile: FitnessProfile) -> FitnessProfile:
        now = profile.updated_at or utc_now()
        record = (
            await session.execute(
                select(FitnessProfileRecord).where(
                    FitnessProfileRecord.patient_id == profile.patient_id.value
                )
            )
        ).scalar_one_or_none()
        if record is None:
            record = FitnessProfileRecord(patient_id=profile.patient_id.value)
            session.add(record)
        record.goal_choice = profile.goal_choice.value
        record.diet_preference = profile.diet_preference.value
        record.intensity_choice = profile.intensity_choice.value
        record.target_weight_kg = _to_dec(profile.target_weight_kg)
        record.activity_multiplier = _to_dec(profile.activity_multiplier)
        record.water_goal_ml = profile.water_goal_ml
        record.step_goal = profile.step_goal
        record.glucose_unit = profile.glucose_unit.value
        record.measurement_system = profile.measurement_system.value
        record.caffeine_sensitivity = profile.caffeine_sensitivity.value
        record.bedtime_hour = profile.bedtime_hour
        record.custom_calorie_goal = profile.custom_calorie_goal
        record.updated_at = now
        await session.flush()
        return profile


class PostgresFitnessEntryRepository:
    def _to_domain(self, rec: FitnessEntryRecord) -> FitnessEntry:
        return FitnessEntry(
            entry_id=OpaqueId(rec.id),
            patient_id=OpaqueId(rec.patient_id),
            local_date=rec.local_date,
            measured_at=_utc(rec.measured_at),
            entry_type=FitnessEntryType(rec.entry_type),
            title=rec.title,
            meal_type=None if rec.meal_type is None else MealType(rec.meal_type),
            notes=rec.notes,
            photo_id=None if rec.photo_id is None else OpaqueId(rec.photo_id),
            calories=_to_float(rec.calories),
            protein_grams=_to_float(rec.protein_grams),
            carbs_grams=_to_float(rec.carbs_grams),
            fat_grams=_to_float(rec.fat_grams),
            fiber_grams=_to_float(rec.fiber_grams),
            exercise_type=rec.exercise_type,
            exercise_duration_minutes=rec.exercise_duration_minutes,
            water_ml=rec.water_ml,
            sleep_hours=_to_float(rec.sleep_hours),
            sleep_quality=rec.sleep_quality,
            stress_level=rec.stress_level,
            steps=rec.steps,
            glucose_value=_to_float(rec.glucose_value),
            glucose_reading_type=rec.glucose_reading_type,
            insulin_units=_to_float(rec.insulin_units),
            insulin_type=rec.insulin_type,
            medication_name=rec.medication_name,
            medication_dosage=rec.medication_dosage,
            weight_kg=_to_float(rec.weight_kg),
            bp_systolic=rec.bp_systolic,
            bp_diastolic=rec.bp_diastolic,
            a1c_value=_to_float(rec.a1c_value),
            metadata=dict(rec.entry_metadata or {}),
            created_at=_utc(rec.created_at),
        )

    def _fill_record(self, rec: FitnessEntryRecord, entry: FitnessEntry) -> None:
        rec.local_date = entry.local_date
        rec.measured_at = _utc(entry.measured_at)
        rec.entry_type = entry.entry_type.value
        rec.meal_type = None if entry.meal_type is None else entry.meal_type.value
        rec.title = entry.title
        rec.notes = entry.notes
        rec.photo_id = None if entry.photo_id is None else entry.photo_id.value
        rec.calories = _to_dec(entry.calories)
        rec.protein_grams = _to_dec(entry.protein_grams)
        rec.carbs_grams = _to_dec(entry.carbs_grams)
        rec.fat_grams = _to_dec(entry.fat_grams)
        rec.fiber_grams = _to_dec(entry.fiber_grams)
        rec.exercise_type = entry.exercise_type
        rec.exercise_duration_minutes = entry.exercise_duration_minutes
        rec.water_ml = entry.water_ml
        rec.sleep_hours = _to_dec(entry.sleep_hours)
        rec.sleep_quality = entry.sleep_quality
        rec.stress_level = entry.stress_level
        rec.steps = entry.steps
        rec.glucose_value = _to_dec(entry.glucose_value)
        rec.glucose_reading_type = entry.glucose_reading_type
        rec.insulin_units = _to_dec(entry.insulin_units)
        rec.insulin_type = entry.insulin_type
        rec.medication_name = entry.medication_name
        rec.medication_dosage = entry.medication_dosage
        rec.weight_kg = _to_dec(entry.weight_kg)
        rec.bp_systolic = entry.bp_systolic
        rec.bp_diastolic = entry.bp_diastolic
        rec.a1c_value = _to_dec(entry.a1c_value)
        rec.entry_metadata = dict(entry.metadata)

    async def add(self, session: AsyncSession, entry: FitnessEntry) -> FitnessEntry:
        rec = FitnessEntryRecord(
            id=entry.entry_id.value,
            patient_id=entry.patient_id.value,
            created_at=_utc(entry.created_at or utc_now()),
            local_date=entry.local_date,
            measured_at=_utc(entry.measured_at),
            entry_type=entry.entry_type.value,
            title=entry.title,
        )
        self._fill_record(rec, entry)
        session.add(rec)
        await session.flush()
        return self._to_domain(rec)

    async def get_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, entry_id: OpaqueId
    ) -> FitnessEntry | None:
        rec = (
            await session.execute(
                select(FitnessEntryRecord).where(
                    FitnessEntryRecord.id == entry_id.value,
                    FitnessEntryRecord.patient_id == patient_id.value,
                )
            )
        ).scalar_one_or_none()
        return None if rec is None else self._to_domain(rec)

    async def list_for_date(
        self, session: AsyncSession, *, patient_id: OpaqueId, local_date: date
    ) -> tuple[FitnessEntry, ...]:
        rows = (
            (
                await session.execute(
                    select(FitnessEntryRecord)
                    .where(
                        FitnessEntryRecord.patient_id == patient_id.value,
                        FitnessEntryRecord.local_date == local_date,
                    )
                    .order_by(
                        FitnessEntryRecord.measured_at.desc(), FitnessEntryRecord.created_at.desc()
                    )
                )
            )
            .scalars()
            .all()
        )
        return tuple(self._to_domain(row) for row in rows)

    async def list_recent(
        self, session: AsyncSession, *, patient_id: OpaqueId, limit: int = 50
    ) -> tuple[FitnessEntry, ...]:
        rows = (
            (
                await session.execute(
                    select(FitnessEntryRecord)
                    .where(FitnessEntryRecord.patient_id == patient_id.value)
                    .order_by(
                        FitnessEntryRecord.measured_at.desc(), FitnessEntryRecord.created_at.desc()
                    )
                    .limit(limit)
                )
            )
            .scalars()
            .all()
        )
        return tuple(self._to_domain(row) for row in rows)

    async def list_logged_dates(
        self,
        session: AsyncSession,
        *,
        patient_id: OpaqueId,
        start_date: date,
        end_date: date,
    ) -> tuple[date, ...]:
        rows = (
            (
                await session.execute(
                    select(FitnessEntryRecord.local_date)
                    .where(
                        FitnessEntryRecord.patient_id == patient_id.value,
                        FitnessEntryRecord.local_date >= start_date,
                        FitnessEntryRecord.local_date <= end_date,
                    )
                    .distinct()
                    .order_by(FitnessEntryRecord.local_date)
                )
            )
            .scalars()
            .all()
        )
        return tuple(rows)

    async def update(self, session: AsyncSession, entry: FitnessEntry) -> FitnessEntry:
        rec = (
            await session.execute(
                select(FitnessEntryRecord).where(
                    FitnessEntryRecord.id == entry.entry_id.value,
                    FitnessEntryRecord.patient_id == entry.patient_id.value,
                )
            )
        ).scalar_one_or_none()
        if rec is None:
            raise KeyError("fitness entry not found")
        self._fill_record(rec, entry)
        await session.flush()
        return self._to_domain(rec)

    async def delete_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, entry_id: OpaqueId
    ) -> bool:
        res = await session.execute(
            delete(FitnessEntryRecord).where(
                FitnessEntryRecord.id == entry_id.value,
                FitnessEntryRecord.patient_id == patient_id.value,
            )
        )
        return (getattr(res, "rowcount", 0) or 0) > 0


class PostgresMealPlanRepository:
    def _to_domain(self, rec: FitnessMealPlanRecord) -> FitnessMealPlan:
        return FitnessMealPlan(
            plan_id=OpaqueId(rec.id),
            patient_id=OpaqueId(rec.patient_id),
            name=rec.name,
            diet_type=DietType(rec.diet_type),
            duration_days=rec.duration_days,
            target_daily_calories=rec.target_daily_calories,
            macro_ratios=dict(rec.macro_ratios),
            created_at=_utc(rec.created_at),
            meals=tuple(
                FitnessMeal(
                    meal_id=OpaqueId(meal.id),
                    day_number=meal.day_number,
                    meal_type=MealType(meal.meal_type),
                    name=meal.name,
                    description=meal.description,
                    ingredients=tuple(dict(item) for item in meal.ingredients),
                    instructions=meal.instructions,
                    calories=meal.calories,
                    protein_grams=float(meal.protein_grams),
                    carbs_grams=float(meal.carbs_grams),
                    fat_grams=float(meal.fat_grams),
                    prep_minutes=meal.prep_minutes,
                    sort_order=meal.sort_order,
                )
                for meal in rec.meals
            ),
            grocery_items=tuple(
                FitnessGroceryItem(
                    item_id=OpaqueId(item.id),
                    meal_plan_id=OpaqueId(item.meal_plan_id),
                    patient_id=OpaqueId(item.patient_id),
                    name=item.name,
                    quantity=item.quantity,
                    category=GroceryCategory(item.category),
                    days=tuple(int(day) for day in item.days),
                    is_checked=item.is_checked,
                    sort_order=item.sort_order,
                )
                for item in rec.grocery_items
            ),
        )

    async def add(self, session: AsyncSession, plan: FitnessMealPlan) -> FitnessMealPlan:
        rec = FitnessMealPlanRecord(
            id=plan.plan_id.value,
            patient_id=plan.patient_id.value,
            name=plan.name,
            diet_type=plan.diet_type.value,
            duration_days=plan.duration_days,
            target_daily_calories=plan.target_daily_calories,
            macro_ratios=dict(plan.macro_ratios),
            created_at=_utc(plan.created_at),
            meals=[
                FitnessMealRecord(
                    id=meal.meal_id.value,
                    meal_plan_id=plan.plan_id.value,
                    day_number=meal.day_number,
                    meal_type=meal.meal_type.value,
                    name=meal.name,
                    description=meal.description,
                    ingredients=[dict(ing) for ing in meal.ingredients],
                    instructions=meal.instructions,
                    calories=meal.calories,
                    protein_grams=Decimal(str(meal.protein_grams)),
                    carbs_grams=Decimal(str(meal.carbs_grams)),
                    fat_grams=Decimal(str(meal.fat_grams)),
                    prep_minutes=meal.prep_minutes,
                    sort_order=meal.sort_order,
                )
                for meal in plan.meals
            ],
            grocery_items=[
                FitnessGroceryItemRecord(
                    id=item.item_id.value,
                    meal_plan_id=plan.plan_id.value,
                    patient_id=plan.patient_id.value,
                    name=item.name,
                    quantity=item.quantity,
                    category=item.category.value,
                    days=list(item.days),
                    is_checked=item.is_checked,
                    sort_order=item.sort_order,
                )
                for item in plan.grocery_items
            ],
        )
        session.add(rec)
        await session.flush()
        return self._to_domain(rec)

    async def list_for_patient(
        self, session: AsyncSession, *, patient_id: OpaqueId
    ) -> tuple[FitnessMealPlan, ...]:
        rows = (
            (
                await session.execute(
                    select(FitnessMealPlanRecord)
                    .options(
                        selectinload(FitnessMealPlanRecord.meals),
                        selectinload(FitnessMealPlanRecord.grocery_items),
                    )
                    .where(FitnessMealPlanRecord.patient_id == patient_id.value)
                    .order_by(FitnessMealPlanRecord.created_at.desc())
                )
            )
            .scalars()
            .all()
        )
        return tuple(self._to_domain(row) for row in rows)

    async def get_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, plan_id: OpaqueId
    ) -> FitnessMealPlan | None:
        row = (
            await session.execute(
                select(FitnessMealPlanRecord)
                .options(
                    selectinload(FitnessMealPlanRecord.meals),
                    selectinload(FitnessMealPlanRecord.grocery_items),
                )
                .where(
                    FitnessMealPlanRecord.id == plan_id.value,
                    FitnessMealPlanRecord.patient_id == patient_id.value,
                )
            )
        ).scalar_one_or_none()
        return None if row is None else self._to_domain(row)

    async def toggle_grocery_item(
        self,
        session: AsyncSession,
        *,
        patient_id: OpaqueId,
        item_id: OpaqueId,
        is_checked: bool,
    ) -> FitnessGroceryItem | None:
        item = (
            await session.execute(
                select(FitnessGroceryItemRecord).where(
                    FitnessGroceryItemRecord.id == item_id.value,
                    FitnessGroceryItemRecord.patient_id == patient_id.value,
                )
            )
        ).scalar_one_or_none()
        if item is None:
            return None
        item.is_checked = is_checked
        await session.flush()
        return FitnessGroceryItem(
            item_id=OpaqueId(item.id),
            meal_plan_id=OpaqueId(item.meal_plan_id),
            patient_id=OpaqueId(item.patient_id),
            name=item.name,
            quantity=item.quantity,
            category=GroceryCategory(item.category),
            days=tuple(int(d) for d in item.days),
            is_checked=item.is_checked,
            sort_order=item.sort_order,
        )


class PostgresMealPhotoRepository:
    async def add(
        self,
        session: AsyncSession,
        *,
        photo_id: OpaqueId,
        patient_id: OpaqueId,
        mime_type: str,
        object_key: str,
        sha256_digest: str,
        byte_size: int,
    ) -> None:
        session.add(
            FitnessMealPhotoRecord(
                id=photo_id.value,
                patient_id=patient_id.value,
                mime_type=mime_type,
                object_key=object_key,
                sha256_digest=sha256_digest,
                byte_size=byte_size,
                created_at=utc_now(),
            )
        )
        await session.flush()

    async def get_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, photo_id: OpaqueId
    ) -> tuple[str, str] | None:
        row = (
            await session.execute(
                select(FitnessMealPhotoRecord).where(
                    FitnessMealPhotoRecord.id == photo_id.value,
                    FitnessMealPhotoRecord.patient_id == patient_id.value,
                )
            )
        ).scalar_one_or_none()
        return None if row is None else (row.object_key, row.mime_type)


@dataclass(frozen=True, slots=True)
class ValidatedMealPhoto:
    mime_type: str
    extension: str
    sha256_digest: str
    content: bytes


def validate_meal_photo(*, claimed_mime_type: str, content: bytes) -> ValidatedMealPhoto:
    """Validate meal photo magic bytes and max upload size."""
    if not content or len(content) > MAX_MEAL_PHOTO_BYTES:
        raise ValueError("Meal photo must be non-empty and at most 5 MiB.")
    mime = claimed_mime_type.lower().strip()
    if mime == "image/jpeg" and content.startswith(b"\xff\xd8\xff"):
        ext = ".jpg"
    elif mime == "image/png" and content.startswith(b"\x89PNG\r\n\x1a\n"):
        ext = ".png"
    elif (
        mime == "image/webp"
        and len(content) >= 12
        and content[:4] == b"RIFF"
        and content[8:12] == b"WEBP"
    ):
        ext = ".webp"
    else:
        raise ValueError("Unsupported image format. Upload JPEG, PNG, or WebP.")
    return ValidatedMealPhoto(
        mime_type=mime,
        extension=ext,
        sha256_digest=hashlib.sha256(content).hexdigest(),
        content=content,
    )


def meal_photo_object_key(patient_id: OpaqueId, photo_id: OpaqueId, extension: str) -> ObjectKey:
    return ObjectKey(f"fitness-meal-photos/{patient_id}/{photo_id}{extension}")


class GeminiFitnessAssistant:
    """Optional Gemini Vision & structured meal planner bounded by timeout and consent."""

    def __init__(
        self,
        *,
        api_key: SecretStr | None,
        model: str | None,
        deadline_seconds: float = 20.0,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._deadline_seconds = deadline_seconds

    @property
    def configured(self) -> bool:
        return bool(self._api_key is not None and self._model and self._model.strip())

    async def analyze_meal(
        self,
        *,
        hint: str,
        image_bytes: bytes | None = None,
        image_mime: str | None = None,
        dietary_context: str = "",
    ) -> SnapMealAnalysis | None:
        if not self.configured or self._api_key is None or self._model is None:
            return None
        client: Any | None = None
        try:
            client = genai.Client(api_key=self._api_key.get_secret_value())
            prompt = (
                "Estimate nutrition facts accurately for wellness logging (not medical advice). "
                "Return strict JSON with keys: meal_name (str), "
                "meal_type (breakfast|lunch|dinner|snack), confidence (0..1 float), "
                "items (list of {name, portion, grams, calories, protein, carbs, fat, fiber}). "
                f"Meal note: {hint or 'Meal photo'}. {dietary_context}"
            )
            contents: list[Any] = [prompt]
            if image_bytes is not None and image_mime is not None:
                contents.append(types.Part.from_bytes(data=image_bytes, mime_type=image_mime))
            response = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=self._model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        temperature=0.1,
                        response_mime_type="application/json",
                        max_output_tokens=1200,
                    ),
                ),
                timeout=self._deadline_seconds,
            )
            raw_text = response.text
            if not isinstance(raw_text, str) or not raw_text.strip():
                return None
            data = json.loads(raw_text)
            raw_items = data.get("items") or []
            if not isinstance(raw_items, list) or not raw_items:
                return None
            items = tuple(
                FoodBreakdownItem(
                    name=str(item.get("name", "Meal item"))[:120],
                    portion=str(item.get("portion", "1 serving"))[:80],
                    grams=float(item.get("grams") or 150.0),
                    calories=max(0.0, float(item.get("calories") or 0.0)),
                    protein=max(0.0, float(item.get("protein") or 0.0)),
                    carbs=max(0.0, float(item.get("carbs") or 0.0)),
                    fat=max(0.0, float(item.get("fat") or 0.0)),
                    fiber=max(0.0, float(item.get("fiber") or 0.0)),
                    provenance="gemini_vision",
                )
                for item in raw_items[:10]
            )
            return SnapMealAnalysis(
                meal_name=str(data.get("meal_name") or hint or "Scanned meal")[:140],
                meal_type=str(data.get("meal_type")) if data.get("meal_type") else None,
                confidence=min(max(float(data.get("confidence") or 0.78), 0.1), 0.99),
                source="gemini_vision",
                items=items,
            )
        except Exception:
            return None
        finally:
            if client is not None:
                with suppress(Exception):
                    await client.aio.aclose()

    async def generate_meal_plan(
        self,
        *,
        diet_type: DietType,
        target_calories: int,
        duration_days: int,
        allergies: tuple[str, ...],
        conditions: tuple[str, ...],
    ) -> tuple[list[dict[str, object]], list[dict[str, object]]] | None:
        if not self.configured or self._api_key is None or self._model is None:
            return None
        client: Any | None = None
        try:
            client = genai.Client(api_key=self._api_key.get_secret_value())
            prompt = (
                f"Generate a practical {duration_days}-day {diet_type.value} meal plan "
                f"targeting ~{target_calories} kcal/day. "
                f"Avoid allergies: {', '.join(allergies) or 'none'}. "
                f"Wellness context: {', '.join(conditions) or 'general'}. "
                "Return strict JSON: {meals: [{day_number, meal_type, name, description, "
                "ingredients: [{name, quantity, category}], instructions, calories, "
                "protein_grams, carbs_grams, fat_grams, prep_minutes}], "
                "grocery_items: [{name, quantity, category, days: [int]}]}."
            )
            response = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=self._model,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        temperature=0.2,
                        response_mime_type="application/json",
                        max_output_tokens=2400,
                    ),
                ),
                timeout=self._deadline_seconds,
            )
            raw_text = response.text
            if not isinstance(raw_text, str) or not raw_text.strip():
                return None
            data = json.loads(raw_text)
            meals = data.get("meals")
            groceries = data.get("grocery_items")
            if not isinstance(meals, list) or not meals or not isinstance(groceries, list):
                return None
            return meals, groceries
        except Exception:
            return None
        finally:
            if client is not None:
                with suppress(Exception):
                    await client.aio.aclose()
