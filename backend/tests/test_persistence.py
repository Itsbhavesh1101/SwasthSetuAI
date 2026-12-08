"""Network-free tests for the shared persistence foundation."""

from sqlalchemy import Column, ForeignKey, Integer, Table, UniqueConstraint
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.config import DatabaseSettings
from app.events.outbox import OutboxEventRecord
from app.modules.patient_accounts.infrastructure import PatientAccountRecord
from app.modules.patient_documents.infrastructure import PatientDocumentRecord
from app.modules.sessions.infrastructure import SessionRecord
from app.shared.persistence import NAMING_CONVENTION, Base, DatabaseRuntime
from app.shared.persistence.runtime import create_database_runtime


def enabled_settings() -> DatabaseSettings:
    """Return valid settings without opening a database connection."""
    return DatabaseSettings(
        enabled=True,
        url="postgresql+psycopg://synthetic:secret@localhost/synthetic",
    )


def test_disabled_database_creates_no_runtime() -> None:
    assert create_database_runtime(DatabaseSettings()) is None


async def test_runtime_constructs_lazily_with_async_engine_and_session_factory() -> None:
    runtime = DatabaseRuntime(enabled_settings())
    try:
        assert runtime.enabled is True
        assert isinstance(runtime.engine, AsyncEngine)
        assert isinstance(runtime.session_factory, async_sessionmaker)
        assert runtime.session_factory.class_ is AsyncSession
        assert runtime.engine.echo is False
    finally:
        await runtime.dispose()


def test_metadata_contains_registered_tables_through_p7a() -> None:
    assert set(Base.metadata.tables) == {
        OutboxEventRecord.__tablename__,
        SessionRecord.__tablename__,
        "actors",
        "actor_roles",
        "consent_records",
        "patients",
        "patient_demographics",
        "patient_identifiers",
        "encounters",
        "clinical_facts",
        "clinical_fact_provenance",
        "medications",
        "allergies",
        "observations",
        "clinical_intakes",
        "intake_answers",
        "questionnaire_instances",
        PatientAccountRecord.__tablename__,
        PatientDocumentRecord.__tablename__,
        "fitness_profiles",
        "fitness_entries",
        "fitness_meal_plans",
        "fitness_meals",
        "fitness_grocery_items",
        "fitness_meal_photos",
        "doctor_diseases",
        "doctor_symptoms",
        "doctor_disease_symptoms",
        "doctor_symptom_parts",
        "doctor_assessment_logs",
        "ayurvedic_upchar_guides",
    }
    assert Base.metadata.naming_convention == NAMING_CONVENTION


def test_metadata_naming_convention_is_deterministic() -> None:
    parent = Table("synthetic_parent", Base.metadata, Column("id", Integer, primary_key=True))
    child = Table(
        "synthetic_child",
        Base.metadata,
        Column("id", Integer, primary_key=True),
        Column("parent_id", ForeignKey("synthetic_parent.id"), index=True),
        Column("code", Integer),
        UniqueConstraint("code"),
    )
    try:
        names = {constraint.name for constraint in child.constraints}
        index_names = {index.name for index in child.indexes}
        assert "pk_synthetic_child" in names
        assert "fk_synthetic_child_parent_id_synthetic_parent" in names
        assert "uq_synthetic_child_code" in names
        assert "ix_synthetic_child_parent_id" in index_names
    finally:
        Base.metadata.remove(child)
        Base.metadata.remove(parent)
