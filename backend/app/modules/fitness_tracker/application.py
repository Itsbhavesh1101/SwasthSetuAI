"""Application orchestration for Fitness Tracker integrated into SwasthyaSetu."""

from __future__ import annotations

from collections.abc import Callable
from contextlib import suppress
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from app.modules.consent.application import ConsentService
from app.modules.consent.domain import (
    ConsentPurpose,
    ConsentScope,
    ConsentStatus,
    ConsentSubjectType,
    NoticeVersion,
    RevocationReason,
)
from app.modules.fitness_tracker.catalog import (
    build_offline_meal_breakdown,
    estimate_item_nutrition,
    generate_offline_meal_plan,
)
from app.modules.fitness_tracker.contracts import (
    ClinicalContextSummary,
    FitnessAssistantPort,
    FitnessDayOverview,
    FitnessEntryRepository,
    FitnessMealPhotoRepository,
    FitnessMealPlanRepository,
    FitnessProfileRepository,
    SnapMealAnalysis,
    StoredMealPhoto,
)
from app.modules.fitness_tracker.domain import (
    DIET_MACRO_SPLITS,
    DailyTotals,
    DailyWellnessSummary,
    DietType,
    FitnessEntry,
    FitnessEntryType,
    FitnessGroceryItem,
    FitnessMeal,
    FitnessMealPlan,
    FitnessProfile,
    FoodBreakdownItem,
    GroceryCategory,
    MealType,
    compute_metabolic_overview,
    infer_meal_type,
)
from app.modules.fitness_tracker.infrastructure import meal_photo_object_key, validate_meal_photo
from app.modules.patients.clinical import (
    AllergyRecord,
    FactType,
    MedicationRecord,
    MedicationStatus,
    Observation,
    Problem,
)
from app.modules.patients.contracts import (
    ListFactsCapability,
    ReadPatientCapability,
    WritePatientFactCapability,
)
from app.modules.provenance.domain import VerificationState
from app.shared.errors import ApplicationError, DependencyError, ErrorCode
from app.shared.persistence import DatabaseRuntime
from app.shared.storage import ObjectKey, ObjectNotFoundError, ObjectStorageError, ObjectStoragePort
from app.shared.types import OpaqueId, utc_now

FITNESS_AI_SCOPE = ConsentScope(("fitness_ai",))
FITNESS_AI_NOTICE = NoticeVersion("external-ai-v1")


def _to_num(value: object, default: float) -> float:
    return float(value) if isinstance(value, (int, float)) else default


def _compute_age_years(dob: date | None, explicit_age: int | None, today: date) -> int | None:
    if dob is not None:
        years = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        return max(0, years)
    return explicit_age


class FitnessTrackerService:
    """Own integrated nutrition, exercise, hydration, wellness, and meal-planning workflows."""

    def __init__(
        self,
        *,
        database: DatabaseRuntime | None,
        profiles: FitnessProfileRepository,
        entries: FitnessEntryRepository,
        meal_plans: FitnessMealPlanRepository,
        photos: FitnessMealPhotoRepository,
        photo_storage: ObjectStoragePort | None,
        patients: ReadPatientCapability,
        facts_reader: ListFactsCapability,
        facts_writer: WritePatientFactCapability,
        consent: ConsentService,
        assistant: FitnessAssistantPort,
        clock: Callable[[], datetime] = utc_now,
    ) -> None:
        self._database = database
        self._profiles = profiles
        self._entries = entries
        self._meal_plans = meal_plans
        self._photos = photos
        self._photo_storage = photo_storage
        self._patients = patients
        self._facts_reader = facts_reader
        self._facts_writer = facts_writer
        self._consent = consent
        self._assistant = assistant
        self._clock = clock

    def _require_db(self) -> DatabaseRuntime:
        if self._database is None:
            raise DependencyError(
                code=ErrorCode.DEPENDENCY_UNAVAILABLE,
                message="Database runtime is required for fitness tracking.",
            )
        return self._database

    async def _clinical_context(self, patient_id: OpaqueId) -> ClinicalContextSummary:
        page = await self._facts_reader.list_facts(patient_id=patient_id, limit=100)
        allergies: list[str] = []
        conditions: list[str] = []
        medications: list[str] = []
        for fact in page.items:
            if fact.verification_state in {
                VerificationState.SUPERSEDED,
                VerificationState.REJECTED,
            }:
                continue
            if isinstance(fact.value, AllergyRecord):
                allergies.append(fact.value.substance)
            elif isinstance(fact.value, Problem):
                conditions.append(fact.value.label)
            elif isinstance(fact.value, MedicationRecord):
                medications.append(fact.value.name)
        return ClinicalContextSummary(
            allergies=tuple(dict.fromkeys(allergies)),
            conditions=tuple(dict.fromkeys(conditions)),
            medications=tuple(dict.fromkeys(medications)),
        )

    async def has_ai_consent(self, *, actor_id: OpaqueId) -> bool:
        return await self._consent.has_active_consent(
            subject_type=ConsentSubjectType.ACTOR,
            subject_id=actor_id,
            purpose=ConsentPurpose.EXTERNAL_AI_PROCESSING,
            required_scope=FITNESS_AI_SCOPE,
            notice_version=FITNESS_AI_NOTICE,
        )

    async def grant_ai_consent(self, *, actor_id: OpaqueId) -> bool:
        if not await self.has_ai_consent(actor_id=actor_id):
            await self._consent.grant_consent(
                subject_type=ConsentSubjectType.ACTOR,
                subject_id=actor_id,
                actor_id=actor_id,
                purpose=ConsentPurpose.EXTERNAL_AI_PROCESSING,
                scope=FITNESS_AI_SCOPE,
                notice_version=FITNESS_AI_NOTICE,
            )
        return True

    async def revoke_ai_consent(self, *, actor_id: OpaqueId) -> bool:
        records = await self._consent.list_consents(
            subject_type=ConsentSubjectType.ACTOR,
            subject_id=actor_id,
            purpose=ConsentPurpose.EXTERNAL_AI_PROCESSING,
            status=ConsentStatus.GRANTED,
        )
        for record in records:
            if record.notice_version == FITNESS_AI_NOTICE and record.scope.covers(FITNESS_AI_SCOPE):
                await self._consent.revoke_consent(
                    consent_id=record.consent_id,
                    reason=RevocationReason("patient_withdrew"),
                )
        return False

    async def get_day_overview(
        self,
        *,
        patient_id: OpaqueId,
        actor_id: OpaqueId,
        target_date: date | None = None,
    ) -> FitnessDayOverview:
        database = self._require_db()
        today = self._clock().astimezone(UTC).date()
        local_date = target_date or today
        patient = await self._patients.get_patient(patient_id)
        clinical_context = await self._clinical_context(patient_id)
        ai_consent_active = await self.has_ai_consent(actor_id=actor_id)

        window_start = local_date - timedelta(days=14)
        window_end = max(today, local_date) + timedelta(days=2)

        async with database.transaction() as tx:
            saved_profile = await self._profiles.get(tx, patient_id)
            profile = saved_profile or FitnessProfile(patient_id=patient_id)
            entries = await self._entries.list_for_date(
                tx, patient_id=patient_id, local_date=local_date
            )
            logged_dates = await self._entries.list_logged_dates(
                tx, patient_id=patient_id, start_date=window_start, end_date=window_end
            )

        demographics = patient.demographics
        weight_kg = (
            float(demographics.weight_kg)
            if demographics and demographics.weight_kg is not None
            else None
        )
        height_cm = (
            float(demographics.height_cm)
            if demographics and demographics.height_cm is not None
            else None
        )
        age_years = (
            _compute_age_years(demographics.date_of_birth, demographics.age_years, today)
            if demographics
            else None
        )
        sex = demographics.administrative_sex if demographics else None
        pregnancy_status = demographics.pregnancy_status if demographics else None

        metabolic = compute_metabolic_overview(
            profile=profile,
            weight_kg=weight_kg,
            height_cm=height_cm,
            age_years=age_years,
            administrative_sex=sex,
            pregnancy_status=pregnancy_status,
            clinical_condition_labels=clinical_context.conditions,
        )

        calories = 0.0
        protein = 0.0
        carbs = 0.0
        fat = 0.0
        fiber = 0.0
        water_ml = 0
        exercise_minutes = 0
        steps = 0
        sleep_hours: float | None = None
        sleep_quality: int | None = None
        stress_level: int | None = None
        caffeine_mg = 0.0

        for entry in entries:
            if entry.entry_type is FitnessEntryType.FOOD:
                calories += entry.calories or 0.0
                protein += entry.protein_grams or 0.0
                carbs += entry.carbs_grams or 0.0
                fat += entry.fat_grams or 0.0
                fiber += entry.fiber_grams or 0.0
            if entry.water_ml is not None:
                water_ml += entry.water_ml
            if entry.exercise_duration_minutes is not None:
                exercise_minutes += entry.exercise_duration_minutes
            if entry.steps is not None:
                steps += entry.steps
            if entry.sleep_hours is not None and sleep_hours is None:
                sleep_hours = entry.sleep_hours
            if entry.sleep_quality is not None and sleep_quality is None:
                sleep_quality = entry.sleep_quality
            if entry.stress_level is not None and stress_level is None:
                stress_level = entry.stress_level
            raw_caf = entry.metadata.get("caffeine_mg")
            if isinstance(raw_caf, (int, float)):
                caffeine_mg += float(raw_caf)

        return FitnessDayOverview(
            local_date=local_date,
            today=today,
            profile=profile,
            metabolic=metabolic,
            totals=DailyTotals(
                calories=round(calories, 1),
                protein_grams=round(protein, 1),
                carbs_grams=round(carbs, 1),
                fat_grams=round(fat, 1),
                fiber_grams=round(fiber, 1),
            ),
            wellness=DailyWellnessSummary(
                sleep_hours=sleep_hours,
                sleep_quality=sleep_quality,
                stress_level=stress_level,
                steps=steps,
                step_goal=profile.step_goal,
                water_ml=water_ml,
                water_goal_ml=profile.water_goal_ml,
                exercise_minutes=exercise_minutes,
                caffeine_mg=round(caffeine_mg, 1),
            ),
            entries=entries,
            logged_dates=logged_dates,
            clinical_context=clinical_context,
            ai_consent_active=ai_consent_active,
            ai_configured=self._assistant.configured,
        )

    async def save_profile(self, *, profile: FitnessProfile) -> FitnessProfile:
        database = self._require_db()
        updated = FitnessProfile(
            patient_id=profile.patient_id,
            goal_choice=profile.goal_choice,
            diet_preference=profile.diet_preference,
            intensity_choice=profile.intensity_choice,
            target_weight_kg=profile.target_weight_kg,
            activity_multiplier=profile.activity_multiplier,
            water_goal_ml=profile.water_goal_ml,
            step_goal=profile.step_goal,
            glucose_unit=profile.glucose_unit,
            measurement_system=profile.measurement_system,
            caffeine_sensitivity=profile.caffeine_sensitivity,
            bedtime_hour=profile.bedtime_hour,
            custom_calorie_goal=profile.custom_calorie_goal,
            updated_at=self._clock().astimezone(UTC),
        )
        async with database.transaction() as tx:
            return await self._profiles.save(tx, updated)

    async def create_entry(
        self,
        *,
        patient_id: OpaqueId,
        actor_id: OpaqueId,
        entry: FitnessEntry,
        sync_to_history: bool = False,
    ) -> FitnessEntry:
        database = self._require_db()
        synced_ids: list[str] = []
        if sync_to_history:
            synced_ids = await self._sync_entry_to_history(
                patient_id=patient_id,
                actor_id=actor_id,
                entry=entry,
            )
        metadata = dict(entry.metadata)
        if synced_ids:
            metadata["synced_fact_ids"] = synced_ids
        persisted_entry = FitnessEntry(
            entry_id=entry.entry_id,
            patient_id=patient_id,
            local_date=entry.local_date,
            measured_at=entry.measured_at,
            entry_type=entry.entry_type,
            title=entry.title,
            meal_type=entry.meal_type,
            notes=entry.notes,
            photo_id=entry.photo_id,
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
            metadata=metadata,
            created_at=self._clock().astimezone(UTC),
        )
        async with database.transaction() as tx:
            return await self._entries.add(tx, persisted_entry)

    async def _sync_entry_to_history(
        self, *, patient_id: OpaqueId, actor_id: OpaqueId, entry: FitnessEntry
    ) -> list[str]:
        """Bridge vitals, blood glucose, and medications selectively into clinical_facts."""
        synced: list[str] = []
        measured = entry.measured_at.astimezone(UTC)
        if entry.entry_type is FitnessEntryType.GLUCOSE and entry.glucose_value is not None:
            label = f"Blood Glucose ({entry.glucose_reading_type or 'random'})"
            fact = await self._facts_writer.add_patient_fact(
                patient_id=patient_id,
                actor_id=actor_id,
                fact_type=FactType.OBSERVATION,
                value=Observation(
                    observation_type=label,
                    value=Decimal(str(entry.glucose_value)),
                    unit=str(entry.metadata.get("glucose_unit") or "mg/dL"),
                    verification_state=VerificationState.PATIENT_CONFIRMED,
                    effective_at=measured,
                ),
                effective_time=measured,
            )
            synced.append(str(fact.fact_id))
        elif entry.entry_type is FitnessEntryType.VITALS:
            if entry.weight_kg is not None:
                fact = await self._facts_writer.add_patient_fact(
                    patient_id=patient_id,
                    actor_id=actor_id,
                    fact_type=FactType.OBSERVATION,
                    value=Observation(
                        observation_type="Body Weight",
                        value=Decimal(str(entry.weight_kg)),
                        unit="kg",
                        verification_state=VerificationState.PATIENT_CONFIRMED,
                        effective_at=measured,
                    ),
                    effective_time=measured,
                )
                synced.append(str(fact.fact_id))
            if entry.bp_systolic is not None and entry.bp_diastolic is not None:
                fact = await self._facts_writer.add_patient_fact(
                    patient_id=patient_id,
                    actor_id=actor_id,
                    fact_type=FactType.OBSERVATION,
                    value=Observation(
                        observation_type="Blood Pressure",
                        value=f"{entry.bp_systolic}/{entry.bp_diastolic}",
                        unit="mmHg",
                        verification_state=VerificationState.PATIENT_CONFIRMED,
                        effective_at=measured,
                    ),
                    effective_time=measured,
                )
                synced.append(str(fact.fact_id))
            if entry.a1c_value is not None:
                fact = await self._facts_writer.add_patient_fact(
                    patient_id=patient_id,
                    actor_id=actor_id,
                    fact_type=FactType.OBSERVATION,
                    value=Observation(
                        observation_type="HbA1c",
                        value=Decimal(str(entry.a1c_value)),
                        unit="%",
                        verification_state=VerificationState.PATIENT_CONFIRMED,
                        effective_at=measured,
                    ),
                    effective_time=measured,
                )
                synced.append(str(fact.fact_id))
        elif entry.entry_type is FitnessEntryType.MEDS and entry.medication_name:
            fact = await self._facts_writer.add_patient_fact(
                patient_id=patient_id,
                actor_id=actor_id,
                fact_type=FactType.MEDICATION,
                value=MedicationRecord(
                    name=entry.medication_name.strip(),
                    status=MedicationStatus.ACTIVE,
                    frequency=entry.medication_dosage.strip() if entry.medication_dosage else None,
                    verification_state=VerificationState.PATIENT_CONFIRMED,
                ),
                effective_time=measured,
            )
            synced.append(str(fact.fact_id))
        return synced

    async def get_entry(self, *, patient_id: OpaqueId, entry_id: OpaqueId) -> FitnessEntry:
        database = self._require_db()
        async with database.transaction() as tx:
            found = await self._entries.get_owned(tx, patient_id=patient_id, entry_id=entry_id)
        if found is None:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND,
                message="The fitness log entry could not be found.",
            )
        return found

    async def list_recent_entries(
        self, *, patient_id: OpaqueId, limit: int = 40
    ) -> tuple[FitnessEntry, ...]:
        database = self._require_db()
        async with database.transaction() as tx:
            return await self._entries.list_recent(tx, patient_id=patient_id, limit=limit)

    async def update_entry(self, *, entry: FitnessEntry) -> FitnessEntry:
        database = self._require_db()
        async with database.transaction() as tx:
            existing = await self._entries.get_owned(
                tx, patient_id=entry.patient_id, entry_id=entry.entry_id
            )
            if existing is None:
                raise ApplicationError(
                    code=ErrorCode.RESOURCE_NOT_FOUND,
                    message="The fitness log entry could not be found.",
                )
            return await self._entries.update(tx, entry)

    async def delete_entry(self, *, patient_id: OpaqueId, entry_id: OpaqueId) -> None:
        database = self._require_db()
        async with database.transaction() as tx:
            deleted = await self._entries.delete_owned(tx, patient_id=patient_id, entry_id=entry_id)
        if not deleted:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND,
                message="The fitness log entry could not be found.",
            )

    async def upload_meal_photo(
        self, *, patient_id: OpaqueId, mime_type: str, content: bytes
    ) -> OpaqueId:
        database = self._require_db()
        if self._photo_storage is None:
            raise DependencyError(
                code=ErrorCode.DEPENDENCY_UNAVAILABLE,
                message="Photo storage is currently unavailable.",
            )
        try:
            validated = validate_meal_photo(claimed_mime_type=mime_type, content=content)
        except ValueError as err:
            raise ApplicationError(code=ErrorCode.VALIDATION_ERROR, message=str(err)) from err
        photo_id = OpaqueId.new()
        key = meal_photo_object_key(patient_id, photo_id, validated.extension)
        await self._photo_storage.put_bytes(key, validated.content)
        try:
            async with database.transaction() as tx:
                await self._photos.add(
                    tx,
                    photo_id=photo_id,
                    patient_id=patient_id,
                    mime_type=validated.mime_type,
                    object_key=str(key),
                    sha256_digest=validated.sha256_digest,
                    byte_size=len(validated.content),
                )
        except Exception:
            with suppress(ObjectStorageError):
                await self._photo_storage.delete(key)
            raise
        return photo_id

    async def read_meal_photo(self, *, patient_id: OpaqueId, photo_id: OpaqueId) -> StoredMealPhoto:
        database = self._require_db()
        if self._photo_storage is None:
            raise DependencyError(
                code=ErrorCode.DEPENDENCY_UNAVAILABLE,
                message="Photo storage is unavailable.",
            )
        async with database.transaction() as tx:
            meta = await self._photos.get_owned(tx, patient_id=patient_id, photo_id=photo_id)
        if meta is None:
            raise ApplicationError(code=ErrorCode.RESOURCE_NOT_FOUND, message="Photo not found.")
        key_str, mime = meta
        try:
            content = await self._photo_storage.get_bytes(ObjectKey(key_str))
        except ObjectNotFoundError as exc:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND, message="Photo file not found."
            ) from exc
        return StoredMealPhoto(photo_id=photo_id, mime_type=mime, content=content)

    async def analyze_meal(
        self,
        *,
        patient_id: OpaqueId,
        actor_id: OpaqueId,
        description: str,
        image_bytes: bytes | None = None,
        image_mime: str | None = None,
        use_ai: bool = False,
    ) -> SnapMealAnalysis:
        context = await self._clinical_context(patient_id)
        if use_ai:
            consented = await self.has_ai_consent(actor_id=actor_id)
            if not consented:
                raise ApplicationError(
                    code=ErrorCode.CONSENT_REQUIRED,
                    message="Grant external AI consent to analyze meal photos with Gemini.",
                )
            context_note = ""
            if context.allergies or context.conditions:
                context_note = (
                    f"User allergies: {', '.join(context.allergies) or 'none'}. "
                    f"Conditions: {', '.join(context.conditions) or 'none'}."
                )
            ai_result = await self._assistant.analyze_meal(
                hint=description,
                image_bytes=image_bytes,
                image_mime=image_mime,
                dietary_context=context_note,
            )
            if ai_result is not None:
                return ai_result

        title, items = build_offline_meal_breakdown(description)
        return SnapMealAnalysis(
            meal_name=title,
            meal_type=infer_meal_type(self._clock()).value,
            confidence=0.85,
            source="deterministic_catalog",
            items=tuple(items),
        )

    def estimate_food_item(self, *, text: str) -> FoodBreakdownItem:
        return estimate_item_nutrition(text)

    async def list_meal_plans(self, *, patient_id: OpaqueId) -> tuple[FitnessMealPlan, ...]:
        database = self._require_db()
        async with database.transaction() as tx:
            return await self._meal_plans.list_for_patient(tx, patient_id=patient_id)

    async def create_meal_plan(
        self,
        *,
        patient_id: OpaqueId,
        actor_id: OpaqueId,
        name: str | None,
        diet_type: DietType,
        target_daily_calories: int,
        duration_days: int,
        use_ai: bool = False,
    ) -> FitnessMealPlan:
        database = self._require_db()
        context = await self._clinical_context(patient_id)
        days = min(max(duration_days, 1), 7)
        cals = max(1200, min(target_daily_calories, 5000))

        raw_meals: list[dict[str, object]] | None = None
        raw_groceries: list[dict[str, object]] | None = None

        if use_ai:
            if not await self.has_ai_consent(actor_id=actor_id):
                raise ApplicationError(
                    code=ErrorCode.CONSENT_REQUIRED,
                    message="Grant external AI consent before generating an AI meal plan.",
                )
            ai_plan = await self._assistant.generate_meal_plan(
                diet_type=diet_type,
                target_calories=cals,
                duration_days=days,
                allergies=context.allergies,
                conditions=context.conditions,
            )
            if ai_plan is not None:
                raw_meals, raw_groceries = ai_plan

        if raw_meals is None or raw_groceries is None:
            raw_meals, raw_groceries = generate_offline_meal_plan(
                diet_type=diet_type,
                target_daily_calories=cals,
                duration_days=days,
                allergy_labels=context.allergies,
            )

        plan_id = OpaqueId.new()
        meals_list: list[FitnessMeal] = []
        for idx, m in enumerate(raw_meals):
            raw_ings = m.get("ingredients")
            ing_items = raw_ings if isinstance(raw_ings, list) else []
            meals_list.append(
                FitnessMeal(
                    meal_id=OpaqueId.new(),
                    day_number=max(1, int(_to_num(m.get("day_number"), 1.0))),
                    meal_type=MealType(str(m.get("meal_type") or "lunch")),
                    name=str(m.get("name") or "Balanced Meal")[:160],
                    description=str(m.get("description") or "")[:500],
                    ingredients=tuple(
                        {
                            "name": str(ing.get("name", ""))[:120],
                            "quantity": str(ing.get("quantity", ""))[:80],
                            "category": str(ing.get("category", GroceryCategory.OTHER.value))[:64],
                        }
                        for ing in ing_items
                        if isinstance(ing, dict)
                    ),
                    instructions=str(m.get("instructions") or "")[:1500],
                    calories=max(50, int(_to_num(m.get("calories"), 400.0))),
                    protein_grams=round(_to_num(m.get("protein_grams"), 20.0), 1),
                    carbs_grams=round(_to_num(m.get("carbs_grams"), 45.0), 1),
                    fat_grams=round(_to_num(m.get("fat_grams"), 12.0), 1),
                    prep_minutes=max(5, int(_to_num(m.get("prep_minutes"), 15.0))),
                    sort_order=int(idx),
                )
            )
        meals = tuple(meals_list)

        valid_categories = {c.value for c in GroceryCategory}
        groceries = tuple(
            FitnessGroceryItem(
                item_id=OpaqueId.new(),
                meal_plan_id=plan_id,
                patient_id=patient_id,
                name=str(g.get("name") or "Grocery item")[:160],
                quantity=str(g.get("quantity") or "1 unit")[:120],
                category=GroceryCategory(
                    str(g.get("category"))
                    if str(g.get("category")) in valid_categories
                    else GroceryCategory.OTHER.value
                ),
                days=tuple(int(d) for d in (g.get("days") or [1]) if isinstance(d, (int, float))),  # type: ignore[attr-defined]
                is_checked=False,
                sort_order=idx,
            )
            for idx, g in enumerate(raw_groceries)
        )

        plan = FitnessMealPlan(
            plan_id=plan_id,
            patient_id=patient_id,
            name=(name or f"{diet_type.value.replace('_', ' ').title()} · {days}-Day Plan")[:160],
            diet_type=diet_type,
            duration_days=days,
            target_daily_calories=cals,
            macro_ratios=dict(DIET_MACRO_SPLITS[diet_type]),
            meals=meals,
            grocery_items=groceries,
            created_at=self._clock().astimezone(UTC),
        )
        async with database.transaction() as tx:
            return await self._meal_plans.add(tx, plan)

    async def get_meal_plan(self, *, patient_id: OpaqueId, plan_id: OpaqueId) -> FitnessMealPlan:
        database = self._require_db()
        async with database.transaction() as tx:
            plan = await self._meal_plans.get_owned(tx, patient_id=patient_id, plan_id=plan_id)
        if plan is None:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND, message="Meal plan could not be found."
            )
        return plan

    async def toggle_grocery_item(
        self, *, patient_id: OpaqueId, item_id: OpaqueId, is_checked: bool
    ) -> FitnessGroceryItem:
        database = self._require_db()
        async with database.transaction() as tx:
            updated = await self._meal_plans.toggle_grocery_item(
                tx, patient_id=patient_id, item_id=item_id, is_checked=is_checked
            )
        if updated is None:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND, message="Grocery item not found."
            )
        return updated

    async def log_planned_meal(
        self, *, patient_id: OpaqueId, actor_id: OpaqueId, plan_id: OpaqueId, meal_id: OpaqueId
    ) -> FitnessEntry:
        plan = await self.get_meal_plan(patient_id=patient_id, plan_id=plan_id)
        meal = next((m for m in plan.meals if m.meal_id == meal_id), None)
        if meal is None:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND, message="Planned meal not found."
            )
        now = self._clock().astimezone(UTC)
        entry = FitnessEntry(
            entry_id=OpaqueId.new(),
            patient_id=patient_id,
            local_date=now.date(),
            measured_at=now,
            entry_type=FitnessEntryType.FOOD,
            meal_type=meal.meal_type,
            title=meal.name,
            notes=meal.description or None,
            calories=float(meal.calories),
            protein_grams=meal.protein_grams,
            carbs_grams=meal.carbs_grams,
            fat_grams=meal.fat_grams,
            fiber_grams=round(meal.calories * 14 / 1000, 1),
            metadata={"source": "meal_plan", "meal_plan_id": str(plan_id)},
        )
        return await self.create_entry(patient_id=patient_id, actor_id=actor_id, entry=entry)
