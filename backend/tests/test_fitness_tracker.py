"""Unit and privacy boundary tests for the integrated Fitness Tracker module."""

from contextlib import asynccontextmanager
from decimal import Decimal
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from app.adapters.storage import LocalFilesystemObjectStorage
from app.config import Settings
from app.main import create_app
from app.modules.fitness_tracker.application import FitnessTrackerService
from app.modules.fitness_tracker.catalog import (
    build_offline_meal_breakdown,
    generate_offline_meal_plan,
)
from app.modules.fitness_tracker.domain import (
    CaffeineSensitivity,
    DietType,
    FitnessProfile,
    GoalChoice,
    IntensityChoice,
    calculate_bmr,
    compute_metabolic_overview,
    resolve_efsa_caffeine_limit,
)
from app.modules.fitness_tracker.infrastructure import validate_meal_photo
from app.shared.types import OpaqueId


def test_bmr_and_metabolic_overview_match_plate_formulas() -> None:
    bmr_female = calculate_bmr(
        weight_kg=60.0,
        height_cm=165.0,
        age_years=28,
        administrative_sex="female",
    )
    assert bmr_female == round(10 * 60 + 6.25 * 165 - 5 * 28 - 161, 2)

    profile = FitnessProfile(
        patient_id=OpaqueId.new(),
        goal_choice=GoalChoice.WEIGHT_LOSS,
        diet_preference=DietType.MEDITERRANEAN,
        intensity_choice=IntensityChoice.BALANCED,
    )
    overview = compute_metabolic_overview(
        profile=profile,
        weight_kg=60.0,
        height_cm=165.0,
        age_years=28,
        administrative_sex="female",
        pregnancy_status=None,
    )
    assert overview.bmi == 22.0
    assert overview.bmr == bmr_female
    assert overview.activity_multiplier == 1.375
    assert overview.goals is not None
    assert overview.goals.calories >= 1200


def test_efsa_caffeine_limit_applies_pregnancy_cap_and_bedtime_cutoff() -> None:
    regular = resolve_efsa_caffeine_limit(
        weight_kg=70.0,
        sensitivity=CaffeineSensitivity.LOW,
        bedtime_hour=23,
    )
    assert regular.limit_mg == 200  # 70 * 3 = 210 -> rounded nearest 25 -> 200
    assert regular.cutoff_hour == 17
    assert not regular.has_caution_context

    pregnant = resolve_efsa_caffeine_limit(
        weight_kg=85.0,
        sensitivity=CaffeineSensitivity.NORMAL,
        bedtime_hour=22,
        caution_texts=("Currently pregnant, second trimester",),
    )
    assert pregnant.has_caution_context is True
    assert "pregnancy" in pregnant.caution_conditions
    assert pregnant.limit_mg == 150  # min(255, 200) * 0.75 = 150
    assert pregnant.cutoff_hour == 16


def test_offline_meal_breakdown_and_allergy_filtered_meal_plan() -> None:
    title, items = build_offline_meal_breakdown("2 roti, dal tadka, and curd")
    assert "roti" in title.lower()
    assert len(items) == 3
    assert sum(item.calories for item in items) > 500

    meals, groceries = generate_offline_meal_plan(
        diet_type=DietType.VEGETARIAN,
        target_daily_calories=1800,
        duration_days=2,
        allergy_labels=("walnut", "egg"),
    )
    assert len(meals) == 8  # 4 meals/day * 2 days
    assert len(groceries) > 0
    assert all("walnut" not in str(meal["name"]).lower() for meal in meals)


def test_meal_photo_validation_checks_magic_bytes() -> None:
    valid_jpeg = b"\xff\xd8\xff" + b"0" * 32
    validated = validate_meal_photo(claimed_mime_type="image/jpeg", content=valid_jpeg)
    assert validated.extension == ".jpg"

    with pytest.raises(ValueError, match="Unsupported image format"):
        validate_meal_photo(claimed_mime_type="image/jpeg", content=b"%PDF-1.4")


async def test_fitness_routes_require_patient_authentication() -> None:
    application = create_app(Settings(_env_file=None))
    pid = str(OpaqueId.new())
    async with AsyncClient(
        transport=ASGITransport(app=application), base_url="http://test"
    ) as client:
        res = await client.get(f"/api/v1/patients/{pid}/fitness/overview")
    assert res.status_code == 401
    assert Decimal("1.0") > Decimal("0")


async def test_read_meal_photo_wraps_object_key_for_local_storage(tmp_path: Path) -> None:
    storage = LocalFilesystemObjectStorage(tmp_path)
    pid = OpaqueId.new()
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"0" * 32

    class _StubDb:
        @asynccontextmanager
        async def transaction(self):  # type: ignore[no-untyped-def]
            yield None

    class _StubPhotos:
        def __init__(self) -> None:
            self.key = ""
            self.mime = ""

        async def add(  # type: ignore[no-untyped-def]
            self, _tx, *, photo_id, patient_id, mime_type, object_key, sha256_digest, byte_size
        ):
            self.key = object_key
            self.mime = mime_type

        async def get_owned(self, _tx, *, patient_id, photo_id):  # type: ignore[no-untyped-def]
            return (self.key, self.mime)

    photos_repo = _StubPhotos()
    service = FitnessTrackerService(
        database=_StubDb(),  # type: ignore[arg-type]
        profiles=None,  # type: ignore[arg-type]
        entries=None,  # type: ignore[arg-type]
        meal_plans=None,  # type: ignore[arg-type]
        photos=photos_repo,  # type: ignore[arg-type]
        photo_storage=storage,
        patients=None,  # type: ignore[arg-type]
        facts_reader=None,  # type: ignore[arg-type]
        facts_writer=None,  # type: ignore[arg-type]
        consent=None,  # type: ignore[arg-type]
        assistant=None,  # type: ignore[arg-type]
    )
    uploaded_id = await service.upload_meal_photo(
        patient_id=pid, mime_type="image/png", content=png_bytes
    )
    stored = await service.read_meal_photo(patient_id=pid, photo_id=uploaded_id)
    assert stored.mime_type == "image/png"
    assert stored.content == png_bytes
