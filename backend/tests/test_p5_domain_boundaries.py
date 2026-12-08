"""P5-A architecture and scope regression tests."""

import ast
from pathlib import Path
from typing import cast

from sqlalchemy import Table

from app.config import Settings
from app.main import create_app
from app.modules.encounters.infrastructure import EncounterRecord
from app.modules.fitness_tracker.infrastructure import (
    FitnessEntryRecord,
    FitnessGroceryItemRecord,
    FitnessMealPhotoRecord,
    FitnessMealPlanRecord,
    FitnessMealRecord,
    FitnessProfileRecord,
)
from app.modules.patient_accounts.infrastructure import PatientAccountRecord
from app.modules.patient_documents.infrastructure import PatientDocumentRecord
from app.modules.patients.infrastructure import (
    AllergyRecordProjection,
    ClinicalFactProvenanceRecord,
    ClinicalFactRecord,
    MedicationRecordProjection,
    ObservationRecordProjection,
    PatientDemographicsRecord,
    PatientIdentifierRecord,
    PatientRecord,
)
from app.modules.sessions.infrastructure import SessionRecord  # noqa: F401
from app.modules.symptom_checker.infrastructure import (
    AyurvedicUpcharRecord,
    DoctorAssessmentLogRecord,
    DoctorDiseaseRecord,
    DoctorDiseaseSymptomRecord,
    DoctorSymptomPartRecord,
    DoctorSymptomRecord,
)
from app.shared.persistence import Base

DOMAIN_FILES = (
    Path("app/modules/patients/domain.py"),
    Path("app/modules/patients/clinical.py"),
    Path("app/modules/encounters/domain.py"),
    Path("app/modules/provenance/domain.py"),
    Path("app/modules/fitness_tracker/domain.py"),
    Path("app/modules/fitness_tracker/catalog.py"),
    Path("app/modules/symptom_checker/domain.py"),
    Path("app/modules/symptom_checker/catalog.py"),
)
FORBIDDEN_FRAMEWORKS = {"fastapi", "sqlalchemy", "psycopg", "alembic", "pydantic"}


def test_p5_domain_files_are_framework_independent() -> None:
    imported_roots: set[str] = set()
    for path in DOMAIN_FILES:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported_roots.update(alias.name.partition(".")[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module is not None:
                imported_roots.add(node.module.partition(".")[0])

    assert imported_roots.isdisjoint(FORBIDDEN_FRAMEWORKS)


def test_p5c_registers_runtime_modules_and_capabilities() -> None:
    application = create_app(Settings(_env_file=None))

    assert application.state.module_registry.module_ids == (
        "ai_orchestration",
        "clinical_intake",
        "consent",
        "encounters",
        "fitness_tracker",
        "identity",
        "patient_accounts",
        "patient_documents",
        "patients",
        "provenance",
        "self_care",
        "sessions",
        "symptom_checker",
    )
    assert {
        "patients.create",
        "patients.read",
        "patients.fact.read",
        "patients.facts.list",
        "encounters.create",
        "encounters.read",
        "encounters.list",
        "encounters.transition",
        "provenance.read",
        "patients.timeline",
    }.issubset(application.state.capability_registry.registered_names)


def test_p5c_adds_only_governed_patient_and_encounter_routes() -> None:
    paths = create_app(Settings(_env_file=None)).openapi()["paths"]

    assert "/api/v1/patients" in paths
    assert "/api/v1/patients/{patient_id}/timeline" in paths
    assert "/api/v1/encounters/{encounter_id}/complete" in paths
    assert not any(path.startswith("/api/v1/clinical-facts") for path in paths)


def test_non_owning_modules_do_not_import_foreign_p5_infrastructure() -> None:
    forbidden = {
        "app.modules.patients.infrastructure",
        "app.modules.encounters.infrastructure",
    }
    for module in ("encounters", "provenance"):
        for path in Path(f"app/modules/{module}").glob("*.py"):
            tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
            imports = {
                node.module
                for node in ast.walk(tree)
                if isinstance(node, ast.ImportFrom) and node.module is not None
            }
            if module == "encounters":
                assert "app.modules.patients.infrastructure" not in imports
            else:
                assert imports.isdisjoint(forbidden)


def test_metadata_preserves_p5b_and_adds_only_p7a_tables() -> None:
    assert PatientRecord.__tablename__ == "patients"
    assert PatientDemographicsRecord.__tablename__ == "patient_demographics"
    assert PatientIdentifierRecord.__tablename__ == "patient_identifiers"
    assert EncounterRecord.__tablename__ == "encounters"
    assert ClinicalFactRecord.__tablename__ == "clinical_facts"
    assert ClinicalFactProvenanceRecord.__tablename__ == "clinical_fact_provenance"
    assert MedicationRecordProjection.__tablename__ == "medications"
    assert AllergyRecordProjection.__tablename__ == "allergies"
    assert ObservationRecordProjection.__tablename__ == "observations"
    assert set(Base.metadata.tables) == {
        "actor_roles",
        "actors",
        "allergies",
        "clinical_fact_provenance",
        "clinical_facts",
        "consent_records",
        "encounters",
        "medications",
        "observations",
        "outbox_events",
        "patient_demographics",
        "patient_identifiers",
        "patients",
        "sessions",
        "clinical_intakes",
        "intake_answers",
        "questionnaire_instances",
        PatientAccountRecord.__tablename__,
        PatientDocumentRecord.__tablename__,
        FitnessProfileRecord.__tablename__,
        FitnessEntryRecord.__tablename__,
        FitnessMealPlanRecord.__tablename__,
        FitnessMealRecord.__tablename__,
        FitnessGroceryItemRecord.__tablename__,
        FitnessMealPhotoRecord.__tablename__,
        DoctorDiseaseRecord.__tablename__,
        DoctorSymptomRecord.__tablename__,
        DoctorDiseaseSymptomRecord.__tablename__,
        DoctorSymptomPartRecord.__tablename__,
        DoctorAssessmentLogRecord.__tablename__,
        AyurvedicUpcharRecord.__tablename__,
    }


def test_patient_demographics_metadata_has_private_profile_detail_constraints() -> None:
    table = cast(Table, PatientDemographicsRecord.__table__)

    assert str(table.c.mobile_number.type) == "VARCHAR(16)"
    assert table.c.mobile_number.nullable is True
    assert str(table.c.blood_group.type) == "VARCHAR(7)"
    assert table.c.blood_group.nullable is True
    assert str(table.c.aadhaar_last_four.type) == "VARCHAR(4)"
    assert table.c.aadhaar_last_four.nullable is True
    assert "demo_aadhaar_reference" not in table.c
    constraint_sql = {
        str(constraint.sqltext)
        for constraint in table.constraints
        if hasattr(constraint, "sqltext")
    }
    assert any("mobile_number ~ '^\\+[1-9][0-9]{6,14}$'" in sql for sql in constraint_sql)
    assert any("blood_group IN" in sql and "'UNKNOWN'" in sql for sql in constraint_sql)
    assert any("aadhaar_last_four ~ '^[0-9]{4}$'" in sql for sql in constraint_sql)
