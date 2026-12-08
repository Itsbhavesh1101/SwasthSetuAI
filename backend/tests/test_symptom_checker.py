"""Tests for the integrated Doctor Disease Prediction & Ayurvedic Upchar module."""

from __future__ import annotations

from uuid import uuid4

from httpx import ASGITransport, AsyncClient

from app.config import Settings
from app.main import create_app
from app.modules.symptom_checker.catalog import (
    AYURVEDIC_UPCHAR_GUIDES,
    DISEASES_CATALOG,
    SYMPTOMS_CATALOG,
)
from app.modules.symptom_checker.domain import (
    AgeScope,
    ClinicalContextSnapshot,
    SexScope,
    UrgencyLevel,
    annotate_ayurvedic_guides,
    build_explain_graph,
    detect_red_flags,
    extract_related_symptoms,
    matches_scope,
    normalize_age,
    normalize_sex,
    normalize_symptoms,
    rank_diseases,
    resolve_symptom_inputs,
    score_of,
)


def test_doctor_normalization_and_scoring_parity() -> None:
    assert normalize_sex("男") == "male"
    assert normalize_sex("Female") == "female"
    assert normalize_sex("पुरुष") == "male"
    assert normalize_sex("unknown") == "unknown"

    assert normalize_age(28.4) == 28
    assert normalize_age([65]) == 65
    assert normalize_age(-3) == 30
    assert normalize_age(200) == 30
    assert normalize_age("invalid") == 30

    assert normalize_symptoms([" Fever ", "fever", "", "Headache", "Cough"]) == [
        "Fever",
        "Headache",
        "Cough",
    ]
    assert score_of(2, 5) == round(2 / 5 + 0.2, 8)
    assert score_of(0, 5) == 0.0


def test_scope_screening_and_disease_ranking() -> None:
    assert matches_scope(SexScope.MALE, AgeScope.ANY, "female", 25) is False
    assert matches_scope(SexScope.FEMALE, AgeScope.ANY, "male", 25) is False
    assert matches_scope(SexScope.ANY, AgeScope.ELDER, "male", 35) is False
    assert matches_scope(SexScope.ANY, AgeScope.CHILD, "female", 25) is False
    assert matches_scope(SexScope.FEMALE, AgeScope.ADULT, "female", 25) is True

    # Menstrual cramps should surface Primary Dysmenorrhea for female but hide it for male
    female_ranked = rank_diseases(
        DISEASES_CATALOG,
        ["Lower abdominal menstrual cramps", "Lower back pain"],
        "female",
        25,
    )
    assert any(match.name == "Primary Dysmenorrhea" for match in female_ranked)

    male_ranked = rank_diseases(
        DISEASES_CATALOG,
        ["Lower abdominal menstrual cramps", "Lower back pain"],
        "male",
        25,
    )
    assert all(match.name != "Primary Dysmenorrhea" for match in male_ranked)


def test_hinglish_alias_resolution_and_bipartite_explain_graph() -> None:
    resolved, aliases, unknown = resolve_symptom_inputs(
        ["bukhar", "sar dard", "unmatched_term_xyz"],
        "also experiencing aankh ke piche dard and badan dard",
        SYMPTOMS_CATALOG,
    )
    assert "Fever" in resolved
    assert "Headache" in resolved
    assert "Pain behind eyes" in resolved
    assert "Muscle & body aches" in resolved
    assert unknown == ["unmatched_term_xyz"]
    assert len(aliases) >= 4

    ranked = rank_diseases(DISEASES_CATALOG, resolved, "male", 28)
    assert ranked
    assert any("Dengue" in m.name or "Influenza" in m.name for m in ranked[:3])

    related = extract_related_symptoms(
        {d.disease_id: d for d in DISEASES_CATALOG},
        ranked,
        resolved,
    )
    assert related
    assert all(r.name not in resolved for r in related)

    graph = build_explain_graph(
        DISEASES_CATALOG,
        resolved,
        ranked[0].disease_id,
        "male",
        28,
        per_symptom=3,
    )
    assert any(n.group == "disease" and n.is_target for n in graph.nodes)
    assert any(n.group == "symptom" for n in graph.nodes)
    assert graph.edges


def test_red_flag_escalation_and_ayurvedic_clinical_safety_annotations() -> None:
    cardiac_alert = detect_red_flags(
        ["Chest pain", "Shortness of breath", "Cold sweats"],
        52,
        "male",
    )
    assert cardiac_alert is not None
    assert cardiac_alert.severity is UrgencyLevel.CRITICAL

    preg_alert = detect_red_flags(
        ["Abdominal pain"],
        28,
        "female",
        free_text="severe abdominal pain and blurred vision",
        pregnancy_status="pregnant",
    )
    assert preg_alert is not None
    assert preg_alert.severity is UrgencyLevel.CRITICAL

    annotated = annotate_ayurvedic_guides(
        AYURVEDIC_UPCHAR_GUIDES,
        ClinicalContextSnapshot(
            allergies=("Sesame",),
            conditions=("Diabetes",),
            pregnancy_status="pregnant",
        ),
    )
    assert len(annotated) == len(AYURVEDIC_UPCHAR_GUIDES)
    sandhivata = next(a for a in annotated if a.guide.guide_id == "sandhivata-joint-muscle")
    assert any("Sesame" in flag for flag in sandhivata.caution_flags)
    assert any("Pregnancy" in flag for flag in sandhivata.caution_flags)


async def test_symptom_checker_routes_mount_and_require_patient_auth() -> None:
    app = create_app(Settings(_env_file=None))
    paths = app.openapi()["paths"]
    assert "/api/v1/patients/{patient_id}/symptom-checker/bootstrap" in paths
    assert "/api/v1/patients/{patient_id}/symptom-checker/analyze" in paths
    assert "/api/v1/patients/{patient_id}/symptom-checker/ayurvedic-upchar" in paths
    assert "/api/v1/patients/{patient_id}/symptom-checker/privacy-consent" in paths

    pid = str(uuid4())
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r1 = await client.get(f"/api/v1/patients/{pid}/symptom-checker/bootstrap")
        r2 = await client.post(
            f"/api/v1/patients/{pid}/symptom-checker/analyze",
            json={"symptoms": ["Headache"]},
        )
    assert r1.status_code == 401
    assert r2.status_code == 401


def test_tier_priority_and_importer_helpers() -> None:
    from app.modules.symptom_checker.domain import DiseaseSpec
    from app.modules.symptom_checker.importer import (
        _infer_parts_from_text,
        _normalize_mesh_symptom,
    )

    assert _normalize_mesh_symptom("Pain, Chest") == "Chest pain"
    assert "Eyes" in _infer_parts_from_text("Retinal dystrophy with photophobia")
    assert "Lower Back" in _infer_parts_from_text("Lumbar stenosis")

    tier1 = DiseaseSpec(
        disease_id=101,
        name="Common Flu",
        initial="C",
        parts=("Head", "Chest"),
        departments=("General Medicine",),
        sex_scope=SexScope.ANY,
        age_scope=AgeScope.ANY,
        symptom_names=("Fever", "Headache", "Cough", "Sore throat"),
        urgency=UrgencyLevel.ROUTINE,
        intro="Common viral illness.",
        cause="Virus",
        symptom_summary="Fever, Headache",
        diagnose="Clinical",
        cure="Rest",
        prevent="Hygiene",
        complication="Rare",
        ayurvedic_note="Kadha",
        tier=1,
    )
    tier3 = DiseaseSpec(
        disease_id=102,
        name="Ultra Rare Syndrome",
        initial="U",
        parts=("Head",),
        departments=("Neurology",),
        sex_scope=SexScope.ANY,
        age_scope=AgeScope.ANY,
        symptom_names=("Fever", "Rare sign B"),
        urgency=UrgencyLevel.ROUTINE,
        intro="Rare.",
        cause="Genetic",
        symptom_summary="Fever",
        diagnose="Genetic",
        cure="Supportive",
        prevent="Counseling",
        complication="Varies",
        ayurvedic_note="Supportive",
        tier=3,
    )
    ranked = rank_diseases((tier3, tier1), ["Fever"], "male", 28)
    assert ranked[0].name == "Common Flu"

    ranked_specific = rank_diseases((tier3, tier1), ["Fever", "Rare sign B"], "male", 28)
    assert ranked_specific[0].name == "Ultra Rare Syndrome"


def test_ayurveda_importer_safety_gate_and_pagination() -> None:
    from app.modules.symptom_checker.ayurveda_importer import (
        is_safe_ayurvedic_entry,
        parse_formulation_entries,
        parse_herb_entries,
        parse_pathology_entries,
    )
    from app.modules.symptom_checker.domain import filter_and_paginate_ayurvedic_guides

    # Reject heavy metals / Bhasma / Schedule-E1 toxins
    assert (
        is_safe_ayurvedic_entry(
            name="Swarna Bhasma", body_text="Gold preparation", formulation_type="Bhasma/Pishti"
        )[0]
        is False
    )
    assert (
        is_safe_ayurvedic_entry(
            name="Vatsanabha", body_text="Aconitum ferox root", check_formulation_name=False
        )[0]
        is False
    )
    assert (
        is_safe_ayurvedic_entry(
            name="Amavatari Rasa", body_text="Mercury sulfur", check_formulation_name=True
        )[0]
        is False
    )
    assert (
        is_safe_ayurvedic_entry(
            name="Triphala Churna",
            body_text="Haritaki, Bibhitaki, Amalaki in warm water",
            formulation_type="Churna",
            check_formulation_name=True,
        )[0]
        is True
    )

    form_guides, form_rejected = parse_formulation_entries(
        [
            {
                "name": "Triphala Churna",
                "type": "Churna",
                "category": "Digestive System",
                "main_ingredients": ["Haritaki", "Amalaki"],
                "ingredients": "Haritaki, Bibhitaki, Amalaki",
                "reference": "Bhavaprakasha",
                "indications": "Constipation",
                "dosage": "3g",
                "anupana": "Warm water",
            },
            {
                "name": "Abhraka Bhasma",
                "type": "Bhasma/Pishti",
                "category": "Rejuvenative",
                "ingredients": "Purified Mica and Mercury",
            },
        ]
    )
    assert len(form_guides) == 1
    assert form_guides[0].guide_id == "bkk-triphala-churna"
    assert form_guides[0].safety_tier == "classical_reference_consult"
    assert sum(form_rejected.values()) == 1

    path_guides, _ = parse_pathology_entries(
        [
            {
                "transliteratedName": "Amlapitta",
                "sanskritName": "अम्लपित्त",
                "correlation": "Hyperacidity",
                "system": "Gastrointestinal",
                "upashaya": ["Cold milk", "Pitta pacifying herbs"],
                "anupashaya": ["Spicy food"],
                "chikitsa": {
                    "shamana": (
                        "<strong>Ahara:</strong> Light bitter vegetables."
                        "<br><strong>Vihara:</strong> Calm sleep."
                    )
                },
                "keyFormulations": ["Avipattikar Churna", "Laghu Sutshekhar Rasa"],
                "reference": "Madhava Nidana",
            }
        ]
    )
    assert len(path_guides) == 1
    assert "Laghu Sutshekhar Rasa" not in " ".join(path_guides[0].upchar_steps)
    assert "Avipattikar Churna" in " ".join(path_guides[0].upchar_steps)

    herb_guides, herb_rejected = parse_herb_entries(
        [
            {
                "name": "Tulsi",
                "botanical_name": "Ocimum sanctum",
                "english_name": "Holy Basil",
                "main_indications": ["Kasa", "Jwara"],
                "part_used": ["Patra"],
                "pacify": ["Kapha", "Vata"],
                "rasa": ["Katu"],
            },
            {
                "name": "Kupilu",
                "botanical_name": "Strychnos nux-vomica",
                "english_name": "Poison Nut",
                "main_indications": ["Neuro"],
            },
        ]
    )
    assert len(herb_guides) == 1
    assert herb_guides[0].guide_id == "herb-tulsi"
    assert sum(herb_rejected.values()) == 1

    combined = [*AYURVEDIC_UPCHAR_GUIDES, *path_guides, *form_guides, *herb_guides]
    page1, total, _cats, sources = filter_and_paginate_ayurvedic_guides(combined, limit=5, offset=0)
    assert len(page1) == 5
    assert total == len(combined)
    assert any(label == "curated" for label, _ in sources)
    assert any(label == "medicinal_herb" for label, _ in sources)

    # Expanded Tier-1 Household Care catalog (25 guides) and Dosha filtering
    assert len(AYURVEDIC_UPCHAR_GUIDES) >= 25
    curated_ids = {g.guide_id for g in AYURVEDIC_UPCHAR_GUIDES}
    for required_id in (
        "vibandha-constipation-fiber",
        "mukha-paka-mouth-ulcers",
        "kasa-dry-cough-voice",
        "danta-gum-clove-rinse",
        "chhardi-motion-nausea",
        "gharmaja-summer-heat-care",
        "kesha-scalp-oil-care",
        "mamsa-muscle-cramp-recovery",
    ):
        assert required_id in curated_ids

    pitta_items, pitta_total, _, _ = filter_and_paginate_ayurvedic_guides(
        AYURVEDIC_UPCHAR_GUIDES, dosha="Pitta", limit=50, offset=0
    )
    assert pitta_total > 0
    assert all("pitta" in g.dosha_focus.casefold() for g in pitta_items)
