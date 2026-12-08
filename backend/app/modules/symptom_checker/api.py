"""Authenticated HTTP API endpoints for Disease Prediction & Ayurvedic Upchar."""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field

from app.api.security.authorization import get_actor_context, require_self_subject
from app.api.security.patient_authentication import PatientAuthenticator, authenticate_patient
from app.modules.identity.authorization import PATIENT_READ_SELF, PATIENT_WRITE_SELF
from app.modules.symptom_checker.application import (
    SYMPTOM_AI_NOTICE,
    SYMPTOM_AI_SCOPE,
    SymptomCheckerService,
)
from app.modules.symptom_checker.domain import ClinicalContextSnapshot, SymptomSpec
from app.shared.errors import ApplicationError, ErrorCode
from app.shared.types import OpaqueId


class AnalyzeSymptomsPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symptoms: list[str] = Field(default_factory=list, max_length=20)
    free_text: str | None = Field(default=None, max_length=800)
    sex: str | None = Field(default=None, max_length=32)
    age: int | None = Field(default=None, ge=0, le=130)
    use_ai: bool = False
    save_log: bool = True


class BodyPartResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    part: str
    count: int


class SymptomSummaryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: int
    name: str
    initial: str
    parts: list[str]
    departments: list[str]
    aliases: list[str]
    intro: str
    cause: str
    examine: str


class ClinicalContextResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    allergies: list[str]
    conditions: list[str]
    medications: list[str]
    pregnancy_status: str | None


class SavedAssessmentResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    assessment_id: str
    sex: str
    age: int
    selected_symptoms: list[str]
    top_disease_name: str | None
    urgency: str
    created_at: str


class BootstrapResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sex: str
    age: int
    clinical_context: ClinicalContextResponse
    parts: list[BodyPartResponse]
    disease_count: int
    symptom_count: int
    edge_count: int
    recent_assessments: list[SavedAssessmentResponse]
    ai_consent_active: bool
    ai_configured: bool
    notice_version: str
    scope: list[str]


class RedFlagResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    severity: str
    headline: str
    explanation: str
    recommended_action: str
    triggered_terms: list[str]


class DiseaseMatchResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: int
    name: str
    matched: int
    total_symptoms: int
    score: float
    departments: list[str]
    parts: list[str]
    intro: str
    symptoms_preview: list[str]
    matched_symptoms: list[str]
    urgency: str
    ayurvedic_note: str


class RelatedSymptomResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    count: int


class AnalyzeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    assessment_id: str | None
    sex: str
    age: int
    selected_symptoms: list[str]
    resolved_aliases: list[list[str]]
    unknown_symptoms: list[str]
    red_flag: RedFlagResponse | None
    diseases: list[DiseaseMatchResponse]
    related_symptoms: list[RelatedSymptomResponse]
    clinical_context: ClinicalContextResponse
    source: str


class DiseaseFullResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: int
    name: str
    initial: str
    parts: list[str]
    departments: list[str]
    sex_scope: str
    age_scope: str
    urgency: str
    intro: str
    cause: str
    symptom_summary: str
    diagnose: str
    cure: str
    prevent: str
    complication: str
    ayurvedic_note: str
    symptom_list: list[str]


class ExplainNodeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    label: str
    group: str
    is_target: bool
    is_matched: bool


class ExplainEdgeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str
    target: str
    weight: float


class ExplainGraphResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nodes: list[ExplainNodeResponse]
    edges: list[ExplainEdgeResponse]


class DiseaseContextResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    disease: DiseaseFullResponse
    explain: ExplainGraphResponse
    symptoms: list[SymptomSummaryResponse]


class FacetCountResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: str
    count: int


class AyurvedicUpcharCardResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    guide_id: str
    title: str
    sanskrit_name: str
    dosha_focus: str
    category: str
    target_themes: list[str]
    summary: str
    upchar_steps: list[str]
    ahara_diet: list[str]
    vihara_lifestyle: list[str]
    caution_flags: list[str]
    prompt_suggestion: str
    source_type: str = "curated"
    safety_tier: str = "household_diet_lifestyle"
    source_name: str = "SwasthyaSetu Curated"
    classical_reference: str = ""


class AyurvedicUpcharListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    clinical_context: ClinicalContextResponse
    items: list[AyurvedicUpcharCardResponse]
    total_count: int = 0
    limit: int = 24
    offset: int = 0
    has_more: bool = False
    categories: list[FacetCountResponse] = Field(default_factory=list)
    source_types: list[FacetCountResponse] = Field(default_factory=list)


class PrivacyConsentResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: bool
    notice_version: str = str(SYMPTOM_AI_NOTICE)
    scope: tuple[str, ...] = SYMPTOM_AI_SCOPE.values


class SaveHistoryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    fact_id: str


def _clinical_ctx(ctx: ClinicalContextSnapshot) -> ClinicalContextResponse:
    return ClinicalContextResponse(
        allergies=list(ctx.allergies),
        conditions=list(ctx.conditions),
        medications=list(ctx.medications),
        pregnancy_status=ctx.pregnancy_status,
    )


def _sym_dto(s: SymptomSpec) -> SymptomSummaryResponse:
    return SymptomSummaryResponse(
        id=s.symptom_id,
        name=s.name,
        initial=s.initial,
        parts=list(s.parts),
        departments=list(s.departments),
        aliases=list(s.aliases),
        intro=s.intro,
        cause=s.cause,
        examine=s.examine,
    )


def build_symptom_checker_router(
    *,
    service: SymptomCheckerService,
    authenticator: PatientAuthenticator,
) -> APIRouter:
    async def require_patient(
        request: Request,
        authorization: Annotated[str | None, Header()] = None,
    ) -> None:
        await authenticate_patient(request, authorization, authenticator=authenticator)

    router = APIRouter(
        prefix="/patients/{patient_id}/symptom-checker",
        tags=["symptom-checker"],
        dependencies=[Depends(require_patient)],
    )

    def _actor(request: Request) -> OpaqueId:
        actor = get_actor_context(request)
        if not actor.is_authenticated or actor.actor_id is None:
            raise ApplicationError(
                code=ErrorCode.AUTHENTICATION_REQUIRED,
                message="A valid patient account is required.",
            )
        return actor.actor_id

    @router.get(
        "/bootstrap",
        response_model=BootstrapResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def bootstrap(
        request: Request,
        response: Response,
        patient_id: UUID,
    ) -> BootstrapResponse:
        response.headers["Cache-Control"] = "no-store"
        data = await service.get_workspace_bootstrap(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor(request),
        )
        return BootstrapResponse(
            sex=data.sex,
            age=data.age,
            clinical_context=_clinical_ctx(data.clinical_context),
            parts=[BodyPartResponse(part=p.part, count=p.count) for p in data.parts],
            disease_count=data.disease_count,
            symptom_count=data.symptom_count,
            edge_count=data.edge_count,
            recent_assessments=[
                SavedAssessmentResponse(
                    assessment_id=a.assessment_id,
                    sex=a.sex,
                    age=a.age,
                    selected_symptoms=list(a.selected_symptoms),
                    top_disease_name=a.top_disease_name,
                    urgency=a.urgency,
                    created_at=a.created_at,
                )
                for a in data.recent_assessments
            ],
            ai_consent_active=data.ai_consent_active,
            ai_configured=data.ai_configured,
            notice_version=data.notice_version,
            scope=list(data.scope),
        )

    @router.get(
        "/symptoms",
        response_model=list[SymptomSummaryResponse],
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def list_or_search_symptoms(
        response: Response,
        patient_id: UUID,
        q: Annotated[str | None, Query(max_length=120)] = None,
        part: Annotated[str | None, Query(max_length=200)] = None,
        initial: Annotated[str | None, Query(max_length=4)] = None,
        limit: Annotated[int, Query(ge=1, le=250)] = 100,
    ) -> list[SymptomSummaryResponse]:
        del patient_id
        response.headers["Cache-Control"] = "no-store"
        if q is not None and not initial:
            items = await service.search_symptoms(query=q, limit=min(limit, 120), part=part)
            return [_sym_dto(s) for s in items]
        items = await service.list_symptoms_by_part(
            part=part, initial=initial, query=q, limit=limit
        )
        return [_sym_dto(s) for s in items]

    @router.post(
        "/analyze",
        response_model=AnalyzeResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def analyze_symptoms(
        request: Request,
        response: Response,
        patient_id: UUID,
        payload: AnalyzeSymptomsPayload,
    ) -> AnalyzeResponse:
        response.headers["Cache-Control"] = "no-store"
        res = await service.analyze(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor(request),
            symptoms=payload.symptoms,
            free_text=payload.free_text,
            sex_override=payload.sex,
            age_override=payload.age,
            use_ai=payload.use_ai,
            save_log=payload.save_log,
        )
        return AnalyzeResponse(
            assessment_id=res.assessment_id,
            sex=res.sex,
            age=res.age,
            selected_symptoms=list(res.selected_symptoms),
            resolved_aliases=[list(pair) for pair in res.resolved_aliases],
            unknown_symptoms=list(res.unknown_symptoms),
            red_flag=(
                RedFlagResponse(
                    severity=res.red_flag.severity.value,
                    headline=res.red_flag.headline,
                    explanation=res.red_flag.explanation,
                    recommended_action=res.red_flag.recommended_action,
                    triggered_terms=list(res.red_flag.triggered_terms),
                )
                if res.red_flag is not None
                else None
            ),
            diseases=[
                DiseaseMatchResponse(
                    id=d.disease_id,
                    name=d.name,
                    matched=d.matched,
                    total_symptoms=d.total_symptoms,
                    score=d.score,
                    departments=list(d.departments),
                    parts=list(d.parts),
                    intro=d.intro,
                    symptoms_preview=list(d.symptoms_preview),
                    matched_symptoms=list(d.matched_symptoms),
                    urgency=d.urgency.value,
                    ayurvedic_note=d.ayurvedic_note,
                )
                for d in res.diseases
            ],
            related_symptoms=[
                RelatedSymptomResponse(name=r.name, count=r.count) for r in res.related_symptoms
            ],
            clinical_context=_clinical_ctx(res.clinical_context),
            source=res.source,
        )

    @router.get(
        "/diseases",
        response_model=list[DiseaseFullResponse],
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def list_diseases(
        response: Response,
        patient_id: UUID,
        q: Annotated[str, Query(max_length=120)] = "",
        limit: Annotated[int, Query(ge=1, le=50)] = 20,
    ) -> list[DiseaseFullResponse]:
        del patient_id
        response.headers["Cache-Control"] = "no-store"
        items = await service.search_diseases(query=q, limit=limit)
        return [
            DiseaseFullResponse(
                id=d.disease_id,
                name=d.name,
                initial=d.initial,
                parts=list(d.parts),
                departments=list(d.departments),
                sex_scope=d.sex_scope.value,
                age_scope=d.age_scope.value,
                urgency=d.urgency.value,
                intro=d.intro,
                cause=d.cause,
                symptom_summary=d.symptom_summary,
                diagnose=d.diagnose,
                cure=d.cure,
                prevent=d.prevent,
                complication=d.complication,
                ayurvedic_note=d.ayurvedic_note,
                symptom_list=list(d.symptom_names),
            )
            for d in items
        ]

    @router.get(
        "/diseases/{disease_id}/context",
        response_model=DiseaseContextResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def get_disease_context(
        response: Response,
        patient_id: UUID,
        disease_id: int,
        symptoms: Annotated[str, Query(max_length=1000)] = "",
        sex: Annotated[str | None, Query(max_length=32)] = None,
        age: Annotated[int | None, Query(ge=0, le=130)] = None,
        per: Annotated[int, Query(ge=2, le=5)] = 3,
    ) -> DiseaseContextResponse:
        response.headers["Cache-Control"] = "no-store"
        parsed_syms = [s.strip() for s in symptoms.split(",") if s.strip()]
        disease, graph, sym_specs = await service.get_disease_context(
            patient_id=OpaqueId(patient_id),
            disease_id=disease_id,
            symptoms=parsed_syms,
            sex_override=sex,
            age_override=age,
            per_symptom=per,
        )
        return DiseaseContextResponse(
            disease=DiseaseFullResponse(
                id=disease.disease_id,
                name=disease.name,
                initial=disease.initial,
                parts=list(disease.parts),
                departments=list(disease.departments),
                sex_scope=disease.sex_scope.value,
                age_scope=disease.age_scope.value,
                urgency=disease.urgency.value,
                intro=disease.intro,
                cause=disease.cause,
                symptom_summary=disease.symptom_summary,
                diagnose=disease.diagnose,
                cure=disease.cure,
                prevent=disease.prevent,
                complication=disease.complication,
                ayurvedic_note=disease.ayurvedic_note,
                symptom_list=list(disease.symptom_names),
            ),
            explain=ExplainGraphResponse(
                nodes=[
                    ExplainNodeResponse(
                        id=n.node_id,
                        label=n.label,
                        group=n.group,
                        is_target=n.is_target,
                        is_matched=n.is_matched,
                    )
                    for n in graph.nodes
                ],
                edges=[
                    ExplainEdgeResponse(source=e.source, target=e.target, weight=e.weight)
                    for e in graph.edges
                ],
            ),
            symptoms=[_sym_dto(s) for s in sym_specs],
        )

    @router.get(
        "/ayurvedic-upchar",
        response_model=AyurvedicUpcharListResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def list_ayurvedic_upchar(
        response: Response,
        patient_id: UUID,
        q: Annotated[str | None, Query(max_length=120)] = None,
        category: Annotated[str | None, Query(max_length=120)] = None,
        source_type: Annotated[str | None, Query(max_length=48)] = None,
        dosha: Annotated[str | None, Query(max_length=48)] = None,
        theme: Annotated[str | None, Query(max_length=120)] = None,
        limit: Annotated[int, Query(ge=1, le=100)] = 24,
        offset: Annotated[int, Query(ge=0, le=5000)] = 0,
    ) -> AyurvedicUpcharListResponse:
        response.headers["Cache-Control"] = "no-store"
        (
            guides,
            clinical,
            total_count,
            categories,
            source_types,
        ) = await service.list_ayurvedic_guides(
            patient_id=OpaqueId(patient_id),
            query=q,
            category=category,
            source_type=source_type,
            dosha=dosha,
            theme=theme,
            limit=limit,
            offset=offset,
        )
        return AyurvedicUpcharListResponse(
            clinical_context=_clinical_ctx(clinical),
            items=[
                AyurvedicUpcharCardResponse(
                    guide_id=item.guide.guide_id,
                    title=item.guide.title,
                    sanskrit_name=item.guide.sanskrit_name,
                    dosha_focus=item.guide.dosha_focus,
                    category=item.guide.category,
                    target_themes=list(item.guide.target_themes),
                    summary=item.guide.summary,
                    upchar_steps=list(item.guide.upchar_steps),
                    ahara_diet=list(item.guide.ahara_diet),
                    vihara_lifestyle=list(item.guide.vihara_lifestyle),
                    caution_flags=list(item.caution_flags),
                    prompt_suggestion=item.guide.prompt_suggestion,
                    source_type=item.guide.source_type,
                    safety_tier=item.guide.safety_tier,
                    source_name=item.guide.source_name,
                    classical_reference=item.guide.classical_reference,
                )
                for item in guides
            ],
            total_count=total_count,
            limit=limit,
            offset=offset,
            has_more=(offset + len(guides)) < total_count,
            categories=[FacetCountResponse(label=f.label, count=f.count) for f in categories],
            source_types=[FacetCountResponse(label=f.label, count=f.count) for f in source_types],
        )

    @router.post(
        "/assessments/{assessment_id}/save-to-history",
        response_model=SaveHistoryResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def save_to_history(
        request: Request,
        response: Response,
        patient_id: UUID,
        assessment_id: UUID,
    ) -> SaveHistoryResponse:
        response.headers["Cache-Control"] = "no-store"
        fact_id = await service.save_assessment_to_history(
            patient_id=OpaqueId(patient_id),
            actor_id=_actor(request),
            assessment_id=assessment_id,
        )
        return SaveHistoryResponse(fact_id=fact_id)

    @router.get(
        "/privacy-consent",
        response_model=PrivacyConsentResponse,
        dependencies=[Depends(require_self_subject(PATIENT_READ_SELF, "patient_id"))],
    )
    async def read_consent(
        request: Request,
        response: Response,
        patient_id: UUID,
    ) -> PrivacyConsentResponse:
        del patient_id
        response.headers["Cache-Control"] = "no-store"
        return PrivacyConsentResponse(active=await service.has_ai_consent(_actor(request)))

    @router.post(
        "/privacy-consent",
        response_model=PrivacyConsentResponse,
        status_code=status.HTTP_201_CREATED,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def grant_consent(
        request: Request,
        response: Response,
        patient_id: UUID,
    ) -> PrivacyConsentResponse:
        del patient_id
        response.headers["Cache-Control"] = "no-store"
        await service.grant_ai_consent(_actor(request))
        return PrivacyConsentResponse(active=True)

    @router.delete(
        "/privacy-consent",
        response_model=PrivacyConsentResponse,
        dependencies=[Depends(require_self_subject(PATIENT_WRITE_SELF, "patient_id"))],
    )
    async def revoke_consent(
        request: Request,
        response: Response,
        patient_id: UUID,
    ) -> PrivacyConsentResponse:
        del patient_id
        response.headers["Cache-Control"] = "no-store"
        await service.revoke_ai_consent(_actor(request))
        return PrivacyConsentResponse(active=False)

    return router
