"""Public module registration and capability exports for Fitness Tracker."""

from fastapi import APIRouter

from app.adapters.storage import LocalFilesystemObjectStorage
from app.api.security.patient_authentication import PatientAuthenticator
from app.config import GuidanceSettings, PatientDocumentSettings
from app.modules.consent.application import ConsentService
from app.modules.consent.public import CONSENT_CHECK, CONSENT_GRANT, CONSENT_REVOKE
from app.modules.fitness_tracker.application import FitnessTrackerService
from app.modules.fitness_tracker.infrastructure import (
    GeminiFitnessAssistant,
    PostgresFitnessEntryRepository,
    PostgresFitnessProfileRepository,
    PostgresMealPhotoRepository,
    PostgresMealPlanRepository,
)
from app.modules.patients.contracts import (
    ListFactsCapability,
    ReadPatientCapability,
    WritePatientFactCapability,
)
from app.modules.patients.public import PATIENTS_FACT_WRITE, PATIENTS_FACTS_LIST, PATIENTS_READ
from app.shared.capabilities import CapabilityIdentifier, CapabilityKey
from app.shared.modules import ModuleId, ModuleManifest, ModuleRegistration
from app.shared.persistence import DatabaseRuntime

FITNESS_TRACKER_SERVICE = CapabilityKey[FitnessTrackerService](
    CapabilityIdentifier("fitness_tracker.service")
)

FITNESS_TRACKER_MANIFEST = ModuleManifest(
    module_id=ModuleId("fitness_tracker"),
    version=1,
    provided_capabilities=frozenset({FITNESS_TRACKER_SERVICE.identifier}),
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
    api_prefixes=("/patients/{patient_id}/fitness",),
    required_permissions=("patient:read:self", "patient:write:self"),
    data_ownership=(
        "fitness_profiles",
        "fitness_entries",
        "fitness_meal_plans",
        "fitness_meals",
        "fitness_grocery_items",
        "fitness_meal_photos",
    ),
)


def build_fitness_tracker_service(
    *,
    database: DatabaseRuntime | None,
    document_settings: PatientDocumentSettings,
    guidance_settings: GuidanceSettings,
    patients: ReadPatientCapability,
    facts_reader: ListFactsCapability,
    facts_writer: WritePatientFactCapability,
    consent: ConsentService,
) -> FitnessTrackerService:
    photo_storage = (
        LocalFilesystemObjectStorage(document_settings.root)
        if document_settings.enabled and document_settings.root is not None
        else None
    )
    assistant = GeminiFitnessAssistant(
        api_key=guidance_settings.api_key if guidance_settings.enabled else None,
        model=guidance_settings.model if guidance_settings.enabled else None,
        deadline_seconds=max(float(guidance_settings.deadline_seconds), 15.0),
    )
    return FitnessTrackerService(
        database=database,
        profiles=PostgresFitnessProfileRepository(),
        entries=PostgresFitnessEntryRepository(),
        meal_plans=PostgresMealPlanRepository(),
        photos=PostgresMealPhotoRepository(),
        photo_storage=photo_storage,
        patients=patients,
        facts_reader=facts_reader,
        facts_writer=facts_writer,
        consent=consent,
        assistant=assistant,
    )


def build_fitness_tracker_registration(
    *,
    service: FitnessTrackerService,
    authenticator: PatientAuthenticator,
) -> ModuleRegistration[APIRouter]:
    from app.modules.fitness_tracker.api import build_fitness_tracker_router

    return ModuleRegistration(
        manifest=FITNESS_TRACKER_MANIFEST,
        routers=(
            build_fitness_tracker_router(
                service=service,
                authenticator=authenticator,
            ),
        ),
        capability_bindings=(FITNESS_TRACKER_SERVICE.bind(service),),
    )


__all__ = [
    "FITNESS_TRACKER_MANIFEST",
    "FITNESS_TRACKER_SERVICE",
    "FitnessTrackerService",
    "build_fitness_tracker_registration",
    "build_fitness_tracker_service",
]
