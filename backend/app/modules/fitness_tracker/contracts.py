"""Application, repository, and AI-assistant contracts for Fitness Tracker."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.fitness_tracker.domain import (
    DailyTotals,
    DailyWellnessSummary,
    DietType,
    FitnessEntry,
    FitnessGroceryItem,
    FitnessMealPlan,
    FitnessProfile,
    FoodBreakdownItem,
    MetabolicOverview,
)
from app.shared.types import OpaqueId


@dataclass(frozen=True, slots=True)
class ClinicalContextSummary:
    allergies: tuple[str, ...]
    conditions: tuple[str, ...]
    medications: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class FitnessDayOverview:
    local_date: date
    today: date
    profile: FitnessProfile
    metabolic: MetabolicOverview
    totals: DailyTotals
    wellness: DailyWellnessSummary
    entries: tuple[FitnessEntry, ...]
    logged_dates: tuple[date, ...]
    clinical_context: ClinicalContextSummary
    ai_consent_active: bool
    ai_configured: bool


@dataclass(frozen=True, slots=True)
class SnapMealAnalysis:
    meal_name: str
    meal_type: str | None
    confidence: float
    source: str
    items: tuple[FoodBreakdownItem, ...]


@dataclass(frozen=True, slots=True)
class StoredMealPhoto:
    photo_id: OpaqueId
    mime_type: str
    content: bytes


class FitnessProfileRepository(Protocol):
    async def get(self, session: AsyncSession, patient_id: OpaqueId) -> FitnessProfile | None: ...
    async def save(self, session: AsyncSession, profile: FitnessProfile) -> FitnessProfile: ...


class FitnessEntryRepository(Protocol):
    async def add(self, session: AsyncSession, entry: FitnessEntry) -> FitnessEntry: ...
    async def get_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, entry_id: OpaqueId
    ) -> FitnessEntry | None: ...
    async def list_for_date(
        self, session: AsyncSession, *, patient_id: OpaqueId, local_date: date
    ) -> tuple[FitnessEntry, ...]: ...
    async def list_recent(
        self, session: AsyncSession, *, patient_id: OpaqueId, limit: int = 50
    ) -> tuple[FitnessEntry, ...]: ...
    async def list_logged_dates(
        self, session: AsyncSession, *, patient_id: OpaqueId, start_date: date, end_date: date
    ) -> tuple[date, ...]: ...
    async def update(self, session: AsyncSession, entry: FitnessEntry) -> FitnessEntry: ...
    async def delete_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, entry_id: OpaqueId
    ) -> bool: ...


class FitnessMealPlanRepository(Protocol):
    async def add(self, session: AsyncSession, plan: FitnessMealPlan) -> FitnessMealPlan: ...
    async def list_for_patient(
        self, session: AsyncSession, *, patient_id: OpaqueId
    ) -> tuple[FitnessMealPlan, ...]: ...
    async def get_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, plan_id: OpaqueId
    ) -> FitnessMealPlan | None: ...
    async def toggle_grocery_item(
        self,
        session: AsyncSession,
        *,
        patient_id: OpaqueId,
        item_id: OpaqueId,
        is_checked: bool,
    ) -> FitnessGroceryItem | None: ...


class FitnessMealPhotoRepository(Protocol):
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
    ) -> None: ...
    async def get_owned(
        self, session: AsyncSession, *, patient_id: OpaqueId, photo_id: OpaqueId
    ) -> tuple[str, str] | None: ...


class FitnessAssistantPort(Protocol):
    @property
    def configured(self) -> bool: ...

    async def analyze_meal(
        self,
        *,
        hint: str,
        image_bytes: bytes | None = None,
        image_mime: str | None = None,
        dietary_context: str = "",
    ) -> SnapMealAnalysis | None: ...

    async def generate_meal_plan(
        self,
        *,
        diet_type: DietType,
        target_calories: int,
        duration_days: int,
        allergies: tuple[str, ...],
        conditions: tuple[str, ...],
    ) -> tuple[list[dict[str, object]], list[dict[str, object]]] | None: ...
