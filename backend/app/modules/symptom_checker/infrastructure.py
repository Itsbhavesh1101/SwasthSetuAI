"""PostgreSQL knowledge-graph persistence, indexed query repository, and Gemini assistant."""

from __future__ import annotations

import asyncio
import json
import re
from datetime import datetime
from typing import Any
from uuid import UUID

from google import genai
from google.genai import types
from pydantic import SecretStr
from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
    and_,
    case,
    cast,
    delete,
    func,
    or_,
    select,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.modules.symptom_checker.contracts import (
    AyurvedicFacetCount,
    AyurvedicSearchResult,
    SavedAssessmentSummary,
)
from app.modules.symptom_checker.domain import (
    AgeScope,
    AyurvedicUpcharGuide,
    BodyPartCount,
    DiseaseSpec,
    SexScope,
    SymptomSpec,
    UrgencyLevel,
    build_ayurvedic_search_text,
)
from app.shared.persistence import Base
from app.shared.types import utc_now


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class DoctorDiseaseRecord(Base):
    __tablename__ = "doctor_diseases"
    __table_args__ = (Index("ix_doctor_diseases_tier_symptom_count", "tier", "symptom_count"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    initial: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    parts: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    departments: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    sex_scope: Mapped[str] = mapped_column(String(16), nullable=False)
    age_scope: Mapped[str] = mapped_column(String(16), nullable=False)
    urgency: Mapped[str] = mapped_column(String(16), nullable=False)
    intro: Mapped[str] = mapped_column(Text, nullable=False)
    cause: Mapped[str] = mapped_column(Text, nullable=False)
    symptom_summary: Mapped[str] = mapped_column(Text, nullable=False)
    diagnose: Mapped[str] = mapped_column(Text, nullable=False)
    cure: Mapped[str] = mapped_column(Text, nullable=False)
    prevent: Mapped[str] = mapped_column(Text, nullable=False)
    complication: Mapped[str] = mapped_column(Text, nullable=False)
    ayurvedic_note: Mapped[str] = mapped_column(Text, nullable=False)
    symptom_list: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    symptom_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tier: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    source_tag: Mapped[str] = mapped_column(
        String(64), nullable=False, default="swasthyasetu_curated"
    )


class DoctorSymptomRecord(Base):
    __tablename__ = "doctor_symptoms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    initial: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    parts: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    departments: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    aliases: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    intro: Mapped[str] = mapped_column(Text, nullable=False)
    cause: Mapped[str] = mapped_column(Text, nullable=False)
    examine: Mapped[str] = mapped_column(Text, nullable=False)
    source_tag: Mapped[str] = mapped_column(
        String(64), nullable=False, default="swasthyasetu_curated"
    )


class DoctorDiseaseSymptomRecord(Base):
    __tablename__ = "doctor_disease_symptoms"
    __table_args__ = (Index("ix_doctor_disease_symptoms_name", "symptom_name"),)

    disease_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "doctor_diseases.id",
            name="fk_doctor_disease_symptoms_disease_id",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    symptom_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "doctor_symptoms.id",
            name="fk_doctor_disease_symptoms_symptom_id",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    symptom_name: Mapped[str] = mapped_column(String(500), nullable=False)


class DoctorSymptomPartRecord(Base):
    __tablename__ = "doctor_symptom_parts"
    __table_args__ = (Index("ix_doctor_symptom_parts_part_sym", "part", "symptom_id"),)

    part: Mapped[str] = mapped_column(String(64), primary_key=True)
    symptom_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "doctor_symptoms.id",
            name="fk_doctor_symptom_parts_symptom_id",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )


class DoctorAssessmentLogRecord(Base):
    __tablename__ = "doctor_assessment_logs"
    __table_args__ = (
        Index("ix_doctor_assessment_logs_patient_created", "patient_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    patient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "patients.id",
            name="fk_doctor_assessment_logs_patient_id_patients",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    sex: Mapped[str] = mapped_column(String(16), nullable=False)
    age: Mapped[int] = mapped_column(Integer, nullable=False)
    selected_symptoms: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    top_disease_name: Mapped[str | None] = mapped_column(String(500), nullable=True)
    urgency: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class AyurvedicUpcharRecord(Base):
    __tablename__ = "ayurvedic_upchar_guides"
    __table_args__ = (Index("ix_ayurvedic_upchar_guides_tier_id", "tier", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    guide_id: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(400), nullable=False)
    sanskrit_name: Mapped[str] = mapped_column(String(400), nullable=False, default="")
    dosha_focus: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    source_type: Mapped[str] = mapped_column(
        String(48), nullable=False, default="curated", index=True
    )
    safety_tier: Mapped[str] = mapped_column(
        String(48), nullable=False, default="household_diet_lifestyle"
    )
    source_name: Mapped[str] = mapped_column(
        String(200), nullable=False, default="SwasthyaSetu Curated"
    )
    classical_reference: Mapped[str] = mapped_column(String(400), nullable=False, default="")
    tier: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    target_themes: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    upchar_steps: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    ahara_diet: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    vihara_lifestyle: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    caution_conditions: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    avoid_allergens: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    prompt_suggestion: Mapped[str] = mapped_column(Text, nullable=False)
    search_text: Mapped[str] = mapped_column(Text, nullable=False)


def _row_to_ayurvedic_guide(row: AyurvedicUpcharRecord) -> AyurvedicUpcharGuide:
    return AyurvedicUpcharGuide(
        guide_id=row.guide_id,
        title=row.title,
        sanskrit_name=row.sanskrit_name,
        dosha_focus=row.dosha_focus,
        category=row.category,
        target_themes=tuple(row.target_themes or ()),
        summary=row.summary,
        upchar_steps=tuple(row.upchar_steps or ()),
        ahara_diet=tuple(row.ahara_diet or ()),
        vihara_lifestyle=tuple(row.vihara_lifestyle or ()),
        caution_conditions=tuple(row.caution_conditions or ()),
        avoid_allergens=tuple(row.avoid_allergens or ()),
        prompt_suggestion=row.prompt_suggestion,
        source_type=row.source_type,
        safety_tier=row.safety_tier,
        source_name=row.source_name,
        classical_reference=row.classical_reference,
        tier=row.tier,
    )


def _ayurvedic_guide_values(guide: AyurvedicUpcharGuide) -> dict[str, Any]:
    return {
        "guide_id": guide.guide_id[:160],
        "title": guide.title[:400],
        "sanskrit_name": guide.sanskrit_name[:400],
        "dosha_focus": guide.dosha_focus[:160],
        "category": guide.category[:120],
        "source_type": guide.source_type[:48],
        "safety_tier": guide.safety_tier[:48],
        "source_name": guide.source_name[:200],
        "classical_reference": guide.classical_reference[:400],
        "tier": guide.tier,
        "target_themes": list(guide.target_themes),
        "summary": guide.summary,
        "upchar_steps": list(guide.upchar_steps),
        "ahara_diet": list(guide.ahara_diet),
        "vihara_lifestyle": list(guide.vihara_lifestyle),
        "caution_conditions": list(guide.caution_conditions),
        "avoid_allergens": list(guide.avoid_allergens),
        "prompt_suggestion": guide.prompt_suggestion,
        "search_text": build_ayurvedic_search_text(guide),
    }


def _row_to_symptom_spec(row: DoctorSymptomRecord) -> SymptomSpec:
    return SymptomSpec(
        symptom_id=row.id,
        name=row.name,
        initial=row.initial,
        parts=tuple(row.parts or ()),
        departments=tuple(row.departments or ()),
        aliases=tuple(row.aliases or ()),
        intro=row.intro,
        cause=row.cause,
        examine=row.examine,
        source_tag=row.source_tag,
    )


def _row_to_disease_spec(row: DoctorDiseaseRecord) -> DiseaseSpec:
    try:
        sex_scope = SexScope(row.sex_scope)
    except ValueError:
        sex_scope = SexScope.ANY
    try:
        age_scope = AgeScope(row.age_scope)
    except ValueError:
        age_scope = AgeScope.ANY
    try:
        urgency = UrgencyLevel(row.urgency)
    except ValueError:
        urgency = UrgencyLevel.ROUTINE
    return DiseaseSpec(
        disease_id=row.id,
        name=row.name,
        initial=row.initial,
        parts=tuple(row.parts or ()),
        departments=tuple(row.departments or ()),
        sex_scope=sex_scope,
        age_scope=age_scope,
        symptom_names=tuple(row.symptom_list or ()),
        urgency=urgency,
        intro=row.intro,
        cause=row.cause,
        symptom_summary=row.symptom_summary,
        diagnose=row.diagnose,
        cure=row.cure,
        prevent=row.prevent,
        complication=row.complication,
        ayurvedic_note=row.ayurvedic_note,
        tier=row.tier,
        source_tag=row.source_tag,
    )


class PostgresSymptomCatalogRepository:
    """Async SQLAlchemy repository for seeded Doctor graph tables & assessment history."""

    def __init__(self, session_factory: Any) -> None:
        self._session_factory = session_factory
        self._seeded = False
        self._seed_lock = asyncio.Lock()
        self._upchar_seeded = False
        self._upchar_lock = asyncio.Lock()

    async def ensure_seeded(
        self,
        diseases: tuple[DiseaseSpec, ...],
        symptoms: tuple[SymptomSpec, ...],
    ) -> None:
        if self._seeded:
            return
        async with self._seed_lock:
            if self._seeded:
                return
            async with self._session_factory() as session:
                assert isinstance(session, AsyncSession)
                disease_total = (
                    await session.execute(select(func.count()).select_from(DoctorDiseaseRecord))
                ).scalar_one()
                symptom_total = (
                    await session.execute(select(func.count()).select_from(DoctorSymptomRecord))
                ).scalar_one()

                # Skip heavy scan once full or curated catalog is already populated.
                if disease_total >= len(diseases) and symptom_total >= len(symptoms):
                    self._seeded = True
                    return

                existing_ids = set(
                    (await session.execute(select(DoctorDiseaseRecord.id))).scalars().all()
                )
                sym_existing = set(
                    (await session.execute(select(DoctorSymptomRecord.id))).scalars().all()
                )
                part_existing = set(
                    (
                        await session.execute(
                            select(DoctorSymptomPartRecord.part, DoctorSymptomPartRecord.symptom_id)
                        )
                    )
                    .tuples()
                    .all()
                )
                edge_existing = set(
                    (
                        await session.execute(
                            select(
                                DoctorDiseaseSymptomRecord.disease_id,
                                DoctorDiseaseSymptomRecord.symptom_id,
                            )
                        )
                    )
                    .tuples()
                    .all()
                )

                sym_by_name = {s.name: s.symptom_id for s in symptoms}
                changed = False

                for sym in symptoms:
                    if sym.symptom_id in sym_existing:
                        continue
                    changed = True
                    session.add(
                        DoctorSymptomRecord(
                            id=sym.symptom_id,
                            name=sym.name,
                            initial=sym.initial,
                            parts=list(sym.parts),
                            departments=list(sym.departments),
                            aliases=list(sym.aliases),
                            intro=sym.intro,
                            cause=sym.cause,
                            examine=sym.examine,
                            source_tag=sym.source_tag,
                        )
                    )
                for dis in diseases:
                    if dis.disease_id in existing_ids:
                        continue
                    changed = True
                    session.add(
                        DoctorDiseaseRecord(
                            id=dis.disease_id,
                            name=dis.name,
                            initial=dis.initial,
                            parts=list(dis.parts),
                            departments=list(dis.departments),
                            sex_scope=dis.sex_scope.value,
                            age_scope=dis.age_scope.value,
                            urgency=dis.urgency.value,
                            intro=dis.intro,
                            cause=dis.cause,
                            symptom_summary=dis.symptom_summary,
                            diagnose=dis.diagnose,
                            cure=dis.cure,
                            prevent=dis.prevent,
                            complication=dis.complication,
                            ayurvedic_note=dis.ayurvedic_note,
                            symptom_list=list(dis.symptom_names),
                            symptom_count=len(dis.symptom_names),
                            tier=dis.tier,
                            source_tag=dis.source_tag,
                        )
                    )
                if changed:
                    await session.flush()

                seen_parts = set(part_existing)
                for sym in symptoms:
                    for part in sym.parts:
                        part_key = (part, sym.symptom_id)
                        if part_key in seen_parts:
                            continue
                        seen_parts.add(part_key)
                        changed = True
                        session.add(DoctorSymptomPartRecord(part=part, symptom_id=sym.symptom_id))

                seen_edges = set(edge_existing)
                for dis in diseases:
                    for sym_name in dis.symptom_names:
                        sid = sym_by_name.get(sym_name)
                        if sid is None:
                            continue
                        edge_key = (dis.disease_id, sid)
                        if edge_key in seen_edges:
                            continue
                        seen_edges.add(edge_key)
                        changed = True
                        session.add(
                            DoctorDiseaseSymptomRecord(
                                disease_id=dis.disease_id,
                                symptom_id=sid,
                                symptom_name=sym_name,
                            )
                        )

                if changed:
                    await session.commit()
            self._seeded = True

    async def get_catalog_stats(self) -> tuple[int, int, int, list[BodyPartCount]]:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            disease_count = int(
                (
                    await session.execute(select(func.count()).select_from(DoctorDiseaseRecord))
                ).scalar_one()
            )
            symptom_count = int(
                (
                    await session.execute(select(func.count()).select_from(DoctorSymptomRecord))
                ).scalar_one()
            )
            edge_count = int(
                (
                    await session.execute(
                        select(func.count()).select_from(DoctorDiseaseSymptomRecord)
                    )
                ).scalar_one()
            )
            part_rows = (
                await session.execute(
                    select(
                        DoctorSymptomPartRecord.part,
                        func.count(DoctorSymptomPartRecord.symptom_id),
                    )
                    .group_by(DoctorSymptomPartRecord.part)
                    .order_by(
                        func.count(DoctorSymptomPartRecord.symptom_id).desc(),
                        DoctorSymptomPartRecord.part.asc(),
                    )
                )
            ).all()
            parts = [BodyPartCount(part=row[0], count=int(row[1])) for row in part_rows]
            return disease_count, symptom_count, edge_count, parts

    async def search_symptoms(
        self,
        *,
        query: str,
        limit: int = 20,
        part: str | None = None,
    ) -> list[SymptomSpec]:
        clamped = max(1, min(limit, 200))
        trimmed = query.strip()
        parts_low = [p.strip().casefold() for p in part.split(",") if p.strip()] if part else []

        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = select(DoctorSymptomRecord)
            if parts_low:
                part_subq = select(DoctorSymptomPartRecord.symptom_id).where(
                    func.lower(DoctorSymptomPartRecord.part).in_(parts_low)
                )
                stmt = stmt.where(DoctorSymptomRecord.id.in_(part_subq))

            if trimmed:
                esc = _escape_like(trimmed.casefold())
                prefix_pat = f"{esc}%"
                sub_pat = f"%{esc}%"
                alias_col = cast(DoctorSymptomRecord.aliases, Text)
                parts_col = cast(DoctorSymptomRecord.parts, Text)

                predicates = [
                    func.lower(DoctorSymptomRecord.name).like(sub_pat, escape="\\"),
                    alias_col.ilike(sub_pat, escape="\\"),
                ]
                if not parts_low:
                    predicates.append(parts_col.ilike(sub_pat, escape="\\"))
                stmt = stmt.where(or_(*predicates))

                rank_expr = case(
                    (func.lower(DoctorSymptomRecord.name).like(prefix_pat, escape="\\"), 0),
                    (alias_col.ilike(sub_pat, escape="\\"), 1),
                    (func.lower(DoctorSymptomRecord.name).like(sub_pat, escape="\\"), 2),
                    else_=3,
                )
                curated_rank = case(
                    (DoctorSymptomRecord.source_tag == "swasthyasetu_curated", 0),
                    else_=1,
                )
                stmt = stmt.order_by(
                    rank_expr.asc(),
                    curated_rank.asc(),
                    func.char_length(DoctorSymptomRecord.name).asc(),
                    DoctorSymptomRecord.name.asc(),
                )
            else:
                curated_rank = case(
                    (DoctorSymptomRecord.source_tag == "swasthyasetu_curated", 0),
                    else_=1,
                )
                stmt = stmt.order_by(curated_rank.asc(), DoctorSymptomRecord.name.asc())

            stmt = stmt.limit(clamped)
            rows = (await session.execute(stmt)).scalars().all()
            return [_row_to_symptom_spec(row) for row in rows]

    async def list_symptoms_by_part(
        self,
        *,
        part: str | None = None,
        initial: str | None = None,
        query: str | None = None,
        limit: int = 120,
    ) -> list[SymptomSpec]:
        clamped = max(1, min(limit, 250))
        parts_low = [p.strip().casefold() for p in part.split(",") if p.strip()] if part else []
        init_upper = initial.strip().upper() if initial and initial.strip() else None
        trimmed_q = query.strip() if query and query.strip() else None

        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = select(DoctorSymptomRecord)
            if parts_low:
                part_subq = select(DoctorSymptomPartRecord.symptom_id).where(
                    func.lower(DoctorSymptomPartRecord.part).in_(parts_low)
                )
                stmt = stmt.where(DoctorSymptomRecord.id.in_(part_subq))

            if init_upper:
                stmt = stmt.where(func.upper(DoctorSymptomRecord.initial) == init_upper)

            if trimmed_q:
                esc = _escape_like(trimmed_q.casefold())
                sub_pat = f"%{esc}%"
                stmt = stmt.where(
                    or_(
                        func.lower(DoctorSymptomRecord.name).like(sub_pat, escape="\\"),
                        cast(DoctorSymptomRecord.aliases, Text).ilike(sub_pat, escape="\\"),
                    )
                )

            curated_rank = case(
                (DoctorSymptomRecord.source_tag == "swasthyasetu_curated", 0),
                else_=1,
            )
            stmt = stmt.order_by(curated_rank.asc(), DoctorSymptomRecord.name.asc()).limit(clamped)
            rows = (await session.execute(stmt)).scalars().all()
            return [_row_to_symptom_spec(row) for row in rows]

    async def get_symptoms_by_names(self, names: list[str]) -> list[SymptomSpec]:
        clean = [n.strip().casefold() for n in names if n and n.strip()]
        if not clean:
            return []
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = select(DoctorSymptomRecord).where(
                func.lower(DoctorSymptomRecord.name).in_(clean)
            )
            rows = (await session.execute(stmt)).scalars().all()
            return [_row_to_symptom_spec(row) for row in rows]

    async def get_curated_symptoms(self) -> tuple[SymptomSpec, ...]:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = (
                select(DoctorSymptomRecord)
                .where(DoctorSymptomRecord.source_tag == "swasthyasetu_curated")
                .order_by(DoctorSymptomRecord.id.asc())
            )
            rows = (await session.execute(stmt)).scalars().all()
            return tuple(_row_to_symptom_spec(row) for row in rows)

    async def find_candidate_diseases(
        self,
        *,
        symptom_names: list[str],
        target_disease_id: int | None = None,
        limit: int = 450,
    ) -> tuple[DiseaseSpec, ...]:
        names_low = list(dict.fromkeys(s.strip().casefold() for s in symptom_names if s.strip()))
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            candidate_ids: list[int] = []
            if names_low:
                id_stmt = (
                    select(DoctorDiseaseSymptomRecord.disease_id)
                    .join(
                        DoctorDiseaseRecord,
                        DoctorDiseaseRecord.id == DoctorDiseaseSymptomRecord.disease_id,
                    )
                    .where(func.lower(DoctorDiseaseSymptomRecord.symptom_name).in_(names_low))
                    .group_by(
                        DoctorDiseaseSymptomRecord.disease_id,
                        DoctorDiseaseRecord.tier,
                        DoctorDiseaseRecord.symptom_count,
                    )
                    .order_by(
                        func.count(DoctorDiseaseSymptomRecord.symptom_id).desc(),
                        DoctorDiseaseRecord.tier.asc(),
                        DoctorDiseaseRecord.symptom_count.asc(),
                    )
                    .limit(limit)
                )
                candidate_ids = list((await session.execute(id_stmt)).scalars().all())

            if target_disease_id is not None and target_disease_id not in candidate_ids:
                candidate_ids.append(target_disease_id)

            if not candidate_ids:
                return ()

            dis_rows = (
                (
                    await session.execute(
                        select(DoctorDiseaseRecord).where(DoctorDiseaseRecord.id.in_(candidate_ids))
                    )
                )
                .scalars()
                .all()
            )
            return tuple(_row_to_disease_spec(row) for row in dis_rows)

    async def get_disease_by_id(self, disease_id: int) -> DiseaseSpec | None:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            row = (
                await session.execute(
                    select(DoctorDiseaseRecord).where(DoctorDiseaseRecord.id == disease_id)
                )
            ).scalar_one_or_none()
            return _row_to_disease_spec(row) if row is not None else None

    async def search_diseases(self, *, query: str = "", limit: int = 20) -> list[DiseaseSpec]:
        clamped = max(1, min(limit, 50))
        trimmed = query.strip()
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = select(DoctorDiseaseRecord)
            if trimmed:
                esc = _escape_like(trimmed.casefold())
                sub_pat = f"%{esc}%"
                prefix_pat = f"{esc}%"
                stmt = stmt.where(
                    or_(
                        func.lower(DoctorDiseaseRecord.name).like(sub_pat, escape="\\"),
                        DoctorDiseaseRecord.intro.ilike(sub_pat, escape="\\"),
                        cast(DoctorDiseaseRecord.symptom_list, Text).ilike(sub_pat, escape="\\"),
                    )
                )
                prefix_rank = case(
                    (func.lower(DoctorDiseaseRecord.name).like(prefix_pat, escape="\\"), 0),
                    (func.lower(DoctorDiseaseRecord.name).like(sub_pat, escape="\\"), 1),
                    else_=2,
                )
                stmt = stmt.order_by(
                    prefix_rank.asc(),
                    DoctorDiseaseRecord.tier.asc(),
                    DoctorDiseaseRecord.symptom_count.desc(),
                    DoctorDiseaseRecord.name.asc(),
                )
            else:
                stmt = stmt.order_by(
                    DoctorDiseaseRecord.tier.asc(),
                    DoctorDiseaseRecord.symptom_count.desc(),
                    DoctorDiseaseRecord.name.asc(),
                )
            stmt = stmt.limit(clamped)
            rows = (await session.execute(stmt)).scalars().all()
            return [_row_to_disease_spec(row) for row in rows]

    async def replace_full_graph(
        self,
        diseases: list[DiseaseSpec],
        symptoms: list[SymptomSpec],
    ) -> tuple[int, int, int]:
        sym_by_name = {s.name.casefold(): s.symptom_id for s in symptoms}

        part_rows: list[dict[str, Any]] = []
        seen_parts: set[tuple[str, int]] = set()
        for sym in symptoms:
            for part in sym.parts:
                key = (part, sym.symptom_id)
                if key not in seen_parts:
                    seen_parts.add(key)
                    part_rows.append({"part": part, "symptom_id": sym.symptom_id})

        edge_rows: list[dict[str, Any]] = []
        seen_edges: set[tuple[int, int]] = set()
        sym_name_by_id = {s.symptom_id: s.name for s in symptoms}
        for dis in diseases:
            for raw_sym in dis.symptom_names:
                sid = sym_by_name.get(raw_sym.casefold())
                if sid is None:
                    continue
                edge_key = (dis.disease_id, sid)
                if edge_key not in seen_edges:
                    seen_edges.add(edge_key)
                    edge_rows.append(
                        {
                            "disease_id": dis.disease_id,
                            "symptom_id": sid,
                            "symptom_name": sym_name_by_id[sid][:500],
                        }
                    )

        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            await session.execute(delete(DoctorDiseaseSymptomRecord))
            await session.execute(delete(DoctorSymptomPartRecord))
            await session.execute(delete(DoctorDiseaseRecord))
            await session.execute(delete(DoctorSymptomRecord))
            await session.flush()

            batch_size = 1500
            sym_dicts = [
                {
                    "id": sym.symptom_id,
                    "name": sym.name[:500],
                    "initial": sym.initial[:8],
                    "parts": list(sym.parts),
                    "departments": list(sym.departments),
                    "aliases": list(sym.aliases),
                    "intro": sym.intro,
                    "cause": sym.cause,
                    "examine": sym.examine,
                    "source_tag": sym.source_tag[:64],
                }
                for sym in symptoms
            ]
            for start in range(0, len(sym_dicts), batch_size):
                stmt = (
                    pg_insert(DoctorSymptomRecord)
                    .values(sym_dicts[start : start + batch_size])
                    .on_conflict_do_nothing()
                )
                await session.execute(stmt)

            dis_dicts = [
                {
                    "id": dis.disease_id,
                    "name": dis.name[:500],
                    "initial": dis.initial[:8],
                    "parts": list(dis.parts),
                    "departments": list(dis.departments),
                    "sex_scope": dis.sex_scope.value,
                    "age_scope": dis.age_scope.value,
                    "urgency": dis.urgency.value,
                    "intro": dis.intro,
                    "cause": dis.cause,
                    "symptom_summary": dis.symptom_summary,
                    "diagnose": dis.diagnose,
                    "cure": dis.cure,
                    "prevent": dis.prevent,
                    "complication": dis.complication,
                    "ayurvedic_note": dis.ayurvedic_note,
                    "symptom_list": list(dis.symptom_names),
                    "symptom_count": len(dis.symptom_names),
                    "tier": dis.tier,
                    "source_tag": dis.source_tag[:64],
                }
                for dis in diseases
            ]
            for start in range(0, len(dis_dicts), batch_size):
                stmt = (
                    pg_insert(DoctorDiseaseRecord)
                    .values(dis_dicts[start : start + batch_size])
                    .on_conflict_do_nothing()
                )
                await session.execute(stmt)

            await session.flush()

            for start in range(0, len(part_rows), batch_size):
                stmt = (
                    pg_insert(DoctorSymptomPartRecord)
                    .values(part_rows[start : start + batch_size])
                    .on_conflict_do_nothing()
                )
                await session.execute(stmt)

            for start in range(0, len(edge_rows), batch_size):
                stmt = (
                    pg_insert(DoctorDiseaseSymptomRecord)
                    .values(edge_rows[start : start + batch_size])
                    .on_conflict_do_nothing()
                )
                await session.execute(stmt)

            await session.commit()
        self._seeded = True
        return len(diseases), len(symptoms), len(edge_rows)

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
    ) -> None:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            session.add(
                DoctorAssessmentLogRecord(
                    id=UUID(assessment_id),
                    patient_id=UUID(patient_id),
                    sex=sex,
                    age=age,
                    selected_symptoms=list(selected_symptoms),
                    top_disease_name=top_disease_name[:500] if top_disease_name else None,
                    urgency=urgency,
                    created_at=utc_now(),
                )
            )
            await session.commit()

    async def list_assessments(
        self, patient_id: str, *, limit: int = 20
    ) -> list[SavedAssessmentSummary]:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = (
                select(DoctorAssessmentLogRecord)
                .where(DoctorAssessmentLogRecord.patient_id == UUID(patient_id))
                .order_by(DoctorAssessmentLogRecord.created_at.desc())
                .limit(limit)
            )
            rows = (await session.execute(stmt)).scalars().all()
            return [
                SavedAssessmentSummary(
                    assessment_id=str(row.id),
                    sex=row.sex,
                    age=row.age,
                    selected_symptoms=tuple(row.selected_symptoms),
                    top_disease_name=row.top_disease_name,
                    urgency=row.urgency,
                    created_at=row.created_at.isoformat(),
                )
                for row in rows
            ]

    async def get_assessment(
        self, patient_id: str, assessment_id: str
    ) -> SavedAssessmentSummary | None:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            stmt = select(DoctorAssessmentLogRecord).where(
                DoctorAssessmentLogRecord.patient_id == UUID(patient_id),
                DoctorAssessmentLogRecord.id == UUID(assessment_id),
            )
            row = (await session.execute(stmt)).scalar_one_or_none()
            if row is None:
                return None
            return SavedAssessmentSummary(
                assessment_id=str(row.id),
                sex=row.sex,
                age=row.age,
                selected_symptoms=tuple(row.selected_symptoms),
                top_disease_name=row.top_disease_name,
                urgency=row.urgency,
                created_at=row.created_at.isoformat(),
            )

    @staticmethod
    def _upchar_text_conditions(
        *,
        query: str | None,
        theme: str | None,
        dosha: str | None,
    ) -> list[Any]:
        clauses: list[Any] = []
        for is_theme, raw_term in ((False, query), (True, theme)):
            cleaned = raw_term.strip().casefold() if raw_term and raw_term.strip() else ""
            if not cleaned:
                continue
            tokens = [
                tok for tok in re.findall(r"[a-z0-9\u0900-\u097f]+", cleaned) if len(tok) >= 2
            ][:6]
            phrase_like = f"%{_escape_like(cleaned)}%"
            if is_theme and len(tokens) > 1:
                stop_words = {"acute", "chronic", "mild", "severe", "syndrome"}
                meaningful = [tok for tok in tokens if tok not in stop_words] or tokens
                clauses.append(
                    or_(
                        AyurvedicUpcharRecord.search_text.ilike(phrase_like, escape="\\"),
                        *(
                            AyurvedicUpcharRecord.search_text.ilike(
                                f"%{_escape_like(tok)}%", escape="\\"
                            )
                            for tok in meaningful
                        ),
                    )
                )
            elif len(tokens) > 1:
                clauses.append(
                    or_(
                        AyurvedicUpcharRecord.search_text.ilike(phrase_like, escape="\\"),
                        and_(
                            *(
                                AyurvedicUpcharRecord.search_text.ilike(
                                    f"%{_escape_like(tok)}%", escape="\\"
                                )
                                for tok in tokens
                            )
                        ),
                    )
                )
            else:
                clauses.append(AyurvedicUpcharRecord.search_text.ilike(phrase_like, escape="\\"))
        if dosha and dosha.strip() and dosha.strip().lower() != "all":
            dosha_like = f"%{_escape_like(dosha.strip().casefold())}%"
            clauses.append(
                func.lower(AyurvedicUpcharRecord.dosha_focus).like(dosha_like, escape="\\")
            )
        return clauses

    async def ensure_upchar_seeded(self, guides: tuple[AyurvedicUpcharGuide, ...]) -> None:
        if self._upchar_seeded:
            return
        async with self._upchar_lock:
            if self._upchar_seeded:
                return
            async with self._session_factory() as session:
                assert isinstance(session, AsyncSession)
                existing_ids = set(
                    (await session.execute(select(AyurvedicUpcharRecord.guide_id))).scalars().all()
                )
                missing_rows = [
                    _ayurvedic_guide_values(guide)
                    for guide in guides
                    if guide.guide_id not in existing_ids
                ]
                if missing_rows:
                    stmt = (
                        pg_insert(AyurvedicUpcharRecord)
                        .values(missing_rows)
                        .on_conflict_do_nothing(index_elements=["guide_id"])
                    )
                    await session.execute(stmt)
                    await session.commit()
            self._upchar_seeded = True

    async def replace_ayurvedic_guides(self, guides: list[AyurvedicUpcharGuide]) -> int:
        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)
            await session.execute(delete(AyurvedicUpcharRecord))
            rows = [_ayurvedic_guide_values(guide) for guide in guides]
            batch_size = 200
            for start in range(0, len(rows), batch_size):
                stmt = (
                    pg_insert(AyurvedicUpcharRecord)
                    .values(rows[start : start + batch_size])
                    .on_conflict_do_nothing(index_elements=["guide_id"])
                )
                await session.execute(stmt)
            await session.commit()
        self._upchar_seeded = True
        return len(rows)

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
    ) -> AyurvedicSearchResult:
        safe_limit = min(max(1, limit), 100)
        safe_offset = max(0, offset)
        base_clauses = self._upchar_text_conditions(query=query, theme=theme, dosha=dosha)

        st_norm = source_type.strip().lower() if source_type and source_type.strip() else None
        if st_norm == "all":
            st_norm = None
        cat_norm = category.strip() if category and category.strip() else None
        if cat_norm and cat_norm.upper() == "ALL":
            cat_norm = None

        async with self._session_factory() as session:
            assert isinstance(session, AsyncSession)

            source_stmt = select(
                AyurvedicUpcharRecord.source_type, func.count(AyurvedicUpcharRecord.id)
            ).group_by(AyurvedicUpcharRecord.source_type)
            if base_clauses:
                source_stmt = source_stmt.where(*base_clauses)
            source_rows = (await session.execute(source_stmt)).all()
            source_facets = tuple(
                AyurvedicFacetCount(label=str(src), count=int(cnt))
                for src, cnt in sorted(source_rows, key=lambda r: (-int(r[1]), str(r[0])))
            )

            cat_clauses = list(base_clauses)
            if st_norm:
                cat_clauses.append(func.lower(AyurvedicUpcharRecord.source_type) == st_norm)
            cat_stmt = select(
                AyurvedicUpcharRecord.category, func.count(AyurvedicUpcharRecord.id)
            ).group_by(AyurvedicUpcharRecord.category)
            if cat_clauses:
                cat_stmt = cat_stmt.where(*cat_clauses)
            cat_rows = (await session.execute(cat_stmt)).all()
            cat_facets = tuple(
                AyurvedicFacetCount(label=str(cat), count=int(cnt))
                for cat, cnt in sorted(cat_rows, key=lambda r: (-int(r[1]), str(r[0])))
            )

            full_clauses = list(cat_clauses)
            if cat_norm:
                full_clauses.append(
                    func.lower(AyurvedicUpcharRecord.category) == cat_norm.casefold()
                )

            count_stmt = select(func.count()).select_from(AyurvedicUpcharRecord)
            if full_clauses:
                count_stmt = count_stmt.where(*full_clauses)
            total_count = int((await session.execute(count_stmt)).scalar_one())

            order_clauses: list[Any] = []
            rank_term = (query or theme or "").strip().casefold()
            if rank_term:
                rank_like = f"%{_escape_like(rank_term)}%"
                order_clauses.append(
                    case(
                        (
                            or_(
                                func.lower(AyurvedicUpcharRecord.title).like(
                                    rank_like, escape="\\"
                                ),
                                func.lower(AyurvedicUpcharRecord.sanskrit_name).like(
                                    rank_like, escape="\\"
                                ),
                            ),
                            0,
                        ),
                        else_=1,
                    )
                )
            order_clauses.extend([AyurvedicUpcharRecord.tier.asc(), AyurvedicUpcharRecord.id.asc()])
            items_stmt = (
                select(AyurvedicUpcharRecord)
                .where(*full_clauses)
                .order_by(*order_clauses)
                .limit(safe_limit)
                .offset(safe_offset)
            )
            rows = (await session.execute(items_stmt)).scalars().all()

        return AyurvedicSearchResult(
            items=tuple(_row_to_ayurvedic_guide(row) for row in rows),
            total_count=total_count,
            categories=cat_facets,
            source_types=source_facets,
        )


class GeminiSymptomAssistant:
    """Optional consent-gated Gemini free-text symptom normalizer."""

    def __init__(
        self,
        *,
        api_key: SecretStr | None,
        model: str | None,
        deadline_seconds: float = 10.0,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._deadline_seconds = deadline_seconds

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key and self._api_key.get_secret_value().strip() and self._model)

    async def extract_symptoms_from_text(
        self,
        *,
        description: str,
        known_symptom_names: tuple[str, ...],
    ) -> list[str]:
        if not self.is_configured:
            return []
        api_key = self._api_key
        model = self._model
        assert api_key is not None and model is not None

        prompt = (
            "Extract up to 12 clinical symptom names matching the user's description from the "
            "provided catalog list. Return ONLY a JSON array of exact matching catalog strings "
            "with zero diagnosis or advice.\n\n"
            f"Allowed symptoms: {', '.join(known_symptom_names)}\n"
            f"User description: {description.strip()[:800]}"
        )

        def _call() -> str:
            client = genai.Client(api_key=api_key.get_secret_value())
            resp = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.0, max_output_tokens=256),
            )
            return resp.text or "[]"

        raw = await asyncio.wait_for(asyncio.to_thread(_call), timeout=self._deadline_seconds)
        start = raw.find("[")
        end = raw.rfind("]")
        if start == -1 or end == -1 or end <= start:
            return []
        parsed = json.loads(raw[start : end + 1])
        if not isinstance(parsed, list):
            return []
        return [item for item in parsed if isinstance(item, str)][:12]
