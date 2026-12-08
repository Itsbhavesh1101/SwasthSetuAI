"""Authenticated patient HTTP endpoints for Fitness Tracker."""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field
from starlette.datastructures import UploadFile

from app.api.security.authorization import get_actor_context, require_self_subject
from app.api.security.patient_authentication import PatientAuthenticator, authenticate_patient
from app.modules.fitness_tracker.application import (
    FITNESS_AI_NOTICE,
    FITNESS_AI_SCOPE,
    FitnessTrackerService,
)
from app.modules.fitness_tracker.contracts import FitnessDayOverview, SnapMealAnalysis
from app.modules.fitness_tracker.domain import (
    CaffeineSensitivity,
    DietType,
    FitnessEntry,
    FitnessEntryType,
    FitnessGroceryItem,
    FitnessMealPlan,
    FitnessProfile,
    FoodBreakdownItem,
    GlucoseUnit,
    GoalChoice,
    IntensityChoice,
    MealType,
    MeasurementSystem,
    infer_meal_type,
)
from app.modules.fitness_tracker.infrastructure import MAX_MEAL_PHOTO_BYTES
from app.modules.identity.authorization import PATIENT_READ_SELF, PATIENT_WRITE_SELF
from app.shared.errors import ApplicationError, ErrorCode
from app.shared.types import OpaqueId


class FitnessProfilePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    goal_choice: GoalChoice = GoalChoice.MAINTAIN_HEALTH
    diet_preference: DietType = DietType.BALANCED
    intensity_choice: IntensityChoice = IntensityChoice.BALANCED
    target_weight_kg: float | None = Field(default=None, ge=25, le=400)
    activity_multiplier: float | None = Field(default=None, ge=1.0, le=2.5)
    water_goal_ml: int = Field(default=2000, ge=500, le=8000)
    step_goal: int = Field(default=10000, ge=1000, le=50000)
    glucose_unit: GlucoseUnit = GlucoseUnit.MG_DL
    measurement_system: MeasurementSystem = MeasurementSystem.METRIC
    caffeine_sensitivity: CaffeineSensitivity = CaffeineSensitivity.NORMAL
    bedtime_hour: int = Field(default=23, ge=0, le=23)
    custom_calorie_goal: int | None = Field(default=None, ge=1200, le=6000)


class FitnessProfileResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    goal_choice: GoalChoice
    diet_preference: DietType
    intensity_choice: IntensityChoice
    target_weight_kg: float | None
    activity_multiplier: float | None
    water_goal_ml: int
    step_goal: int
    glucose_unit: GlucoseUnit
    measurement_system: MeasurementSystem
    caffeine_sensitivity: CaffeineSensitivity
    bedtime_hour: int
    custom_calorie_goal: int | None


class NutritionGoalsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    calories: int
    protein: int
    carbs: int
    fat: int
    fiber: int


class CaffeineLimitResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    limit_mg: int
    general_max_mg: int
    cutoff_hour: int
    bedtime_hour: int
    has_caution_context: bool
    caution_conditions: tuple[str, ...]
    reasons: tuple[str, ...]


class MetabolicOverviewResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    weight_kg: float | None
    height_cm: float | None
    age_years: int | None
    administrative_sex: str | None
    pregnancy_status: str | None
    bmi: float | None
    bmr: float | None
    tdee: float | None
    activity_multiplier: float
    goals: NutritionGoalsResponse | None
    caffeine_limit: CaffeineLimitResponse | None


class DailyTotalsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    calories: float
    protein_grams: float
    carbs_grams: float
    fat_grams: float
    fiber_grams: float


class DailyWellnessResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sleep_hours: float | None
    sleep_quality: int | None
    stress_level: int | None
    steps: int
    step_goal: int
    water_ml: int
    water_goal_ml: int
    exercise_minutes: int
    caffeine_mg: float


class ClinicalContextResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    allergies: tuple[str, ...]
    conditions: tuple[str, ...]
    medications: tuple[str, ...]


class FitnessEntryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entry_id: UUID
    patient_id: UUID
    local_date: date
    measured_at: datetime
    entry_type: FitnessEntryType
    title: str
    meal_type: MealType | None
    notes: str | None
    photo_id: UUID | None
    calories: float | None
    protein_grams: float | None
    carbs_grams: float | None
    fat_grams: float | None
    fiber_grams: float | None
    exercise_type: str | None
    exercise_duration_minutes: int | None
    water_ml: int | None
    sleep_hours: float | None
    sleep_quality: int | None
    stress_level: int | None
    steps: int | None
    glucose_value: float | None
    glucose_reading_type: str | None
    insulin_units: float | None
    insulin_type: str | None
    medication_name: str | None
    medication_dosage: str | None
    weight_kg: float | None
    bp_systolic: int | None
    bp_diastolic: int | None
    a1c_value: float | None
    metadata: dict[str, object]
    created_at: datetime | None


class FitnessOverviewResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    local_date: date
    today: date
    profile: FitnessProfileResponse
    metabolic: MetabolicOverviewResponse
    totals: DailyTotalsResponse
    wellness: DailyWellnessResponse
    entries: tuple[FitnessEntryResponse, ...]
    logged_dates: tuple[date, ...]
    clinical_context: ClinicalContextResponse
    ai_consent_active: bool
    ai_configured: bool
    notice_version: str = str(FITNESS_AI_NOTICE)
    scope: tuple[str, ...] = FITNESS_AI_SCOPE.values


class CreateFitnessEntryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    local_date: date | None = None
    measured_at: datetime | None = None
    entry_type: FitnessEntryType
    title: str = Field(min_length=1, max_length=160)
    meal_type: MealType | None = None
    notes: str | None = Field(default=None, max_length=1000)
    photo_id: UUID | None = None
    calories: float | None = Field(default=None, ge=0, le=10000)
    protein_grams: float | None = Field(default=None, ge=0, le=1000)
    carbs_grams: float | None = Field(default=None, ge=0, le=1000)
    fat_grams: float | None = Field(default=None, ge=0, le=1000)
    fiber_grams: float | None = Field(default=None, ge=0, le=500)
    exercise_type: str | None = Field(default=None, max_length=120)
    exercise_duration_minutes: int | None = Field(default=None, ge=0, le=1440)
    water_ml: int | None = Field(default=None, ge=0, le=10000)
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    sleep_quality: int | None = Field(default=None, ge=1, le=3)
    stress_level: int | None = Field(default=None, ge=1, le=3)
    steps: int | None = Field(default=None, ge=0, le=200000)
    glucose_value: float | None = Field(default=None, ge=10, le=1000)
    glucose_reading_type: str | None = Field(default=None, max_length=32)
    insulin_units: float | None = Field(default=None, ge=0, le=500)
    insulin_type: str | None = Field(default=None, max_length=32)
    medication_name: str | None = Field(default=None, max_length=120)
    medication_dosage: str | None = Field(default=None, max_length=64)
    weight_kg: float | None = Field(default=None, ge=1, le=700)
    bp_systolic: int | None = Field(default=None, ge=40, le=300)
    bp_diastolic: int | None = Field(default=None, ge=20, le=200)
    a1c_value: float | None = Field(default=None, ge=3, le=20)
    metadata: dict[str, object] = Field(default_factory=dict)
    sync_to_history: bool = False


class UpdateFitnessEntryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str | None = Field(default=None, min_length=1, max_length=160)
    meal_type: MealType | None = None
    notes: str | None = Field(default=None, max_length=1000)
    calories: float | None = Field(default=None, ge=0, le=10000)
    protein_grams: float | None = Field(default=None, ge=0, le=1000)
    carbs_grams: float | None = Field(default=None, ge=0, le=1000)
    fat_grams: float | None = Field(default=None, ge=0, le=1000)
    fiber_grams: float | None = Field(default=None, ge=0, le=500)
    exercise_type: str | None = Field(default=None, max_length=120)
    exercise_duration_minutes: int | None = Field(default=None, ge=0, le=1440)
    water_ml: int | None = Field(default=None, ge=0, le=10000)
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    sleep_quality: int | None = Field(default=None, ge=1, le=3)
    stress_level: int | None = Field(default=None, ge=1, le=3)
    steps: int | None = Field(default=None, ge=0, le=200000)
    glucose_value: float | None = Field(default=None, ge=10, le=1000)
    glucose_reading_type: str | None = Field(default=None, max_length=32)
    weight_kg: float | None = Field(default=None, ge=1, le=700)
    bp_systolic: int | None = Field(default=None, ge=40, le=300)
    bp_diastolic: int | None = Field(default=None, ge=20, le=200)
    a1c_value: float | None = Field(default=None, ge=3, le=20)
    metadata: dict[str, object] | None = None


class WaterIntakeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    local_date: date | None = None
    water_ml: int = Field(ge=50, le=5000)


class DailyCheckInRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    local_date: date | None = None
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    sleep_quality: int | None = Field(default=None, ge=1, le=3)
    stress_level: int | None = Field(default=None, ge=1, le=3)
    steps: int | None = Field(default=None, ge=0, le=200000)


class MealPhotoUploadResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    photo_id: UUID


class AnalyzeSnapMealRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    description: str = Field(default="", max_length=600)
    photo_id: UUID | None = None
    use_ai: bool = False


class EstimateFoodItemRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=200)


class FoodBreakdownItemResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    portion: str | None
    grams: float | None
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float
    provenance: str


class SnapAnalyzeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    meal_name: str
    meal_type: str | None
    confidence: float
    source: str
    items: tuple[FoodBreakdownItemResponse, ...]


class CreateMealPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, max_length=160)
    diet_type: DietType = DietType.BALANCED
    target_daily_calories: int = Field(default=2000, ge=1200, le=5000)
    duration_days: int = Field(default=3, ge=1, le=7)
    use_ai: bool = False


class FitnessMealResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    meal_id: UUID
    day_number: int
    meal_type: MealType
    name: str
    description: str
    ingredients: tuple[dict[str, str], ...]
    instructions: str
    calories: int
    protein_grams: float
    carbs_grams: float
    fat_grams: float
    prep_minutes: int
    sort_order: int


class GroceryItemResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item_id: UUID
    meal_plan_id: UUID
    name: str
    quantity: str
    category: str
    days: tuple[int, ...]
    is_checked: bool
    sort_order: int


class MealPlanResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    plan_id: UUID
    name: str
    diet_type: DietType
    duration_days: int
    target_daily_calories: int
    macro_ratios: dict[str, int]
    meals: tuple[FitnessMealResponse, ...]
    grocery_items: tuple[GroceryItemResponse, ...]
    created_at: datetime


class MealPlanListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: tuple[MealPlanResponse, ...]


class FitnessEntryListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: tuple[FitnessEntryResponse, ...]


class ToggleGroceryItemRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_checked: bool


class PrivacyConsentResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: bool
    notice_version: str = str(FITNESS_AI_NOTICE)
    scope: tuple[str, ...] = FITNESS_AI_SCOPE.values


def _entry_view(entry: FitnessEntry) -> FitnessEntryResponse:
    return FitnessEntryResponse(
        entry_id=entry.entry_id.value,
        patient_id=entry.patient_id.value,
        local_date=entry.local_date,
        measured_at=entry.measured_at,
        entry_type=entry.entry_type,
        title=entry.title,
        meal_type=entry.meal_type,
        notes=entry.notes,
        photo_id=None if entry.photo_id is None else entry.photo_id.value,
        calories=entry.calories,
        protein_grams=entry.protein_grams,
        carbs_grams=entry.carbs_grams,
        fat_grams=entry.fat_grams,
        fiber_grams=entry.fiber_grams,
        exercise_type=entry.exercise_type,
        exercise_duration_minutes=entry.exercise_duration_minutes,
        water_ml=entry.water_ml,
        sleep_hours=entry.sleep_hours,
        sleep_quality=entry.sleep_quality,
        stress_level=entry.stress_level,
        steps=entry.steps,
        glucose_value=entry.glucose_value,
        glucose_reading_type=entry.glucose_reading_type,
        insulin_units=entry.insulin_units,
        insulin_type=entry.insulin_type,
        medication_name=entry.medication_name,
        medication_dosage=entry.medication_dosage,
        weight_kg=entry.weight_kg,
        bp_systolic=entry.bp_systolic,
        bp_diastolic=entry.bp_diastolic,
        a1c_value=entry.a1c_value,
        metadata=entry.metadata,
        created_at=entry.created_at,
    )


def _grocery_view(item: FitnessGroceryItem) -> GroceryItemResponse:
    return GroceryItemResponse(
        item_id=item.item_id.value,
        meal_plan_id=item.meal_plan_id.value,
        name=item.name,
        quantity=item.quantity,
        category=item.category.value,
        days=item.days,
        is_checked=item.is_checked,
        sort_order=item.sort_order,
    )


def _plan_view(plan: FitnessMealPlan) -> MealPlanResponse:
    return MealPlanResponse(
        plan_id=plan.plan_id.value,
        name=plan.name,
        diet_type=plan.diet_type,
        duration_days=plan.duration_days,
        target_daily_calories=plan.target_daily_calories,
        macro_ratios=plan.macro_ratios,
        meals=tuple(
            FitnessMealResponse(
                meal_id=m.meal_id.value,
                day_number=m.day_number,
                meal_type=m.meal_type,
                name=m.name,
                description=m.description,
                ingredients=m.ingredients,
                instructions=m.instructions,
                calories=m.calories,
                protein_grams=m.protein_grams,
                carbs_grams=m.carbs_grams,
                fat_grams=m.fat_grams,
                prep_minutes=m.prep_minutes,
                sort_order=m.sort_order,
            )
            for m in plan.meals
        ),
        grocery_items=tuple(_grocery_view(g) for g in plan.grocery_items),
        created_at=plan.created_at,
    )


def _overview_view(ov: FitnessDayOverview) -> FitnessOverviewResponse:
    p = ov.profile
    m = ov.metabolic
    return FitnessOverviewResponse(
        local_date=ov.local_date,
        today=ov.today,
        profile=FitnessProfileResponse(
            goal_choice=p.goal_choice,
            diet_preference=p.diet_preference,
            intensity_choice=p.intensity_choice,
            target_weight_kg=p.target_weight_kg,
            activity_multiplier=p.activity_multiplier,
            water_goal_ml=p.water_goal_ml,
            step_goal=p.step_goal,
            glucose_unit=p.glucose_unit,
            measurement_system=p.measurement_system,
            caffeine_sensitivity=p.caffeine_sensitivity,
            bedtime_hour=p.bedtime_hour,
            custom_calorie_goal=p.custom_calorie_goal,
        ),
        metabolic=MetabolicOverviewResponse(
            weight_kg=m.weight_kg,
            height_cm=m.height_cm,
            age_years=m.age_years,
            administrative_sex=m.administrative_sex,
            pregnancy_status=m.pregnancy_status,
            bmi=m.bmi,
            bmr=m.bmr,
            tdee=m.tdee,
            activity_multiplier=m.activity_multiplier,
            goals=None
            if m.goals is None
            else NutritionGoalsResponse(
                calories=m.goals.calories,
                protein=m.goals.protein,
                carbs=m.goals.carbs,
                fat=m.goals.fat,
                fiber=m.goals.fiber,
            ),
            caffeine_limit=None
            if m.caffeine_limit is None
            else CaffeineLimitResponse(
                limit_mg=m.caffeine_limit.limit_mg,
                general_max_mg=m.caffeine_limit.general_max_mg,
                cutoff_hour=m.caffeine_limit.cutoff_hour,
                bedtime_hour=m.caffeine_limit.bedtime_hour,
                has_caution_context=m.caffeine_limit.has_caution_context,
                caution_conditions=m.caffeine_limit.caution_conditions,
                reasons=m.caffeine_limit.reasons,
            ),
        ),
        totals=DailyTotalsResponse(
            calories=ov.totals.calories,
            protein_grams=ov.totals.protein_grams,
            carbs_grams=ov.totals.carbs_grams,
            fat_grams=ov.totals.fat_grams,
            fiber_grams=ov.totals.fiber_grams,
        ),
        wellness=DailyWellnessResponse(
            sleep_hours=ov.wellness.sleep_hours,
            sleep_quality=ov.wellness.sleep_quality,
            stress_level=ov.wellness.stress_level,
            steps=ov.wellness.steps,
            step_goal=ov.wellness.step_goal,
            water_ml=ov.wellness.water_ml,
            water_goal_ml=ov.wellness.water_goal_ml,
            exercise_minutes=ov.wellness.exercise_minutes,
            caffeine_mg=ov.wellness.caffeine_mg,
        ),
        entries=tuple(_entry_view(e) for e in ov.entries),
        logged_dates=ov.logged_dates,
        clinical_context=ClinicalContextResponse(
            allergies=ov.clinical_context.allergies,
            conditions=ov.clinical_context.conditions,
            medications=ov.clinical_context.medications,
        ),
        ai_consent_active=ov.ai_consent_active,
        ai_configured=ov.ai_configured,
    )


def _item_view(item: FoodBreakdownItem) -> FoodBreakdownItemResponse:
    return FoodBreakdownItemResponse(
        name=item.name,
        portion=item.portion,
        grams=item.grams,
        calories=item.calories,
        protein=item.protein,
        carbs=item.carbs,
        fat=item.fat,
        fiber=item.fiber,
        provenance=item.provenance,
    )


def _snap_view(snap: SnapMealAnalysis) -> SnapAnalyzeResponse:
    return SnapAnalyzeResponse(
        meal_name=snap.meal_name,
        meal_type=snap.meal_type,
        confidence=snap.confidence,
        source=snap.source,
        items=tuple(_item_view(i) for i in snap.items),
    )


def build_fitness_tracker_router(
    *,
    service: FitnessTrackerService,
    authenticator: PatientAuthenticator,
) -> APIRouter:
    async def require_patient(
        request: Request,
        authorization: Annotated[str | None, Header()] = None,
    ) -> None:
        await authenticate_patient(request, authorization, authenticator=authenticator)

    router = APIRouter(
        prefix="/patients/{patient_id}/fitness",
        tags=["fitness-tracker"],
        dependencies=[Depends(require_patient)],
    )

    def _actor_id(request: Request) -> OpaqueId:
        actor = get_actor_context(request)
        if not actor.is_authenticated or actor.actor_id is None:
            raise ApplicationError(
                code=ErrorCode.AUTHENTICATION_REQUIRED,
                message="A valid patient account is required.",
            )
        return actor.actor_id

    @router.get(
        "/overview",
        response_model=FitnessOverviewResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def get_overview(
        patient_id: UUID,
        request: Request,
        response: Response,
        target_date: Annotated[date | None, Query(alias="date")] = None,
    ) -> FitnessOverviewResponse:
        response.headers["Cache-Control"] = "no-store"
        overview = await service.get_day_overview(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            target_date=target_date,
        )
        return _overview_view(overview)

    @router.patch(
        "/profile",
        response_model=FitnessProfileResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def update_profile(
        patient_id: UUID,
        payload: FitnessProfilePayload,
        response: Response,
    ) -> FitnessProfileResponse:
        response.headers["Cache-Control"] = "no-store"
        saved = await service.save_profile(
            profile=FitnessProfile(
                patient_id=OpaqueId(patient_id),
                goal_choice=payload.goal_choice,
                diet_preference=payload.diet_preference,
                intensity_choice=payload.intensity_choice,
                target_weight_kg=payload.target_weight_kg,
                activity_multiplier=payload.activity_multiplier,
                water_goal_ml=payload.water_goal_ml,
                step_goal=payload.step_goal,
                glucose_unit=payload.glucose_unit,
                measurement_system=payload.measurement_system,
                caffeine_sensitivity=payload.caffeine_sensitivity,
                bedtime_hour=payload.bedtime_hour,
                custom_calorie_goal=payload.custom_calorie_goal,
            )
        )
        return FitnessProfileResponse(
            goal_choice=saved.goal_choice,
            diet_preference=saved.diet_preference,
            intensity_choice=saved.intensity_choice,
            target_weight_kg=saved.target_weight_kg,
            activity_multiplier=saved.activity_multiplier,
            water_goal_ml=saved.water_goal_ml,
            step_goal=saved.step_goal,
            glucose_unit=saved.glucose_unit,
            measurement_system=saved.measurement_system,
            caffeine_sensitivity=saved.caffeine_sensitivity,
            bedtime_hour=saved.bedtime_hour,
            custom_calorie_goal=saved.custom_calorie_goal,
        )

    @router.get(
        "/entries",
        response_model=FitnessEntryListResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def list_recent_entries(
        patient_id: UUID,
        response: Response,
        limit: Annotated[int, Query(ge=1, le=100)] = 40,
    ) -> FitnessEntryListResponse:
        response.headers["Cache-Control"] = "no-store"
        entries = await service.list_recent_entries(patient_id=OpaqueId(patient_id), limit=limit)
        return FitnessEntryListResponse(items=tuple(_entry_view(e) for e in entries))

    @router.get(
        "/entries/{entry_id}",
        response_model=FitnessEntryResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def get_entry(
        patient_id: UUID, entry_id: UUID, response: Response
    ) -> FitnessEntryResponse:
        response.headers["Cache-Control"] = "no-store"
        entry = await service.get_entry(
            patient_id=OpaqueId(patient_id), entry_id=OpaqueId(entry_id)
        )
        return _entry_view(entry)

    @router.post(
        "/entries",
        response_model=FitnessEntryResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def create_entry(
        patient_id: UUID,
        payload: CreateFitnessEntryRequest,
        request: Request,
        response: Response,
    ) -> FitnessEntryResponse:
        response.headers["Cache-Control"] = "no-store"
        now = datetime.now(UTC)
        measured = payload.measured_at.astimezone(UTC) if payload.measured_at else now
        local_date = payload.local_date or measured.date()
        meal_slot = (
            payload.meal_type or infer_meal_type(measured)
            if payload.entry_type is FitnessEntryType.FOOD
            else None
        )
        entry = FitnessEntry(
            entry_id=OpaqueId.new(),
            patient_id=OpaqueId(patient_id),
            local_date=local_date,
            measured_at=measured,
            entry_type=payload.entry_type,
            title=payload.title.strip(),
            meal_type=meal_slot,
            notes=payload.notes,
            photo_id=None if payload.photo_id is None else OpaqueId(payload.photo_id),
            calories=payload.calories,
            protein_grams=payload.protein_grams,
            carbs_grams=payload.carbs_grams,
            fat_grams=payload.fat_grams,
            fiber_grams=payload.fiber_grams,
            exercise_type=payload.exercise_type,
            exercise_duration_minutes=payload.exercise_duration_minutes,
            water_ml=payload.water_ml,
            sleep_hours=payload.sleep_hours,
            sleep_quality=payload.sleep_quality,
            stress_level=payload.stress_level,
            steps=payload.steps,
            glucose_value=payload.glucose_value,
            glucose_reading_type=payload.glucose_reading_type,
            insulin_units=payload.insulin_units,
            insulin_type=payload.insulin_type,
            medication_name=payload.medication_name,
            medication_dosage=payload.medication_dosage,
            weight_kg=payload.weight_kg,
            bp_systolic=payload.bp_systolic,
            bp_diastolic=payload.bp_diastolic,
            a1c_value=payload.a1c_value,
            metadata=dict(payload.metadata),
        )
        created = await service.create_entry(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            entry=entry,
            sync_to_history=payload.sync_to_history,
        )
        return _entry_view(created)

    @router.patch(
        "/entries/{entry_id}",
        response_model=FitnessEntryResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def update_entry(
        patient_id: UUID,
        entry_id: UUID,
        payload: UpdateFitnessEntryRequest,
        response: Response,
    ) -> FitnessEntryResponse:
        response.headers["Cache-Control"] = "no-store"
        existing = await service.get_entry(
            patient_id=OpaqueId(patient_id), entry_id=OpaqueId(entry_id)
        )
        updated = FitnessEntry(
            entry_id=existing.entry_id,
            patient_id=existing.patient_id,
            local_date=existing.local_date,
            measured_at=existing.measured_at,
            entry_type=existing.entry_type,
            title=payload.title if payload.title is not None else existing.title,
            meal_type=payload.meal_type if payload.meal_type is not None else existing.meal_type,
            notes=payload.notes if payload.notes is not None else existing.notes,
            photo_id=existing.photo_id,
            calories=payload.calories if payload.calories is not None else existing.calories,
            protein_grams=(
                payload.protein_grams
                if payload.protein_grams is not None
                else existing.protein_grams
            ),
            carbs_grams=(
                payload.carbs_grams if payload.carbs_grams is not None else existing.carbs_grams
            ),
            fat_grams=payload.fat_grams if payload.fat_grams is not None else existing.fat_grams,
            fiber_grams=(
                payload.fiber_grams if payload.fiber_grams is not None else existing.fiber_grams
            ),
            exercise_type=(
                payload.exercise_type
                if payload.exercise_type is not None
                else existing.exercise_type
            ),
            exercise_duration_minutes=(
                payload.exercise_duration_minutes
                if payload.exercise_duration_minutes is not None
                else existing.exercise_duration_minutes
            ),
            water_ml=payload.water_ml if payload.water_ml is not None else existing.water_ml,
            sleep_hours=(
                payload.sleep_hours if payload.sleep_hours is not None else existing.sleep_hours
            ),
            sleep_quality=(
                payload.sleep_quality
                if payload.sleep_quality is not None
                else existing.sleep_quality
            ),
            stress_level=(
                payload.stress_level if payload.stress_level is not None else existing.stress_level
            ),
            steps=payload.steps if payload.steps is not None else existing.steps,
            glucose_value=(
                payload.glucose_value
                if payload.glucose_value is not None
                else existing.glucose_value
            ),
            glucose_reading_type=(
                payload.glucose_reading_type
                if payload.glucose_reading_type is not None
                else existing.glucose_reading_type
            ),
            insulin_units=existing.insulin_units,
            insulin_type=existing.insulin_type,
            medication_name=existing.medication_name,
            medication_dosage=existing.medication_dosage,
            weight_kg=payload.weight_kg if payload.weight_kg is not None else existing.weight_kg,
            bp_systolic=(
                payload.bp_systolic if payload.bp_systolic is not None else existing.bp_systolic
            ),
            bp_diastolic=(
                payload.bp_diastolic if payload.bp_diastolic is not None else existing.bp_diastolic
            ),
            a1c_value=payload.a1c_value if payload.a1c_value is not None else existing.a1c_value,
            metadata=payload.metadata if payload.metadata is not None else existing.metadata,
            created_at=existing.created_at,
        )
        saved = await service.update_entry(entry=updated)
        return _entry_view(saved)

    @router.delete(
        "/entries/{entry_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def delete_entry(patient_id: UUID, entry_id: UUID, response: Response) -> None:
        response.headers["Cache-Control"] = "no-store"
        await service.delete_entry(patient_id=OpaqueId(patient_id), entry_id=OpaqueId(entry_id))

    @router.post(
        "/entries/water",
        response_model=FitnessEntryResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def log_water(
        patient_id: UUID,
        payload: WaterIntakeRequest,
        request: Request,
        response: Response,
    ) -> FitnessEntryResponse:
        response.headers["Cache-Control"] = "no-store"
        now = datetime.now(UTC)
        entry = FitnessEntry(
            entry_id=OpaqueId.new(),
            patient_id=OpaqueId(patient_id),
            local_date=payload.local_date or now.date(),
            measured_at=now,
            entry_type=FitnessEntryType.WATER,
            title=f"Water (+{payload.water_ml} ml)",
            water_ml=payload.water_ml,
        )
        created = await service.create_entry(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            entry=entry,
        )
        return _entry_view(created)

    @router.post(
        "/entries/check-in",
        response_model=FitnessEntryResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def log_check_in(
        patient_id: UUID,
        payload: DailyCheckInRequest,
        request: Request,
        response: Response,
    ) -> FitnessEntryResponse:
        response.headers["Cache-Control"] = "no-store"
        now = datetime.now(UTC)
        entry = FitnessEntry(
            entry_id=OpaqueId.new(),
            patient_id=OpaqueId(patient_id),
            local_date=payload.local_date or now.date(),
            measured_at=now,
            entry_type=FitnessEntryType.CHECK_IN,
            title="Daily Wellness Check-in",
            sleep_hours=payload.sleep_hours,
            sleep_quality=payload.sleep_quality,
            stress_level=payload.stress_level,
            steps=payload.steps,
        )
        created = await service.create_entry(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            entry=entry,
        )
        return _entry_view(created)

    @router.post(
        "/photos",
        response_model=MealPhotoUploadResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def upload_photo(
        patient_id: UUID, request: Request, response: Response
    ) -> MealPhotoUploadResponse:
        response.headers["Cache-Control"] = "no-store"
        try:
            async with request.form(
                max_files=1, max_fields=0, max_part_size=MAX_MEAL_PHOTO_BYTES + 1
            ) as form:
                if set(form) != {"file"} or not isinstance(form["file"], UploadFile):
                    raise ValueError("exactly one file part is required")
                upload = form["file"]
                content = await upload.read(MAX_MEAL_PHOTO_BYTES + 1)
                if len(content) > MAX_MEAL_PHOTO_BYTES:
                    raise ApplicationError(
                        code=ErrorCode.PAYLOAD_TOO_LARGE,
                        message="Meal photo must be 5 MiB or smaller.",
                    )
                mime_type = upload.content_type or ""
        except ApplicationError:
            raise
        except Exception as err:
            raise ApplicationError(
                code=ErrorCode.VALIDATION_ERROR,
                message="Invalid multipart upload payload.",
            ) from err
        photo_id = await service.upload_meal_photo(
            patient_id=OpaqueId(patient_id), mime_type=mime_type, content=content
        )
        return MealPhotoUploadResponse(photo_id=photo_id.value)

    @router.get(
        "/photos/{photo_id}",
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def read_photo(patient_id: UUID, photo_id: UUID) -> Response:
        stored = await service.read_meal_photo(
            patient_id=OpaqueId(patient_id), photo_id=OpaqueId(photo_id)
        )
        return Response(
            content=stored.content,
            media_type=stored.mime_type,
            headers={
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )

    @router.post(
        "/snap/analyze",
        response_model=SnapAnalyzeResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def analyze_snap_meal(
        patient_id: UUID,
        payload: AnalyzeSnapMealRequest,
        request: Request,
        response: Response,
    ) -> SnapAnalyzeResponse:
        response.headers["Cache-Control"] = "no-store"
        image_bytes: bytes | None = None
        image_mime: str | None = None
        if payload.photo_id is not None and payload.use_ai:
            stored = await service.read_meal_photo(
                patient_id=OpaqueId(patient_id), photo_id=OpaqueId(payload.photo_id)
            )
            image_bytes = stored.content
            image_mime = stored.mime_type
        analysis = await service.analyze_meal(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            description=payload.description,
            image_bytes=image_bytes,
            image_mime=image_mime,
            use_ai=payload.use_ai,
        )
        return _snap_view(analysis)

    @router.post(
        "/snap/estimate-item",
        response_model=FoodBreakdownItemResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def estimate_item(
        payload: EstimateFoodItemRequest, response: Response
    ) -> FoodBreakdownItemResponse:
        response.headers["Cache-Control"] = "no-store"
        return _item_view(service.estimate_food_item(text=payload.text))

    @router.get(
        "/meal-plans",
        response_model=MealPlanListResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def list_meal_plans(patient_id: UUID, response: Response) -> MealPlanListResponse:
        response.headers["Cache-Control"] = "no-store"
        plans = await service.list_meal_plans(patient_id=OpaqueId(patient_id))
        return MealPlanListResponse(items=tuple(_plan_view(p) for p in plans))

    @router.post(
        "/meal-plans",
        response_model=MealPlanResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def create_meal_plan(
        patient_id: UUID,
        payload: CreateMealPlanRequest,
        request: Request,
        response: Response,
    ) -> MealPlanResponse:
        response.headers["Cache-Control"] = "no-store"
        plan = await service.create_meal_plan(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            name=payload.name,
            diet_type=payload.diet_type,
            target_daily_calories=payload.target_daily_calories,
            duration_days=payload.duration_days,
            use_ai=payload.use_ai,
        )
        return _plan_view(plan)

    @router.post(
        "/meal-plans/{plan_id}/meals/{meal_id}/log",
        response_model=FitnessEntryResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def log_planned_meal(
        patient_id: UUID,
        plan_id: UUID,
        meal_id: UUID,
        request: Request,
        response: Response,
    ) -> FitnessEntryResponse:
        response.headers["Cache-Control"] = "no-store"
        entry = await service.log_planned_meal(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor_id(request),
            plan_id=OpaqueId(plan_id),
            meal_id=OpaqueId(meal_id),
        )
        return _entry_view(entry)

    @router.patch(
        "/grocery-items/{item_id}",
        response_model=GroceryItemResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def toggle_grocery_item(
        patient_id: UUID,
        item_id: UUID,
        payload: ToggleGroceryItemRequest,
        response: Response,
    ) -> GroceryItemResponse:
        response.headers["Cache-Control"] = "no-store"
        item = await service.toggle_grocery_item(
            patient_id=OpaqueId(patient_id),
            item_id=OpaqueId(item_id),
            is_checked=payload.is_checked,
        )
        return _grocery_view(item)

    @router.post(
        "/privacy-consent",
        response_model=PrivacyConsentResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def grant_privacy_consent(request: Request, response: Response) -> PrivacyConsentResponse:
        response.headers["Cache-Control"] = "no-store"
        active = await service.grant_ai_consent(actor_id=_actor_id(request))
        return PrivacyConsentResponse(active=active)

    @router.delete(
        "/privacy-consent",
        response_model=PrivacyConsentResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def revoke_privacy_consent(
        request: Request, response: Response
    ) -> PrivacyConsentResponse:
        response.headers["Cache-Control"] = "no-store"
        active = await service.revoke_ai_consent(actor_id=_actor_id(request))
        return PrivacyConsentResponse(active=active)

    return router
