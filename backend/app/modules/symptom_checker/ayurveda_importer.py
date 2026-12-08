"""Idempotent multi-source Ayurvedic Upchar importer with deterministic safety screening.

Combines:
- Tier 1 (`curated`): SwasthyaSetu household diet/lifestyle protocols in ``catalog.py``.
- Tier 2 (`classical_pathology`): Amidha Encyclopedia of Ayurvedic Pathology (CC-BY-4.0).
- Tier 3 (`classical_formulation`): Amidha Bhaishajya Kalpana Kosha (CC-BY-4.0).
- Tier 4 (`medicinal_herb`): Amidha Ayurveda Open Herb Database (CC-BY-4.0).

Safety Gate:
    Excludes heavy-metal/mineral *Bhasma*, *Pishti*, *Parada*/*Rasashastra*
    preparations and Schedule-E1 toxic plants before anything enters PostgreSQL.

Usage:
    python -m app.modules.symptom_checker.ayurveda_importer --fetch --load-db
    python -m app.modules.symptom_checker.ayurveda_importer --load-db
"""

from __future__ import annotations

import argparse
import asyncio
import html
import json
import re
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.config import Settings
from app.modules.symptom_checker.catalog import AYURVEDIC_UPCHAR_GUIDES
from app.modules.symptom_checker.domain import AyurvedicUpcharGuide
from app.modules.symptom_checker.infrastructure import PostgresSymptomCatalogRepository
from app.shared.persistence import create_database_runtime

UPSTREAM_DATASETS: dict[str, tuple[str, str]] = {
    "encyclopedia_pathology.json": (
        "https://raw.githubusercontent.com/sciencewithsaucee-sudo/"
        "Encyclopedia-of-Ayurvedic-Pathology/main/Encyclopedia-of-Ayurvedic-Pathology.json",
        "Amidha Encyclopedia of Ayurvedic Pathology (CC-BY-4.0)",
    ),
    "bhaishajya_kosha.json": (
        "https://raw.githubusercontent.com/sciencewithsaucee-sudo/"
        "Bhaishajya-Kalpana-Kosha/main/Bhaishajya-Kalpana-Kosha.json",
        "Amidha Bhaishajya Kalpana Kosha (CC-BY-4.0)",
    ),
    "herb_database.json": (
        "https://raw.githubusercontent.com/sciencewithsaucee-sudo/herb-database/main/herb.json",
        "Amidha Ayurveda Herb Database (CC-BY-4.0)",
    ),
}

# Heavy metals, mineral compounds, and Schedule-E1 toxins excluded from home self-care.
_BLOCKED_MINERAL_PATTERN = re.compile(
    r"\b("
    r"bhasma|pishti|kajjali|parada|parad|mercury|mercuric|cinnabar|hingula|"
    r"arsenic|haritala|manahshila|hartal|lead\b|naga\b|vanga\b|tamra\b|"
    r"abhraka|mandura|loha\b|lauha\b|gandhaka|tuttha|rasasindura|"
    r"makardhwaja|swarna\b|rajata\b|rasamanikya|shankha\b|muktashukti|"
    r"kapardika|pravala|shilajit|shilajatu|amavatari|arogyavardhini|"
    r"laxmi vilas|tribhuvankirti|kshara\b"
    r")\b",
    re.IGNORECASE,
)

_BLOCKED_FORMULATION_SUFFIX = re.compile(
    r"(?:\b|\s)(?:rasa|ras|rasayana\s+rasa)\b$",
    re.IGNORECASE,
)

_BLOCKED_TOXIC_HERB_PATTERN = re.compile(
    r"\b("
    r"vatsanabha|aconit\w*|kupilu|vishamushti|strychnos|nux[- ]vomica|"
    r"bhallataka|semecarpus|dhattura|datura|jayapala|croton\s+tiglium|"
    r"bhanga|cannabis|ahiphena|papaver\s+somniferum|opium|"
    r"snuhi|euphorbia\s+neriifolia|karavira|nerium|oleander|"
    r"gunja\b|abrus|langali|gloriosa|arkamula|calotropis|paribhadra\s+toxic|"
    r"hyoscyamus|khorasan\s+ajwain|belladonna|atropa"
    r")\b",
    re.IGNORECASE,
)

_ALLERGEN_KEYWORDS: dict[str, tuple[str, ...]] = {
    "sesame": ("tila", "taila", "sesame", "sesamum"),
    "honey": ("madhu", "honey"),
    "dairy": ("ghrita", "ghee", "dugdha", "milk", "dadhi", "curd", "takra", "buttermilk"),
    "cinnamon": ("twak", "dalchini", "cinnamon"),
    "black pepper": ("maricha", "black pepper", "piper nigrum", "kali mirch"),
    "ginger": ("shunthi", "ardraka", "ginger", "zingiber"),
    "garlic": ("lasuna", "lashuna", "garlic", "allium sativum"),
    "turmeric": ("haridra", "turmeric", "curcuma"),
    "tulsi": ("tulsi", "tulasi", "ocimum"),
    "ashwagandha": ("ashwagandha", "withania"),
    "licorice": ("yashtimadhu", "licorice", "liquorice", "glycyrrhiza"),
    "mustard": ("sarshapa", "mustard", "brassica"),
    "coconut": ("narikela", "coconut", "cocos"),
    "fennel": ("mishreya", "saunf", "fennel", "foeniculum"),
    "fenugreek": ("methika", "fenugreek", "trigonella"),
    "clove": ("lavanga", "clove", "syzygium"),
}

_CONDITION_KEYWORDS: dict[str, tuple[str, ...]] = {
    "hypertension": (
        "yashtimadhu",
        "licorice",
        "lavana",
        "saindhava",
        "salt",
        "maricha",
        "hypertension",
        "rakta chapa",
    ),
    "diabetes": (
        "madhu",
        "honey",
        "guda",
        "jaggery",
        "sharkara",
        "sugar",
        "avaleha",
        "asava",
        "arishta",
        "prameha",
        "madhumeha",
        "diabetes",
    ),
    "liver": ("asava", "arishta", "kamala", "yakrit", "liver", "hepat"),
    "kidney": ("punarnava", "gokshura", "ashmari", "mutrakricchra", "kidney", "renal"),
    "bleeding disorder": ("guggulu", "lasuna", "garlic", "raktapitta", "bleeding"),
    "asthma": ("tamaka shwasa", "dhooma", "strong smoke", "asthma"),
}

_CATEGORY_MAP: dict[str, str] = {
    "Digestive Health": "Digestive Health",
    "Digestive System": "Digestive Health",
    "Gastrointestinal": "Digestive Health",
    "Detox (Ama Pachana)": "Digestive Health",
    "Respiratory & Throat": "Respiratory & Sinus",
    "Respiratory System": "Respiratory & Sinus",
    "Respiratory": "Respiratory & Sinus",
    "ENT": "Eyes, ENT & Dental",
    "ENT (Dental)": "Eyes, ENT & Dental",
    "ENT (Ophthalmology)": "Eyes, ENT & Dental",
    "Eyes & Sensory Care": "Eyes, ENT & Dental",
    "Head & Sensory Calm": "Eyes, ENT & Dental",
    "ENT (Tricosology)": "Skin, Hair & Scalp",
    "Integumentary (Skin)": "Skin, Hair & Scalp",
    "Skin (Twak Roga)": "Skin, Hair & Scalp",
    "Skin & Allergy Care": "Skin, Hair & Scalp",
    "Musculoskeletal & Joints": "Musculoskeletal & Joints",
    "Musculoskeletal System": "Musculoskeletal & Joints",
    "Musculoskeletal": "Musculoskeletal & Joints",
    "Nervous": "Mind, Sleep & Nerves",
    "Nervous System": "Mind, Sleep & Nerves",
    "Psychological": "Mind, Sleep & Nerves",
    "Sleep & Stress Calm": "Mind, Sleep & Nerves",
    "Women's Wellness": "Reproductive & Women's Wellness",
    "Reproductive": "Reproductive & Women's Wellness",
    "Reproductive System": "Reproductive & Women's Wellness",
    "Urinary": "Metabolic & Urinary Wellness",
    "Urinary System": "Metabolic & Urinary Wellness",
    "Metabolic & Daily Lifestyle": "Metabolic & Urinary Wellness",
    "Circulatory": "Circulatory & Systemic",
    "Fever (Jwara)": "Recovery, Fever & Immunity",
    "Recovery & Hydration": "Recovery, Fever & Immunity",
    "Rejuvenative (Rasayana)": "Daily Vitality & Rasayana",
    "Daily Preventive Care": "Daily Vitality & Rasayana",
    "Aphrodisiac (Vajikarana)": "Daily Vitality & Rasayana",
    "Pediatrics (Kaumarabhritya)": "Child & Family Care",
    "Surgical (Shalya)": "Classical Reference Care",
    "Systemic/General": "Circulatory & Systemic",
}


@dataclass(frozen=True)
class ImportSummary:
    total_loaded: int
    by_source_type: dict[str, int]
    rejected_count: int
    rejected_reasons: dict[str, int]


def _slugify(value: str, max_len: int = 120) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.casefold()).strip("-")
    return (cleaned or "guide")[:max_len].strip("-")


def _strip_html(raw: str) -> str:
    no_tags = re.sub(r"<br\s*/?>", "\n", raw, flags=re.IGNORECASE)
    no_tags = re.sub(r"<[^>]+>", " ", no_tags)
    unescaped = html.unescape(no_tags)
    return re.sub(r"[ \t]+", " ", unescaped).strip()


def _normalize_category(raw: str) -> str:
    stripped = raw.strip()
    if stripped in _CATEGORY_MAP:
        return _CATEGORY_MAP[stripped]
    low = stripped.casefold()
    if any(w in low for w in ("digest", "stomach", "gastr", "ama")):
        return "Digestive Health"
    if any(w in low for w in ("respir", "cough", "lung", "cold", "sinus")):
        return "Respiratory & Sinus"
    if any(w in low for w in ("skin", "hair", "tvak", "twak", "dermat")):
        return "Skin, Hair & Scalp"
    if any(w in low for w in ("joint", "musculo", "bone", "spine")):
        return "Musculoskeletal & Joints"
    if any(w in low for w in ("eye", "ear", "dental", "oral", "ent", "head")):
        return "Eyes, ENT & Dental"
    if any(w in low for w in ("nerv", "sleep", "psych", "stress", "mind")):
        return "Mind, Sleep & Nerves"
    if any(w in low for w in ("reprod", "women", "stree", "menstr")):
        return "Reproductive & Women's Wellness"
    if any(w in low for w in ("urin", "kidney", "metab", "sugar", "prameha")):
        return "Metabolic & Urinary Wellness"
    if any(w in low for w in ("fever", "jwara", "immun", "recover")):
        return "Recovery, Fever & Immunity"
    if any(w in low for w in ("rasayana", "vital", "daily")):
        return "Daily Vitality & Rasayana"
    return stripped[:100] if stripped else "Classical Reference Care"


def is_safe_ayurvedic_entry(
    *,
    name: str,
    body_text: str,
    formulation_type: str | None = None,
    check_formulation_name: bool = False,
) -> tuple[bool, str | None]:
    """Screen out heavy-metal/mineral preparations and toxic Schedule-E1 herbs."""
    ftype = (formulation_type or "").strip()
    if "bhasma" in ftype.casefold() or "pishti" in ftype.casefold():
        return False, f"Mineral/Bhasma preparation ({ftype}) requires specialist supervision"

    combined = f"{name} {ftype} {body_text}"
    m_min = _BLOCKED_MINERAL_PATTERN.search(combined)
    if m_min:
        return False, f"Contains mineral/metallic or Rasashastra term '{m_min.group(1)}'"

    m_herb = _BLOCKED_TOXIC_HERB_PATTERN.search(combined)
    if m_herb:
        return False, f"Contains high-toxicity botanical '{m_herb.group(1)}'"

    if check_formulation_name and _BLOCKED_FORMULATION_SUFFIX.search(name.strip()):
        return False, f"Mineral/Rasa compound name '{name}' excluded from home guidance"

    return True, None


def infer_safety_tags(
    text: str, *, include_pregnancy_default: bool = True
) -> tuple[tuple[str, ...], tuple[str, ...]]:
    """Infer condition cautions and allergen flags from ingredients and classical text."""
    low = text.casefold()
    allergens = [
        label
        for label, keywords in _ALLERGEN_KEYWORDS.items()
        if any(re.search(rf"\b{re.escape(kw)}\b", low) for kw in keywords)
    ]
    conditions: list[str] = ["pregnancy"] if include_pregnancy_default else []
    for label, keywords in _CONDITION_KEYWORDS.items():
        if label not in conditions and any(
            re.search(rf"\b{re.escape(kw)}\b", low) for kw in keywords
        ):
            conditions.append(label)
    return tuple(conditions), tuple(allergens)


def _split_shamana_sections(raw_shamana: str) -> tuple[list[str], list[str]]:
    clean = _strip_html(raw_shamana)
    ahara: list[str] = []
    vihara: list[str] = []
    for line in [seg.strip() for seg in clean.splitlines() if seg.strip()]:
        if line.lower().startswith("vihara:"):
            vihara.append(line.removeprefix("Vihara:").removeprefix("vihara:").strip())
        elif line.lower().startswith("ahara:"):
            ahara.append(line.removeprefix("Ahara:").removeprefix("ahara:").strip())
        else:
            ahara.append(line)
    return ahara, vihara


def parse_pathology_entries(
    rows: list[dict[str, Any]],
) -> tuple[list[AyurvedicUpcharGuide], dict[str, int]]:
    guides: list[AyurvedicUpcharGuide] = []
    rejected: dict[str, int] = {}
    source_name = UPSTREAM_DATASETS["encyclopedia_pathology.json"][1]

    for row in rows:
        t_name = str(row.get("transliteratedName") or "").strip()
        s_name = str(row.get("sanskritName") or "").strip()
        corr = str(row.get("correlation") or "").strip()
        if not t_name:
            continue

        title = f"{corr} ({t_name})" if corr and corr.casefold() != t_name.casefold() else t_name
        sanskrit = f"{t_name} ({s_name})" if s_name else t_name
        category = _normalize_category(str(row.get("system") or "Circulatory & Systemic"))
        raw_samprapti = row.get("samprapti")
        samprapti: dict[str, Any] = raw_samprapti if isinstance(raw_samprapti, dict) else {}
        dosha_raw = str(samprapti.get("dosha") or "Tridoshic review").strip()
        dosha_focus = dosha_raw[:140]

        upashaya = [str(x).strip() for x in (row.get("upashaya") or []) if str(x).strip()]
        anupashaya = [str(x).strip() for x in (row.get("anupashaya") or []) if str(x).strip()]
        rupa = [str(x).strip() for x in (row.get("rupa") or []) if str(x).strip()]
        nidana = [str(x).strip() for x in (row.get("nidana") or []) if str(x).strip()]
        purvarupa = [str(x).strip() for x in (row.get("purvarupa") or []) if str(x).strip()]

        raw_chikitsa = row.get("chikitsa")
        chikitsa: dict[str, Any] = raw_chikitsa if isinstance(raw_chikitsa, dict) else {}
        ahara_list, vihara_list = _split_shamana_sections(str(chikitsa.get("shamana") or ""))
        shodhana_clean = _strip_html(str(chikitsa.get("shodhana") or ""))

        raw_formulations = [
            str(x).strip() for x in (row.get("keyFormulations") or []) if str(x).strip()
        ]
        safe_formulations: list[str] = []
        for form in raw_formulations:
            ok, _reason = is_safe_ayurvedic_entry(
                name=form, body_text=form, check_formulation_name=True
            )
            if ok:
                safe_formulations.append(form)

        full_text = " ".join(
            [title, *upashaya, *anupashaya, *ahara_list, *vihara_list, *safe_formulations]
        )
        ok_entry, reason = is_safe_ayurvedic_entry(name=title, body_text=full_text)
        if not ok_entry:
            assert reason is not None
            rejected[reason] = rejected.get(reason, 0) + 1
            continue

        steps: list[str] = []
        if upashaya:
            steps.append(f"Relieving supportive measures (Upashaya): {', '.join(upashaya)}.")
        if safe_formulations:
            steps.append(
                "Classical formulations noted in texts (physician-guided): "
                f"{', '.join(safe_formulations)}."
            )
        if shodhana_clean:
            steps.append(f"Specialist clinical therapies noted in texts: {shodhana_clean}")
        if not steps:
            steps.append(
                f"Consult a qualified Ayurvedic physician (BAMS) for evaluation of {title}."
            )

        if not ahara_list:
            ahara_list = [
                "Follow light, freshly cooked Agni-friendly meals matched to "
                "your current digestive strength."
            ]
        if anupashaya:
            vihara_list.append(
                f"Factors that worsen symptoms (Anupashaya — avoid): {', '.join(anupashaya)}."
            )
        if not vihara_list:
            vihara_list = [
                "Rest adequately and seek clinician evaluation if symptoms persist or worsen."
            ]

        themes: list[str] = []
        for raw_t in [corr, t_name, *rupa[:8], *purvarupa[:4]]:
            short = re.split(r"\(", raw_t)[0].strip().casefold()
            if short and short not in themes:
                themes.append(short[:80])

        conds, allergens = infer_safety_tags(full_text, include_pregnancy_default=True)
        ref = str(row.get("reference") or "Classical Ayurvedic Pathology Compendium").strip()

        summary_bits = []
        if rupa:
            summary_bits.append(f"Classical signs: {', '.join(rupa[:3])}.")
        if nidana:
            summary_bits.append(f"Common triggers: {', '.join(nidana[:2])}.")
        summary = (
            " ".join(summary_bits)
            or f"Classical Ayurvedic view and supportive regimen for {title}."
        )

        guides.append(
            AyurvedicUpcharGuide(
                guide_id=f"eap-{_slugify(t_name)}",
                title=title,
                sanskrit_name=sanskrit,
                dosha_focus=dosha_focus,
                category=category,
                target_themes=tuple(themes[:12]),
                summary=summary,
                upchar_steps=tuple(steps),
                ahara_diet=tuple(ahara_list),
                vihara_lifestyle=tuple(vihara_list),
                caution_conditions=conds,
                avoid_allergens=allergens,
                prompt_suggestion=(
                    f"What safe dietary and daily routine measures support mild {title} "
                    f"({dosha_focus}), and when should I see a doctor?"
                ),
                source_type="classical_pathology",
                safety_tier="classical_reference_consult",
                source_name=source_name,
                classical_reference=ref,
                tier=2,
            )
        )
    return guides, rejected


def parse_formulation_entries(
    rows: list[dict[str, Any]],
) -> tuple[list[AyurvedicUpcharGuide], dict[str, int]]:
    guides: list[AyurvedicUpcharGuide] = []
    rejected: dict[str, int] = {}
    source_name = UPSTREAM_DATASETS["bhaishajya_kosha.json"][1]

    for row in rows:
        name = str(row.get("name") or "").strip()
        if not name:
            continue
        ftype = str(row.get("type") or "Classical Formulation").strip()
        ingredients = str(row.get("ingredients") or "").strip()
        main_ings = [str(x).strip() for x in (row.get("main_ingredients") or []) if str(x).strip()]
        indications = str(row.get("indications") or "").strip()
        dosage = str(row.get("dosage") or "").strip()
        anupana = str(row.get("anupana") or "").strip()
        ref = str(row.get("reference") or "Ayurvedic Formulary of India (AFI)").strip()

        full_text = f"{name} {ftype} {ingredients} {' '.join(main_ings)} {indications} {anupana}"
        ok, reason = is_safe_ayurvedic_entry(
            name=name,
            body_text=full_text,
            formulation_type=ftype,
            check_formulation_name=True,
        )
        if not ok:
            assert reason is not None
            rejected[reason] = rejected.get(reason, 0) + 1
            continue

        category = _normalize_category(str(row.get("category") or ftype))
        steps = [
            f"Formulation class: {ftype}. Classical text reference: {ref}.",
        ]
        if ingredients:
            steps.append(f"Key botanical composition: {ingredients}")
        if dosage or anupana:
            dose_text = dosage or "As advised by physician"
            anu_text = anupana or "Lukewarm water"
            steps.append(
                f"Traditional text reference dose: {dose_text} with {anu_text} "
                "(confirm exact dose with a BAMS / medical clinician before taking)."
            )

        ahara = [
            "Traditional Anupana (adjuvant) mentioned in texts: "
            f"{anupana or 'Fresh lukewarm water'}.",
            "Maintain light, freshly cooked meals and avoid heavy or incompatible foods.",
        ]
        vihara = [
            "Do not self-medicate concentrated preparations in pregnancy, childhood, "
            "or with chronic prescription drugs without doctor approval.",
            "Discontinue immediately if gastric irritation, rash, or dizziness occurs.",
        ]

        themes: list[str] = [ftype.casefold()]
        for part in re.split(r"[,;/]", indications):
            short = re.split(r"\(", part)[0].strip().casefold()
            if short and len(short) > 2 and short not in themes:
                themes.append(short[:80])
        for ing in main_ings[:5]:
            themes.append(ing.casefold())

        conds, allergens = infer_safety_tags(full_text, include_pregnancy_default=True)
        guides.append(
            AyurvedicUpcharGuide(
                guide_id=f"bkk-{_slugify(name)}",
                title=f"{name} ({ftype})",
                sanskrit_name=name,
                dosha_focus=f"Classical {ftype} reference",
                category=category,
                target_themes=tuple(dict.fromkeys(themes))[:12],
                summary=(
                    f"Classical {ftype} reference traditionally indicated for: {indications}"
                    if indications
                    else f"Classical {ftype} preparation referenced in {ref}."
                ),
                upchar_steps=tuple(steps),
                ahara_diet=tuple(ahara),
                vihara_lifestyle=tuple(vihara),
                caution_conditions=conds,
                avoid_allergens=allergens,
                prompt_suggestion=(
                    f"What should a patient ask their doctor before considering classical {name} "
                    f"for {indications or ftype}?"
                ),
                source_type="classical_formulation",
                safety_tier="classical_reference_consult",
                source_name=source_name,
                classical_reference=ref,
                tier=3,
            )
        )
    return guides, rejected


def _infer_herb_category(indications: list[str], preview: str) -> str:
    joined = f"{' '.join(indications)} {preview}".casefold()
    if any(k in joined for k in ("kasa", "shwasa", "respir", "cough", "asthma", "throat", "cold")):
        return "Respiratory & Sinus"
    if any(
        k in joined for k in ("atisara", "grahani", "arsha", "agni", "digest", "constipat", "acid")
    ):
        return "Digestive Health"
    if any(
        k in joined for k in ("kushtha", "kandu", "skin", "rash", "wound", "vrana", "hair", "kesha")
    ):
        return "Skin, Hair & Scalp"
    if any(k in joined for k in ("sandhi", "vata", "joint", "arthritis", "pain", "shula")):
        return "Musculoskeletal & Joints"
    if any(
        k in joined for k in ("medhya", "nidra", "memory", "sleep", "stress", "brain", "anxiety")
    ):
        return "Mind, Sleep & Nerves"
    if any(k in joined for k in ("netra", "eye", "vision", "dental", "mouth")):
        return "Eyes, ENT & Dental"
    if any(k in joined for k in ("prameha", "diabet", "mutra", "urinary", "kidney")):
        return "Metabolic & Urinary Wellness"
    if any(k in joined for k in ("stree", "menstr", "uter", "lactat")):
        return "Reproductive & Women's Wellness"
    if any(k in joined for k in ("jwara", "fever", "immun", "rasayana")):
        return "Daily Vitality & Rasayana"
    return "Medicinal Herbs (Dravyaguna)"


def parse_herb_entries(
    rows: list[dict[str, Any]],
) -> tuple[list[AyurvedicUpcharGuide], dict[str, int]]:
    guides: list[AyurvedicUpcharGuide] = []
    rejected: dict[str, int] = {}
    source_name = UPSTREAM_DATASETS["herb_database.json"][1]

    for row in rows:
        name = str(row.get("name") or "").strip()
        botanical = str(row.get("botanical_name") or "").strip()
        english = str(row.get("english_name") or "").strip()
        if not name:
            continue

        preview = _strip_html(str(row.get("preview") or ""))
        indications = [
            str(x).strip() for x in (row.get("main_indications") or []) if str(x).strip()
        ]
        synonyms = [str(x).strip() for x in (row.get("sanskrit_synonyms") or []) if str(x).strip()]
        parts_used = [str(x).strip() for x in (row.get("part_used") or []) if str(x).strip()]
        pacify = [str(x).strip() for x in (row.get("pacify") or []) if str(x).strip()]
        aggravate = [str(x).strip() for x in (row.get("aggravate") or []) if str(x).strip()]
        rasa = [str(x).strip() for x in (row.get("rasa") or []) if str(x).strip()]
        guna = [str(x).strip() for x in (row.get("guna") or []) if str(x).strip()]
        virya = str(row.get("virya") or "").strip()
        vipaka = str(row.get("vipaka") or "").strip()
        family = str(row.get("family") or "").strip()

        full_text = (
            f"{name} {botanical} {english} {' '.join(synonyms)} {' '.join(indications)} {preview}"
        )
        ok, reason = is_safe_ayurvedic_entry(name=name, body_text=full_text)
        if not ok:
            assert reason is not None
            rejected[reason] = rejected.get(reason, 0) + 1
            continue

        display_title = (
            f"{name} ({english})" if english and english.casefold() != name.casefold() else name
        )
        if row.get("tridosha"):
            dosha_focus = "Tridoshic balancing"
        elif pacify:
            dosha_focus = f"Pacifies {' & '.join(pacify)}"
        else:
            dosha_focus = "Dravyaguna single-herb profile"

        props = []
        if rasa:
            props.append(f"Rasa (taste): {', '.join(rasa)}")
        if guna:
            props.append(f"Guna (qualities): {', '.join(guna)}")
        if virya:
            props.append(f"Virya (potency): {virya}")
        if vipaka:
            props.append(f"Vipaka: {vipaka}")

        steps = [
            f"Botanical identity: {botanical or 'N/A'}"
            + (f" · Family: {family}" if family else ""),
        ]
        if parts_used:
            steps.append(f"Traditionally used plant parts: {', '.join(parts_used)}.")
        if indications:
            steps.append(f"Classical indications: {', '.join(indications)}.")
        if props:
            steps.append(f"Dravyaguna energetics — {'; '.join(props)}.")

        ahara = [
            "Single-herb preparations should only be consumed in culinary/household "
            "quantities unless prescribed by a BAMS clinician."
        ]
        if aggravate:
            ahara.append(
                f"May aggravate {' & '.join(aggravate)} Dosha if taken in excess or mismatch."
            )
        vihara = [
            "Verify purity and allergen compatibility before oral or topical use.",
            "Consult your doctor before using extracts during pregnancy or with medications.",
        ]

        themes = [name.casefold()]
        if english:
            themes.append(english.casefold())
        for ind in indications[:8]:
            themes.append(ind.casefold())

        conds, allergens = infer_safety_tags(full_text, include_pregnancy_default=True)
        guides.append(
            AyurvedicUpcharGuide(
                guide_id=f"herb-{_slugify(name)}",
                title=display_title,
                sanskrit_name=", ".join(synonyms[:3]) or name,
                dosha_focus=dosha_focus,
                category=_infer_herb_category(indications, preview),
                target_themes=tuple(dict.fromkeys(themes))[:12],
                summary=preview
                or f"Classical single medicinal plant monograph for {display_title} ({botanical}).",
                upchar_steps=tuple(steps),
                ahara_diet=tuple(ahara),
                vihara_lifestyle=tuple(vihara),
                caution_conditions=conds,
                avoid_allergens=allergens,
                prompt_suggestion=(
                    f"What are safe culinary uses, precautions, and medication interactions "
                    f"for {display_title} ({botanical})?"
                ),
                source_type="medicinal_herb",
                safety_tier="classical_reference_consult",
                source_name=source_name,
                classical_reference=(
                    f"Dravyaguna Monograph · {botanical}" + (f" ({family})" if family else "")
                ),
                tier=4,
            )
        )
    return guides, rejected


def fetch_upstream_files(target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    for filename, (url, _label) in UPSTREAM_DATASETS.items():
        dest = target_dir / filename
        req = urllib.request.Request(url, headers={"User-Agent": "swasthyasetu-ayurveda-importer"})
        data = urllib.request.urlopen(req, timeout=30).read()
        dest.write_bytes(data)


def build_combined_upchar_catalog(
    data_dir: Path,
) -> tuple[list[AyurvedicUpcharGuide], ImportSummary]:
    """Build deduplicated, safety-screened Ayurvedic Upchar catalog across all local sources."""
    combined: list[AyurvedicUpcharGuide] = list(AYURVEDIC_UPCHAR_GUIDES)
    seen_ids = {g.guide_id for g in combined}
    seen_titles = {g.title.casefold() for g in combined}
    rejected_reasons: dict[str, int] = {}

    def _extend(entries: list[AyurvedicUpcharGuide], rejected: dict[str, int]) -> None:
        for reason, count in rejected.items():
            rejected_reasons[reason] = rejected_reasons.get(reason, 0) + count
        for item in entries:
            if item.guide_id in seen_ids or item.title.casefold() in seen_titles:
                continue
            seen_ids.add(item.guide_id)
            seen_titles.add(item.title.casefold())
            combined.append(item)

    eap_path = data_dir / "encyclopedia_pathology.json"
    if eap_path.exists():
        rows = json.loads(eap_path.read_text(encoding="utf-8"))
        if isinstance(rows, list):
            entries, rej = parse_pathology_entries(rows)
            _extend(entries, rej)

    bkk_path = data_dir / "bhaishajya_kosha.json"
    if bkk_path.exists():
        rows = json.loads(bkk_path.read_text(encoding="utf-8"))
        if isinstance(rows, list):
            entries, rej = parse_formulation_entries(rows)
            _extend(entries, rej)

    herb_path = data_dir / "herb_database.json"
    if herb_path.exists():
        rows = json.loads(herb_path.read_text(encoding="utf-8"))
        if isinstance(rows, list):
            entries, rej = parse_herb_entries(rows)
            _extend(entries, rej)

    by_source: dict[str, int] = {}
    for g in combined:
        by_source[g.source_type] = by_source.get(g.source_type, 0) + 1

    summary = ImportSummary(
        total_loaded=len(combined),
        by_source_type=by_source,
        rejected_count=sum(rejected_reasons.values()),
        rejected_reasons=rejected_reasons,
    )
    return combined, summary


def prepare_normalized_catalog(
    data_dir: Path, *, fetch: bool = False
) -> tuple[list[AyurvedicUpcharGuide], ImportSummary]:
    """Fetch optional upstream sources, build catalog, and write normalized snapshot."""
    if fetch:
        fetch_upstream_files(data_dir)
    guides, summary = build_combined_upchar_catalog(data_dir)

    out_snapshot = data_dir / "ayurvedic_upchar_normalized.json"
    data_dir.mkdir(parents=True, exist_ok=True)
    out_snapshot.write_text(
        json.dumps(
            [
                {
                    "guide_id": g.guide_id,
                    "title": g.title,
                    "sanskrit_name": g.sanskrit_name,
                    "category": g.category,
                    "source_type": g.source_type,
                    "safety_tier": g.safety_tier,
                    "source_name": g.source_name,
                    "classical_reference": g.classical_reference,
                }
                for g in guides
            ],
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    return guides, summary


async def load_upchar_catalog_into_db(
    data_dir: Path,
    *,
    fetch: bool = False,
    load_db: bool = True,
) -> ImportSummary:
    guides, summary = await asyncio.to_thread(prepare_normalized_catalog, data_dir, fetch=fetch)

    if load_db:
        settings = Settings()
        if not settings.database.enabled or not settings.database.url:
            raise RuntimeError("SWASTHYASETU_DATABASE__ENABLED and URL must be set for --load-db")
        runtime = create_database_runtime(settings.database)
        if runtime is None:
            raise RuntimeError("Database runtime could not be initialized")
        try:
            repo = PostgresSymptomCatalogRepository(runtime.session_factory)
            inserted = await repo.replace_ayurvedic_guides(guides)
            print(f"Loaded {inserted} safety-screened Ayurvedic Upchar guides into PostgreSQL.")
        finally:
            await runtime.dispose()
    return summary


def main() -> None:
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    parser = argparse.ArgumentParser(
        description="Fetch, safety-screen, and load multi-source Ayurvedic Upchar catalog."
    )
    parser.add_argument(
        "--data-dir",
        default="../data/local/ayurveda_upchar",
        help="Directory to cache upstream CC-BY-4.0 datasets.",
    )
    parser.add_argument(
        "--fetch",
        action="store_true",
        help="Download fresh copies of vetted CC-BY-4.0 datasets from GitHub.",
    )
    parser.add_argument(
        "--load-db",
        action="store_true",
        help="Load the normalized safety-screened catalog into PostgreSQL.",
    )
    args = parser.parse_args()
    summary = asyncio.run(
        load_upchar_catalog_into_db(
            Path(args.data_dir),
            fetch=args.fetch,
            load_db=args.load_db,
        )
    )
    print(f"Total loaded guides: {summary.total_loaded}")
    print(f"By source_type: {json.dumps(summary.by_source_type, indent=2)}")
    print(f"Safety-rejected entries: {summary.rejected_count}")
    if summary.rejected_reasons:
        print(f"Top rejection reasons: {json.dumps(summary.rejected_reasons, indent=2)}")


if __name__ == "__main__":
    main()
