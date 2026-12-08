"""FastAPI application construction and Uvicorn entry point."""

from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI

from app.api.errors import register_error_handlers
from app.api.health import router as health_router
from app.api.middleware import (
    RateLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)
from app.api.v1 import build_api_v1_router
from app.config import Settings
from app.config.settings import Environment
from app.modules.ai_orchestration.providers import LLMProvider
from app.modules.ai_orchestration.public import build_ai_orchestration_registration
from app.modules.clinical_intake.content import ENGINEERING_CONTENT_FEATURE
from app.modules.clinical_intake.public import (
    build_clinical_intake_registration,
    build_clinical_intake_service,
)
from app.modules.consent.public import build_consent_registration, build_consent_service
from app.modules.encounters.public import build_encounter_service, build_encounters_registration
from app.modules.engineering_abdm_demo.public import (
    ENGINEERING_ABDM_DEMO_FEATURE,
    build_engineering_abdm_demo_registration,
)
from app.modules.engineering_demo.public import (
    ENGINEERING_DEMO_FEATURE,
    build_engineering_demo_registration,
)
from app.modules.engineering_document_demo.public import (
    ENGINEERING_DOCUMENT_DEMO_FEATURE,
    build_engineering_document_demo_registration,
)
from app.modules.engineering_fhir_demo.public import (
    ENGINEERING_FHIR_DEMO_FEATURE,
    build_engineering_fhir_demo_registration,
)
from app.modules.engineering_mannsetu_demo.public import (
    ENGINEERING_MANNSETU_DEMO_FEATURE,
    build_engineering_mannsetu_demo_registration,
)
from app.modules.engineering_referral_demo.public import (
    ENGINEERING_REFERRAL_DEMO_FEATURE,
    build_engineering_referral_demo_registration,
)
from app.modules.engineering_self_care_demo.public import (
    ENGINEERING_SELF_CARE_DEMO_FEATURE,
    build_engineering_self_care_demo_registration,
)
from app.modules.engineering_summary_demo.public import (
    ENGINEERING_SUMMARY_DEMO_FEATURE,
    build_engineering_summary_demo_registration,
)
from app.modules.fitness_tracker.public import (
    build_fitness_tracker_registration,
    build_fitness_tracker_service,
)
from app.modules.identity.public import build_identity_registration
from app.modules.patient_accounts.public import (
    build_patient_account_service,
    build_patient_accounts_registration,
)
from app.modules.patient_documents.public import (
    build_patient_document_service,
    build_patient_documents_registration,
)
from app.modules.patients.public import build_patient_service, build_patients_registration
from app.modules.provenance.public import build_provenance_registration, build_provenance_service
from app.modules.self_care.guidance_contracts import GuidanceProvider
from app.modules.self_care.public import build_guidance_service, build_self_care_registration
from app.modules.sessions.public import build_sessions_registration
from app.modules.symptom_checker.public import (
    build_symptom_checker_registration,
    build_symptom_checker_service,
)
from app.shared.feature_flags import (
    ConfigurationFeatureFlagProvider,
    FeatureFlag,
    FeatureFlagService,
)
from app.shared.modules import ModuleRegistration, ModuleRegistry
from app.shared.observability import (
    ObservabilityRuntime,
    configure_logging,
    create_observability_runtime,
)
from app.shared.persistence import DatabaseRuntime, create_database_runtime
from app.shared.rate_limits import InMemorySlidingWindowRateLimiter, RateLimiter

APP_VERSION = "0.1.0"


def create_app(
    settings: Settings | None = None,
    *,
    api_v1_routers: Sequence[APIRouter] = (),
    module_registrations: Sequence[ModuleRegistration[APIRouter]] | None = None,
    observability: ObservabilityRuntime | None = None,
    feature_flags: FeatureFlagService | None = None,
    database: DatabaseRuntime | None = None,
    llm_provider: LLMProvider | None = None,
    guidance_provider_factory: Callable[[], GuidanceProvider] | None = None,
    rate_limiter: RateLimiter | None = None,
) -> FastAPI:
    """Create an application from explicitly supplied, compile-time registrations."""
    resolved_settings = settings or Settings()
    configure_logging(resolved_settings.log_level)
    resolved_observability = observability or create_observability_runtime(
        resolved_settings.observability
    )
    resolved_feature_flags = feature_flags or FeatureFlagService(
        ConfigurationFeatureFlagProvider.from_names(resolved_settings.features.enabled)
    )
    resolved_database = (
        database if database is not None else create_database_runtime(resolved_settings.database)
    )
    resolved_rate_limiter = (
        rate_limiter
        if rate_limiter is not None
        else InMemorySlidingWindowRateLimiter(
            max_tracked_keys=resolved_settings.rate_limits.max_tracked_keys
        )
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        """Dispose the application-owned database runtime on shutdown."""
        try:
            yield
        finally:
            if resolved_database is not None:
                await resolved_database.dispose()

    resolved_module_registrations: Sequence[ModuleRegistration[APIRouter]]
    if module_registrations is None:
        patient_service = build_patient_service(database=resolved_database)
        patient_account_service = build_patient_account_service(
            database=resolved_database,
            settings=resolved_settings.patient_accounts,
            document_settings=resolved_settings.patient_documents,
        )
        patient_document_service = build_patient_document_service(
            database=resolved_database,
            settings=resolved_settings.patient_documents,
        )
        consent_service = build_consent_service(database=resolved_database)
        guidance_service = build_guidance_service(
            settings=resolved_settings.guidance,
            consent=consent_service,
            provider_factory=guidance_provider_factory,
        )
        encounter_service = build_encounter_service(
            database=resolved_database, patients=patient_service
        )
        provenance_service = build_provenance_service(
            patients=patient_service,
            fact_reader=patient_service,
            facts=patient_service,
            encounters=encounter_service,
        )
        fitness_tracker_service = build_fitness_tracker_service(
            database=resolved_database,
            document_settings=resolved_settings.patient_documents,
            guidance_settings=resolved_settings.guidance,
            patients=patient_service,
            facts_reader=patient_service,
            facts_writer=patient_service,
            consent=consent_service,
        )
        symptom_checker_service = build_symptom_checker_service(
            database=resolved_database,
            guidance_settings=resolved_settings.guidance,
            patients=patient_service,
            facts_reader=patient_service,
            facts_writer=patient_service,
            consent=consent_service,
        )
        engineering_content_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_CONTENT_FEATURE))
        engineering_abdm_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_ABDM_DEMO_FEATURE))
        engineering_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_DEMO_FEATURE))
        engineering_document_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_DOCUMENT_DEMO_FEATURE))
        engineering_fhir_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_FHIR_DEMO_FEATURE))
        engineering_mannsetu_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_MANNSETU_DEMO_FEATURE))
        engineering_referral_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_REFERRAL_DEMO_FEATURE))
        engineering_self_care_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_SELF_CARE_DEMO_FEATURE))
        engineering_summary_demo_enabled = resolved_settings.environment in {
            Environment.LOCAL,
            Environment.TEST,
        } and resolved_feature_flags.is_enabled(FeatureFlag(ENGINEERING_SUMMARY_DEMO_FEATURE))
        intake_service = build_clinical_intake_service(
            database=resolved_database,
            engineering_content_enabled=engineering_content_enabled,
        )
        registrations: list[ModuleRegistration[APIRouter]] = [
            build_ai_orchestration_registration(
                environment=resolved_settings.environment,
                enabled=resolved_settings.llm.enabled,
                observability=resolved_observability,
                provider=llm_provider,
            ),
            build_identity_registration(database=resolved_database),
            build_patient_accounts_registration(service=patient_account_service),
            build_patient_documents_registration(
                service=patient_document_service,
                authenticator=patient_account_service,
                max_bytes=resolved_settings.patient_documents.max_bytes,
            ),
            build_sessions_registration(
                settings=resolved_settings.sessions,
                database=resolved_database,
            ),
            build_consent_registration(service=consent_service),
            build_self_care_registration(
                service=guidance_service,
                consent=consent_service,
                authenticator=patient_account_service,
            ),
            build_patients_registration(
                service=patient_service,
                authenticator=patient_account_service,
            ),
            build_encounters_registration(service=encounter_service),
            build_fitness_tracker_registration(
                service=fitness_tracker_service,
                authenticator=patient_account_service,
            ),
            build_symptom_checker_registration(
                service=symptom_checker_service,
                authenticator=patient_account_service,
            ),
            build_provenance_registration(
                service=provenance_service,
                authenticator=patient_account_service,
            ),
            build_clinical_intake_registration(
                database=resolved_database,
                engineering_content_enabled=engineering_content_enabled,
                service=intake_service,
            ),
        ]
        if engineering_abdm_demo_enabled:
            registrations.append(
                build_engineering_abdm_demo_registration(environment=resolved_settings.environment)
            )
        if engineering_demo_enabled:
            registrations.append(build_engineering_demo_registration(intake_reader=intake_service))
        if engineering_document_demo_enabled:
            registrations.append(build_engineering_document_demo_registration())
        if engineering_fhir_demo_enabled:
            registrations.append(
                build_engineering_fhir_demo_registration(environment=resolved_settings.environment)
            )
        if engineering_mannsetu_demo_enabled:
            registrations.append(
                build_engineering_mannsetu_demo_registration(
                    environment=resolved_settings.environment
                )
            )
        if engineering_referral_demo_enabled:
            registrations.append(build_engineering_referral_demo_registration())
        if engineering_self_care_demo_enabled:
            registrations.append(
                build_engineering_self_care_demo_registration(
                    environment=resolved_settings.environment
                )
            )
        if engineering_summary_demo_enabled:
            registrations.append(build_engineering_summary_demo_registration())
        resolved_module_registrations = tuple(registrations)
    else:
        resolved_module_registrations = module_registrations
    module_registry = ModuleRegistry[APIRouter]()
    for registration in resolved_module_registrations:
        module_registry.register(registration)
    module_registry.finalize()

    application = FastAPI(
        title=resolved_settings.app_name,
        version=APP_VERSION,
        debug=resolved_settings.debug,
        lifespan=lifespan,
    )
    application.state.settings = resolved_settings
    application.state.module_registry = module_registry
    application.state.capability_registry = module_registry.capability_registry
    application.state.feature_flags = resolved_feature_flags
    application.state.observability = resolved_observability
    application.state.database = resolved_database
    application.state.rate_limiter = resolved_rate_limiter

    register_error_handlers(application)
    application.add_middleware(
        RateLimitMiddleware,
        limiter=resolved_rate_limiter,
        settings=resolved_settings.rate_limits,
        api_v1_prefix=resolved_settings.api_v1_prefix,
    )
    application.add_middleware(RequestContextMiddleware, observability=resolved_observability)
    application.add_middleware(
        SecurityHeadersMiddleware,
        production=resolved_settings.environment is Environment.PRODUCTION,
    )
    application.include_router(health_router)
    application.include_router(
        build_api_v1_router(
            prefix=resolved_settings.api_v1_prefix,
            module_routers=(*api_v1_routers, *module_registry.routers),
        )
    )
    return application


app = create_app()
