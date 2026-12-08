"""Framework-independent fitness, nutrition, hydration, and metabolic formulas."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from enum import StrEnum

from app.shared.types import OpaqueId

MINIMUM_DAILY_CALORIES = 1200
FIBER_GRAMS_PER_1000_KCAL = 14
DEFAULT_WATER_GOAL_ML = 2000
DEFAULT_STEP_GOAL = 10_000
DEFAULT_BEDTIME_HOUR = 23
CAFFEINE_CUTOFF_HOURS_BEFORE_BED = 6
CAFFEINE_EFSA_MG_PER_KG = 3.0
CAFFEINE_PREGNANCY_CAP_MG = 200
CAFFEINE_ABSOLUTE_CAP_MG = 500
CAFFEINE_ROUND_MG = 25
CAFFEINE_HALF_LIFE_HOURS = 5.0


class GoalChoice(StrEnum):
    WEIGHT_LOSS = "weight_loss"
    BUILD_MUSCLE = "build_muscle"
    MAINTAIN_HEALTH = "maintain_health"
    MANAGE_SPIKES = "manage_spikes"
    HEART_HEALTH = "heart_health"


class DietType(StrEnum):
    BALANCED = "balanced"
    MEDITERRANEAN = "mediterranean"
    LOW_CARB = "low_carb"
    KETO = "keto"
    DASH = "dash"
    VEGETARIAN = "vegetarian"
    VEGAN = "vegan"
    PALEO = "paleo"


class IntensityChoice(StrEnum):
    GENTLE = "gentle"
    BALANCED = "balanced"
    AGGRESSIVE = "aggressive"


class CaffeineSensitivity(StrEnum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"


class GlucoseUnit(StrEnum):
    MG_DL = "mg/dL"
    MMOL_L = "mmol/L"


class MeasurementSystem(StrEnum):
    METRIC = "metric"
    IMPERIAL = "imperial"


class FitnessEntryType(StrEnum):
    FOOD = "food"
    EXERCISE = "exercise"
    WATER = "water"
    CHECK_IN = "check_in"
    VITALS = "vitals"
    GLUCOSE = "glucose"
    INSULIN = "insulin"
    MEDS = "meds"


class MealType(StrEnum):
    BREAKFAST = "breakfast"
    LUNCH = "lunch"
    DINNER = "dinner"
    SNACK = "snack"


class GlucoseReadingType(StrEnum):
    FASTING = "fasting"
    BEFORE_MEAL = "before-meal"
    POST_MEAL = "post-meal"
    RANDOM = "random"


class InsulinType(StrEnum):
    BASAL = "basal"
    BOLUS = "bolus"
    MIXED = "mixed"


class GroceryCategory(StrEnum):
    PRODUCE = "Produce"
    PROTEINS = "Proteins"
    DAIRY_AND_EGGS = "Dairy & Eggs"
    PANTRY_AND_GRAINS = "Pantry & Grains"
    SPICES_AND_CONDIMENTS = "Spices & Condiments"
    OTHER = "Other"


DIET_MACRO_SPLITS: dict[DietType, dict[str, int]] = {
    DietType.MEDITERRANEAN: {"carbs": 45, "protein": 18, "fat": 37},
    DietType.LOW_CARB: {"carbs": 20, "protein": 35, "fat": 45},
    DietType.KETO: {"carbs": 5, "protein": 20, "fat": 75},
    DietType.DASH: {"carbs": 52, "protein": 18, "fat": 30},
    DietType.PALEO: {"carbs": 30, "protein": 35, "fat": 35},
    DietType.VEGETARIAN: {"carbs": 55, "protein": 15, "fat": 30},
    DietType.VEGAN: {"carbs": 60, "protein": 14, "fat": 26},
    DietType.BALANCED: {"carbs": 50, "protein": 20, "fat": 30},
}

_SENSITIVITY_MULTIPLIERS: dict[CaffeineSensitivity, float] = {
    CaffeineSensitivity.LOW: 1.0,
    CaffeineSensitivity.NORMAL: 0.75,
    CaffeineSensitivity.HIGH: 0.5,
}

_CAUTION_KEYWORDS: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
    ("pregnancy", ("pregnant", "pregnancy"), ("not pregnant", "no pregnancy")),
    (
        "breastfeeding",
        ("breastfeeding", "breast feeding", "nursing", "lactating"),
        ("not breastfeeding", "not breast feeding", "not nursing"),
    ),
    (
        "trying_to_conceive",
        ("trying to conceive", "trying for pregnancy", "planning pregnancy", "ttc"),
        ("not trying to conceive", "not ttc"),
    ),
    (
        "heart_condition",
        ("heart condition", "heart problem", "cardiac", "arrhythmia", "afib", "hypertension"),
        (),
    ),
    ("anxiety", ("anxiety", "panic attack"), ()),
    ("gerd", ("gerd", "acid reflux", "heartburn"), ()),
    ("insomnia", ("insomnia", "sleep problem", "trouble sleeping"), ()),
)


@dataclass(frozen=True, slots=True)
class FitnessProfile:
    patient_id: OpaqueId
    goal_choice: GoalChoice = GoalChoice.MAINTAIN_HEALTH
    diet_preference: DietType = DietType.BALANCED
    intensity_choice: IntensityChoice = IntensityChoice.BALANCED
    target_weight_kg: float | None = None
    activity_multiplier: float | None = None
    water_goal_ml: int = DEFAULT_WATER_GOAL_ML
    step_goal: int = DEFAULT_STEP_GOAL
    glucose_unit: GlucoseUnit = GlucoseUnit.MG_DL
    measurement_system: MeasurementSystem = MeasurementSystem.METRIC
    caffeine_sensitivity: CaffeineSensitivity = CaffeineSensitivity.NORMAL
    bedtime_hour: int = DEFAULT_BEDTIME_HOUR
    custom_calorie_goal: int | None = None
    updated_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class NutritionGoals:
    calories: int
    protein: int
    carbs: int
    fat: int
    fiber: int


@dataclass(frozen=True, slots=True)
class CaffeineLimitSummary:
    limit_mg: int
    general_max_mg: int
    cutoff_hour: int
    bedtime_hour: int
    has_caution_context: bool
    caution_conditions: tuple[str, ...]
    reasons: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class MetabolicOverview:
    weight_kg: float | None
    height_cm: float | None
    age_years: int | None
    administrative_sex: str | None
    pregnancy_status: str | None
    bmi: float | None
    bmr: float | None
    tdee: float | None
    activity_multiplier: float
    goals: NutritionGoals | None
    caffeine_limit: CaffeineLimitSummary | None


@dataclass(frozen=True, slots=True)
class FoodBreakdownItem:
    name: str
    portion: str | None
    grams: float | None
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float
    provenance: str = "deterministic_catalog"


@dataclass(frozen=True, slots=True)
class FitnessEntry:
    entry_id: OpaqueId
    patient_id: OpaqueId
    local_date: date
    measured_at: datetime
    entry_type: FitnessEntryType
    title: str
    meal_type: MealType | None = None
    notes: str | None = None
    photo_id: OpaqueId | None = None
    calories: float | None = None
    protein_grams: float | None = None
    carbs_grams: float | None = None
    fat_grams: float | None = None
    fiber_grams: float | None = None
    exercise_type: str | None = None
    exercise_duration_minutes: int | None = None
    water_ml: int | None = None
    sleep_hours: float | None = None
    sleep_quality: int | None = None
    stress_level: int | None = None
    steps: int | None = None
    glucose_value: float | None = None
    glucose_reading_type: str | None = None
    insulin_units: float | None = None
    insulin_type: str | None = None
    medication_name: str | None = None
    medication_dosage: str | None = None
    weight_kg: float | None = None
    bp_systolic: int | None = None
    bp_diastolic: int | None = None
    a1c_value: float | None = None
    metadata: dict[str, object] = field(default_factory=dict)
    created_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class DailyTotals:
    calories: float
    protein_grams: float
    carbs_grams: float
    fat_grams: float
    fiber_grams: float


@dataclass(frozen=True, slots=True)
class DailyWellnessSummary:
    sleep_hours: float | None
    sleep_quality: int | None
    stress_level: int | None
    steps: int
    step_goal: int
    water_ml: int
    water_goal_ml: int
    exercise_minutes: int
    caffeine_mg: float


@dataclass(frozen=True, slots=True)
class FitnessMeal:
    meal_id: OpaqueId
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


@dataclass(frozen=True, slots=True)
class FitnessGroceryItem:
    item_id: OpaqueId
    meal_plan_id: OpaqueId
    patient_id: OpaqueId
    name: str
    quantity: str
    category: GroceryCategory
    days: tuple[int, ...]
    is_checked: bool
    sort_order: int


@dataclass(frozen=True, slots=True)
class FitnessMealPlan:
    plan_id: OpaqueId
    patient_id: OpaqueId
    name: str
    diet_type: DietType
    duration_days: int
    target_daily_calories: int
    macro_ratios: dict[str, int]
    meals: tuple[FitnessMeal, ...]
    grocery_items: tuple[FitnessGroceryItem, ...]
    created_at: datetime


def default_activity_multiplier(goal: GoalChoice, intensity: IntensityChoice) -> float:
    """Return Plate DietMapper activity multiplier from goal + intensity."""
    if goal is GoalChoice.BUILD_MUSCLE:
        return 1.55
    if goal is GoalChoice.WEIGHT_LOSS:
        return 1.55 if intensity is IntensityChoice.AGGRESSIVE else 1.375
    if goal is GoalChoice.MANAGE_SPIKES:
        return 1.55 if intensity is IntensityChoice.AGGRESSIVE else 1.3
    return 1.2 if intensity is IntensityChoice.GENTLE else 1.3


def calculate_bmr(
    *,
    weight_kg: float,
    height_cm: float,
    age_years: int,
    administrative_sex: str | None,
) -> float:
    """Compute Mifflin-St Jeor BMR rounded to two decimals."""
    sex_offset = 0
    if administrative_sex == "male":
        sex_offset = 5
    elif administrative_sex == "female":
        sex_offset = -161
    return round((10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age_years) + sex_offset, 2)


def calculate_nutrition_goals(
    *,
    calories: int,
    diet_preference: DietType,
) -> NutritionGoals:
    """Compute gram goals for protein, carbs, fat, and fiber from target calories and diet."""
    clamped_calories = max(MINIMUM_DAILY_CALORIES, int(calories))
    split = DIET_MACRO_SPLITS[diet_preference]
    return NutritionGoals(
        calories=clamped_calories,
        protein=round(clamped_calories * split["protein"] / 100 / 4),
        carbs=round(clamped_calories * split["carbs"] / 100 / 4),
        fat=round(clamped_calories * split["fat"] / 100 / 9),
        fiber=round(clamped_calories * FIBER_GRAMS_PER_1000_KCAL / 1000),
    )


def detect_caffeine_conditions(texts: tuple[str, ...]) -> tuple[str, ...]:
    """Identify caution and health contexts matching clinical facts or pregnancy status."""
    combined = " ".join(part.strip().lower() for part in texts if part and part.strip())
    if not combined:
        return ()
    detected: list[str] = []
    for key, positives, negatives in _CAUTION_KEYWORDS:
        if any(pos in combined for pos in positives) and not any(
            neg in combined for neg in negatives
        ):
            detected.append(key)
    return tuple(dict.fromkeys(detected))


def resolve_efsa_caffeine_limit(
    *,
    weight_kg: float,
    sensitivity: CaffeineSensitivity,
    bedtime_hour: int = DEFAULT_BEDTIME_HOUR,
    caution_texts: tuple[str, ...] = (),
) -> CaffeineLimitSummary:
    """Resolve personalized EFSA daily caffeine limit, pregnancy cap, and bedtime cutoff."""
    clamped_weight = min(max(weight_kg, 30.0), 300.0)
    clamped_bed = min(max(bedtime_hour, 0), 23)
    detected = detect_caffeine_conditions(caution_texts)
    pregnancy_caution = any(
        cond in {"pregnancy", "breastfeeding", "trying_to_conceive"} for cond in detected
    )
    efsa_base = clamped_weight * CAFFEINE_EFSA_MG_PER_KG
    adjusted = min(efsa_base, float(CAFFEINE_PREGNANCY_CAP_MG)) if pregnancy_caution else efsa_base
    scaled = adjusted * _SENSITIVITY_MULTIPLIERS[sensitivity]
    rounded = int(round(scaled / CAFFEINE_ROUND_MG) * CAFFEINE_ROUND_MG)
    limit_mg = min(max(rounded, 50), CAFFEINE_ABSOLUTE_CAP_MG)
    reasons = [
        f"EFSA weight reference (3 mg/kg at {clamped_weight:.1f} kg) gives {round(efsa_base)} mg."
    ]
    if pregnancy_caution:
        reasons.append("Pregnancy/lactation caution context applies a 200 mg upper bound first.")
    reasons.append(f"Adjusted for {sensitivity.value} sensitivity to {limit_mg} mg/day.")
    return CaffeineLimitSummary(
        limit_mg=limit_mg,
        general_max_mg=400,
        cutoff_hour=(clamped_bed - CAFFEINE_CUTOFF_HOURS_BEFORE_BED + 24) % 24,
        bedtime_hour=clamped_bed,
        has_caution_context=bool(detected),
        caution_conditions=detected,
        reasons=tuple(reasons),
    )


def compute_metabolic_overview(
    *,
    profile: FitnessProfile,
    weight_kg: float | None,
    height_cm: float | None,
    age_years: int | None,
    administrative_sex: str | None,
    pregnancy_status: str | None,
    clinical_condition_labels: tuple[str, ...] = (),
) -> MetabolicOverview:
    """Compute complete BMI, BMR, TDEE, nutrition goals, and EFSA caffeine limit from profile."""
    multiplier = profile.activity_multiplier or default_activity_multiplier(
        profile.goal_choice, profile.intensity_choice
    )
    bmi: float | None = None
    bmr: float | None = None
    tdee: float | None = None
    goals: NutritionGoals | None = None

    if weight_kg is not None and height_cm is not None and height_cm > 0:
        bmi = round(weight_kg / ((height_cm / 100.0) ** 2), 1)
    if weight_kg is not None and height_cm is not None and age_years is not None:
        bmr = calculate_bmr(
            weight_kg=weight_kg,
            height_cm=height_cm,
            age_years=age_years,
            administrative_sex=administrative_sex,
        )
        tdee = round(bmr * multiplier, 2)
        if profile.custom_calorie_goal is not None:
            target_cal = profile.custom_calorie_goal
        elif profile.goal_choice is GoalChoice.WEIGHT_LOSS:
            target_cal = round(tdee - 500)
        elif profile.goal_choice is GoalChoice.BUILD_MUSCLE:
            target_cal = round(tdee + 300)
        elif profile.goal_choice in {GoalChoice.MANAGE_SPIKES, GoalChoice.HEART_HEALTH}:
            target_cal = round(tdee - 300)
        else:
            target_cal = round(tdee)
        goals = calculate_nutrition_goals(
            calories=target_cal,
            diet_preference=profile.diet_preference,
        )

    caution_sources = (
        *(clinical_condition_labels or ()),
        *((pregnancy_status,) if pregnancy_status else ()),
    )
    caffeine_limit = (
        resolve_efsa_caffeine_limit(
            weight_kg=weight_kg,
            sensitivity=profile.caffeine_sensitivity,
            bedtime_hour=profile.bedtime_hour,
            caution_texts=caution_sources,
        )
        if weight_kg is not None
        else None
    )

    return MetabolicOverview(
        weight_kg=weight_kg,
        height_cm=height_cm,
        age_years=age_years,
        administrative_sex=administrative_sex,
        pregnancy_status=pregnancy_status,
        bmi=bmi,
        bmr=bmr,
        tdee=tdee,
        activity_multiplier=round(multiplier, 3),
        goals=goals,
        caffeine_limit=caffeine_limit,
    )


def infer_meal_type(now_utc: datetime) -> MealType:
    """Infer Plate meal slot by local wall-clock hour fallback."""
    hour = now_utc.astimezone(UTC).hour
    if 4 <= hour < 11:
        return MealType.BREAKFAST
    if 11 <= hour < 16:
        return MealType.LUNCH
    if 16 <= hour < 22:
        return MealType.DINNER
    return MealType.SNACK
