"""Public module registration and capability exports for Symptom Checker."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.security.patient_authentication import PatientAuthenticator
from app.config import GuidanceSettings
from app.modules.consent.application import ConsentService
from app.modules.consent.public import CONSENT_CHECK, CONSENT_GRANT, CONSENT_REVOKE
from app.modules.patients.contracts import (
    ListFactsCapability,
    ReadPatientCapability,
    WritePatientFactCapability,
)
from app.modules.patients.public import PATIENTS_FACT_WRITE, PATIENTS_FACTS_LIST, PATIENTS_READ
from app.modules.symptom_checker.api import build_symptom_checker_router
from app.modules.symptom_checker.application import SymptomCheckerService
from app.modules.symptom_checker.infrastructure import (
    GeminiSymptomAssistant,
    PostgresSymptomCatalogRepository,
)
from app.shared.capabilities import CapabilityIdentifier, CapabilityKey
from app.shared.modules import ModuleId, ModuleManifest, ModuleRegistration
from app.shared.persistence import DatabaseRuntime

SYMPTOM_CHECKER_SERVICE = CapabilityKey[SymptomCheckerService](
    CapabilityIdentifier("symptom_checker.service")
)

SYMPTOM_CHECKER_MANIFEST = ModuleManifest(
    module_id=ModuleId("symptom_checker"),
    version=1,
    provided_capabilities=frozenset({SYMPTOM_CHECKER_SERVICE.identifier}),
    required_capabilities=frozenset(
        {
            PATIENTS_READ.identifier,
            PATIENTS_FACTS_LIST.identifier,
            PATIENTS_FACT_WRITE.identifier,
            CONSENT_CHECK.identifier,
            CONSENT_GRANT.identifier,
            CONSENT_REVOKE.identifier,
        }
    ),
    api_prefixes=("/patients/{patient_id}/symptom-checker",),
    required_permissions=("patient:read:self", "patient:write:self"),
    data_ownership=(
        "doctor_diseases",
        "doctor_symptoms",
        "doctor_disease_symptoms",
        "doctor_symptom_parts",
        "doctor_assessment_logs",
        "ayurvedic_upchar_guides",
    ),
)


def build_symptom_checker_service(
    *,
    database: DatabaseRuntime | None,
    guidance_settings: GuidanceSettings,
    patients: ReadPatientCapability,
    facts_reader: ListFactsCapability,
    facts_writer: WritePatientFactCapability,
    consent: ConsentService,
) -> SymptomCheckerService:
    repo = (
        PostgresSymptomCatalogRepository(database.session_factory) if database is not None else None
    )
    assistant = (
        GeminiSymptomAssistant(
            api_key=guidance_settings.api_key,
            model=guidance_settings.model,
            deadline_seconds=guidance_settings.deadline_seconds,
        )
        if guidance_settings.enabled
        else None
    )
    return SymptomCheckerService(
        repository=repo,
        patients=patients,
        facts_reader=facts_reader,
        facts_writer=facts_writer,
        consent=consent,
        assistant=assistant,
    )


def build_symptom_checker_registration(
    *,
    service: SymptomCheckerService,
    authenticator: PatientAuthenticator,
) -> ModuleRegistration[APIRouter]:
    return ModuleRegistration(
        manifest=SYMPTOM_CHECKER_MANIFEST,
        routers=(build_symptom_checker_router(service=service, authenticator=authenticator),),
        capability_bindings=(SYMPTOM_CHECKER_SERVICE.bind(service),),
    )


__all__ = [
    "SYMPTOM_CHECKER_MANIFEST",
    "SYMPTOM_CHECKER_SERVICE",
    "SymptomCheckerService",
    "build_symptom_checker_registration",
    "build_symptom_checker_service",
]
