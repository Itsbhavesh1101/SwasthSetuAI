"""Idempotent open biomedical knowledge-graph builder & PostgreSQL loader.

Combines:
- Tier 1 (`swasthyasetu_curated`): Primary-care Indian conditions, everyday
  symptoms, and Hindi/Hinglish aliases from ``catalog.py``.
- Tier 2 (`hsdn_doid`): PubMed Human Symptoms-Disease Network (`dhimmel/hsdn`)
  plus Human Disease Ontology (`doid.obo`).
- Tier 3 (`hpo`): Official Human Phenotype Ontology (`hp.obo` +
  `phenotype.hpoa`), excluding negations and cellular-only terms.

Usage:
    python -m app.modules.symptom_checker.importer --kg-dir ../data/local/doctor_kg
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import re
import sys
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

from app.config import Settings
from app.modules.symptom_checker.catalog import DISEASES_CATALOG, SYMPTOMS_CATALOG
from app.modules.symptom_checker.domain import (
    AgeScope,
    DiseaseSpec,
    SexScope,
    SymptomSpec,
    UrgencyLevel,
)
from app.modules.symptom_checker.infrastructure import PostgresSymptomCatalogRepository
from app.shared.persistence import create_database_runtime

# HPO hierarchy root classes mapped into SwasthyaSetu anatomical regions & departments.
_CELLULAR_OR_PRENATAL_ROOTS = {
    "HP:0025354",  # Abnormal cellular phenotype
    "HP:0001197",  # Abnormality of prenatal development or birth
}

_HPO_ORGAN_TO_PARTS: dict[str, tuple[str, ...]] = {
    "HP:0000478": ("Eyes", "Head"),
    "HP:0000598": ("Ears", "Head"),
    "HP:0000152": ("Head",),
    "HP:0000707": ("Head", "General & Systemic"),
    "HP:0001626": ("Chest",),
    "HP:0002086": ("Chest",),
    "HP:0045027": ("Chest",),
    "HP:0000769": ("Chest",),
    "HP:0001608": ("Neck", "Mouth"),
    "HP:0025031": ("Abdomen",),
    "HP:0000119": ("Pelvis",),
    "HP:0040064": ("Upper Limb", "Lower Limb"),
    "HP:0033127": ("Back", "Lower Limb"),
    "HP:0025142": ("General & Systemic",),
    "HP:0001574": ("General & Systemic",),
    "HP:0001871": ("General & Systemic",),
    "HP:0000818": ("General & Systemic",),
    "HP:0001939": ("General & Systemic",),
    "HP:0002715": ("General & Systemic",),
    "HP:0002664": ("General & Systemic",),
    "HP:0001507": ("General & Systemic",),
}

_PART_TO_DEPT: dict[str, str] = {
    "Head": "Neurology & ENT",
    "Eyes": "Ophthalmology",
    "Ears": "ENT",
    "Nose": "ENT",
    "Mouth": "Dental & Oral Medicine",
    "Teeth": "Dentistry",
    "Brow & Sinus": "ENT",
    "Neck": "General Medicine / ENT",
    "Chest": "Cardiology & Pulmonology",
    "Abdomen": "Gastroenterology",
    "Back": "Orthopedics",
    "Lower Back": "Orthopedics & Spine",
    "Upper Limb": "Orthopedics",
    "Lower Limb": "Orthopedics",
    "Pelvis": "Urology & Gynecology",
    "Male Pelvis": "Urology",
    "Female Pelvis": "Gynecology",
    "Hip": "Orthopedics",
    "General & Systemic": "General Medicine",
}

_FEMALE_KEYWORDS = (
    "ovarian",
    "ovary",
    "uterine",
    "uterus",
    "cervical cancer",
    "endometrial",
    "endometriosis",
    "menstrual",
    "amenorrhea",
    "vaginal",
    "vulv",
    "pregnancy",
    "maternal",
    "gynec",
)
_MALE_KEYWORDS = (
    "prostate",
    "prostatic",
    "testicular",
    "testis",
    "scrotal",
    "scrotum",
    "penile",
    "epididym",
    "azoospermia",
    "hypospadias",
)


@dataclass
class _MutableSymptom:
    symptom_id: int
    name: str
    initial: str
    parts: list[str]
    departments: list[str]
    aliases: list[str]
    intro: str
    cause: str
    examine: str
    source_tag: str


@dataclass(frozen=True)
class _OboTerm:
    term_id: str
    name: str
    definition: str
    synonyms: tuple[str, ...]
    parents: tuple[str, ...]


def _clean_obo_quoted(raw: str) -> str:
    match = re.match(r'^"((?:[^"\\]|\\.)*)"', raw.strip())
    text = match.group(1) if match else raw.strip()
    return text.replace('\\"', '"').replace("\\n", " ").strip()


def _parse_obo(path: Path) -> dict[str, _OboTerm]:
    terms: dict[str, _OboTerm] = {}
    cur_id = ""
    cur_name = ""
    cur_def = ""
    cur_syns: list[str] = []
    cur_parents: list[str] = []
    in_term = False
    obsolete = False

    def flush() -> None:
        if in_term and cur_id and cur_name and not obsolete:
            terms[cur_id] = _OboTerm(
                term_id=cur_id,
                name=cur_name,
                definition=cur_def,
                synonyms=tuple(dict.fromkeys(cur_syns)),
                parents=tuple(cur_parents),
            )

    with path.open(encoding="utf-8", errors="replace") as handle:
        for raw_line in handle:
            line = raw_line.rstrip("\r\n")
            if line == "[Term]":
                flush()
                in_term = True
                cur_id = ""
                cur_name = ""
                cur_def = ""
                cur_syns = []
                cur_parents = []
                obsolete = False
            elif line == "" or line.startswith("["):
                flush()
                in_term = False
            elif in_term:
                if line.startswith("id: "):
                    cur_id = line[4:].strip()
                elif line.startswith("name: "):
                    cur_name = line[6:].strip()
                elif line.startswith("def: "):
                    cur_def = _clean_obo_quoted(line[5:])
                elif line.startswith("synonym: "):
                    syn = _clean_obo_quoted(line[9:])
                    if syn:
                        cur_syns.append(syn)
                elif line.startswith("is_a: "):
                    parent = line[6:].split(" ! ")[0].strip()
                    if parent:
                        cur_parents.append(parent)
                elif line.startswith("is_obsolete: true"):
                    obsolete = True
    flush()
    return terms


def _initial_char(name: str) -> str:
    for ch in name.strip():
        if ch.isascii() and ch.isalpha():
            return ch.upper()
    return "#"


def _normalize_mesh_symptom(raw: str) -> str:
    """Convert inverted MeSH headings like 'Pain, Chest' -> 'Chest pain'."""
    cleaned = raw.strip()
    if "," in cleaned:
        left, right = [part.strip() for part in cleaned.split(",", 1)]
        if left and right:
            combined = f"{right} {left.lower()}"
            return combined[0].upper() + combined[1:]
    return cleaned


def _infer_parts_from_text(text: str) -> list[str]:
    low = text.casefold()
    found: list[str] = []

    def add(part: str) -> None:
        if part not in found:
            found.append(part)

    if any(
        w in low
        for w in (
            "eye",
            "ocular",
            "vision",
            "retinal",
            "cornea",
            "optic",
            "cataract",
            "strabismus",
            "nystagmus",
            "glaucoma",
            "ptosis",
            "myopia",
        )
    ):
        add("Eyes")
        add("Head")
    if any(w in low for w in ("ear", "hearing", "deaf", "tinnitus", "otitis", "pinna", "cochlea")):
        add("Ears")
        add("Head")
    if any(
        w in low for w in ("nose", "nasal", "rhin", "nostril", "epistaxis", "anosmia", "olfact")
    ):
        add("Nose")
        add("Head")
    if any(w in low for w in ("tooth", "teeth", "dental", "enamel", "dentin", "gingiv", "caries")):
        add("Teeth")
        add("Mouth")
    if any(
        w in low
        for w in (
            "mouth",
            "oral",
            "palate",
            "tongue",
            "lip",
            "saliva",
            "pharyn",
            "tonsil",
            "throat",
            "dysphagia",
            "cheilitis",
        )
    ):
        add("Mouth")
        add("Head")
    if any(w in low for w in ("sinus", "forehead", "brow", "supraorbital")):
        add("Brow & Sinus")
        add("Head")
    if any(w in low for w in ("neck", "cervical", "thyroid", "larynx", "trachea", "goiter")):
        add("Neck")
    if any(w in low for w in ("lumbar", "lower back", "sciatic", "sacral")):
        add("Lower Back")
        add("Back")
    if any(
        w in low
        for w in ("spine", "spinal", "vertebr", "kyphosis", "scoliosis", "lordosis", "back pain")
    ):
        add("Back")
    if any(
        w in low
        for w in (
            "chest",
            "thorac",
            "cardiac",
            "heart",
            "arrhythmia",
            "murmur",
            "pulmon",
            "lung",
            "dyspnea",
            "breath",
            "cough",
            "wheez",
            "pleur",
            "pericard",
        )
    ):
        add("Chest")
    if any(
        w in low
        for w in (
            "abdom",
            "stomach",
            "gastr",
            "hepat",
            "liver",
            "spleen",
            "splen",
            "pancrea",
            "bowel",
            "intestin",
            "diarrhea",
            "constipat",
            "nausea",
            "vomit",
        )
    ):
        add("Abdomen")
    if any(w in low for w in ("ovary", "ovarian", "uterus", "uterine", "menstru", "vaginal")):
        add("Female Pelvis")
        add("Pelvis")
    if any(w in low for w in ("prostat", "testis", "testicular", "scrot", "penile", "hypospadias")):
        add("Male Pelvis")
        add("Pelvis")
    if any(
        w in low
        for w in ("renal", "kidney", "bladder", "urinar", "pelvis", "pelvic", "genital", "inguinal")
    ):
        add("Pelvis")
    if any(w in low for w in ("hip", "coxa", "acetabul")):
        add("Hip")
    if any(
        w in low
        for w in (
            "hand",
            "finger",
            "wrist",
            "elbow",
            "shoulder",
            "humer",
            "radius",
            "ulna",
            "brachial",
            "upper limb",
            "palmar",
        )
    ):
        add("Upper Limb")
    if any(
        w in low
        for w in (
            "foot",
            "feet",
            "toe",
            "ankle",
            "knee",
            "leg",
            "femur",
            "tibia",
            "fibula",
            "gait",
            "lower limb",
            "plantar",
        )
    ):
        add("Lower Limb")
    if any(
        w in low
        for w in (
            "headache",
            "migraine",
            "seizure",
            "ataxia",
            "crani",
            "microcephaly",
            "macrocephaly",
            "facial",
            "brain",
            "encephal",
            "vertigo",
            "dizz",
        )
    ):
        add("Head")
    if any(
        w in low
        for w in (
            "fever",
            "fatigue",
            "rash",
            "pruritus",
            "skin",
            "anemia",
            "weight",
            "sweat",
            "chills",
            "edema",
            "hyperpigmentation",
            "alopecia",
        )
    ):
        add("General & Systemic")

    return found or ["General & Systemic"]


def _infer_sex_scope(text: str) -> SexScope:
    low = text.casefold()
    if any(w in low for w in _FEMALE_KEYWORDS) and not any(w in low for w in _MALE_KEYWORDS):
        return SexScope.FEMALE
    if any(w in low for w in _MALE_KEYWORDS) and not any(w in low for w in _FEMALE_KEYWORDS):
        return SexScope.MALE
    return SexScope.ANY


def _infer_urgency(text: str, tier: int) -> UrgencyLevel:
    low = text.casefold()
    if any(
        w in low
        for w in (
            "myocardial infarction",
            "cardiac arrest",
            "respiratory failure",
            "anaphylaxis",
            "sepsis",
            "meningitis",
            "hemorrhage",
            "stroke",
        )
    ):
        return UrgencyLevel.URGENT
    if tier in {1, 2} and any(
        w in low for w in ("acute", "failure", "aneurysm", "embolism", "pneumonia")
    ):
        return UrgencyLevel.PROMPT
    return UrgencyLevel.ROUTINE


def _departments_for_parts(parts: Iterable[str]) -> tuple[str, ...]:
    depts: list[str] = []
    for p in parts:
        dept = _PART_TO_DEPT.get(p, "General Medicine")
        if dept not in depts:
            depts.append(dept)
    return tuple(depts[:3] or ("General Medicine",))


def _resolve_hpo_ancestors(terms: dict[str, _OboTerm]) -> dict[str, set[str]]:
    memo: dict[str, set[str]] = {}

    def walk(tid: str, visiting: set[str]) -> set[str]:
        if tid in memo:
            return memo[tid]
        term = terms.get(tid)
        if term is None:
            return set()
        ancestors: set[str] = {tid}
        for parent in term.parents:
            if parent not in visiting:
                visiting.add(parent)
                ancestors.update(walk(parent, visiting))
                visiting.remove(parent)
        memo[tid] = ancestors
        return ancestors

    for hid in terms:
        walk(hid, {hid})
    return memo


def build_open_knowledge_graph(
    kg_dir: Path,
    *,
    min_hpo_symptom_diseases: int = 2,
    min_hpo_disease_symptoms: int = 2,
) -> tuple[list[DiseaseSpec], list[SymptomSpec]]:
    """Build combined Tier 1 (curated) + Tier 2 (HSDN/DOID) + Tier 3 (HPO) specs."""
    symptoms_by_lower: dict[str, _MutableSymptom] = {}
    next_sym_id = 1

    # 1. Seed Tier 1 curated primary-care symptoms (preserving IDs and Hinglish aliases)
    for sym in SYMPTOMS_CATALOG:
        next_sym_id = max(next_sym_id, sym.symptom_id + 1)
        symptoms_by_lower[sym.name.casefold()] = _MutableSymptom(
            symptom_id=sym.symptom_id,
            name=sym.name,
            initial=_initial_char(sym.name),
            parts=list(sym.parts),
            departments=list(sym.departments),
            aliases=list(sym.aliases),
            intro=sym.intro,
            cause=sym.cause,
            examine=sym.examine,
            source_tag="swasthyasetu_curated",
        )

    def ensure_symptom(
        *,
        name: str,
        parts: list[str],
        aliases: list[str],
        intro: str,
        cause: str,
        examine: str,
        source_tag: str,
    ) -> str:
        nonlocal next_sym_id
        clean_name = name.strip()[:480]
        key = clean_name.casefold()
        existing = symptoms_by_lower.get(key)
        if existing is not None:
            for p in parts:
                if p not in existing.parts:
                    existing.parts.append(p)
            seen_a = {a.casefold() for a in existing.aliases}
            for al in aliases[:8]:
                if al and al.casefold() != key and al.casefold() not in seen_a:
                    existing.aliases.append(al[:160])
                    seen_a.add(al.casefold())
            existing.aliases = existing.aliases[:16]
            return existing.name

        sym_id = next_sym_id
        next_sym_id += 1
        dedup_parts = list(dict.fromkeys(parts)) or ["General & Systemic"]
        depts = list(_departments_for_parts(dedup_parts))
        clean_aliases = [al[:160] for al in dict.fromkeys(aliases) if al and al.casefold() != key][
            :12
        ]
        symptoms_by_lower[key] = _MutableSymptom(
            symptom_id=sym_id,
            name=clean_name,
            initial=_initial_char(clean_name),
            parts=dedup_parts,
            departments=depts,
            aliases=clean_aliases,
            intro=intro or f"Clinical manifestation or patient-reported symptom: {clean_name}.",
            cause=cause
            or (
                "Multiple infectious, inflammatory, metabolic, or genetic etiologies "
                "may contribute."
            ),
            examine=examine
            or (
                "Clinician evaluation considers timeline, associated complaints, "
                "and targeted examination."
            ),
            source_tag=source_tag,
        )
        return clean_name

    diseases_by_lower: dict[str, DiseaseSpec] = {}
    next_dis_id = 1
    for dis in DISEASES_CATALOG:
        next_dis_id = max(next_dis_id, dis.disease_id + 1)
        diseases_by_lower[dis.name.casefold()] = dis

    # 2. Load DOID ontology metadata (if present) for Tier 2 disease descriptions
    doid_by_id: dict[str, _OboTerm] = {}
    doid_path = kg_dir / "doid.obo"
    if doid_path.exists():
        doid_by_id = _parse_obo(doid_path)

    # 3. Load Tier 2 HSDN (`symptoms-DO.tsv`) common PubMed diseases & symptoms
    hsdn_path = kg_dir / "symptoms-DO.tsv"
    if hsdn_path.exists():
        hsdn_dis_syms: dict[str, list[tuple[float, str]]] = defaultdict(list)
        hsdn_dis_meta: dict[str, tuple[str, str]] = {}
        with hsdn_path.open(encoding="utf-8", errors="replace") as handle:
            reader = csv.DictReader(handle, delimiter="\t")
            for row in reader:
                raw_sym = (row.get("symptom_name") or "").strip()
                if not raw_sym or raw_sym.casefold() in {"aging, premature"}:
                    continue
                canonical_sym = _normalize_mesh_symptom(raw_sym)
                parts = _infer_parts_from_text(canonical_sym)
                resolved_sym = ensure_symptom(
                    name=canonical_sym,
                    parts=parts,
                    aliases=[raw_sym] if raw_sym.casefold() != canonical_sym.casefold() else [],
                    intro=(
                        f"Clinically documented symptom ({canonical_sym}) tracked in "
                        "PubMed symptom-disease literature."
                    ),
                    cause=(
                        "Can arise across common infections, cardiopulmonary, neurological, "
                        "or chronic inflammatory conditions."
                    ),
                    examine=(
                        "Clinician review of onset, triggers, severity, and accompanying "
                        "systemic features."
                    ),
                    source_tag="hsdn_doid",
                )
                doid_name = (row.get("doid_name") or row.get("disease_name") or "").strip()
                if not doid_name:
                    continue
                pretty_dis = doid_name[0].upper() + doid_name[1:]
                doid_code = (row.get("doid_code") or "").strip()
                try:
                    tfidf = float(row.get("tfidf_score") or 0.0)
                except ValueError:
                    tfidf = 0.0
                hsdn_dis_syms[pretty_dis].append((tfidf, resolved_sym))
                if pretty_dis not in hsdn_dis_meta:
                    hsdn_dis_meta[pretty_dis] = (doid_code, (row.get("disease_name") or "").strip())

        for dis_name, weighted_syms in hsdn_dis_syms.items():
            key = dis_name.casefold()
            if key in diseases_by_lower:
                continue
            weighted_syms.sort(key=lambda pair: -pair[0])
            top_syms = tuple(dict.fromkeys(sym for _, sym in weighted_syms[:35]))
            if len(top_syms) < 2:
                continue
            doid_code, mesh_name = hsdn_dis_meta[dis_name]
            doid_term = doid_by_id.get(doid_code)
            intro = (
                doid_term.definition
                if doid_term and doid_term.definition
                else (
                    f"{dis_name} (PubMed / Disease Ontology clinical entity, formerly {mesh_name})."
                )
            )
            inferred_parts: list[str] = []
            for s in top_syms[:8]:
                s_rec = symptoms_by_lower.get(s.casefold())
                if s_rec:
                    for p in s_rec.parts:
                        if p not in inferred_parts:
                            inferred_parts.append(p)
            parts_tuple = tuple(inferred_parts[:5] or ("General & Systemic",))
            diseases_by_lower[key] = DiseaseSpec(
                disease_id=next_dis_id,
                name=dis_name[:480],
                initial=_initial_char(dis_name),
                parts=parts_tuple,
                departments=_departments_for_parts(parts_tuple),
                sex_scope=_infer_sex_scope(f"{dis_name} {intro}"),
                age_scope=AgeScope.ANY,
                symptom_names=top_syms,
                urgency=_infer_urgency(f"{dis_name} {intro}", tier=2),
                intro=intro,
                cause="Documented in biomedical literature and the Human Disease Ontology.",
                symptom_summary=", ".join(top_syms[:8]),
                diagnose=(
                    "Confirmed by history, physical exam, and disease-specific diagnostic "
                    "tests ordered by a physician."
                ),
                cure=(
                    "Managed via evidence-based medical care tailored to severity "
                    "and patient comorbidities."
                ),
                prevent=(
                    "Maintain regular follow-ups, healthy nutrition, vaccination, "
                    "and risk-factor management."
                ),
                complication=(
                    "Seek prompt care if symptoms intensify, persist unusually, "
                    "or red-flag features develop."
                ),
                ayurvedic_note=(
                    "Supportive Dinacharya & balanced digestion may complement "
                    "standard physician-guided care."
                ),
                tier=2,
                source_tag="hsdn_doid",
            )
            next_dis_id += 1

    # 4. Load Tier 3 HPO (`hp.obo` + `phenotype.hpoa`)
    hp_path = kg_dir / "hp.obo"
    hpoa_path = kg_dir / "phenotype.hpoa"
    if hp_path.exists() and hpoa_path.exists():
        hp_terms = _parse_obo(hp_path)
        ancestors = _resolve_hpo_ancestors(hp_terms)

        # Build disease -> hpo_id and hpo_id -> diseases maps
        raw_dis_to_hids: dict[str, list[str]] = defaultdict(list)
        raw_dis_seen_pair: set[tuple[str, str]] = set()
        hid_to_dis_count: dict[str, int] = defaultdict(int)

        with hpoa_path.open(encoding="utf-8", errors="replace") as handle:
            reader = csv.DictReader(
                (raw_ln for raw_ln in handle if not raw_ln.startswith("#")),
                delimiter="\t",
            )
            for row in reader:
                if row.get("aspect") != "P" or row.get("qualifier") == "NOT":
                    continue
                hid = (row.get("hpo_id") or "").strip()
                dname = (row.get("disease_name") or "").strip()
                if not hid or not dname or hid not in hp_terms:
                    continue
                if ancestors.get(hid, set()) & _CELLULAR_OR_PRENATAL_ROOTS:
                    continue
                dkey = dname.casefold()
                pair = (dkey, hid)
                if pair in raw_dis_seen_pair:
                    continue
                raw_dis_seen_pair.add(pair)
                raw_dis_to_hids[dname].append(hid)
                hid_to_dis_count[hid] += 1

        # Keep HPO phenotypes meeting density threshold & build canonical symptoms
        hid_to_sym_name: dict[str, str] = {}
        for hid, term in hp_terms.items():
            if hid_to_dis_count.get(hid, 0) < min_hpo_symptom_diseases:
                continue
            anc = ancestors.get(hid, set())
            hpo_parts: list[str] = _infer_parts_from_text(term.name)
            for root_id, root_parts in _HPO_ORGAN_TO_PARTS.items():
                if root_id in anc:
                    for rp in root_parts:
                        if rp not in hpo_parts:
                            hpo_parts.append(rp)
            # Keep parts focused (up to 4) if a specific organ matched.
            specific_parts = [p for p in hpo_parts if p != "General & Systemic"]
            final_parts = specific_parts[:4] if specific_parts else ["General & Systemic"]

            hid_to_sym_name[hid] = ensure_symptom(
                name=term.name,
                parts=final_parts,
                aliases=list(term.synonyms),
                intro=term.definition or f"Clinical phenotypic feature documented in HPO ({hid}).",
                cause=(
                    "Observed across genetic, metabolic, congenital, and multisystem "
                    "clinical conditions."
                ),
                examine=(
                    f"Clinical assessment referencing Human Phenotype Ontology concept {hid}."
                ),
                source_tag="hpo",
            )

        for dname, hids in raw_dis_to_hids.items():
            key = dname.casefold()
            if key in diseases_by_lower:
                continue
            resolved_syms = tuple(
                dict.fromkeys(hid_to_sym_name[hid] for hid in hids if hid in hid_to_sym_name)
            )
            if len(resolved_syms) < min_hpo_disease_symptoms:
                continue

            parts_accum: list[str] = []
            for sym_name in resolved_syms[:12]:
                s_rec = symptoms_by_lower.get(sym_name.casefold())
                if s_rec:
                    for p in s_rec.parts:
                        if p not in parts_accum and len(parts_accum) < 5:
                            parts_accum.append(p)
            parts_tuple = tuple(parts_accum or ("General & Systemic",))

            diseases_by_lower[key] = DiseaseSpec(
                disease_id=next_dis_id,
                name=dname[:480],
                initial=_initial_char(dname),
                parts=parts_tuple,
                departments=_departments_for_parts(parts_tuple),
                sex_scope=_infer_sex_scope(dname),
                age_scope=AgeScope.ANY,
                symptom_names=resolved_syms,
                urgency=_infer_urgency(dname, tier=3),
                intro=(
                    f"{dname} — clinical condition curated in the Human Phenotype Ontology (HPO)."
                ),
                cause=(
                    "Documented in OMIM / Orphanet / DECIPHER phenotypic annotations; "
                    "specialist workup evaluates clinical and molecular contributors."
                ),
                symptom_summary=", ".join(resolved_syms[:10]),
                diagnose=(
                    "Specialist clinical evaluation integrating history, targeted "
                    "phenotyping, imaging, or molecular testing."
                ),
                cure=(
                    "Condition-specific multidisciplinary medical, rehabilitative, "
                    "and supportive management."
                ),
                prevent=(
                    "Early specialist counseling and routine preventive monitoring "
                    "where clinically indicated."
                ),
                complication=(
                    "Organ-system involvement varies across individuals; follow "
                    "physician monitoring guidance closely."
                ),
                ayurvedic_note=(
                    "Supportive restorative nutrition and lifestyle habits only under "
                    "specialist awareness alongside primary care."
                ),
                tier=3,
                source_tag="hpo",
            )
            next_dis_id += 1

    # Retain only curated symptoms or those linked to at least one condition.
    used_symptom_keys: set[str] = {s.name.casefold() for s in SYMPTOMS_CATALOG}
    for dis in diseases_by_lower.values():
        for s_name in dis.symptom_names:
            used_symptom_keys.add(s_name.casefold())

    symptoms_out: list[SymptomSpec] = [
        SymptomSpec(
            symptom_id=rec.symptom_id,
            name=rec.name,
            initial=rec.initial,
            parts=tuple(rec.parts),
            departments=tuple(rec.departments),
            aliases=tuple(rec.aliases),
            intro=rec.intro,
            cause=rec.cause,
            examine=rec.examine,
            source_tag=rec.source_tag,
        )
        for key, rec in symptoms_by_lower.items()
        if key in used_symptom_keys
    ]
    symptoms_out.sort(key=lambda s: s.symptom_id)

    diseases_out = sorted(diseases_by_lower.values(), key=lambda d: d.disease_id)
    return diseases_out, symptoms_out


async def _run_import(kg_dir: Path, dry_run: bool) -> None:
    diseases, symptoms = build_open_knowledge_graph(kg_dir)
    total_edges = sum(len(d.symptom_names) for d in diseases)
    print(
        f"Built open knowledge graph: {len(diseases)} diseases, "
        f"{len(symptoms)} symptoms, {total_edges} raw edges"
    )
    if dry_run:
        return

    settings = Settings()
    db = create_database_runtime(settings.database)
    if db is None:
        raise RuntimeError(
            "SWASTHYASETU_DATABASE__ENABLED=true and SWASTHYASETU_DATABASE__URL must be set."
        )
    try:
        repo = PostgresSymptomCatalogRepository(db.session_factory)
        d_count, s_count, e_count = await repo.replace_full_graph(diseases, symptoms)
        print(
            f"Loaded into PostgreSQL: {d_count} diseases, "
            f"{s_count} symptoms, {e_count} deduplicated edges"
        )
    finally:
        await db.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build and load the full open biomedical Symptom Checker KG into PostgreSQL."
    )
    parser.add_argument(
        "--kg-dir",
        type=Path,
        default=Path(__file__).resolve().parents[4] / "data" / "local" / "doctor_kg",
        help="Directory holding symptoms-DO.tsv, doid.obo, hp.obo, phenotype.hpoa",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Parse and print counts without modifying PostgreSQL.",
    )
    args = parser.parse_args()

    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(_run_import(args.kg_dir, args.dry_run))


if __name__ == "__main__":
    main()
