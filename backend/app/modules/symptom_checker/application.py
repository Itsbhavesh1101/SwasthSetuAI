"""Application service orchestrating Doctor Symptom Prediction & Ayurvedic Upchar."""

from __future__ import annotations

from datetime import date, datetime
from uuid import UUID

from app.modules.consent.application import ConsentService
from app.modules.consent.domain import (
    ConsentPurpose,
    ConsentScope,
    ConsentStatus,
    ConsentSubjectType,
    NoticeVersion,
    RevocationReason,
)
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
from app.modules.symptom_checker.catalog import (
    AYURVEDIC_UPCHAR_GUIDES,
    DISEASES_BY_ID,
    DISEASES_CATALOG,
    SYMPTOMS_CATALOG,
    compute_body_parts_summary,
)
from app.modules.symptom_checker.contracts import (
    AyurvedicFacetCount,
    AyurvedicSearchResult,
    ExternalSymptomAssistant,
    SavedAssessmentSummary,
    SymptomCatalogRepository,
    WorkspaceBootstrap,
)
from app.modules.symptom_checker.domain import (
    AnnotatedAyurvedicGuide,
    BodyPartCount,
    ClinicalContextSnapshot,
    DiseaseSpec,
    ExplainGraph,
    SymptomAnalysisResult,
    SymptomSpec,
    UrgencyLevel,
    annotate_ayurvedic_guide,
    build_explain_graph,
    detect_red_flags,
    extract_related_symptoms,
    filter_and_paginate_ayurvedic_guides,
    normalize_age,
    normalize_sex,
    normalize_symptoms,
    rank_diseases,
    resolve_symptom_inputs,
)
from app.shared.errors import ApplicationError, ErrorCode
from app.shared.types import OpaqueId, utc_now

SYMPTOM_AI_SCOPE = ConsentScope(("symptom_prediction",))
SYMPTOM_AI_NOTICE = NoticeVersion("external-ai-v1")


def _age_from_dob(dob: date | None, explicit_age: int | None, today: date) -> int | None:
    if dob is not None:
        return max(0, today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day)))
    return explicit_age


class SymptomCheckerService:
    """Coordinate SwasthyaSetu clinical context, Doctor graph prediction, and Ayurvedic Upchar."""

    def __init__(
        self,
        *,
        repository: SymptomCatalogRepository | None,
        patients: ReadPatientCapability,
        facts_reader: ListFactsCapability,
        facts_writer: WritePatientFactCapability,
        consent: ConsentService,
        assistant: ExternalSymptomAssistant | None = None,
    ) -> None:
        self._repo = repository
        self._patients = patients
        self._facts_reader = facts_reader
        self._facts_writer = facts_writer
        self._consent = consent
        self._assistant = assistant

    async def _ensure_seeded(self) -> None:
        if self._repo is not None:
            await self._repo.ensure_seeded(DISEASES_CATALOG, SYMPTOMS_CATALOG)

    async def _read_patient_context(
        self, patient_id: OpaqueId
    ) -> tuple[str, int, ClinicalContextSnapshot]:
        patient = await self._patients.get_patient(patient_id)
        sex = "unknown"
        age = 30
        pregnancy_status: str | None = None
        if patient.demographics is not None:
            sex = normalize_sex(patient.demographics.administrative_sex)
            computed = _age_from_dob(
                patient.demographics.date_of_birth,
                patient.demographics.age_years,
                utc_now().date(),
            )
            if computed is not None:
                age = normalize_age(computed)
            pregnancy_status = patient.demographics.pregnancy_status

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
            elif (
                isinstance(fact.value, MedicationRecord)
                and fact.value.status == MedicationStatus.ACTIVE
            ):
                medications.append(fact.value.name)

        return (
            sex,
            age,
            ClinicalContextSnapshot(
                allergies=tuple(dict.fromkeys(allergies)),
                conditions=tuple(dict.fromkeys(conditions)),
                medications=tuple(dict.fromkeys(medications)),
                pregnancy_status=pregnancy_status,
            ),
        )

    async def has_ai_consent(self, actor_id: OpaqueId) -> bool:
        return await self._consent.has_active_consent(
            subject_type=ConsentSubjectType.ACTOR,
            subject_id=actor_id,
            purpose=ConsentPurpose.EXTERNAL_AI_PROCESSING,
            required_scope=SYMPTOM_AI_SCOPE,
            notice_version=SYMPTOM_AI_NOTICE,
        )

    async def grant_ai_consent(self, actor_id: OpaqueId) -> bool:
        if not await self.has_ai_consent(actor_id):
            await self._consent.grant_consent(
                subject_type=ConsentSubjectType.ACTOR,
                subject_id=actor_id,
                actor_id=actor_id,
                purpose=ConsentPurpose.EXTERNAL_AI_PROCESSING,
                scope=SYMPTOM_AI_SCOPE,
                notice_version=SYMPTOM_AI_NOTICE,
            )
        return True

    async def revoke_ai_consent(self, actor_id: OpaqueId) -> bool:
        active = await self._consent.list_consents(
            subject_type=ConsentSubjectType.ACTOR,
            subject_id=actor_id,
            purpose=ConsentPurpose.EXTERNAL_AI_PROCESSING,
            status=ConsentStatus.GRANTED,
        )
        for rec in active:
            if rec.notice_version == SYMPTOM_AI_NOTICE and rec.scope.covers(SYMPTOM_AI_SCOPE):
                await self._consent.revoke_consent(
                    consent_id=rec.consent_id,
                    reason=RevocationReason("patient_withdrew"),
                )
        return False

    async def _resolve_via_repo(
        self,
        merged_inputs: list[str],
        free_text: str | None,
    ) -> tuple[list[str], list[tuple[str, str]], list[str]]:
        if self._repo is None:
            return resolve_symptom_inputs(merged_inputs, free_text, SYMPTOMS_CATALOG)

        collected: dict[int, SymptomSpec] = {
            s.symptom_id: s for s in await self._repo.get_curated_symptoms()
        }
        if merged_inputs:
            for spec in await self._repo.get_symptoms_by_names(merged_inputs):
                collected[spec.symptom_id] = spec

            known_cf = {s.name.casefold() for s in collected.values()}
            known_cf.update(
                alias.strip().casefold()
                for s in collected.values()
                for alias in s.aliases
                if alias.strip()
            )
            for item in merged_inputs:
                if item.casefold() not in known_cf:
                    for found in await self._repo.search_symptoms(query=item, limit=4):
                        collected[found.symptom_id] = found

        if free_text and free_text.strip():
            # Also allow longer clinical terms from free-text (e.g. "photophobia", "splenomegaly").
            tokens = [
                tok.strip(".,;:!?()[]{}\"'")
                for tok in free_text.split()
                if len(tok.strip(".,;:!?()[]{}\"'")) >= 5
            ]
            stop = {
                "since",
                "about",
                "having",
                "feeling",
                "severe",
                "today",
                "yesterday",
                "hours",
                "chronic",
                "acute",
                "right",
                "left",
            }
            for tok in tokens[:8]:
                if tok.casefold() in stop:
                    continue
                for found in await self._repo.search_symptoms(query=tok, limit=5):
                    collected[found.symptom_id] = found

        return resolve_symptom_inputs(merged_inputs, free_text, tuple(collected.values()))

    async def get_workspace_bootstrap(
        self, *, patient_id: OpaqueId, actor_id: OpaqueId
    ) -> WorkspaceBootstrap:
        await self._ensure_seeded()
        sex, age, clinical = await self._read_patient_context(patient_id)
        consent_active = await self.has_ai_consent(actor_id)
        ai_configured = bool(self._assistant and self._assistant.is_configured)
        if self._repo is not None:
            disease_count, symptom_count, edge_count, parts = await self._repo.get_catalog_stats()
            history = await self._repo.list_assessments(str(patient_id.value), limit=10)
        else:
            disease_count = len(DISEASES_CATALOG)
            symptom_count = len(SYMPTOMS_CATALOG)
            edge_count = sum(len(d.symptom_names) for d in DISEASES_CATALOG)
            parts = compute_body_parts_summary()
            history = []
        return WorkspaceBootstrap(
            sex=sex,
            age=age,
            clinical_context=clinical,
            parts=tuple(parts),
            disease_count=disease_count,
            symptom_count=symptom_count,
            edge_count=edge_count,
            recent_assessments=tuple(history),
            ai_consent_active=consent_active,
            ai_configured=ai_configured,
            notice_version=str(SYMPTOM_AI_NOTICE),
            scope=SYMPTOM_AI_SCOPE.values,
        )

    async def list_parts(self) -> list[BodyPartCount]:
        await self._ensure_seeded()
        if self._repo is not None:
            _, _, _, parts = await self._repo.get_catalog_stats()
            return parts
        return compute_body_parts_summary()

    async def search_symptoms(
        self, *, query: str, limit: int = 20, part: str | None = None
    ) -> list[SymptomSpec]:
        await self._ensure_seeded()
        if self._repo is not None:
            return await self._repo.search_symptoms(query=query, limit=limit, part=part)

        trimmed = query.strip().casefold()
        clamped = max(1, min(limit, 50))
        parts_filter = (
            {p.strip().casefold() for p in part.split(",") if p.strip()} if part else None
        )
        pool = [
            sym
            for sym in SYMPTOMS_CATALOG
            if parts_filter is None or any(p.casefold() in parts_filter for p in sym.parts)
        ]
        if not trimmed:
            return pool[:clamped]

        prefix_matches: list[SymptomSpec] = []
        alias_matches: list[SymptomSpec] = []
        substring_matches: list[SymptomSpec] = []
        for sym in pool:
            name_low = sym.name.casefold()
            if name_low.startswith(trimmed):
                prefix_matches.append(sym)
            elif any(trimmed in alias.casefold() for alias in sym.aliases):
                alias_matches.append(sym)
            elif trimmed in name_low or any(trimmed in p.casefold() for p in sym.parts):
                substring_matches.append(sym)
        return [*prefix_matches, *alias_matches, *substring_matches][:clamped]

    async def list_symptoms_by_part(
        self,
        *,
        part: str | None = None,
        initial: str | None = None,
        query: str | None = None,
        limit: int = 120,
    ) -> list[SymptomSpec]:
        await self._ensure_seeded()
        if self._repo is not None:
            return await self._repo.list_symptoms_by_part(
                part=part, initial=initial, query=query, limit=limit
            )

        parts_filter = (
            {p.strip().casefold() for p in part.split(",") if p.strip()} if part else None
        )
        init_upper = initial.strip().upper() if initial and initial.strip() else None
        q_low = query.strip().casefold() if query and query.strip() else None
        items: list[SymptomSpec] = []
        for sym in SYMPTOMS_CATALOG:
            if parts_filter is not None and not any(
                p.casefold() in parts_filter for p in sym.parts
            ):
                continue
            if init_upper is not None and sym.initial != init_upper:
                continue
            if q_low is not None and not (
                q_low in sym.name.casefold()
                or any(q_low in alias.casefold() for alias in sym.aliases)
            ):
                continue
            items.append(sym)
        items.sort(key=lambda s: s.name)
        return items[: max(1, min(limit, 250))]

    async def search_diseases(self, *, query: str = "", limit: int = 20) -> list[DiseaseSpec]:
        await self._ensure_seeded()
        if self._repo is not None:
            return await self._repo.search_diseases(query=query, limit=limit)

        clamped = max(1, min(limit, 50))
        trimmed = query.strip().casefold()
        if not trimmed:
            return list(DISEASES_CATALOG[:clamped])
        matches = [
            d
            for d in DISEASES_CATALOG
            if trimmed in d.name.casefold()
            or trimmed in d.intro.casefold()
            or any(trimmed in s.casefold() for s in d.symptom_names)
        ]
        return matches[:clamped]

    async def analyze(
        self,
        *,
        patient_id: OpaqueId,
        actor_id: OpaqueId,
        symptoms: list[str],
        free_text: str | None = None,
        sex_override: str | None = None,
        age_override: int | None = None,
        use_ai: bool = False,
        save_log: bool = True,
    ) -> SymptomAnalysisResult:
        await self._ensure_seeded()
        profile_sex, profile_age, clinical = await self._read_patient_context(patient_id)
        sex = normalize_sex(sex_override) if sex_override else profile_sex
        age = normalize_age(age_override) if age_override is not None else profile_age

        source = "deterministic_graph"
        merged_inputs = list(normalize_symptoms(symptoms))
        if (
            use_ai
            and free_text
            and free_text.strip()
            and self._assistant is not None
            and self._assistant.is_configured
            and await self.has_ai_consent(actor_id)
        ):
            try:
                curated_pool = (
                    await self._repo.get_curated_symptoms()
                    if self._repo is not None
                    else SYMPTOMS_CATALOG
                )
                ai_extracted = await self._assistant.extract_symptoms_from_text(
                    description=free_text.strip(),
                    known_symptom_names=tuple(s.name for s in curated_pool),
                )
                if ai_extracted:
                    merged_inputs = normalize_symptoms([*merged_inputs, *ai_extracted])
                    source = "gemini_symptom_assisted"
            except Exception:
                source = "deterministic_graph"

        resolved, aliases, unknown = await self._resolve_via_repo(merged_inputs, free_text)

        red_flag = detect_red_flags(
            resolved or merged_inputs,
            age,
            sex,
            free_text=free_text,
            pregnancy_status=clinical.pregnancy_status,
        )

        if not resolved and red_flag is None:
            raise ApplicationError(
                code=ErrorCode.VALIDATION_ERROR,
                message=(
                    "None of the entered terms matched a recognized symptom yet. "
                    "Select at least one symptom from the body map or search list."
                ),
            )

        if self._repo is not None:
            candidates = await self._repo.find_candidate_diseases(symptom_names=resolved, limit=450)
            candidates_by_id = {d.disease_id: d for d in candidates}
        else:
            candidates = DISEASES_CATALOG
            candidates_by_id = DISEASES_BY_ID

        ranked = rank_diseases(candidates, resolved, sex, age)
        related = extract_related_symptoms(candidates_by_id, ranked, resolved)
        top_disease = ranked[0] if ranked else None

        overall_urgency = (
            red_flag.severity.value
            if red_flag is not None
            else (
                top_disease.urgency.value if top_disease is not None else UrgencyLevel.ROUTINE.value
            )
        )

        assessment_id: str | None = None
        if save_log and self._repo is not None and resolved:
            assessment_id = str(OpaqueId.new().value)
            await self._repo.save_assessment(
                assessment_id=assessment_id,
                patient_id=str(patient_id.value),
                sex=sex,
                age=age,
                selected_symptoms=resolved,
                top_disease_name=top_disease.name if top_disease else None,
                urgency=overall_urgency,
            )

        return SymptomAnalysisResult(
            assessment_id=assessment_id,
            sex=sex,
            age=age,
            selected_symptoms=tuple(resolved),
            resolved_aliases=tuple(aliases),
            unknown_symptoms=tuple(unknown),
            red_flag=red_flag,
            diseases=tuple(ranked),
            related_symptoms=tuple(related),
            clinical_context=clinical,
            source=source,
        )

    async def get_disease_context(
        self,
        *,
        patient_id: OpaqueId,
        disease_id: int,
        symptoms: list[str],
        sex_override: str | None = None,
        age_override: int | None = None,
        per_symptom: int = 3,
    ) -> tuple[DiseaseSpec, ExplainGraph, list[SymptomSpec]]:
        await self._ensure_seeded()
        disease = (
            await self._repo.get_disease_by_id(disease_id)
            if self._repo is not None
            else DISEASES_BY_ID.get(disease_id)
        )
        if disease is None:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND,
                message="Condition record was not found.",
            )
        profile_sex, profile_age, _clinical = await self._read_patient_context(patient_id)
        sex = normalize_sex(sex_override) if sex_override else profile_sex
        age = normalize_age(age_override) if age_override is not None else profile_age

        resolved, _, _ = await self._resolve_via_repo(symptoms, None)
        if self._repo is not None:
            candidates = await self._repo.find_candidate_diseases(
                symptom_names=resolved, target_disease_id=disease_id, limit=250
            )
            sym_pool = await self._repo.get_symptoms_by_names(list(disease.symptom_names))
            by_name = {s.name.casefold(): s for s in sym_pool}
            sym_specs = [
                by_name[name.casefold()]
                for name in disease.symptom_names
                if name.casefold() in by_name
            ]
        else:
            candidates = DISEASES_CATALOG
            sym_specs = [spec for spec in SYMPTOMS_CATALOG if spec.name in disease.symptom_names]

        graph = build_explain_graph(
            candidates,
            resolved,
            disease_id,
            sex,
            age,
            per_symptom=per_symptom,
        )
        return disease, graph, sym_specs

    async def list_ayurvedic_guides(
        self,
        *,
        patient_id: OpaqueId,
        query: str | None = None,
        category: str | None = None,
        source_type: str | None = None,
        dosha: str | None = None,
        theme: str | None = None,
        limit: int = 24,
        offset: int = 0,
    ) -> tuple[
        list[AnnotatedAyurvedicGuide],
        ClinicalContextSnapshot,
        int,
        tuple[AyurvedicFacetCount, ...],
        tuple[AyurvedicFacetCount, ...],
    ]:
        _sex, _age, clinical = await self._read_patient_context(patient_id)
        safe_limit = min(max(1, limit), 100)
        safe_offset = max(0, offset)
        if self._repo is not None:
            await self._repo.ensure_upchar_seeded(AYURVEDIC_UPCHAR_GUIDES)
            search_res: AyurvedicSearchResult = await self._repo.search_ayurvedic_guides(
                query=query,
                category=category,
                source_type=source_type,
                dosha=dosha,
                theme=theme,
                limit=safe_limit,
                offset=safe_offset,
            )
            annotated = [annotate_ayurvedic_guide(item, clinical) for item in search_res.items]
            return (
                annotated,
                clinical,
                search_res.total_count,
                search_res.categories,
                search_res.source_types,
            )

        items, total, cat_pairs, src_pairs = filter_and_paginate_ayurvedic_guides(
            AYURVEDIC_UPCHAR_GUIDES,
            query=query,
            category=category,
            source_type=source_type,
            dosha=dosha,
            theme=theme,
            limit=safe_limit,
            offset=safe_offset,
        )
        annotated = [annotate_ayurvedic_guide(item, clinical) for item in items]
        return (
            annotated,
            clinical,
            total,
            tuple(AyurvedicFacetCount(label=k, count=v) for k, v in cat_pairs),
            tuple(AyurvedicFacetCount(label=k, count=v) for k, v in src_pairs),
        )

    async def save_assessment_to_history(
        self, *, patient_id: OpaqueId, actor_id: OpaqueId, assessment_id: UUID
    ) -> str:
        if self._repo is None:
            raise ApplicationError(
                code=ErrorCode.DEPENDENCY_UNAVAILABLE,
                message="Assessment history persistence is not enabled.",
            )
        saved = await self._repo.get_assessment(str(patient_id.value), str(assessment_id))
        if saved is None:
            raise ApplicationError(
                code=ErrorCode.RESOURCE_NOT_FOUND,
                message="Symptom assessment was not found.",
            )
        summary_label = (
            f"Symptom check: {', '.join(saved.selected_symptoms[:4])}"
            + (f" (top match: {saved.top_disease_name})" if saved.top_disease_name else "")
        )[:180]
        effective = datetime.fromisoformat(saved.created_at)
        fact = await self._facts_writer.add_patient_fact(
            patient_id=patient_id,
            actor_id=actor_id,
            fact_type=FactType.OBSERVATION,
            value=Observation(
                observation_type=summary_label,
                value=f"Urgency: {saved.urgency}",
                unit="self-check",
                verification_state=VerificationState.PATIENT_CONFIRMED,
                effective_at=effective,
            ),
            effective_time=effective,
        )
        return str(fact.fact_id.value)

    async def list_recent_assessments(self, patient_id: OpaqueId) -> list[SavedAssessmentSummary]:
        if self._repo is None:
            return []
        return await self._repo.list_assessments(str(patient_id.value), limit=20)
