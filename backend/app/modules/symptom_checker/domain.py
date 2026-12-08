"""Pure deterministic symptom-disease prediction, triage safety, and explain-graph logic.

Ports the scoring, demographic scope screening, co-occurring symptom extraction,
and bipartite reasoning graph from ``Project/doctor`` and augments them with
SwasthyaSetu red-flag escalation rules and Ayurvedic Upchar safety filters.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from enum import StrEnum

MAX_SYMPTOMS = 20
MAX_DISEASES = 20
MAX_RELATED_SYMPTOMS = 50
CANDIDATE_LIMIT = 60
ELDER_AGE = 65
CHILD_AGE = 12


class SexScope(StrEnum):
    ANY = "any"
    MALE = "male"
    FEMALE = "female"


class AgeScope(StrEnum):
    ANY = "any"
    CHILD = "child"
    ADULT = "adult"
    ELDER = "elder"


class UrgencyLevel(StrEnum):
    ROUTINE = "routine"
    PROMPT = "prompt"
    URGENT = "urgent"
    CRITICAL = "critical"


@dataclass(frozen=True)
class SymptomSpec:
    symptom_id: int
    name: str
    initial: str
    parts: tuple[str, ...]
    departments: tuple[str, ...]
    aliases: tuple[str, ...]
    intro: str
    cause: str
    examine: str
    source_tag: str = "swasthyasetu_curated"


@dataclass(frozen=True)
class DiseaseSpec:
    disease_id: int
    name: str
    initial: str
    parts: tuple[str, ...]
    departments: tuple[str, ...]
    sex_scope: SexScope
    age_scope: AgeScope
    symptom_names: tuple[str, ...]
    urgency: UrgencyLevel
    intro: str
    cause: str
    symptom_summary: str
    diagnose: str
    cure: str
    prevent: str
    complication: str
    ayurvedic_note: str
    tier: int = 1
    source_tag: str = "swasthyasetu_curated"


@dataclass(frozen=True)
class BodyPartCount:
    part: str
    count: int


@dataclass(frozen=True)
class DiseaseMatch:
    disease_id: int
    name: str
    matched: int
    total_symptoms: int
    score: float
    departments: tuple[str, ...]
    parts: tuple[str, ...]
    intro: str
    symptoms_preview: tuple[str, ...]
    matched_symptoms: tuple[str, ...]
    urgency: UrgencyLevel
    ayurvedic_note: str


@dataclass(frozen=True)
class RelatedSymptom:
    name: str
    count: int


@dataclass(frozen=True)
class RedFlagAlert:
    severity: UrgencyLevel
    headline: str
    explanation: str
    recommended_action: str
    triggered_terms: tuple[str, ...]


@dataclass(frozen=True)
class ExplainNode:
    node_id: str
    label: str
    group: str  # "symptom" | "disease"
    is_target: bool = False
    is_matched: bool = True


@dataclass(frozen=True)
class ExplainEdge:
    source: str
    target: str
    weight: float = 1.0


@dataclass(frozen=True)
class ExplainGraph:
    nodes: tuple[ExplainNode, ...]
    edges: tuple[ExplainEdge, ...]


@dataclass(frozen=True)
class ClinicalContextSnapshot:
    allergies: tuple[str, ...] = ()
    conditions: tuple[str, ...] = ()
    medications: tuple[str, ...] = ()
    pregnancy_status: str | None = None


@dataclass(frozen=True)
class SymptomAnalysisResult:
    assessment_id: str | None
    sex: str
    age: int
    selected_symptoms: tuple[str, ...]
    resolved_aliases: tuple[tuple[str, str], ...]
    unknown_symptoms: tuple[str, ...]
    red_flag: RedFlagAlert | None
    diseases: tuple[DiseaseMatch, ...]
    related_symptoms: tuple[RelatedSymptom, ...]
    clinical_context: ClinicalContextSnapshot
    source: str = "deterministic_graph"


@dataclass(frozen=True)
class AyurvedicUpcharGuide:
    guide_id: str
    title: str
    sanskrit_name: str
    dosha_focus: str
    category: str
    target_themes: tuple[str, ...]
    summary: str
    upchar_steps: tuple[str, ...]
    ahara_diet: tuple[str, ...]
    vihara_lifestyle: tuple[str, ...]
    caution_conditions: tuple[str, ...]
    avoid_allergens: tuple[str, ...]
    prompt_suggestion: str
    source_type: str = "curated"
    safety_tier: str = "household_diet_lifestyle"
    source_name: str = "SwasthyaSetu Curated"
    classical_reference: str = "Classical Swasthavritta & Home Care"
    tier: int = 1


@dataclass(frozen=True)
class AnnotatedAyurvedicGuide:
    guide: AyurvedicUpcharGuide
    caution_flags: tuple[str, ...] = field(default_factory=tuple)


def build_ayurvedic_search_text(guide: AyurvedicUpcharGuide) -> str:
    """Build normalized lowercase search corpus for FTS and substring lookup."""
    parts = [
        guide.title,
        guide.sanskrit_name,
        guide.dosha_focus,
        guide.category,
        guide.source_name,
        guide.classical_reference,
        guide.summary,
        *guide.target_themes,
        *guide.upchar_steps,
        *guide.ahara_diet,
        *guide.vihara_lifestyle,
    ]
    return " ".join(p.strip() for p in parts if p and p.strip()).casefold()


def normalize_sex(raw: str | None) -> str:
    """Normalize sex input identically to Project/doctor plus Hindi labels."""
    if not isinstance(raw, str):
        return "unknown"
    value = raw.strip().lower()
    if value in {"男", "male", "m", "पुरुष", "purush"}:
        return "male"
    if value in {"女", "female", "f", "महिला", "mahila"}:
        return "female"
    return "unknown"


def normalize_age(raw: object) -> int:
    """Normalize numeric age into [0, 130], defaulting to 30 as in Doctor."""
    candidate = raw[0] if isinstance(raw, (list, tuple)) and raw else raw
    if isinstance(candidate, bool):
        return 30
    try:
        parsed = float(str(candidate).strip())
    except (ValueError, TypeError):
        return 30
    if not (0 <= parsed <= 130):
        return 30
    return int(round(parsed))


def normalize_symptoms(raw: object) -> list[str]:
    """Trim, deduplicate preserving order, and cap to MAX_SYMPTOMS."""
    if not isinstance(raw, (list, tuple)):
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in raw:
        if not isinstance(item, str):
            continue
        trimmed = item.strip()
        if not trimmed:
            continue
        key = trimmed.casefold()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(trimmed)
        if len(cleaned) >= MAX_SYMPTOMS:
            break
    return cleaned


def matches_scope(sex_scope: SexScope, age_scope: AgeScope, sex: str, age: int) -> bool:
    """Apply Project/doctor's sex and age department scope gates."""
    if sex == "female" and sex_scope is SexScope.MALE:
        return False
    if sex == "male" and sex_scope is SexScope.FEMALE:
        return False
    if age < ELDER_AGE and age_scope is AgeScope.ELDER:
        return False
    return not (age > CHILD_AGE and age_scope is AgeScope.CHILD)


def score_of(matched_in_list: int, symptom_count: int) -> float:
    """Exact Project/doctor score formula: fraction + matched * 0.1."""
    if matched_in_list <= 0:
        return 0.0
    fraction = (matched_in_list / symptom_count) if symptom_count > 0 else 0.0
    return round(fraction + matched_in_list * 0.1, 8)


def resolve_symptom_inputs(
    selected: list[str],
    free_text: str | None,
    symptoms_catalog: tuple[SymptomSpec, ...],
) -> tuple[list[str], list[tuple[str, str]], list[str]]:
    """Map selected inputs + free-text descriptions to canonical graph symptom names."""
    alias_lookup: dict[str, str] = {}
    phrase_pairs: list[tuple[str, str]] = []
    for spec in symptoms_catalog:
        canonical = spec.name
        alias_lookup[canonical.casefold()] = canonical
        phrase_pairs.append((canonical.casefold(), canonical))
        for alias in spec.aliases:
            lowered = alias.strip().casefold()
            if lowered:
                alias_lookup[lowered] = canonical
                phrase_pairs.append((lowered, canonical))

    # Longest phrases first for accurate free-text extraction
    phrase_pairs.sort(key=lambda pair: len(pair[0]), reverse=True)

    resolved_names: list[str] = []
    seen_resolved: set[str] = set()
    aliases_applied: list[tuple[str, str]] = []
    unknown: list[str] = []

    for raw_item in normalize_symptoms(selected):
        low = raw_item.casefold()
        canonical_or_none = alias_lookup.get(low)
        if canonical_or_none is not None:
            if canonical_or_none != raw_item:
                aliases_applied.append((raw_item, canonical_or_none))
            if canonical_or_none not in seen_resolved:
                seen_resolved.add(canonical_or_none)
                resolved_names.append(canonical_or_none)
        else:
            # Try substring phrase match for multi-word descriptions entered in chip input
            matched_sub = False
            for phrase, canonical in phrase_pairs:
                if len(phrase) >= 4 and re.search(rf"\b{re.escape(phrase)}\b", low):
                    matched_sub = True
                    if canonical not in seen_resolved:
                        seen_resolved.add(canonical)
                        resolved_names.append(canonical)
                        aliases_applied.append((raw_item, canonical))
            if not matched_sub and raw_item not in unknown:
                unknown.append(raw_item)

    if free_text and free_text.strip():
        text_low = free_text.strip().casefold()
        for phrase, canonical in phrase_pairs:
            if len(resolved_names) >= MAX_SYMPTOMS:
                break
            if len(phrase) < 3:
                continue
            pattern = (
                rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])"
                if phrase.isascii()
                else re.escape(phrase)
            )
            if re.search(pattern, text_low) and canonical not in seen_resolved:
                seen_resolved.add(canonical)
                resolved_names.append(canonical)
                aliases_applied.append((phrase, canonical))

    return resolved_names[:MAX_SYMPTOMS], aliases_applied, unknown


def rank_diseases(
    diseases: tuple[DiseaseSpec, ...],
    user_symptoms: list[str],
    sex: str,
    age: int,
    *,
    limit: int = MAX_DISEASES,
) -> list[DiseaseMatch]:
    """Filter by demographic scope, score exact symptom overlap, and rank top candidates."""
    user_set = {item.casefold() for item in user_symptoms}
    if not user_set:
        return []

    scored: list[tuple[tuple[int, float, int, str], DiseaseMatch]] = []
    for disease in diseases:
        if not matches_scope(disease.sex_scope, disease.age_scope, sex, age):
            continue
        matched_terms = [sym for sym in disease.symptom_names if sym.casefold() in user_set]
        if not matched_terms:
            continue
        total_count = len(disease.symptom_names)
        score = score_of(len(matched_terms), total_count)
        tier_boost = 0.65 if disease.tier == 1 else (0.35 if disease.tier == 2 else 0.0)
        rank_key = (-len(matched_terms), -(score + tier_boost), disease.tier, disease.name)
        scored.append(
            (
                rank_key,
                DiseaseMatch(
                    disease_id=disease.disease_id,
                    name=disease.name,
                    matched=len(matched_terms),
                    total_symptoms=total_count,
                    score=score,
                    departments=disease.departments[:3],
                    parts=disease.parts,
                    intro=disease.intro,
                    symptoms_preview=disease.symptom_names[:6],
                    matched_symptoms=tuple(matched_terms),
                    urgency=disease.urgency,
                    ayurvedic_note=disease.ayurvedic_note,
                ),
            )
        )

    scored.sort(key=lambda pair: pair[0])
    return [pair[1] for pair in scored[: max(1, min(limit, MAX_DISEASES))]]


def extract_related_symptoms(
    diseases_by_id: dict[int, DiseaseSpec],
    ranked: list[DiseaseMatch],
    user_symptoms: list[str],
    *,
    limit: int = MAX_RELATED_SYMPTOMS,
) -> list[RelatedSymptom]:
    """Extract highest-frequency co-occurring symptoms excluding already selected ones."""
    exclude = {sym.casefold() for sym in user_symptoms}
    counts: dict[str, int] = {}
    for match in ranked:
        spec = diseases_by_id.get(match.disease_id)
        if spec is None:
            continue
        for sym in spec.symptom_names:
            if sym.casefold() in exclude:
                continue
            counts[sym] = counts.get(sym, 0) + 1
    ordered = sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))
    return [RelatedSymptom(name=name, count=cnt) for name, cnt in ordered[:limit]]


def build_explain_graph(
    all_diseases: tuple[DiseaseSpec, ...],
    selected_symptoms: list[str],
    target_disease_id: int,
    sex: str,
    age: int,
    *,
    per_symptom: int = 3,
) -> ExplainGraph:
    """Build Project/doctor-compatible bipartite symptom -> disease reasoning graph."""
    per = max(2, min(5, per_symptom))
    ranked = rank_diseases(all_diseases, selected_symptoms, sex, age, limit=CANDIDATE_LIMIT)
    by_id = {d.disease_id: d for d in all_diseases}

    node_map: dict[str, ExplainNode] = {}
    edge_pairs: list[ExplainEdge] = []
    seen_edges: set[tuple[str, str]] = set()

    target_spec = by_id.get(target_disease_id)
    target_node_id = f"d:{target_disease_id}"
    if target_spec is not None:
        node_map[target_node_id] = ExplainNode(
            node_id=target_node_id,
            label=target_spec.name,
            group="disease",
            is_target=True,
            is_matched=True,
        )

    selected_clean = normalize_symptoms(selected_symptoms)[:10]
    for idx, sym_name in enumerate(selected_clean):
        sym_node_id = f"s:{idx}"
        sym_cf = sym_name.casefold()
        is_target_matched = bool(
            target_spec and any(s.casefold() == sym_cf for s in target_spec.symptom_names)
        )
        node_map[sym_node_id] = ExplainNode(
            node_id=sym_node_id,
            label=sym_name,
            group="symptom",
            is_target=False,
            is_matched=is_target_matched,
        )

        matching_diseases = [
            match
            for match in ranked
            if any(
                s.casefold() == sym_cf
                for s in by_id.get(
                    match.disease_id,
                    target_spec
                    or DiseaseSpec(
                        disease_id=0,
                        name="",
                        initial="",
                        parts=(),
                        departments=(),
                        sex_scope=SexScope.ANY,
                        age_scope=AgeScope.ANY,
                        symptom_names=(),
                        urgency=UrgencyLevel.ROUTINE,
                        intro="",
                        cause="",
                        symptom_summary="",
                        diagnose="",
                        cure="",
                        prevent="",
                        complication="",
                        ayurvedic_note="",
                    ),
                ).symptom_names
            )
        ][:per]

        # Guarantee edge to target if target shares the symptom
        if target_spec is not None and is_target_matched:
            target_ids = {m.disease_id for m in matching_diseases}
            if target_disease_id not in target_ids:
                matching_diseases = [
                    DiseaseMatch(
                        disease_id=target_disease_id,
                        name=target_spec.name,
                        matched=1,
                        total_symptoms=len(target_spec.symptom_names),
                        score=score_of(1, len(target_spec.symptom_names)),
                        departments=target_spec.departments[:3],
                        parts=target_spec.parts,
                        intro=target_spec.intro,
                        symptoms_preview=target_spec.symptom_names[:6],
                        matched_symptoms=(sym_name,),
                        urgency=target_spec.urgency,
                        ayurvedic_note=target_spec.ayurvedic_note,
                    ),
                    *matching_diseases[:-1],
                ]

        for d_match in matching_diseases:
            d_node_id = f"d:{d_match.disease_id}"
            if d_node_id not in node_map:
                node_map[d_node_id] = ExplainNode(
                    node_id=d_node_id,
                    label=d_match.name,
                    group="disease",
                    is_target=(d_match.disease_id == target_disease_id),
                    is_matched=True,
                )
            key = (sym_node_id, d_node_id)
            if key not in seen_edges:
                seen_edges.add(key)
                edge_pairs.append(
                    ExplainEdge(
                        source=sym_node_id,
                        target=d_node_id,
                        weight=1.4 if d_match.disease_id == target_disease_id else 1.0,
                    )
                )

    return ExplainGraph(nodes=tuple(node_map.values()), edges=tuple(edge_pairs))


_CRITICAL_TEXT_PATTERNS: tuple[tuple[str, str], ...] = (
    (r"\b(chest pain|chest tightness|crushing pain|seene me dard)\b", "Chest pain or pressure"),
    (
        r"\b(shortness of breath|difficulty breathing|can't breathe|saans fulna|breathless)\b",
        "Severe shortness of breath",
    ),
    (
        r"\b(slurred speech|facial droop|one[- ]sided weakness|sudden numbness|paralysis)\b",
        "Acute neurological deficit (stroke warning)",
    ),
    (
        r"\b(unconscious|fainting|seizure|convulsion|fits)\b",
        "Loss of consciousness or seizure",
    ),
    (
        r"\b(vomiting blood|black stool|severe bleeding|coughing blood|blood in stool)\b",
        "Active severe bleeding",
    ),
    (
        r"\b(suicidal|kill myself|self[- ]harm|end my life)\b",
        "Self-harm distress signal",
    ),
    (
        r"\b(throat swelling|anaphylaxis|lips swelling|tongue swelling)\b",
        "Severe allergic airway swelling",
    ),
)


def detect_red_flags(
    symptoms: list[str],
    age: int,
    sex: str,
    free_text: str | None = None,
    pregnancy_status: str | None = None,
) -> RedFlagAlert | None:
    """Evaluate SwasthyaSetu deterministic red-flag escalation rules before display."""
    combined = " ".join([*symptoms, free_text or ""]).strip()
    sym_set = {s.casefold() for s in symptoms}
    triggered: list[str] = []

    for pattern, label in _CRITICAL_TEXT_PATTERNS:
        if re.search(pattern, combined, re.IGNORECASE):
            triggered.append(label)

    # High-risk multi-symptom combinations
    if (
        "chest pain" in sym_set
        and ("shortness of breath" in sym_set or "cold sweats" in sym_set or "dizziness" in sym_set)
        and "Chest pain + dyspnea/diaphoresis" not in triggered
    ):
        triggered.append("Chest pain with shortness of breath or sweating")

    if "high fever" in sym_set and (
        "neck stiffness" in sym_set or "confusion" in sym_set or "rash" in sym_set
    ):
        triggered.append("High fever with meningeal/neurological warning")

    if (
        sex == "female"
        and pregnancy_status
        and any(
            term in combined.lower()
            for term in ("severe abdominal pain", "vaginal bleeding", "blurred vision", "swelling")
        )
    ):
        triggered.append("Pregnancy red-flag symptom")

    if (
        age <= 2
        and "high fever" in sym_set
        and ("lethargy" in sym_set or "poor feeding" in sym_set)
    ):
        triggered.append("Infant high fever with lethargy")

    if triggered:
        return RedFlagAlert(
            severity=UrgencyLevel.CRITICAL,
            headline="Immediate medical evaluation recommended",
            explanation=(
                "Your reported symptoms include warning features that should be assessed urgently "
                "by a qualified clinician or emergency service rather than home remedies."
            ),
            recommended_action=(
                "Seek emergency care (112 / nearest emergency department) or Urgent Help."
            ),
            triggered_terms=tuple(dict.fromkeys(triggered)),
        )

    if (age >= ELDER_AGE or age <= 5) and (
        "high fever" in sym_set or "persistent vomiting" in sym_set or "dehydration" in sym_set
    ):
        return RedFlagAlert(
            severity=UrgencyLevel.URGENT,
            headline="Prompt clinical review advised",
            explanation=(
                "Because of age sensitivity combined with fever or fluid loss, please consult a "
                "doctor promptly today and watch closely for hydration."
            ),
            recommended_action="Book same-day clinician review and monitor hydration.",
            triggered_terms=("Age-sensitive fever or fluid-loss risk",),
        )

    return None


def annotate_ayurvedic_guide(
    guide: AyurvedicUpcharGuide,
    clinical: ClinicalContextSnapshot,
) -> AnnotatedAyurvedicGuide:
    """Evaluate patient allergy, condition, medication, and pregnancy cautions for one guide."""
    allergies_cf = [a.casefold() for a in clinical.allergies]
    conditions_cf = [c.casefold() for c in clinical.conditions]
    meds_cf = [m.casefold() for m in clinical.medications]
    is_pregnant = bool(
        clinical.pregnancy_status
        and clinical.pregnancy_status.strip().lower() not in {"no", "not pregnant", "none"}
    )

    cautions: list[str] = []
    for allergen in guide.avoid_allergens:
        if any(allergen.casefold() in pat_all for pat_all in allergies_cf):
            label = allergen.title()
            cautions.append(
                f"Allergy check: recorded '{label}' sensitivity — skip this ingredient."
            )
    for cond_kw in guide.caution_conditions:
        kw_low = cond_kw.casefold()
        label = cond_kw.title()
        if kw_low == "pregnancy" and is_pregnant:
            cautions.append(
                "Pregnancy noted in profile — confirm with your doctor before internal herbs."
            )
        elif any(kw_low in pat_cond for pat_cond in conditions_cf):
            cautions.append(
                f"Condition note: overlaps with recorded '{label}' — consult clinician first."
            )
        elif any(kw_low in pat_med for pat_med in meds_cf):
            cautions.append(f"Medicine check: verify herb safety alongside '{label}'.")

    return AnnotatedAyurvedicGuide(guide=guide, caution_flags=tuple(cautions))


def _matches_ayurvedic_query(
    guide: AyurvedicUpcharGuide,
    query: str | None,
    theme: str | None,
) -> bool:
    haystack = build_ayurvedic_search_text(guide)
    for needle in (query, theme):
        cleaned = needle.strip().casefold() if needle and needle.strip() else ""
        if not cleaned:
            continue
        tokens = [tok for tok in cleaned.split() if tok]
        if cleaned not in haystack and not all(tok in haystack for tok in tokens):
            return False
    return True


def filter_and_paginate_ayurvedic_guides(
    guides: tuple[AyurvedicUpcharGuide, ...] | list[AyurvedicUpcharGuide],
    *,
    query: str | None = None,
    category: str | None = None,
    source_type: str | None = None,
    dosha: str | None = None,
    theme: str | None = None,
    limit: int = 24,
    offset: int = 0,
) -> tuple[
    list[AyurvedicUpcharGuide],
    int,
    list[tuple[str, int]],
    list[tuple[str, int]],
]:
    """Filter, compute category/source facets, and paginate Upchar guides in-memory."""
    rank_term = (query or theme or "").strip().casefold()
    base_matches = sorted(
        (g for g in guides if _matches_ayurvedic_query(g, query, theme)),
        key=lambda g: (
            0
            if rank_term
            and (rank_term in g.title.casefold() or rank_term in g.sanskrit_name.casefold())
            else 1,
            g.tier,
            g.title.casefold(),
        ),
    )
    dosha_cf = dosha.strip().casefold() if dosha and dosha.strip() else None
    if dosha_cf and dosha_cf != "all":
        base_matches = [g for g in base_matches if dosha_cf in g.dosha_focus.casefold()]

    source_counts: dict[str, int] = {}
    for g in base_matches:
        source_counts[g.source_type] = source_counts.get(g.source_type, 0) + 1

    st_norm = source_type.strip().casefold() if source_type and source_type.strip() else None
    cat_scoped = (
        [g for g in base_matches if g.source_type.casefold() == st_norm]
        if st_norm and st_norm != "all"
        else base_matches
    )
    category_counts: dict[str, int] = {}
    for g in cat_scoped:
        category_counts[g.category] = category_counts.get(g.category, 0) + 1

    cat_norm = category.strip() if category and category.strip() else None
    filtered = (
        [g for g in cat_scoped if g.category.casefold() == cat_norm.casefold()]
        if cat_norm and cat_norm.upper() != "ALL"
        else cat_scoped
    )
    total = len(filtered)
    sliced = filtered[max(0, offset) : max(0, offset) + max(1, limit)]
    categories_sorted = sorted(category_counts.items(), key=lambda x: (-x[1], x[0]))
    sources_sorted = sorted(source_counts.items(), key=lambda x: (-x[1], x[0]))
    return sliced, total, categories_sorted, sources_sorted


def annotate_ayurvedic_guides(
    guides: tuple[AyurvedicUpcharGuide, ...],
    clinical: ClinicalContextSnapshot,
    theme: str | None = None,
) -> list[AnnotatedAyurvedicGuide]:
    """Filter Ayurvedic guides cleanly and annotate patient-specific clinical cautions."""
    theme_cf = theme.strip().casefold() if theme and theme.strip() else None
    results: list[AnnotatedAyurvedicGuide] = []
    for guide in guides:
        if theme_cf and not (
            theme_cf in guide.title.casefold()
            or theme_cf in guide.category.casefold()
            or theme_cf in guide.dosha_focus.casefold()
            or any(theme_cf in t.casefold() for t in guide.target_themes)
        ):
            continue
        results.append(annotate_ayurvedic_guide(guide, clinical))
    return results
