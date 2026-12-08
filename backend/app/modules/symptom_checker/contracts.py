"""Application contracts and persistence/assistant protocols for Symptom Checker."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from app.modules.symptom_checker.domain import (
    AyurvedicUpcharGuide,
    BodyPartCount,
    ClinicalContextSnapshot,
    DiseaseSpec,
    SymptomSpec,
)


@dataclass(frozen=True)
class AyurvedicFacetCount:
    label: str
    count: int


@dataclass(frozen=True)
class AyurvedicSearchResult:
    items: tuple[AyurvedicUpcharGuide, ...]
    total_count: int
    categories: tuple[AyurvedicFacetCount, ...]
    source_types: tuple[AyurvedicFacetCount, ...]


@dataclass(frozen=True)
class WorkspaceBootstrap:
    sex: str
    age: int
    clinical_context: ClinicalContextSnapshot
    parts: tuple[BodyPartCount, ...]
    disease_count: int
    symptom_count: int
    edge_count: int
    recent_assessments: tuple[SavedAssessmentSummary, ...]
    ai_consent_active: bool
    ai_configured: bool
    notice_version: str
    scope: tuple[str, ...]


@dataclass(frozen=True)
class SavedAssessmentSummary:
    assessment_id: str
    sex: str
    age: int
    selected_symptoms: tuple[str, ...]
    top_disease_name: str | None
    urgency: str
    created_at: str


class SymptomCatalogRepository(Protocol):
    async def ensure_seeded(
        self,
        diseases: tuple[DiseaseSpec, ...],
        symptoms: tuple[SymptomSpec, ...],
    ) -> None: ...

    async def get_catalog_stats(self) -> tuple[int, int, int, list[BodyPartCount]]: ...

    async def search_symptoms(
        self,
        *,
        query: str,
        limit: int = 20,
        part: str | None = None,
    ) -> list[SymptomSpec]: ...

    async def list_symptoms_by_part(
        self,
        *,
        part: str | None = None,
        initial: str | None = None,
        query: str | None = None,
        limit: int = 120,
    ) -> list[SymptomSpec]: ...

    async def get_symptoms_by_names(self, names: list[str]) -> list[SymptomSpec]: ...

    async def get_curated_symptoms(self) -> tuple[SymptomSpec, ...]: ...

    async def find_candidate_diseases(
        self,
        *,
        symptom_names: list[str],
        target_disease_id: int | None = None,
        limit: int = 450,
    ) -> tuple[DiseaseSpec, ...]: ...

    async def get_disease_by_id(self, disease_id: int) -> DiseaseSpec | None: ...

    async def search_diseases(self, *, query: str = "", limit: int = 20) -> list[DiseaseSpec]: ...

    async def replace_full_graph(
        self,
        diseases: list[DiseaseSpec],
        symptoms: list[SymptomSpec],
    ) -> tuple[int, int, int]: ...

    async def save_assessment(
        self,
        *,
        assessment_id: str,
        patient_id: str,
        sex: str,
        age: int,
        selected_symptoms: list[str],
        top_disease_name: str | None,
        urgency: str,
    ) -> None: ...

    async def list_assessments(
        self, patient_id: str, *, limit: int = 20
    ) -> list[SavedAssessmentSummary]: ...

    async def get_assessment(
        self, patient_id: str, assessment_id: str
    ) -> SavedAssessmentSummary | None: ...

    async def ensure_upchar_seeded(self, guides: tuple[AyurvedicUpcharGuide, ...]) -> None: ...

    async def search_ayurvedic_guides(
        self,
        *,
        query: str | None = None,
        category: str | None = None,
        source_type: str | None = None,
        dosha: str | None = None,
        theme: str | None = None,
        limit: int = 24,
        offset: int = 0,
    ) -> AyurvedicSearchResult: ...

    async def replace_ayurvedic_guides(self, guides: list[AyurvedicUpcharGuide]) -> int: ...


class ExternalSymptomAssistant(Protocol):
    @property
    def is_configured(self) -> bool: ...

    async def extract_symptoms_from_text(
        self,
        *,
        description: str,
        known_symptom_names: tuple[str, ...],
    ) -> list[str]: ...
