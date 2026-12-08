"""Curated symptom-disease clinical graph (EN + Hindi/Hinglish) and Ayurvedic Upchar library."""

from __future__ import annotations

from app.modules.symptom_checker.domain import (
    AgeScope,
    AyurvedicUpcharGuide,
    BodyPartCount,
    DiseaseSpec,
    SexScope,
    SymptomSpec,
    UrgencyLevel,
)


def _sym(
    sid: int,
    name: str,
    parts: tuple[str, ...],
    departments: tuple[str, ...],
    aliases: tuple[str, ...],
    intro: str,
    cause: str,
    examine: str,
) -> SymptomSpec:
    return SymptomSpec(
        symptom_id=sid,
        name=name,
        initial=name[0].upper(),
        parts=parts,
        departments=departments,
        aliases=aliases,
        intro=intro,
        cause=cause,
        examine=examine,
    )


def _dis(
    did: int,
    name: str,
    parts: tuple[str, ...],
    departments: tuple[str, ...],
    symptoms: tuple[str, ...],
    *,
    sex_scope: SexScope = SexScope.ANY,
    age_scope: AgeScope = AgeScope.ANY,
    urgency: UrgencyLevel = UrgencyLevel.ROUTINE,
    intro: str,
    cause: str,
    symptom_summary: str,
    diagnose: str,
    cure: str,
    prevent: str,
    complication: str,
    ayurvedic_note: str,
) -> DiseaseSpec:
    return DiseaseSpec(
        disease_id=did,
        name=name,
        initial=name[0].upper(),
        parts=parts,
        departments=departments,
        sex_scope=sex_scope,
        age_scope=age_scope,
        symptom_names=symptoms,
        urgency=urgency,
        intro=intro,
        cause=cause,
        symptom_summary=symptom_summary,
        diagnose=diagnose,
        cure=cure,
        prevent=prevent,
        complication=complication,
        ayurvedic_note=ayurvedic_note,
    )


SYMPTOMS_CATALOG: tuple[SymptomSpec, ...] = (
    # Head & Cranial Zones
    _sym(
        1,
        "Headache",
        ("Head", "Brow & Sinus"),
        ("Neurology", "General Medicine"),
        ("sar dard", "sir dard", "head pain", "सर दर्द"),
        "Pain or pressure localized in any region of the head or scalp.",
        (
            "Vascular spasm, muscle tension, sinus congestion, dehydration, or blood "
            "pressure shifts."
        ),
        "Blood pressure check, neurological exam, CT/MRI if severe or sudden.",
    ),
    _sym(
        2,
        "Throbbing unilateral headache",
        ("Head", "Brow & Sinus"),
        ("Neurology",),
        ("one sided headache", "aadhe sar me dard", "migraine pain"),
        "Pulsating pain predominantly affecting one side of the forehead or temple.",
        "Trigeminal-vascular activation, hormonal triggers, stress, or skipped meals.",
        "Clinical history and neurological screen.",
    ),
    _sym(
        3,
        "Photophobia",
        ("Eyes", "Head"),
        ("Neurology", "Ophthalmology"),
        ("light sensitivity", "roshni se chubhan"),
        "Heightened discomfort or pain in bright light.",
        "Migraine aura, ocular surface irritation, or meningeal inflammation.",
        "Ophthalmic slit-lamp and neurological assessment.",
    ),
    _sym(
        4,
        "Phonophobia",
        ("Ears", "Head"),
        ("Neurology",),
        ("sound sensitivity", "shor se pareshani"),
        "Unusual sensitivity or discomfort toward ordinary sounds.",
        "Sensory cortex hypersensitivity common in migraine.",
        "Migraine symptom review.",
    ),
    _sym(
        5,
        "Dizziness",
        ("Head", "General & Systemic"),
        ("Neurology", "General Medicine"),
        ("chakkar", "lightheaded", "vertigo", "चक्कर"),
        "Sensation of unsteadiness, faintness, or room spinning.",
        "Inner ear imbalance, dehydration, anemia, blood pressure changes, or low glucose.",
        "Orthostatic vitals, CBC, blood glucose, vestibular exam.",
    ),
    _sym(
        6,
        "Spinning vertigo",
        ("Head", "Ears"),
        ("ENT", "Neurology"),
        ("ghoomna", "room spinning", "bppv"),
        "Illusion of self or surroundings spinning rapidly on head movement.",
        "Benign paroxysmal positional crystal shift or vestibular inflammation.",
        "Dix-Hallpike maneuver and ear examination.",
    ),
    _sym(
        7,
        "Sinus facial pressure",
        ("Brow & Sinus", "Nose", "Head"),
        ("ENT",),
        ("forehead heaviness", "matha bhari", "sinus pain"),
        "Tight aching fullness behind the cheekbones, bridge of nose, or forehead.",
        "Mucosal swelling and blocked sinus drainage following viral rhinitis or allergy.",
        "Nasal endoscopy or sinus palpation.",
    ),
    _sym(
        8,
        "Blurred vision",
        ("Eyes", "Head"),
        ("Ophthalmology", "General Medicine"),
        ("dhundhla dikhna", "blurry eyes"),
        "Loss of visual sharpness or difficulty focusing near or far objects.",
        (
            "Refractive strain, blood sugar fluctuations, migraine aura, or "
            "hypertensive retinopathy."
        ),
        "Visual acuity check, fundoscopy, random glucose.",
    ),
    _sym(
        9,
        "Eye redness",
        ("Eyes",),
        ("Ophthalmology",),
        ("laal aankh", "red eyes", "pink eye"),
        "Visible dilation of conjunctival blood vessels giving a red appearance.",
        "Allergic conjunctivitis, viral infection, dryness, or screen strain.",
        "Slit-lamp and fluorescein eye examination.",
    ),
    _sym(
        10,
        "Itchy watery eyes",
        ("Eyes",),
        ("Ophthalmology", "ENT"),
        ("aankh me khujli", "pani aana", "watery eyes"),
        "Pruritus and reflex tearing in one or both eyes.",
        "Airborne allergens (pollen/dust), conjunctivitis, or blocked tear duct.",
        "Conjunctival inspection and allergy review.",
    ),
    _sym(
        11,
        "Runny nose",
        ("Nose",),
        ("ENT", "General Medicine"),
        ("naak bahna", "cold nose", "rhinorrhea", "जुकाम"),
        "Clear or mucoid nasal discharge.",
        "Viral rhinitis, allergic histamine response, or cold air irritation.",
        "Nasal mucosa check.",
    ),
    _sym(
        12,
        "Nasal congestion",
        ("Nose", "Brow & Sinus"),
        ("ENT", "General Medicine"),
        ("naak band", "blocked nose", "stuffy nose"),
        "Nasal airway blockage causing mouth breathing or reduced smell.",
        "Inflamed nasal turbinates due to viral cold, sinusitis, or dust allergy.",
        "Anterior rhinoscopy.",
    ),
    _sym(
        13,
        "Frequent sneezing",
        ("Nose",),
        ("ENT",),
        ("chheenk", "sneezing"),
        "Repeated involuntary nasal expulsion reflexes.",
        "Histamine-mediated mucosal irritation from pollen, dust mites, or viral entry.",
        "Clinical airway exam.",
    ),
    _sym(
        14,
        "Loss of smell",
        ("Nose",),
        ("ENT", "Neurology"),
        ("khushboo na aana", "anosmia"),
        "Reduced or absent sense of smell.",
        "Viral olfactory inflammation or severe mucosal obstruction.",
        "Nasal patency and cranial nerve I check.",
    ),
    _sym(
        15,
        "Sore throat",
        ("Mouth", "Neck"),
        ("ENT", "General Medicine"),
        ("gala kharab", "gale me dard", "throat pain", "गले में दर्द"),
        "Scratchiness, dryness, or pain while swallowing.",
        "Viral pharyngitis, bacterial tonsillitis, acid reflux, or dry air irritation.",
        "Oropharyngeal inspection and rapid strep/throat swab if indicated.",
    ),
    _sym(
        16,
        "Mouth ulcers",
        ("Mouth",),
        ("Dentistry", "General Medicine"),
        ("chhale", "canker sore", "muh ke chhale"),
        "Small shallow painful sores inside cheeks, gums, or tongue.",
        "Aphthous trauma, B12/iron/folate deficiency, stress, or spicy irritation.",
        "Oral mucosa inspection and B12/CBC panel.",
    ),
    _sym(
        17,
        "Toothache",
        ("Teeth", "Mouth"),
        ("Dentistry",),
        ("daant dard", "tooth pain", "दांत दर्द"),
        "Sharp or throbbing pain in or around a tooth or jaw.",
        "Dental caries reaching pulp, gum abscess, or sensitivity to hot/cold.",
        "Dental exam and periapical X-ray.",
    ),
    _sym(
        18,
        "Gum swelling",
        ("Teeth", "Mouth"),
        ("Dentistry",),
        ("masude sujna", "swollen gums"),
        "Tender, puffy, or easily bleeding gingival tissue.",
        "Plaque gingivitis, periodontal infection, or vitamin C deficiency.",
        "Periodontal probing and oral hygiene review.",
    ),
    _sym(
        19,
        "Ear pain",
        ("Ears", "Head"),
        ("ENT",),
        ("kaan dard", "earache", "कान दर्द"),
        "Dull ache or sharp stabbing pain inside the ear canal.",
        "Middle ear effusion, otitis externa, wax impaction, or referred dental pain.",
        "Otoscopy of ear canal and tympanic membrane.",
    ),
    _sym(
        20,
        "Hearing muffling",
        ("Ears",),
        ("ENT",),
        ("kam sunai dena", "blocked ear"),
        "Feeling of fullness or muffled sound perception in one or both ears.",
        "Eustachian tube blockage, earwax buildup, or middle ear fluid.",
        "Otoscopy and tuning fork / audiometry test.",
    ),
    _sym(
        21,
        "Tinnitus ringing",
        ("Ears",),
        ("ENT", "Neurology"),
        ("kaan bajna", "ringing in ears"),
        "Ringing, buzzing, or hissing sound without an external source.",
        "Noise exposure, wax occlusion, elevated blood pressure, or inner-ear stress.",
        "Audiometry and blood pressure evaluation.",
    ),
    _sym(
        22,
        "Eyebrow pain",
        ("Brow & Sinus", "Eyes"),
        ("Ophthalmology", "ENT"),
        ("bhaun me dard", "supraorbital ache"),
        "Tender ache along the brow ridge.",
        "Frontal sinus pressure, uncorrected visual strain, or tension headache.",
        "Sinus transillumination and vision check.",
    ),
    _sym(
        23,
        "Neck pain",
        ("Neck", "Back"),
        ("Orthopedics", "Neurology"),
        ("gardan dard", "stiff neck", "गर्दन दर्द"),
        "Aching tightness along the cervical spine or trapezius muscles.",
        (
            "Poor posture, cervical spondylosis, muscle strain, or meningeal "
            "irritation (if with high fever)."
        ),
        "Cervical range of motion and cervical spine X-ray if persistent.",
    ),
    _sym(
        24,
        "Neck stiffness",
        ("Neck",),
        ("Neurology", "General Medicine"),
        ("gardan akadna", "rigid neck"),
        "Inability to comfortably flex chin toward chest.",
        "Cervical muscle spasm or serious meningeal inflammation if paired with fever.",
        "Urgent neurological and Kernig/Brudzinski clinical assessment.",
    ),
    _sym(
        25,
        "Swollen neck glands",
        ("Neck",),
        ("General Medicine", "ENT"),
        ("gale me gaanth", "lymph nodes"),
        "Palpable tender lumps under the jaw or sides of the neck.",
        "Immune lymph node activation during throat, ear, dental, or viral infections.",
        "Lymph node palpation and CBC.",
    ),
    # Chest, Respiratory & Cardiovascular
    _sym(
        26,
        "Cough",
        ("Chest", "Neck"),
        ("Respiratory", "General Medicine"),
        ("khansi", "dry cough", "खांसी"),
        "Forceful expulsion of air to clear respiratory airways.",
        (
            "Viral bronchitis, post-nasal drip, asthma hyperreactivity, pneumonia, or "
            "ACE inhibitor reaction."
        ),
        "Chest auscultation and pulse oximetry.",
    ),
    _sym(
        27,
        "Productive phlegm cough",
        ("Chest",),
        ("Respiratory",),
        ("balgam wali khansi", "sputum cough", "sputum"),
        "Cough bringing up clear, yellow, or green mucus from lungs.",
        "Acute bronchitis, bacterial pneumonia, or post-infectious clearance.",
        "Chest X-ray, sputum culture, and SpO2 check.",
    ),
    _sym(
        28,
        "Wheezing",
        ("Chest",),
        ("Respiratory",),
        ("seeti bajna", "chest whistling"),
        "High-pitched whistling sound mainly when exhaling.",
        "Bronchospasm narrowing lower airways in asthma, allergies, or bronchitis.",
        "Spirometry / peak flow and chest auscultation.",
    ),
    _sym(
        29,
        "Shortness of breath",
        ("Chest", "General & Systemic"),
        ("Respiratory", "Cardiology"),
        ("saans fulna", "breathless", "difficulty breathing", "सांस फूलना"),
        "Labored breathing, air hunger, or inability to speak full sentences.",
        "Asthma flare, pneumonia, fluid overload, anemia, or cardiac ischemia.",
        "Pulse oximetry, ECG, chest X-ray, arterial blood gas.",
    ),
    _sym(
        30,
        "Chest pain",
        ("Chest",),
        ("Cardiology", "Respiratory"),
        ("seene me dard", "chest tightness", "chhati dard", "सीने में दर्द"),
        "Squeezing pressure, sharp pain, or burning across the chest wall or sternum.",
        (
            "Myocardial ischemia (emergency), pleuritic pneumonia, muscular strain, "
            "or severe acid reflux."
        ),
        "Immediate ECG, troponin I/T, chest X-ray.",
    ),
    _sym(
        31,
        "Palpitations",
        ("Chest",),
        ("Cardiology", "General Medicine"),
        ("dhadkan tej", "heart racing", "fluttering heart"),
        "Awareness of rapid, pounding, or irregular heartbeats.",
        "Anxiety, excess caffeine, anemia, thyroid overactivity, or arrhythmia.",
        "12-lead ECG, TSH, serum electrolytes.",
    ),
    _sym(
        32,
        "Heartburn",
        ("Chest", "Abdomen"),
        ("Gastroenterology",),
        ("seene me jalan", "acid reflux", "acidity", "एसिडिटी"),
        "Burning sensation rising behind the breastbone after eating or lying down.",
        "Lower esophageal sphincter relaxation allowing stomach acid reflux (GERD).",
        "Clinical diet/reflux assessment and endoscopy if refractory.",
    ),
    # Abdomen & Digestive
    _sym(
        33,
        "Abdominal pain",
        ("Abdomen",),
        ("Gastroenterology", "General Medicine"),
        ("pet dard", "stomach pain", "belly ache", "पेट दर्द"),
        "Cramping, dull, or sharp pain between lower ribs and pelvis.",
        (
            "Gastritis, gastroenteritis, constipation, gallstones, appendicitis, or "
            "menstrual cramps."
        ),
        "Abdominal palpation, ultrasound abdomen, CBC.",
    ),
    _sym(
        34,
        "Upper stomach burning",
        ("Abdomen",),
        ("Gastroenterology",),
        ("pet me jalan", "epigastric pain", "gas pain"),
        "Gnawing or burning ache in the upper central abdomen.",
        "Gastritis, H. pylori peptic irritation, NSAID use, or hyperacidity.",
        "H. pylori stool/breath test and GI review.",
    ),
    _sym(
        35,
        "Right lower abdomen pain",
        ("Abdomen", "Pelvis"),
        ("General Surgery", "Gastroenterology"),
        ("right side pet dard", "appendix pain"),
        "Focused tenderness worsening in the right lower quadrant with movement or coughing.",
        "Appendiceal inflammation, ovarian cyst/torsion, or mesenteric adenitis.",
        "Urgent surgical abdominal exam and ultrasound / CT abdomen.",
    ),
    _sym(
        36,
        "Bloating",
        ("Abdomen",),
        ("Gastroenterology",),
        ("pet fulna", "gas", "aphara"),
        "Sensation of abdominal fullness, distension, or trapped gas.",
        "Slow gut motility, lactose/FODMAP fermentation, IBS, or gastritis.",
        "Dietary trigger review and abdominal exam.",
    ),
    _sym(
        37,
        "Nausea",
        ("Abdomen", "Head"),
        ("Gastroenterology", "General Medicine"),
        ("ji machlana", "matli", "queasy", "जी मिचलाना"),
        "Uncomfortable upper-stomach urge to vomit.",
        "Gastroenteritis, migraine, vertigo, acid reflux, early pregnancy, or medication effect.",
        "Hydration check, pregnancy test when relevant, LFTs.",
    ),
    _sym(
        38,
        "Vomiting",
        ("Abdomen", "Mouth"),
        ("Gastroenterology", "General Medicine"),
        ("ulti", "emesis", "उल्टी"),
        "Forceful oral expulsion of stomach contents.",
        "Viral or bacterial gastroenteritis, food poisoning, migraine, or gallbladder colic.",
        "Serum electrolytes and hydration assessment.",
    ),
    _sym(
        39,
        "Persistent vomiting",
        ("Abdomen",),
        ("Gastroenterology", "Emergency"),
        ("lagatar ulti", "cannot keep fluids down"),
        "Repeated vomiting preventing oral fluids over 12+ hours.",
        "Severe gastroenteritis, bowel obstruction, hyperemesis, or metabolic acidosis.",
        "Electrolytes, renal panel, IV rehydration evaluation.",
    ),
    _sym(
        40,
        "Diarrhea",
        ("Abdomen",),
        ("Gastroenterology", "General Medicine"),
        ("dast", "loose motion", "दस्त"),
        "Three or more loose watery stools in 24 hours.",
        "Viral rotavirus/norovirus, bacterial contaminated water/food, or IBS flare.",
        "Stool routine microscopy, hydration assessment.",
    ),
    _sym(
        41,
        "Constipation",
        ("Abdomen",),
        ("Gastroenterology",),
        ("kabz", "hard stool", "कब्ज़"),
        "Infrequent, hard, or strained bowel movements (<3 per week).",
        "Low dietary fiber/water, hypothyroidism, sedentary routine, or iron supplements.",
        "Diet review, thyroid TSH if chronic.",
    ),
    _sym(
        42,
        "Loss of appetite",
        ("Abdomen", "General & Systemic"),
        ("General Medicine", "Gastroenterology"),
        ("bhookh na lagna", "anorexia"),
        "Marked decrease in desire to eat.",
        "Acute infection (typhoid/hepatitis/viral), stress, gastritis, or anemia.",
        "Liver function panel and CBC.",
    ),
    # Urinary & Pelvis / Sex-Specific Zones
    _sym(
        43,
        "Painful urination",
        ("Pelvis", "Male Pelvis", "Female Pelvis"),
        ("Urology", "General Medicine"),
        ("peshab me jalan", "burning urine", "dysuria"),
        "Stinging or burning sensation during urination.",
        "Bacterial urinary tract infection (UTI), urethritis, or prostatitis irritation.",
        "Urine routine & microscopy + urine culture.",
    ),
    _sym(
        44,
        "Frequent urination",
        ("Pelvis", "Abdomen"),
        ("Urology", "Endocrinology"),
        ("baar baar peshab", "polyuria"),
        "Needing to urinate far more often than usual, day or night.",
        (
            "UTI, uncontrolled blood glucose (diabetes), benign prostate enlargement, "
            "or caffeine excess."
        ),
        "Urinalysis and fasting blood glucose / HbA1c.",
    ),
    _sym(
        45,
        "Cloudy or blood-tinged urine",
        ("Pelvis",),
        ("Urology",),
        ("peshab me khoon", "hematuria", "dark urine"),
        "Turbid, pinkish, red, or foul-smelling urine.",
        "UTI, passing kidney stone micro-trauma, or concentrated dehydration.",
        "Urine microscopy and renal ultrasound.",
    ),
    _sym(
        46,
        "Flank cramping pain",
        ("Lower Back", "Abdomen"),
        ("Urology",),
        ("kamar side dard", "kidney stone pain", "renal colic"),
        "Severe waves of sharp pain from side back radiating toward groin.",
        "Kidney stone obstructing ureter or acute pyelonephritis.",
        "Non-contrast CT KUB / ultrasound KUB and urinalysis.",
    ),
    _sym(
        47,
        "Lower abdominal menstrual cramps",
        ("Female Pelvis", "Abdomen"),
        ("Gynecology",),
        ("periods dard", "mahavari dard", "period cramps"),
        "Throbbing cramps in lower belly just before or during menses.",
        "Primary dysmenorrhea from uterine prostaglandins, endometriosis, or fibroids.",
        "Pelvic exam and pelvic ultrasound.",
    ),
    _sym(
        48,
        "Irregular menstrual periods",
        ("Female Pelvis",),
        ("Gynecology", "Endocrinology"),
        ("irregular periods", "missed period", "pcos"),
        "Cycles consistently shorter than 21 days, longer than 35 days, or skipped.",
        "Polycystic ovary syndrome (PCOS), thyroid disorder, stress, or perimenopause.",
        "Serum TSH, prolactin, FSH/LH, and pelvic ultrasound.",
    ),
    _sym(
        49,
        "Weak urine stream",
        ("Male Pelvis", "Pelvis"),
        ("Urology",),
        ("slow urine flow", "prostate hesitation"),
        "Difficulty starting urination, weak stream, or incomplete bladder emptying.",
        "Prostatic inflammation (prostatitis) or benign prostatic hyperplasia.",
        "PSA check, post-void residual ultrasound.",
    ),
    _sym(
        50,
        "Pelvic heaviness",
        ("Pelvis", "Female Pelvis", "Male Pelvis"),
        ("Urology", "Gynecology"),
        ("neeche bharipan", "perineal ache"),
        "Dull pressure or aching discomfort deep in the lower pelvis or perineum.",
        "Chronic prostatitis, pelvic inflammatory irritation, or bladder spasm.",
        "Urine culture and pelvic ultrasound.",
    ),
    # Musculoskeletal, Upper Limb, Lower Limb, Back & Hip
    _sym(
        51,
        "Back pain",
        ("Back", "Lower Back"),
        ("Orthopedics",),
        ("peeth dard", "upper back pain", "पीठ दर्द"),
        "Muscle soreness or stiffness along the thoracic or upper lumbar back.",
        "Postural strain, muscle fatigue, vertebral disc wear, or gallbladder referral.",
        "Spinal alignment exam.",
    ),
    _sym(
        52,
        "Lower back pain",
        ("Lower Back", "Hip"),
        ("Orthopedics", "Neurology"),
        ("kamar dard", "lumbago", "कमर दर्द"),
        "Aching tightness or sharp catch across the lumbar region.",
        "Lumbar muscle spasm, disc bulge, sciatica compression, or kidney/pelvic referral.",
        "Straight-leg raise test and lumbar MRI if radiating numbness.",
    ),
    _sym(
        53,
        "Pain radiating down leg",
        ("Hip", "Lower Limb", "Lower Back"),
        ("Neurology", "Orthopedics"),
        ("sciatica", "pair me jhunjhuni", "leg nerve pain"),
        "Electric, shooting pain or tingling traveling from buttock down behind the knee.",
        "Lumbar nerve root irritation (sciatica) from herniated disc.",
        "Neurological reflex test and lumbar MRI.",
    ),
    _sym(
        54,
        "Hip pain",
        ("Hip", "Pelvis"),
        ("Orthopedics",),
        ("kulhe me dard", "buttock ache"),
        "Discomfort in the outer hip joint, groin crease, or deep gluteal muscle.",
        "Hip bursitis, osteoarthritis, gluteal strain, or referred lumbar pain.",
        "Hip range of motion and hip X-ray.",
    ),
    _sym(
        55,
        "Joint pain",
        ("Upper Limb", "Lower Limb"),
        ("Orthopedics", "Rheumatology"),
        ("jodon me dard", "knee pain", "arthritis", "जोड़ों का दर्द"),
        "Aching, stiffness, or tenderness in knees, wrists, fingers, or shoulders.",
        (
            "Osteoarthritis, post-viral arthralgia (dengue/chikungunya pattern), "
            "gout, or rheumatoid inflammation."
        ),
        "Joint X-ray, uric acid, ESR/CRP.",
    ),
    _sym(
        56,
        "Morning joint stiffness",
        ("Upper Limb", "Lower Limb"),
        ("Rheumatology", "Orthopedics"),
        ("subah jodon me akdan", "stiff hands"),
        "Stiffness lasting 30+ minutes upon waking before joints loosen.",
        "Inflammatory arthritis or degenerative osteoarthritis.",
        "Rheumatoid factor, anti-CCP, inflammatory markers.",
    ),
    _sym(
        57,
        "Muscle & body aches",
        ("Upper Limb", "Lower Limb", "Back", "General & Systemic"),
        ("General Medicine", "Orthopedics"),
        ("badan dard", "body pain", "myalgia", "बदन दर्द"),
        "Diffuse soreness and tenderness across large muscle groups.",
        "Viral fever (flu/dengue), vitamin D deficiency, overexertion, or hypothyroidism.",
        "CBC, platelet count, vitamin D, TSH.",
    ),
    _sym(
        58,
        "Leg swelling",
        ("Lower Limb",),
        ("Cardiology", "General Medicine"),
        ("pair sujna", "ankle edema"),
        "Puffiness or pitting indentation in ankles, feet, or shins.",
        (
            "Prolonged standing, venous insufficiency, kidney/heart/liver fluid "
            "retention, or DVT if one-sided."
        ),
        "Renal/liver panel, ECG, Doppler ultrasound if unilateral.",
    ),
    _sym(
        59,
        "Tingling or numbness in hands/feet",
        ("Upper Limb", "Lower Limb"),
        ("Neurology",),
        ("haath pair sunn", "jhunjhuni", "neuropathy"),
        "Pins-and-needles or dulled sensation in fingers or toes.",
        "Vitamin B12 deficiency, diabetic peripheral neuropathy, or cervical nerve compression.",
        "Serum vitamin B12, HbA1c, nerve conduction check.",
    ),
    # Systemic, Fever, Metabolic, Skin & Neurocognitive
    _sym(
        60,
        "Fever",
        ("General & Systemic",),
        ("General Medicine",),
        ("bukhar", "high temperature", "pyrexia", "बुखार"),
        "Body temperature elevated above 37.8°C (100°F).",
        "Viral URI, influenza, dengue, typhoid, malaria, bacterial pneumonia, or UTI.",
        "Digital thermometer log, CBC, malaria/dengue/typhoid screens as indicated.",
    ),
    _sym(
        61,
        "High fever",
        ("General & Systemic",),
        ("General Medicine", "Emergency"),
        ("tej bukhar", "103 fever", "hyperpyrexia"),
        "Temperature above 39.2°C (102.5°F), often with chills or severe malaise.",
        "Acute bacterial infection, dengue/malaria, influenza, or infant roseola.",
        "Urgent CBC, blood culture, hydration monitoring.",
    ),
    _sym(
        62,
        "Chills and rigors",
        ("General & Systemic",),
        ("General Medicine",),
        ("thand lagna", "kapkapi", "shivering"),
        "Sudden episodes of feeling freezing cold with visible shaking.",
        "Rapid core temperature spikes in malaria, pneumonia, or sepsis.",
        "Malaria smear/antigen test, CBC, blood cultures.",
    ),
    _sym(
        63,
        "Fatigue and weakness",
        ("General & Systemic",),
        ("General Medicine", "Endocrinology"),
        ("kamzori", "thakan", "tiredness", "कमजोरी"),
        "Persistent low energy not fully relieved by a single night of sleep.",
        "Anemia, post-viral recovery, hypothyroidism, diabetes, poor sleep, or chronic stress.",
        "CBC, ferritin, TSH, fasting glucose, vitamin B12/D.",
    ),
    _sym(
        64,
        "Excessive thirst",
        ("General & Systemic", "Mouth"),
        ("Endocrinology", "General Medicine"),
        ("bahut pyas lagna", "polydipsia"),
        "Unquenchable thirst paired with frequent urination.",
        "Hyperglycemia / untreated diabetes mellitus or dehydration.",
        "Fasting glucose and HbA1c.",
    ),
    _sym(
        65,
        "Unexplained weight change",
        ("General & Systemic",),
        ("Endocrinology",),
        ("vajan kam hona", "weight gain"),
        "Noticeable involuntary loss or gain of >5% body weight over months.",
        "Hyper/hypothyroidism, diabetes mellitus, malabsorption, or endocrine imbalance.",
        "TSH, HbA1c, metabolic workup.",
    ),
    _sym(
        66,
        "Cold intolerance",
        ("General & Systemic",),
        ("Endocrinology",),
        ("zyada thand lagna", "always cold"),
        "Feeling cold even in warm ambient rooms.",
        "Hypothyroidism or low iron/hemoglobin anemia.",
        "Thyroid profile (TSH, free T4) and CBC.",
    ),
    _sym(
        67,
        "Pale skin & pale eyelids",
        ("General & Systemic", "Eyes"),
        ("General Medicine",),
        ("khoon ki kami", "pallor", "anemia look"),
        "Noticeable paleness inside lower eyelids, nail beds, or palms.",
        "Iron-deficiency, B12, or folate anemia.",
        "CBC with reticulocyte count and serum ferritin.",
    ),
    _sym(
        68,
        "Skin rash",
        ("Upper Limb", "Lower Limb", "Chest", "Abdomen"),
        ("Dermatology", "General Medicine"),
        ("daane", "khujli wale daane", "rash", "दाने"),
        "Redness, bumps, spots, or hives across skin surfaces.",
        "Allergic urticaria, viral exanthem (dengue/roseola), eczema, or contact dermatitis.",
        "Dermatological inspection and allergy trigger history.",
    ),
    _sym(
        69,
        "Itchy skin hives",
        ("Upper Limb", "Lower Limb", "Back", "Chest"),
        ("Dermatology",),
        ("pitti uchhalna", "khujli", "hives", "urticaria"),
        "Raised, intensely itchy pale-to-red welts migrating on the skin.",
        "Histamine allergy to food, medication, heat/sweat, or viral trigger.",
        "Trigger history and allergy evaluation.",
    ),
    _sym(
        70,
        "Rash appearing after fever breaks",
        ("Chest", "Abdomen", "Back"),
        ("Pediatrics",),
        ("bukhar ke baad daane", "post fever rash"),
        "Rose-pink blanching rash on trunk appearing as high fever suddenly drops.",
        "Classic recovery phase of Roseola Infantum (HHV-6).",
        "Pediatric clinical evaluation.",
    ),
    _sym(
        71,
        "Short-term memory lapses",
        ("Head",),
        ("Neurology", "Geriatrics"),
        ("bhulne ki bimari", "memory loss"),
        "Frequently forgetting recent conversations, dates, or misplacing items.",
        (
            "Neurocognitive decline (Alzheimer's), B12 deficiency, severe sleep "
            "deficit, or thyroid disorder."
        ),
        "Cognitive MoCA/MMSE screening, B12, TSH, brain MRI.",
    ),
    _sym(
        72,
        "Disorientation to time or place",
        ("Head",),
        ("Neurology", "Geriatrics"),
        ("rasta bhulna", "confusion"),
        "Becoming confused in familiar neighborhoods or losing track of day/season.",
        "Progressive cognitive disorder, acute delirium from infection, or electrolyte drop.",
        "Immediate delirium exclusion (electrolytes/UTI) and neurological workup.",
    ),
    _sym(
        73,
        "Insomnia & poor sleep",
        ("Head", "General & Systemic"),
        ("General Medicine", "Mental Wellness"),
        ("neend na aana", "sleeplessness", "नींद न आना"),
        "Difficulty falling asleep, frequent night awakenings, or unrefreshing rest.",
        "Stress, late evening caffeine, screen light, anxiety, sleep apnea, or pain.",
        "Sleep hygiene diary and caffeine timing review.",
    ),
    _sym(
        74,
        "Cold sweats",
        ("Chest", "General & Systemic"),
        ("Cardiology", "General Medicine"),
        ("thanda pasina", "diaphoresis"),
        "Sudden clammy sweating unrelated to ambient temperature or exercise.",
        "Hypoglycemia, severe pain, vasovagal episode, or acute cardiac distress.",
        "Immediate fingerstick glucose and ECG if chest symptoms present.",
    ),
    _sym(
        75,
        "Confusion",
        ("Head",),
        ("Neurology", "Emergency"),
        ("behoshi jaisa", "confused speech"),
        "Sudden difficulty thinking clearly, focusing, or speaking coherently.",
        "Hypoglycemia, stroke, severe infection/sepsis, or electrolyte disturbance.",
        "Urgent emergency assessment.",
    ),
    _sym(
        76,
        "One-sided weakness",
        ("Upper Limb", "Lower Limb", "Head"),
        ("Neurology", "Emergency"),
        ("ek taraf kamzori", "paralysis", "facial droop"),
        "Sudden weakness or drooping on one side of the face, arm, or leg.",
        "Acute ischemic or hemorrhagic stroke.",
        "Immediate emergency CT brain and stroke protocol.",
    ),
    _sym(
        77,
        "Slurred speech",
        ("Mouth", "Head"),
        ("Neurology", "Emergency"),
        ("ladkhadati aawaz", "speech trouble"),
        "Sudden difficulty forming words or understanding speech.",
        "Acute stroke or transient ischemic attack (TIA).",
        "Immediate emergency stroke pathway.",
    ),
    _sym(
        78,
        "Swollen throat or lips",
        ("Mouth", "Neck"),
        ("Emergency", "ENT"),
        ("honth sujna", "gala sujna", "lip swelling"),
        "Rapid puffiness of lips, tongue, or throat tightness.",
        "Acute anaphylaxis allergic emergency.",
        "Immediate emergency medical care.",
    ),
    _sym(
        79,
        "Pain behind eyes",
        ("Eyes", "Brow & Sinus"),
        ("General Medicine", "Ophthalmology"),
        ("aankh ke piche dard", "retro-orbital pain"),
        "Deep aching pain behind the eyeballs worsened by eye movement.",
        "Dengue viral fever, acute sinusitis, or severe migraine.",
        "CBC with platelet count, dengue NS1 antigen, eye exam.",
    ),
    _sym(
        80,
        "Dry skin & hair fall",
        ("Head", "Upper Limb", "General & Systemic"),
        ("Endocrinology", "Dermatology"),
        ("baal jhadna", "sukhi twacha"),
        "Coarse dry skin alongside increased hair shedding.",
        "Hypothyroidism, iron/protein deficiency, or nutritional stress.",
        "TSH, ferritin, protein/vitamin panel.",
    ),
)


DISEASES_CATALOG: tuple[DiseaseSpec, ...] = (
    # Core 10 Doctor Sample Conditions + Enhanced Indian/Global Primary Care Graph
    _dis(
        1,
        "Migraine",
        ("Head", "Brow & Sinus", "Eyes"),
        ("Neurology",),
        (
            "Throbbing unilateral headache",
            "Headache",
            "Nausea",
            "Photophobia",
            "Phonophobia",
            "Blurred vision",
        ),
        intro=(
            "Recurring neurovascular headache typically causing moderate-to-severe "
            "pulsing pain on one side of the head."
        ),
        cause=(
            "Genetic sensitivity of trigeminal-vascular pathways triggered by skipped "
            "meals, dehydration, hormonal swings, sleep changes, or bright glare."
        ),
        symptom_summary=(
            "Throbbing one-sided headache accompanied by nausea, light/sound "
            "sensitivity, or visual aura lasting 4–72 hours."
        ),
        diagnose=(
            "Clinical criteria after excluding secondary vascular or sinus causes via "
            "neurological exam."
        ),
        cure=(
            "Early rest in a dark quiet room, physician-prescribed acute migraine "
            "therapy, hydration, and preventive trigger tracking."
        ),
        prevent=(
            "Regular meal & sleep schedule, consistent hydration, and moderating excess caffeine."
        ),
        complication=(
            "Chronic daily headaches or sleep disruption if overusing acute pain relievers."
        ),
        ayurvedic_note=(
            "Cooling Pitta-pacifying rest in a quiet darkened room, sipping "
            "coriander-fennel water, and avoiding fermented/spicy triggers during "
            "non-acute intervals (not a substitute for migraine care)."
        ),
    ),
    _dis(
        2,
        "Tension Headache",
        ("Head", "Neck", "Brow & Sinus"),
        ("Neurology", "General Medicine"),
        ("Headache", "Neck pain", "Eyebrow pain", "Fatigue and weakness", "Insomnia & poor sleep"),
        intro=(
            "The most common primary headache feeling like a tight band gripping both "
            "sides of the forehead, temples, or back of the neck."
        ),
        cause=(
            "Pericranial muscle contraction from prolonged screen posture, "
            "psychological stress, eye strain, or jaw clenching."
        ),
        symptom_summary=(
            "Mild-to-moderate dull steady bilateral head ache without nausea or vomiting."
        ),
        diagnose="Clinical pattern review and cervical muscle palpation.",
        cure=(
            "Ergonomic breaks, warm neck compress, stress relaxation, and simple "
            "analgesics if advised by a clinician."
        ),
        prevent=(
            "Hourly screen posture resets, neck stretches, adequate hydration, and 7–8 hours sleep."
        ),
        complication="Frequent episodic headaches impairing daily focus.",
        ayurvedic_note=(
            "Gentle Shiroabhyanga / warm sesame oil temple-neck relaxation and Nadi "
            "Shodhana pranayama to ease Vata-tension."
        ),
    ),
    _dis(
        3,
        "Acute Gastroenteritis",
        ("Abdomen",),
        ("Gastroenterology", "General Medicine"),
        ("Abdominal pain", "Nausea", "Vomiting", "Diarrhea", "Fever", "Loss of appetite"),
        intro=(
            "Short-lived inflammation of the stomach and intestines caused by viral "
            "or bacterial food/water contamination."
        ),
        cause="Norovirus, rotavirus, E. coli, or unsafe food handling.",
        symptom_summary=(
            "Sudden cramping abdominal pain with watery loose stools, nausea, "
            "vomiting, and low-grade fever."
        ),
        diagnose=(
            "Clinical hydration evaluation; stool tests only if bloody, prolonged, or severe fever."
        ),
        cure=(
            "Immediate oral rehydration solution (ORS) sips, zinc/probiotics as "
            "advised, bland easily digested foods; seek IV care if unable to keep "
            "fluids down."
        ),
        prevent=(
            "Safe boiled/filtered drinking water, thorough handwashing, and freshly "
            "cooked food hygiene."
        ),
        complication=(
            "Dehydration and electrolyte imbalance, especially in young children and older adults."
        ),
        ayurvedic_note=(
            "Focus strictly on WHO ORS hydration first; gentle spiced buttermilk "
            "(Takra) or boiled rice water (Manda) only once vomiting settles and "
            "tolerated."
        ),
    ),
    _dis(
        4,
        "Common Cold (Viral Rhinitis)",
        ("Nose", "Mouth", "Neck"),
        ("General Medicine", "ENT"),
        ("Runny nose", "Nasal congestion", "Frequent sneezing", "Sore throat", "Cough", "Fever"),
        intro=(
            "Self-limiting upper respiratory viral infection affecting the nasal "
            "passages and throat."
        ),
        cause=(
            "Rhinoviruses, seasonal coronaviruses, or parainfluenza spreading via "
            "respiratory droplets."
        ),
        symptom_summary=(
            "Scratchy throat, watery nasal discharge transitioning to mild "
            "congestion, sneezing, cough, and mild malaise."
        ),
        diagnose="Symptom history and throat/nasal inspection.",
        cure=(
            "Rest, warm fluids, saline nasal sprays/steam inhalation, and avoiding "
            "unnecessary antibiotics (ineffective against viruses)."
        ),
        prevent="Hand hygiene, avoiding touching eyes/nose, and ventilation in crowded spaces.",
        complication=(
            "Secondary bacterial sinusitis or ear infection if symptoms worsen after day 7–10."
        ),
        ayurvedic_note=(
            "Warm Tulsi-Ginger-Black Pepper decoction, steam inhalation with ajwain, "
            "and warm salt-water gargles soothe Kapha nasal congestion."
        ),
    ),
    _dis(
        5,
        "Bacterial Pneumonia",
        ("Chest", "General & Systemic"),
        ("Respiratory", "General Medicine"),
        (
            "Fever",
            "High fever",
            "Cough",
            "Productive phlegm cough",
            "Chest pain",
            "Shortness of breath",
            "Chills and rigors",
        ),
        urgency=UrgencyLevel.URGENT,
        intro=(
            "Infection causing inflammation and fluid/pus accumulation inside one or "
            "both lung air sacs."
        ),
        cause=(
            "Streptococcus pneumoniae or atypical respiratory bacteria following "
            "reduced immunity or viral URI."
        ),
        symptom_summary=(
            "High fever with shaking chills, productive cough, pleuritic chest pain "
            "on breathing, and breathlessness."
        ),
        diagnose="Chest X-ray, pulse oximetry, CBC, and clinical lung auscultation.",
        cure=(
            "Requires prompt physician evaluation and targeted prescription "
            "antibiotics; urgent hospital assessment if oxygen saturation drops."
        ),
        prevent=(
            "Pneumococcal and annual flu vaccinations, smoking cessation, and prompt "
            "treatment of lingering chest symptoms."
        ),
        complication="Hypoxemia, pleural effusion, or sepsis if antibiotic care is delayed.",
        ayurvedic_note=(
            "Requires prompt modern medical antibiotic evaluation — do not delay care "
            "with home remedies alone."
        ),
    ),
    _dis(
        6,
        "Primary Dysmenorrhea",
        ("Female Pelvis", "Abdomen", "Lower Back"),
        ("Gynecology",),
        (
            "Lower abdominal menstrual cramps",
            "Abdominal pain",
            "Lower back pain",
            "Nausea",
            "Fatigue and weakness",
        ),
        sex_scope=SexScope.FEMALE,
        age_scope=AgeScope.ADULT,
        intro=(
            "Cramping lower abdominal pain occurring right before or during "
            "menstruation without underlying pelvic pathology."
        ),
        cause=(
            "Uterine smooth-muscle contractions stimulated by elevated endometrial prostaglandins."
        ),
        symptom_summary=(
            "Rhythmic lower belly cramps radiating to lower back or thighs, "
            "occasionally accompanied by nausea."
        ),
        diagnose=(
            "History excluding endometriosis, fibroids, or pelvic infection via "
            "ultrasound when severe."
        ),
        cure=(
            "Warm heating pad over lower abdomen, gentle movement, hydration, and "
            "clinician-guided anti-prostaglandin medication."
        ),
        prevent="Regular aerobic movement, stress management, and adequate magnesium/hydration.",
        complication=(
            "Severe sleep loss or anemia if associated with heavy menstrual flow "
            "(evaluate menorrhagia)."
        ),
        ayurvedic_note=(
            "Warm water bottle warmth, gentle Apana Vata-soothing fennel/ginger tea, "
            "and avoiding cold/raw foods during menstruation."
        ),
    ),
    _dis(
        7,
        "Chronic Prostatitis",
        ("Male Pelvis", "Pelvis", "Lower Back"),
        ("Urology",),
        (
            "Pelvic heaviness",
            "Frequent urination",
            "Painful urination",
            "Weak urine stream",
            "Lower back pain",
        ),
        sex_scope=SexScope.MALE,
        age_scope=AgeScope.ADULT,
        intro=(
            "Persistent inflammation or pelvic floor tension around the prostate "
            "gland causing urinary and perineal discomfort."
        ),
        cause=(
            "Prior bacterial urinary spread, prolonged sitting/cycling pressure, or "
            "pelvic floor spasm."
        ),
        symptom_summary=(
            "Dull perineal/pelvic ache, frequent urging or burning urination, and "
            "hesitant urinary stream."
        ),
        diagnose="Urine culture, post-void residual ultrasound, and urology assessment.",
        cure=(
            "Targeted antibiotics if bacterial, warm sitz baths, hydration, limiting "
            "alcohol/spicy irritants, and urologist follow-up."
        ),
        prevent=(
            "Avoid prolonged sitting without breaks, maintain regular hydration, and "
            "avoid holding urine."
        ),
        complication="Recurrent UTIs or persistent sleep-disrupting nocturia.",
        ayurvedic_note=(
            "Warm sitz bath comfort, adequate hydration, and avoiding excess "
            "caffeine/chili irritants alongside urology evaluation."
        ),
    ),
    _dis(
        8,
        "Roseola Infantum (Post-Fever Rash)",
        ("General & Systemic", "Chest", "Abdomen"),
        ("Pediatrics",),
        ("High fever", "Fever", "Rash appearing after fever breaks", "Swollen neck glands"),
        age_scope=AgeScope.CHILD,
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Common early-childhood viral illness marked by 3–5 days of high fever "
            "followed by a sudden pink trunk rash once fever resolves."
        ),
        cause="Human herpesvirus 6 (HHV-6) droplet transmission.",
        symptom_summary=(
            "High fever in an otherwise alert child resolving abruptly as rose-pink "
            "spots appear on the trunk."
        ),
        diagnose=(
            "Pediatric physical exam excluding bacterial sepsis, ear infection, or dengue/measles."
        ),
        cure=(
            "Fever comfort, cool hydration/breastfeeding support, and pediatric check "
            "to confirm recovery or evaluate febrile seizures."
        ),
        prevent="Handwashing around young children.",
        complication=(
            "Occasional febrile seizure during rapid fever rise — seek urgent review "
            "if any seizure or lethargy occurs."
        ),
        ayurvedic_note=(
            "Pediatric evaluation is essential for young children with high fever; "
            "keep fluids steady under pediatric guidance."
        ),
    ),
    _dis(
        9,
        "Alzheimer's / Progressive Cognitive Decline",
        ("Head",),
        ("Neurology", "Geriatrics"),
        ("Short-term memory lapses", "Disorientation to time or place", "Insomnia & poor sleep"),
        age_scope=AgeScope.ELDER,
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Gradual decline in recent memory, planning, and spatial orientation "
            "affecting daily independence."
        ),
        cause=(
            "Age-related neurodegenerative amyloid/tau pathology; reversible mimics "
            "(B12, TSH, depression) must always be tested."
        ),
        symptom_summary=(
            "Repeating questions, misplacing essentials, trouble tracking dates, and "
            "nighttime restlessness."
        ),
        diagnose="Neurologist cognitive testing plus CBC, B12, TSH, electrolytes, and brain MRI.",
        cure=(
            "Correct reversible contributors, structured daily routine cues, "
            "caregiver support, and neurologist-prescribed cognitive medicines."
        ),
        prevent=(
            "Blood pressure control, social engagement, walking exercise, and "
            "cognitive stimulation."
        ),
        complication=(
            "Safety hazards, wandering, or caregiver burnout without structured support."
        ),
        ayurvedic_note=(
            "Reversible vitamin/thyroid causes must be ruled out clinically; calm "
            "daily Dinacharya structure and gentle sleep routines aid comfort."
        ),
    ),
    _dis(
        10,
        "Primary Hypertension",
        ("Head", "General & Systemic", "Chest"),
        ("Cardiology", "General Medicine"),
        ("Headache", "Dizziness", "Palpitations", "Blurred vision", "Tinnitus ringing"),
        age_scope=AgeScope.ADULT,
        intro=(
            "Persistently elevated arterial blood pressure (≥140/90 mmHg across "
            "repeated relaxed readings), often silent until elevated."
        ),
        cause=(
            "Genetic susceptibility combined with high sodium intake, stress, excess "
            "weight, sleep apnea, and sedentary habits."
        ),
        symptom_summary=(
            "Often asymptomatic; severe rises may present with morning occipital "
            "headache, dizziness, palpitations, or blurred vision."
        ),
        diagnose=(
            "Repeated calibrated cuff BP checks across multiple days, ECG, renal "
            "function, lipid panel."
        ),
        cure=(
            "Reduce dietary salt (<5 g/day), daily brisk walking, DASH eating "
            "pattern, weight management, and prescribed antihypertensives."
        ),
        prevent=(
            "Regular BP screening after age 25, home-cooked low-salt meals, and managing stress."
        ),
        complication=(
            "Stroke, coronary heart disease, heart failure, or chronic kidney damage "
            "if left untreated."
        ),
        ayurvedic_note=(
            "Limit salt and salty pickles/papad, practice calm Pranayama breathing, "
            "and do NOT stop prescribed BP medicine."
        ),
    ),
    _dis(
        11,
        "Acute Sinusitis",
        ("Brow & Sinus", "Nose", "Head"),
        ("ENT", "General Medicine"),
        (
            "Sinus facial pressure",
            "Nasal congestion",
            "Headache",
            "Eyebrow pain",
            "Loss of smell",
            "Fever",
        ),
        intro=(
            "Inflammation of the paranasal sinus cavities causing facial pressure and "
            "thick nasal congestion."
        ),
        cause="Post-viral blockage of sinus drainage openings or environmental allergens.",
        symptom_summary=(
            "Heavy forehead/cheek pain worsening when bending forward, blocked nose, "
            "and reduced sense of smell."
        ),
        diagnose=(
            "ENT exam; sinus CT reserved for refractory (>10 days) or severe facial swelling cases."
        ),
        cure=(
            "Isotonic saline nasal irrigation, warm steam inhalation, hydration, and "
            "clinician review if high fever persists >10 days."
        ),
        prevent="Treat allergic rhinitis early and use humidified air in dry seasons.",
        complication="Rare orbital or chronic sinus inflammation.",
        ayurvedic_note=(
            "Warm saline nasal rinse (Jal Neti with sterile/boiled water only), "
            "ginger-tulsi steam, and warm light soups."
        ),
    ),
    _dis(
        12,
        "Allergic Rhinitis",
        ("Nose", "Eyes"),
        ("ENT", "General Medicine"),
        ("Frequent sneezing", "Runny nose", "Itchy watery eyes", "Nasal congestion"),
        intro=(
            "IgE-mediated allergic sensitivity of the nasal lining and conjunctiva to "
            "dust, pollen, or animal dander."
        ),
        cause="Dust mites, seasonal pollen, pollution particulates, or mold spores.",
        symptom_summary=(
            "Paroxysmal sneezing especially mornings, clear watery nose, and itchy "
            "red watery eyes without fever."
        ),
        diagnose="Classic trigger history, nasal examination, optional allergy testing.",
        cure=(
            "Allergen-proof pillow covers, saline washes, clinician-advised "
            "non-sedating antihistamines or intranasal sprays."
        ),
        prevent=(
            "HEPA dust control, wearing mask during dusty commutes, showering after "
            "outdoor pollen exposure."
        ),
        complication="Triggers asthma flares or recurrent sinus blockage.",
        ayurvedic_note=(
            "Turmeric-black pepper warm milk or tulsi-ginger infusion for Kapha "
            "respiratory balance; avoid dust triggers."
        ),
    ),
    _dis(
        13,
        "Influenza (Seasonal Flu)",
        ("General & Systemic", "Head", "Chest"),
        ("General Medicine", "Respiratory"),
        (
            "High fever",
            "Fever",
            "Muscle & body aches",
            "Cough",
            "Headache",
            "Sore throat",
            "Fatigue and weakness",
        ),
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Acute contagious viral illness with abrupt onset of high fever, profound "
            "body aches, and respiratory cough."
        ),
        cause="Influenza A or B viruses.",
        symptom_summary=(
            "Sudden fever, severe muscle/joint aching, dry cough, headache, sore "
            "throat, and exhaustion."
        ),
        diagnose="Clinical seasonal presentation; rapid nasal swab in high-risk patients.",
        cure=(
            "Rest, aggressive oral fluids, doctor-guided fever management, and prompt "
            "antiviral treatment within 48 hours for high-risk individuals."
        ),
        prevent="Annual influenza vaccination and respiratory hygiene.",
        complication=(
            "Secondary bacterial pneumonia in older adults, pregnant patients, or "
            "chronic lung/heart patients."
        ),
        ayurvedic_note=(
            "Warm hydration, light moong khichdi, and Tulsi-ginger-mulethi tea while "
            "monitoring closely for breathing difficulty."
        ),
    ),
    _dis(
        14,
        "Dengue-Pattern Viral Febrile Illness",
        ("General & Systemic", "Eyes", "Upper Limb", "Lower Limb"),
        ("General Medicine",),
        (
            "High fever",
            "Fever",
            "Pain behind eyes",
            "Muscle & body aches",
            "Joint pain",
            "Headache",
            "Skin rash",
            "Nausea",
        ),
        urgency=UrgencyLevel.URGENT,
        intro=(
            "Mosquito-borne febrile illness classic in monsoon/post-monsoon regions "
            "causing high fever, severe retro-orbital pain, and myalgia."
        ),
        cause="Aedes aegypti mosquito bite transmitting Dengue virus serotypes 1–4.",
        symptom_summary=(
            "Abrupt high fever, deep pain behind eyes ('breakbone' muscle/joint "
            "aches), flushed rash, nausea."
        ),
        diagnose=(
            "Requires prompt blood test: Dengue NS1 antigen (days 1–5), IgM, and "
            "serial CBC platelet & hematocrit monitoring."
        ),
        cure=(
            "Strict medical monitoring of platelets/hematocrit, ample ORS/coconut "
            "water/fluids, and ONLY clinician-approved acetaminophen (AVOID "
            "aspirin/ibuprofen/NSAIDs due to bleeding risk)."
        ),
        prevent=(
            "Eliminate standing water containers, use mosquito nets/repellents, wear full sleeves."
        ),
        complication=(
            "Plasma leakage or thrombocytopenia warning signs (persistent vomiting, "
            "abdominal tenderness, mucosal bleeding) require immediate hospital care."
        ),
        ayurvedic_note=(
            "Seek immediate Dengue NS1 & platelet testing first. Supportive hydration "
            "with coconut water and light diet; avoid self-medicating painkillers or "
            "unverified extracts."
        ),
    ),
    _dis(
        15,
        "Malaria-Pattern Periodic Fever",
        ("General & Systemic", "Head", "Abdomen"),
        ("General Medicine",),
        (
            "High fever",
            "Chills and rigors",
            "Headache",
            "Muscle & body aches",
            "Nausea",
            "Fatigue and weakness",
        ),
        urgency=UrgencyLevel.URGENT,
        intro=(
            "Parasitic red-blood-cell infection causing cyclical fever spikes "
            "preceded by intense shaking chills."
        ),
        cause="Plasmodium falciparum or P. vivax transmitted by Anopheles mosquito bites.",
        symptom_summary=(
            "Paroxysms of intense rigors, high temperature, sweating, headache, and "
            "generalized weakness."
        ),
        diagnose="Rapid malaria antigen test (RDT) and peripheral thick/thin blood smear.",
        cure=(
            "Urgent physician-prescribed Artemisinin Combination Therapy (ACT) or "
            "species-specific antimalarial regimen."
        ),
        prevent="Bed nets, window screens, evening mosquito repellents.",
        complication=(
            "Severe anemia, cerebral malaria, or organ dysfunction if P. falciparum "
            "treatment is delayed."
        ),
        ayurvedic_note=(
            "Requires urgent blood smear testing and prescription antimalarial cure — "
            "do not substitute home care."
        ),
    ),
    _dis(
        16,
        "Typhoid-Pattern Prolonged Fever",
        ("General & Systemic", "Abdomen"),
        ("General Medicine", "Gastroenterology"),
        (
            "Fever",
            "High fever",
            "Abdominal pain",
            "Loss of appetite",
            "Headache",
            "Constipation",
            "Diarrhea",
            "Fatigue and weakness",
        ),
        urgency=UrgencyLevel.URGENT,
        intro=(
            "Systemic bacterial infection causing step-ladder rising fever "
            "accompanied by abdominal discomfort and appetite loss."
        ),
        cause="Salmonella enterica serotype Typhi ingested via contaminated food or water.",
        symptom_summary=(
            "Rising daily fever over several days, dull abdominal pain, frontal "
            "headache, coated tongue, constipation or loose stools."
        ),
        diagnose="Blood culture (first week), stool culture, and physician evaluation.",
        cure=(
            "Complete full course of culture-appropriate prescription antibiotics and "
            "maintain hydration/soft nutrition."
        ),
        prevent=(
            "Safe drinking water, street-food caution, hand hygiene, and typhoid "
            "conjugate vaccination."
        ),
        complication="Intestinal perforation or GI bleeding if untreated.",
        ayurvedic_note=(
            "Urgent medical evaluation and antibiotic completion required; soft warm "
            "moong dal soup supports gentle recovery."
        ),
    ),
    _dis(
        17,
        "GERD / Acid Reflux",
        ("Chest", "Abdomen", "Mouth"),
        ("Gastroenterology",),
        ("Heartburn", "Upper stomach burning", "Nausea", "Sore throat", "Cough"),
        intro=(
            "Chronic backward flow of stomach acid into the esophagus causing burning "
            "chest pain after meals or at night."
        ),
        cause=(
            "Weakened lower esophageal sphincter tone worsened by heavy late-night "
            "dinners, fried food, caffeine, or smoking."
        ),
        symptom_summary=(
            "Burning behind the breastbone, sour belching, mild sore throat or dry "
            "cough when lying flat."
        ),
        diagnose=(
            "Clinical response review; upper GI endoscopy if dysphagia or alarm features exist."
        ),
        cure=(
            "Small earlier dinners (3h before sleep), elevate head of bed, avoid "
            "spicy/citrus/late coffee, and clinician-advised acid suppressants."
        ),
        prevent="Weight control, upright posture after meals, and moderating tea/coffee.",
        complication="Esophagitis or esophageal stricture if chronic.",
        ayurvedic_note=(
            "Avoid sour/spicy/fried Pitta triggers, chew toasted fennel seeds (Saunf) "
            "after meals, and try lukewarm cumin-coriander water."
        ),
    ),
    _dis(
        18,
        "Gastritis & Peptic Irritation",
        ("Abdomen",),
        ("Gastroenterology", "General Medicine"),
        ("Upper stomach burning", "Nausea", "Bloating", "Loss of appetite", "Vomiting"),
        intro=(
            "Irritation or erosion of the protective stomach lining causing gnawing "
            "upper abdominal pain."
        ),
        cause=(
            "Helicobacter pylori infection, frequent painkiller (NSAID) intake, "
            "irregular fasting, alcohol, or stress."
        ),
        symptom_summary=(
            "Burning epigastric discomfort improved or worsened by food, early "
            "fullness, bloating, and nausea."
        ),
        diagnose="H. pylori stool antigen / breath test or endoscopy.",
        cure=(
            "Avoid unnecessary NSAID painkillers, eat small regular meals, and take "
            "doctor-prescribed acid-reducing/H. pylori eradication therapy."
        ),
        prevent="Never take painkillers on an empty stomach; eat timely balanced meals.",
        complication="Bleeding ulcer (black stools or vomiting blood warrants emergency care).",
        ayurvedic_note=(
            "Cooling Pitta-pacifying licorice (Mulethi) infusion (skip if "
            "hypertension), soaked raisins, and regular meal timing."
        ),
    ),
    _dis(
        19,
        "Irritable Bowel Syndrome (IBS)",
        ("Abdomen",),
        ("Gastroenterology",),
        ("Abdominal pain", "Bloating", "Diarrhea", "Constipation"),
        intro=(
            "Functional gut-brain interaction disorder causing recurrent cramping, "
            "bloating, and altered bowel habits."
        ),
        cause=(
            "Altered intestinal motility, visceral hypersensitivity, post-infectious "
            "changes, and stress."
        ),
        symptom_summary=(
            "Cramping belly pain relieved after bowel movement, gas/bloating, "
            "alternating constipation or loose stools."
        ),
        diagnose=(
            "Rome criteria excluding celiac disease, thyroid disorder, or "
            "inflammatory bowel disease."
        ),
        cure=(
            "Low-FODMAP food diary, soluble fiber (psyllium/isabgol), probiotics, "
            "regular exercise, and stress breathing techniques."
        ),
        prevent=(
            "Slow mindful eating, stress regulation, and limiting greasy or "
            "artificially sweetened triggers."
        ),
        complication="No structural organ damage, though disrupts daily comfort.",
        ayurvedic_note=(
            "Warm jeera-ajwain water, roasted fennel after meals, and avoiding iced "
            "drinks support sluggish Agni."
        ),
    ),
    _dis(
        20,
        "Acute Appendicitis Warning",
        ("Abdomen", "Pelvis"),
        ("General Surgery", "Emergency"),
        (
            "Right lower abdomen pain",
            "Abdominal pain",
            "Nausea",
            "Vomiting",
            "Fever",
            "Loss of appetite",
        ),
        urgency=UrgencyLevel.CRITICAL,
        intro=(
            "Urgent inflammation of the vermiform appendix presenting with "
            "progressive right lower abdominal pain."
        ),
        cause=(
            "Luminal blockage of the appendix by lymphoid swelling or fecalith "
            "leading to bacterial infection."
        ),
        symptom_summary=(
            "Pain starting near the navel and shifting sharply to the right lower "
            "abdomen, nausea, appetite loss, and low fever."
        ),
        diagnose="Urgent surgical clinical exam, WBC count, and abdominal ultrasound / CT scan.",
        cure=(
            "EMERGENCY SURGICAL ASSESSMENT IMMEDIATELY — do not take painkillers or "
            "laxatives before surgical evaluation."
        ),
        prevent="None specific; early recognition saves emergency complications.",
        complication="Appendiceal rupture and peritonitis if delayed.",
        ayurvedic_note=(
            "SURGICAL EMERGENCY RISK: Seek immediate hospital evaluation; do not use "
            "home remedies or laxatives."
        ),
    ),
    _dis(
        21,
        "Urinary Tract Infection (UTI)",
        ("Pelvis", "Female Pelvis", "Male Pelvis", "Abdomen"),
        ("Urology", "General Medicine"),
        (
            "Painful urination",
            "Frequent urination",
            "Cloudy or blood-tinged urine",
            "Pelvic heaviness",
            "Fever",
        ),
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Bacterial infection of the bladder or urethra causing burning urgency "
            "and pelvic discomfort."
        ),
        cause=(
            "E. coli bacteria entering the urinary tract, dehydration, holding urine, "
            "or anatomical predisposition."
        ),
        symptom_summary=(
            "Stinging urination, frequent urge passing small amounts, cloudy urine, "
            "lower pelvic pressure."
        ),
        diagnose=(
            "Urine routine microscopy and culture sensitivity prior to starting antibiotics."
        ),
        cure=(
            "Prescription targeted antibiotics based on culture, generous water "
            "intake, and never holding urine."
        ),
        prevent=(
            "Adequate hydration (2–2.5L/day unless restricted), front-to-back "
            "hygiene, and voiding regularly."
        ),
        complication=(
            "Spread upward to kidneys (pyelonephritis) if fever, chills, or flank pain develops."
        ),
        ayurvedic_note=(
            "Drink plenty of fluids and barley water (Yava), alongside urine culture "
            "and prescribed antibiotics when bacterial."
        ),
    ),
    _dis(
        22,
        "Kidney Stone (Renal Colic)",
        ("Lower Back", "Abdomen", "Pelvis"),
        ("Urology",),
        (
            "Flank cramping pain",
            "Painful urination",
            "Cloudy or blood-tinged urine",
            "Nausea",
            "Vomiting",
            "Lower back pain",
        ),
        urgency=UrgencyLevel.URGENT,
        intro=(
            "Mineral crystal stones forming inside the kidney and causing intense "
            "cramping pain while passing down the ureter."
        ),
        cause=(
            "Low water intake in warm climates, excess dietary oxalate/sodium, "
            "metabolic hypercalciuria, or gout."
        ),
        symptom_summary=(
            "Sudden severe waves of pain from side back radiating down to groin, "
            "pink/blood-tinged urine, and nausea."
        ),
        diagnose="Ultrasound or non-contrast CT KUB, urinalysis, serum creatinine.",
        cure=(
            "Clinician pain control, hydration, medical expulsive therapy or "
            "urological lithotripsy if >5mm or obstructing with fever."
        ),
        prevent=(
            "Maintain >2.5L daily urine output, fresh lemon citrate water, moderate "
            "sodium & animal protein."
        ),
        complication="Obstructed infected kidney (requires emergency urology drainage).",
        ayurvedic_note=(
            "Hydration and lemon-barley water help preventive urinary dilution; seek "
            "urgent medical care if fever or severe pain."
        ),
    ),
    _dis(
        23,
        "Bronchial Asthma",
        ("Chest",),
        ("Respiratory", "General Medicine"),
        ("Wheezing", "Shortness of breath", "Cough"),
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Chronic reversible airway inflammation causing bronchial narrowing, "
            "wheezing, and cough."
        ),
        cause="Allergic triggers, cold air, dust/smoke pollution, viral infections, or exercise.",
        symptom_summary=(
            "Episodic chest tightness, expiratory whistling wheeze, dry cough "
            "especially at night/early morning, and breathlessness."
        ),
        diagnose="Spirometry with bronchodilator reversibility and peak flow monitoring.",
        cure=(
            "Prescribed inhaled bronchodilators (relievers) and inhaled "
            "corticosteroid preventers; seek urgent care if reliever fails."
        ),
        prevent=(
            "Dust/smoke avoidance, air mask in high AQI, and consistent controller "
            "inhaler adherence."
        ),
        complication="Status asthmaticus (life-threatening silent chest attack).",
        ayurvedic_note=(
            "Keep prescribed emergency rescue inhaler accessible always; warm water & "
            "calm breathing exercises complement medical care."
        ),
    ),
    _dis(
        24,
        "Acute Bronchitis",
        ("Chest",),
        ("Respiratory", "General Medicine"),
        (
            "Cough",
            "Productive phlegm cough",
            "Sore throat",
            "Chest pain",
            "Fever",
            "Fatigue and weakness",
        ),
        intro=(
            "Inflammation of the large bronchial tubes causing lingering cough with "
            "clear or mucoid phlegm."
        ),
        cause=(
            "Mostly respiratory viruses following a common cold; cigarette smoke "
            "irritants prolong recovery."
        ),
        symptom_summary=(
            "Persistent chest cough for 1–3 weeks with phlegm, chest soreness from "
            "coughing, and mild fever."
        ),
        diagnose="Clinical exclusion of pneumonia via lung auscultation and pulse oximetry.",
        cure=(
            "Warm fluids, honey-ginger soothing (adults/children >1 yr), humidified "
            "air, smoke avoidance."
        ),
        prevent="Smoking cessation and masks during polluted winter air.",
        complication="Prolonged post-viral cough.",
        ayurvedic_note=(
            "Tulsi-Ginger-Black Pepper decoction with honey (adults only) and steam "
            "inhalation ease Vata-Kapha cough irritation."
        ),
    ),
    _dis(
        25,
        "Allergic & Viral Conjunctivitis",
        ("Eyes",),
        ("Ophthalmology",),
        ("Eye redness", "Itchy watery eyes", "Blurred vision", "Photophobia"),
        intro=(
            "Inflammation of the clear membrane covering the eyeball causing redness, "
            "itching, and watering."
        ),
        cause="Viral contact spread ('eye flu') or airborne allergies.",
        symptom_summary=(
            "Red irritated eyes, tearing, gritty sensation, itching, and mild crusting."
        ),
        diagnose="Ophthalmic slit-lamp check.",
        cure=(
            "Frequent lubricating artificial tears, cool compresses, strict "
            "handwashing, and avoiding rubbing eyes or sharing towels."
        ),
        prevent=(
            "Discard contaminated eye makeup, wear protective glasses outdoors, don't "
            "touch eyes with unwashed hands."
        ),
        complication=(
            "Corneal involvement if contact lenses are worn or severe blurriness develops."
        ),
        ayurvedic_note=(
            "Clean cool sterile water wash and chilled cucumber/rosewater compress "
            "over closed eyelids (never insert unverified drops inside the eye)."
        ),
    ),
    _dis(
        26,
        "Middle Ear Infection (Otitis Media)",
        ("Ears", "Head"),
        ("ENT", "Pediatrics"),
        ("Ear pain", "Hearing muffling", "Fever", "Nasal congestion"),
        intro="Fluid buildup and infection behind the eardrum frequently trailing a nasal cold.",
        cause="Swollen Eustachian tube trapping fluid where bacteria or viruses multiply.",
        symptom_summary="Throbbing earache worse lying flat, muffled hearing, and fever.",
        diagnose="Otoscopy revealing bulging red tympanic membrane.",
        cure="ENT/pediatric review for analgesia and antibiotics when bacterial.",
        prevent="Nasal saline clearing during colds and avoiding smoky environments.",
        complication="Temporary hearing loss or eardrum perforation.",
        ayurvedic_note=(
            "Never pour oils into an ear with possible perforation or discharge; "
            "treat nasal congestion with gentle warm steam."
        ),
    ),
    _dis(
        27,
        "Dental Caries & Gum Inflammation",
        ("Teeth", "Mouth", "Head"),
        ("Dentistry",),
        ("Toothache", "Gum swelling", "Ear pain", "Mouth ulcers"),
        intro="Tooth decay reaching inner sensitive dentin/pulp or localized gum infection.",
        cause="Plaque sugar fermentation by oral bacteria without flossing or cleanings.",
        symptom_summary=(
            "Sharp sensitivity to sweets/cold, throbbing jaw ache radiating to the "
            "ear, or puffy bleeding gums."
        ),
        diagnose="Dentist intraoral probing and dental X-ray.",
        cure=(
            "Prompt dentist cavity restoration, root care or scaling; warm salt water "
            "rinses temporarily calm swelling."
        ),
        prevent=(
            "Twice-daily fluoride brushing, flossing, limiting sugary snacks, "
            "6-monthly dental checkups."
        ),
        complication=(
            "Spreading jaw abscess (facial swelling + fever needs urgent dental/hospital care)."
        ),
        ayurvedic_note=(
            "Warm salt-turmeric water gargles and careful external clove oil dabbing "
            "for comfort while scheduling your dentist visit."
        ),
    ),
    _dis(
        28,
        "Acute Cardiac Warning (Angina / Ischemia Alert)",
        ("Chest", "Upper Limb", "Neck"),
        ("Cardiology", "Emergency"),
        ("Chest pain", "Shortness of breath", "Cold sweats", "Dizziness", "Palpitations", "Nausea"),
        urgency=UrgencyLevel.CRITICAL,
        intro=(
            "Reduced blood supply to heart muscle causing oppressive chest pain — "
            "requires immediate emergency rule-out of heart attack."
        ),
        cause="Coronary artery plaque narrowing or acute thrombosis.",
        symptom_summary=(
            "Crushing/tight central chest pressure radiating to left arm, jaw, or "
            "back with cold sweat, nausea, or breathlessness."
        ),
        diagnose="EMERGENCY 12-lead ECG and serial high-sensitivity cardiac troponins.",
        cure=(
            "CALL EMERGENCY SERVICES IMMEDIATELY (112) — do NOT drive yourself or "
            "wait to see if it passes."
        ),
        prevent="Control BP, cholesterol, diabetes, tobacco cessation, and active lifestyle.",
        complication="Acute myocardial infarction or cardiac arrest.",
        ayurvedic_note=(
            "EMERGENCY SYMPTOM: Do not rely on home remedies; seek emergency "
            "cardiology care immediately."
        ),
    ),
    _dis(
        29,
        "Acute Stroke Alert",
        ("Head", "Upper Limb", "Lower Limb", "Mouth"),
        ("Neurology", "Emergency"),
        (
            "One-sided weakness",
            "Slurred speech",
            "Confusion",
            "Dizziness",
            "Blurred vision",
            "Headache",
        ),
        urgency=UrgencyLevel.CRITICAL,
        intro=(
            "Acute interruption of brain blood supply causing sudden focal "
            "neurological deficits (FAST warning signs)."
        ),
        cause="Cerebral arterial clot (ischemic) or bleed (hemorrhagic).",
        symptom_summary=(
            "Sudden facial droop, one-arm/leg weakness, slurred speech, acute "
            "confusion, or sudden worst headache."
        ),
        diagnose="STAT non-contrast CT head / stroke thrombolysis triage.",
        cure=(
            "EMERGENCY HOSPITAL STROKE UNIT IMMEDIATELY ('time is brain' — note exact "
            "symptom onset time)."
        ),
        prevent="Strict blood pressure, diabetes, and lipid control.",
        complication="Permanent neurological disability if window is missed.",
        ayurvedic_note="NEUROLOGICAL EMERGENCY: Immediate hospital ambulance response is vital.",
    ),
    _dis(
        30,
        "Acute Anaphylaxis Warning",
        ("Mouth", "Neck", "Chest", "Upper Limb"),
        ("Emergency",),
        (
            "Swollen throat or lips",
            "Shortness of breath",
            "Skin rash",
            "Itchy skin hives",
            "Dizziness",
        ),
        urgency=UrgencyLevel.CRITICAL,
        intro=(
            "Rapid, life-threatening systemic allergic reaction narrowing airways and "
            "dropping blood pressure."
        ),
        cause="Peanuts, shellfish, medications (penicillin/NSAIDs), or insect stings.",
        symptom_summary=(
            "Rapidly swelling lips/tongue/throat, widespread itchy hives, wheezing "
            "breathlessness, or faintness."
        ),
        diagnose="Immediate clinical emergency recognition.",
        cure="EMERGENCY EPINEPHRINE & HOSPITAL CARE IMMEDIATELY.",
        prevent=(
            "Strict allergen avoidance (tracked in SwasthyaSetu History!) and "
            "carrying medical alert/EpiPen if prescribed."
        ),
        complication="Airway obstruction or anaphylactic shock.",
        ayurvedic_note=(
            "LIFE-THREATENING EMERGENCY: Seek emergency epinephrine/hospital "
            "resuscitation immediately."
        ),
    ),
    _dis(
        31,
        "Hypothyroidism",
        ("General & Systemic", "Neck"),
        ("Endocrinology", "General Medicine"),
        (
            "Fatigue and weakness",
            "Cold intolerance",
            "Unexplained weight change",
            "Constipation",
            "Dry skin & hair fall",
        ),
        intro=(
            "Underactive thyroid gland producing insufficient thyroid hormone, "
            "slowing whole-body metabolism."
        ),
        cause="Autoimmune Hashimoto thyroiditis or iodine imbalance.",
        symptom_summary=(
            "Sluggish tiredness, feeling chilly, mild weight gain, constipation, dry "
            "skin, hair thinning, or menstrual irregularity."
        ),
        diagnose="Morning serum TSH and Free T4 assay.",
        cure=(
            "Daily prescribed levothyroxine replacement on an empty stomach monitored "
            "periodically via TSH."
        ),
        prevent="Routine thyroid testing when fatigued or pregnant.",
        complication="Elevated cholesterol or worsening fatigue if untreated.",
        ayurvedic_note=(
            "Take prescribed thyroid medicine consistently on an empty stomach; "
            "gentle warm spiced meals and morning sun exposure support metabolism."
        ),
    ),
    _dis(
        32,
        "Iron & B12 Deficiency Anemia",
        ("General & Systemic", "Eyes", "Mouth", "Upper Limb"),
        ("General Medicine",),
        (
            "Fatigue and weakness",
            "Pale skin & pale eyelids",
            "Dizziness",
            "Palpitations",
            "Shortness of breath",
            "Mouth ulcers",
            "Tingling or numbness in hands/feet",
        ),
        intro=(
            "Reduced hemoglobin oxygen delivery in the blood causing tiredness, "
            "pallor, and exertional breathlessness."
        ),
        cause=(
            "Low dietary iron/vitamin B12, heavy menstrual losses, or chronic gut malabsorption."
        ),
        symptom_summary=(
            "Fatigue climbing stairs, pale inner eyelids, dizziness, rapid pulse, "
            "mouth sores, or hand/foot tingling (B12)."
        ),
        diagnose="CBC hemoglobin/MCV, serum ferritin, and vitamin B12.",
        cure=(
            "Balanced iron/B12-rich nutrition plus doctor-prescribed iron/B12 "
            "supplementation after identifying underlying cause."
        ),
        prevent=(
            "Vitamin C paired with iron-rich leafy greens/lentils (separate from tea/coffee!)."
        ),
        complication="Worsening cardiac strain or neuropathy if B12 deficit lingers.",
        ayurvedic_note=(
            "Soaked black raisins, dates, roasted chana, and amla/lemon with greens "
            "boost natural iron bioavailability."
        ),
    ),
    _dis(
        33,
        "Type 2 Diabetes Hyperglycemia",
        ("General & Systemic", "Pelvis", "Eyes", "Lower Limb"),
        ("Endocrinology", "General Medicine"),
        (
            "Excessive thirst",
            "Frequent urination",
            "Fatigue and weakness",
            "Blurred vision",
            "Tingling or numbness in hands/feet",
            "Unexplained weight change",
        ),
        intro=(
            "Elevated blood glucose from insulin resistance causing increased thirst, "
            "urination, and long-term vascular strain."
        ),
        cause=(
            "Genetic predisposition combined with visceral adiposity, high refined "
            "carbohydrates, and physical inactivity."
        ),
        symptom_summary=(
            "Constant thirst, frequent bathroom trips including night, blurred "
            "vision, fatigue, or foot tingling."
        ),
        diagnose="Fasting glucose, 2-hour OGTT, and HbA1c.",
        cure=(
            "Plate balanced meal planning, post-meal walking, medical nutrition + "
            "prescribed glycemic agents monitored in SwasthyaSetu Fitness Tracker."
        ),
        prevent="Whole grains, adequate protein/fiber, weight control, and regular HbA1c checks.",
        complication="Retinopathy, nephropathy, or diabetic peripheral neuropathy.",
        ayurvedic_note=(
            "Daily brisk walks after meals, bitter gourd (Karela)/fenugreek seeds "
            "(Methi water) alongside — NEVER instead of — prescribed diabetes "
            "medications."
        ),
    ),
    _dis(
        34,
        "Vitamin D / B12 Nutritional Deficit",
        ("Upper Limb", "Lower Limb", "Back", "General & Systemic"),
        ("General Medicine", "Orthopedics"),
        (
            "Muscle & body aches",
            "Joint pain",
            "Fatigue and weakness",
            "Tingling or numbness in hands/feet",
            "Lower back pain",
        ),
        intro=(
            "Widespread micronutrient shortages common in indoor lifestyles causing "
            "bone aching, fatigue, and nerve paresthesia."
        ),
        cause="Minimal midday sun exposure or low B12 dietary intake.",
        symptom_summary=(
            "Dull bone/muscle aches, foot/finger pins-and-needles, and persistent tiredness."
        ),
        diagnose="Serum 25-OH Vitamin D and Vitamin B12 levels.",
        cure="Physician-guided weekly Vitamin D3 / B12 correction and safe morning sunlight.",
        prevent="15–20 minutes morning sunlight and fortified or animal/dairy B12 sources.",
        complication="Osteomalacia or reversible nerve demyelination.",
        ayurvedic_note=(
            "Gentle morning sunlight exposure (Surya Namaskar outdoors) and wholesome "
            "nourishing meals."
        ),
    ),
    _dis(
        35,
        "Sciatica & Lumbar Nerve Irritation",
        ("Lower Back", "Hip", "Lower Limb"),
        ("Orthopedics", "Neurology"),
        (
            "Lower back pain",
            "Pain radiating down leg",
            "Hip pain",
            "Tingling or numbness in hands/feet",
        ),
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Compression or irritation of the lumbar sciatic nerve roots sending "
            "radiating shooting pain from the buttock down the leg."
        ),
        cause="Lumbar disc herniation, heavy improper lifting, or prolonged sitting.",
        symptom_summary=(
            "Lower back ache coupled with sharp electric pain or numbness traveling down one leg."
        ),
        diagnose=(
            "Clinical straight-leg raise exam; lumbar MRI if persistent >4 weeks or "
            "any foot weakness/bladder changes."
        ),
        cure=(
            "Avoid heavy bending, guided physical therapy core exercises, ergonomic "
            "seating, and short medical analgesia."
        ),
        prevent="Core strengthening and bending knees (never twisting spine) when lifting.",
        complication=(
            "Cauda equina bladder/bowel numbness (immediate surgical emergency if present)."
        ),
        ayurvedic_note=(
            "Warm sesame/mahanarayan oil external massage (gentle, avoiding forceful "
            "manipulation) and lumbar support posture."
        ),
    ),
    _dis(
        36,
        "Cervical Spondylosis",
        ("Neck", "Upper Limb", "Head"),
        ("Orthopedics", "Neurology"),
        ("Neck pain", "Headache", "Tingling or numbness in hands/feet", "Dizziness"),
        intro=(
            "Age- or posture-related wear of cervical spinal discs causing neck "
            "stiffness and arm/hand tingling."
        ),
        cause="Prolonged phone/laptop forward neck flexion ('tech neck') or degenerative discs.",
        symptom_summary=(
            "Chronic neck stiffness, base-of-skull headache, and intermittent finger tingling."
        ),
        diagnose="Cervical spine X-ray or MRI.",
        cure="Monitor height alignment, cervical physiotherapy chin-tucks, warm compress.",
        prevent="Raise phone/laptop screens to eye level and avoid thick pillows.",
        complication="Cervical radiculopathy or spinal cord compression if clumsiness develops.",
        ayurvedic_note=(
            "Gentle warm sesame oil neck application and ergonomic chin-tuck posture breaks."
        ),
    ),
    _dis(
        37,
        "Knee & Joint Osteoarthritis",
        ("Lower Limb", "Upper Limb", "Hip"),
        ("Orthopedics",),
        ("Joint pain", "Morning joint stiffness", "Hip pain"),
        age_scope=AgeScope.ADULT,
        intro=(
            "Gradual wear of protective joint cartilage causing weight-bearing knee or hip pain."
        ),
        cause="Mechanical load, prior joint injury, aging cartilage wear, and excess weight.",
        symptom_summary=(
            "Aching knee/hip pain worsening on stairs and brief (<30 min) morning stiffness."
        ),
        diagnose="Standing knee/hip X-rays.",
        cure=(
            "Quadriceps strengthening, low-impact walking/swimming, modest weight "
            "optimization, physical therapy."
        ),
        prevent="Protect joints with strength conditioning and healthy weight.",
        complication="Reduced mobility if muscles weaken.",
        ayurvedic_note=(
            "Warm sesame oil Abhyanga around stiff joints, gentle morning warmth, and "
            "balanced anti-inflammatory nutrition."
        ),
    ),
    _dis(
        38,
        "Urticaria / Allergic Hives & Dermatitis",
        ("Upper Limb", "Lower Limb", "Chest", "Back"),
        ("Dermatology",),
        ("Itchy skin hives", "Skin rash"),
        intro=(
            "Histamine-triggered raised itchy welts or localized skin inflammation "
            "after an allergic or irritant trigger."
        ),
        cause="Food allergies, new soaps/detergents, medication sensitivity, or insect bites.",
        symptom_summary=(
            "Raised pink/pale welts migrating across arms, back, or torso with intense itching."
        ),
        diagnose="Detailed trigger history excluding systemic anaphylaxis.",
        cure=(
            "Cool oatmeal/calamine soothing, remove trigger, clinician-guided oral "
            "antihistamines; watch for lip/throat swelling."
        ),
        prevent="Keep a symptom/trigger log in SwasthyaSetu.",
        complication="Airway angioedema (emergency if lips/throat swell).",
        ayurvedic_note=(
            "Avoid sour/fermented foods briefly, apply soothing pure aloe vera or "
            "cool sandalwood paste externally if allergy-free."
        ),
    ),
    _dis(
        39,
        "Benign Positional Vertigo (BPPV)",
        ("Head", "Ears"),
        ("ENT", "Neurology"),
        ("Spinning vertigo", "Dizziness", "Nausea", "Vomiting", "Tinnitus ringing"),
        intro=(
            "Brief intense spinning episodes triggered when turning in bed or tilting "
            "the head back."
        ),
        cause="Tiny calcium crystals dislodged into inner-ear semicircular canals.",
        symptom_summary=(
            "Seconds-to-minute room spinning on rolling over or looking up, sometimes "
            "provoking nausea."
        ),
        diagnose=(
            "Dix-Hallpike bedside positional test; central stroke rule-out if "
            "accompanied by slurred speech/weakness."
        ),
        cure=(
            "Clinician/physio-guided Epley canalith repositioning maneuver resolves "
            "most episodes rapidly."
        ),
        prevent="Rise slowly from bed.",
        complication="Fall hazard during spinning episodes.",
        ayurvedic_note=(
            "Move slowly when sitting up; verify benign ear cause cleanly with a doctor first."
        ),
    ),
    _dis(
        40,
        "Polycystic Ovary Syndrome (PCOS)",
        ("Female Pelvis", "General & Systemic"),
        ("Gynecology", "Endocrinology"),
        (
            "Irregular menstrual periods",
            "Unexplained weight change",
            "Dry skin & hair fall",
            "Fatigue and weakness",
        ),
        sex_scope=SexScope.FEMALE,
        age_scope=AgeScope.ADULT,
        intro=(
            "Hormonal-metabolic condition causing infrequent cycles, insulin "
            "resistance, and androgen balance shifts."
        ),
        cause="Genetics paired with insulin resistance and ovarian hormone signaling imbalance.",
        symptom_summary=(
            "Delayed or skipped menstrual periods, weight gain tendency, acne/scalp "
            "thinning, tiredness."
        ),
        diagnose="Rotterdam ultrasound & hormone panel (excluding thyroid & prolactin).",
        cure=(
            "High-protein low-glycemic eating, strength/brisk walking, sleep "
            "consistency, gynecologist medical therapy."
        ),
        prevent="Manage metabolic weight and blood sugar early.",
        complication="Type 2 diabetes risk or endometrial hyperplasia.",
        ayurvedic_note=(
            "Support Agni/Kapha balance with morning walking, high-fiber whole foods, "
            "spearmint/cinnamon tea, and regular sleep."
        ),
    ),
    _dis(
        41,
        "Insomnia & Stress Fatigue",
        ("Head", "General & Systemic"),
        ("General Medicine", "Mental Wellness"),
        ("Insomnia & poor sleep", "Fatigue and weakness", "Headache", "Palpitations", "Neck pain"),
        intro=(
            "Persistent difficulty initiating or maintaining restorative sleep "
            "resulting in daytime exhaustion."
        ),
        cause=(
            "Chronic stress, late evening caffeine (within 6h of bedtime), blue light "
            "exposure, or irregular wake times."
        ),
        symptom_summary=(
            "Tossing and turning at night, early waking, heavy mornings, tension headaches."
        ),
        diagnose=(
            "Sleep & caffeine intake diary (track directly in SwasthyaSetu Fitness Tracker!)."
        ),
        cure=(
            "Consistent wake time, strict caffeine cutoff 6–8 hours before bedtime, "
            "wind-down ritual, CBT-I habits."
        ),
        prevent="Dark cool bedroom and zero screens 45 minutes pre-sleep.",
        complication="Elevated blood pressure and metabolic dysregulation.",
        ayurvedic_note=(
            "Warm nutmeg-cardamom milk (if dairy tolerated), foot sole oil massage "
            "(Padabhyanga), and calm Bhramari breathing before sleep."
        ),
    ),
    _dis(
        42,
        "Dehydration & Heat Exhaustion",
        ("General & Systemic", "Head"),
        ("General Medicine",),
        (
            "Dizziness",
            "Fatigue and weakness",
            "Headache",
            "Excessive thirst",
            "Cold sweats",
            "Muscle & body aches",
        ),
        urgency=UrgencyLevel.PROMPT,
        intro=(
            "Fluid and electrolyte depletion from hot weather, sweating, fever, or "
            "insufficient water intake."
        ),
        cause="Excess sweating without sodium/water replacement or ongoing GI fluid loss.",
        symptom_summary=(
            "Thirst, lightheadedness on standing, dark concentrated urine, muscle "
            "cramps, and headache."
        ),
        diagnose="Vitals check and urine color/hydration review.",
        cure=(
            "Cool shade rest, oral rehydration salts (ORS), nimbu-pani with pinch "
            "salt/sugar; seek urgent medical IV fluids if confused or not sweating "
            "(heat stroke!)."
        ),
        prevent="Track hydration regularly in SwasthyaSetu Fitness Tracker during summer months.",
        complication="Heat stroke (high temperature + confusion = immediate emergency).",
        ayurvedic_note=(
            "Cooling coconut water, mint-coriander shikanji, and resting out of direct midday sun."
        ),
    ),
)


SYMPTOMS_BY_ID: dict[int, SymptomSpec] = {item.symptom_id: item for item in SYMPTOMS_CATALOG}
SYMPTOMS_BY_NAME: dict[str, SymptomSpec] = {item.name.casefold(): item for item in SYMPTOMS_CATALOG}
DISEASES_BY_ID: dict[int, DiseaseSpec] = {item.disease_id: item for item in DISEASES_CATALOG}


def compute_body_parts_summary() -> list[BodyPartCount]:
    """Compute anatomical part counts mirroring Doctor's GET /api/parts."""
    counts: dict[str, int] = {}
    for sym in SYMPTOMS_CATALOG:
        for part in sym.parts:
            counts[part] = counts.get(part, 0) + 1
    return [
        BodyPartCount(part=k, count=v)
        for k, v in sorted(counts.items(), key=lambda x: (-x[1], x[0]))
    ]


AYURVEDIC_UPCHAR_GUIDES: tuple[AyurvedicUpcharGuide, ...] = (
    AyurvedicUpcharGuide(
        guide_id="pratishyaya-cold-sinus",
        title="Seasonal Cold, Nasal Congestion & Sore Throat",
        sanskrit_name="Pratishyaya Upchar (प्रतीष्याय उपचार)",
        dosha_focus="Kapha-Vata balancing",
        category="Respiratory & Throat",
        target_themes=("cold", "sinus", "cough", "sore throat", "nasal congestion", "runny nose"),
        summary=(
            "Warming aromatic decoctions, sterile steam, and throat gargles to clear "
            "heavy Kapha congestion comfortably."
        ),
        upchar_steps=(
            (
                "Simmer 5–6 fresh Tulsi leaves, 1/2 inch crushed ginger, 2 black "
                "peppercorns, and a pinch of cinnamon in 250 ml water for 6 minutes; sip "
                "warm twice daily."
            ),
            (
                "Gargle with lukewarm water + 1/2 tsp rock salt and a pinch of turmeric "
                "twice daily for throat comfort."
            ),
            (
                "Inhale plain warm steam (optionally with 1/2 tsp crushed ajwain seeds) "
                "over a stable bowl for 5 minutes before sleep."
            ),
        ),
        ahara_diet=(
            "Favor warm moong dal soup, freshly cooked rice-ginger gruel, and lukewarm water.",
            (
                "Temporarily avoid refrigerated water, ice cream, curds at night, and "
                "heavy fried snacks."
            ),
        ),
        vihara_lifestyle=(
            "Keep head, ears, and chest warm from cold drafts; rest adequately.",
            (
                "Seek medical evaluation if high fever persists beyond 3 days or "
                "breathing feels labored."
            ),
        ),
        caution_conditions=("hypertension", "pregnancy", "asthma"),
        avoid_allergens=("cinnamon", "black pepper", "tulsi"),
        prompt_suggestion=(
            "What are safe Ayurvedic warm liquids and steam routines for mild "
            "seasonal nasal congestion?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="amlapitta-acidity-reflux",
        title="Acidity, Heartburn & Gastric Heat",
        sanskrit_name="Amlapitta Upchar (अम्लपित्त उपचार)",
        dosha_focus="Pitta-cooling",
        category="Digestive Health",
        target_themes=("acidity", "heartburn", "gerd", "gastritis", "burning", "indigestion"),
        summary=(
            "Cooling Pitta-soothing herbs and meal-timing discipline to calm excess "
            "gastric heat and acid reflux."
        ),
        upchar_steps=(
            (
                "Steep 1 tsp crushed coriander seeds (Dhaniya) and 1 tsp fennel seeds "
                "(Saunf) in room-temperature water overnight, strain, and sip "
                "mid-morning."
            ),
            "Chew 1/2 tsp lightly roasted fennel seeds slowly right after lunch and dinner.",
            (
                "Soak 8–10 black raisins for 4 hours and eat gently between meals for "
                "natural cooling comfort."
            ),
        ),
        ahara_diet=(
            (
                "Choose cooling cooked vegetables (bottle gourd/lauki, ridge gourd, "
                "cucumber), coconut water, and timed moderate meals."
            ),
            (
                "Avoid red chili pickles, deep-fried food, skipping meals, vinegar, and "
                "evening coffee on an empty stomach."
            ),
        ),
        vihara_lifestyle=(
            "Remain upright for at least 45 minutes after dinner and eat 3 hours before bedtime.",
            "Practice Shitali (cooling) breathwork gently for 5 minutes.",
        ),
        caution_conditions=("diabetes", "ulcer", "kidney"),
        avoid_allergens=("fennel", "coriander", "raisins"),
        prompt_suggestion=(
            "What gentle Pitta-cooling dietary habits support mild occasional heartburn?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="agni-bloating-digestion",
        title="Sluggish Digestion, Bloating & Gas",
        sanskrit_name="Agnimandya & Adhmana Upchar (अग्निमांद्य उपचार)",
        dosha_focus="Vata-Kapha kindling (Dipana-Pachana)",
        category="Digestive Health",
        target_themes=("bloating", "gas", "ibs", "constipation", "appetite", "stomach"),
        summary=(
            "Mild digestive carminative spices (Jeera, Ajwain, Hing, Ginger) that "
            "support healthy gut Agni without aggravating heat."
        ),
        upchar_steps=(
            "Sip warm water boiled briefly with 1/2 tsp cumin seeds (Jeera) after heavy meals.",
            (
                "For mild post-meal gas, take a pinch of roasted carom seeds (Ajwain) "
                "with warm water."
            ),
            (
                "At bedtime for occasional hard stools, soak 1 tsp Isabgol (psyllium) or "
                "dried figs in warm water."
            ),
        ),
        ahara_diet=(
            (
                "Eat freshly cooked warm meals at consistent times; add thin buttermilk "
                "(Takra) with roasted cumin at lunch only."
            ),
            (
                "Avoid iced drinks with meals, cold leftovers, and eating hurriedly while "
                "distracted."
            ),
        ),
        vihara_lifestyle=(
            "Take a relaxed 100-step stroll (Shatapavali) 15 minutes after lunch/dinner.",
            (
                "Seek medical evaluation if abdominal pain localizes sharply, stools show "
                "blood, or vomiting persists."
            ),
        ),
        caution_conditions=("pregnancy", "ulcer", "appendicitis"),
        avoid_allergens=("cumin", "ajwain", "psyllium"),
        prompt_suggestion=(
            "How can warm cumin and gentle post-meal walking support light everyday digestion?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="jwara-hydration-recovery",
        title="Post-Fever Weakness & Recovery Hydration",
        sanskrit_name="Jwara Vishrama & Peya Upchar (ज्वर विश्राम)",
        dosha_focus="Tridoshic restoration (Langhana to Brimhana)",
        category="Recovery & Hydration",
        target_themes=("fever", "fatigue", "weakness", "dehydration", "recovery"),
        summary=(
            "Light digestible nourishment (Yusha / Peya) and oral fluids to rebuild "
            "strength gently after viral fever recovery."
        ),
        upchar_steps=(
            (
                "Keep clean oral fluids steady: warm coriander-mint infused water, tender "
                "coconut water, or ORS if dehydrated."
            ),
            (
                "Rebuild digestion first with thin split yellow moong dal soup (Mudga "
                "Yusha) seasoned lightly with cumin and rock salt."
            ),
        ),
        ahara_diet=(
            (
                "Start light: soft rice gruel (khichdi), steamed gourd, stewed apple, and "
                "freshly soaked raisins before resuming heavy curries."
            ),
            (
                "Avoid heavy meats, cheese, chilled sodas, and excess oil during the "
                "first week post-fever."
            ),
        ),
        vihara_lifestyle=(
            (
                "Prioritize deep daytime rest; delay strenuous workouts until energy and "
                "normal pulse settle."
            ),
            (
                "NEVER ignore persistent high fever (>3 days), eye pain, or rash — get "
                "dengue/malaria/typhoid lab testing promptly."
            ),
        ),
        caution_conditions=("kidney", "diabetes", "pregnancy"),
        avoid_allergens=("coconut", "mung bean"),
        prompt_suggestion=(
            "What light easily digested home foods help gently regain appetite after a mild fever?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="sandhivata-joint-muscle",
        title="Joint Stiffness, Lower Back & Muscle Ache",
        sanskrit_name="Sandhivata & Vata Shamaka Upchar (संधिवात उपचार)",
        dosha_focus="Vata-pacifying warmth",
        category="Musculoskeletal & Joints",
        target_themes=("joint", "back", "neck", "muscle", "arthritis", "sciatica"),
        summary=(
            "Warm external oil comfort (Abhyanga) and nourishing warm meals to loosen "
            "dry Vata stiffness in muscles and joints."
        ),
        upchar_steps=(
            (
                "Warm 1–2 tbsp pure cold-pressed sesame oil slightly and massage gently "
                "around stiff knees, shoulders, or upper back for 10 minutes before a "
                "warm bath (skip if joint is red, hot, or acutely swollen)."
            ),
            (
                "Follow oil massage with warm towel compress (Nadi Swedana style) for "
                "soothing local muscle comfort."
            ),
            (
                "Include 1/2 tsp turmeric with a tiny pinch of black pepper inside cooked "
                "lentils or warm golden milk."
            ),
        ),
        ahara_diet=(
            (
                "Warm cooked soups, soaked walnuts/almonds, sesame seeds, ghee in "
                "moderation, and cooked leafy greens."
            ),
            "Limit very dry crackers, ice-cold smoothies, and excessive late-night fasting.",
        ),
        vihara_lifestyle=(
            (
                "Keep ergonomic desk posture, gentle morning range-of-motion stretches, "
                "and morning sun exposure for Vitamin D."
            ),
            (
                "Urgently consult a doctor if back pain shoots with leg numbness or "
                "bladder weakness."
            ),
        ),
        caution_conditions=("pregnancy", "gallbladder"),
        avoid_allergens=("sesame", "turmeric", "dairy", "nuts"),
        prompt_suggestion=(
            "How does gentle warm oil massage and stretching support morning joint stiffness?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="anidra-sleep-calm",
        title="Restless Sleep, Mental Fatigue & Evening Calm",
        sanskrit_name="Anidra & Manas Prashamana Upchar (अनिद्रा उपचार)",
        dosha_focus="Vata-Pitta grounding",
        category="Sleep & Stress Calm",
        target_themes=("sleep", "insomnia", "stress", "headache", "tension", "palpitations"),
        summary=(
            "Evening sensory wind-down, Padabhyanga foot warmth, and breathing "
            "rhythms to calm an overactive nervous system."
        ),
        upchar_steps=(
            (
                "Padabhyanga: Before bed, gently rub soles of feet with warm ghee or "
                "sesame oil for 3 minutes, wipe excess cleanly, and wear light cotton "
                "socks."
            ),
            (
                "Sip warm chamomile/brahmi infusion or warm milk with a pinch of green "
                "cardamom & nutmeg 45 minutes pre-bed (check dairy tolerance)."
            ),
            (
                "Practice 6 slow cycles of Bhramari (humming bee exhale) sitting "
                "comfortably in dim light."
            ),
        ),
        ahara_diet=(
            (
                "Finish a light dinner at least 2.5–3 hours before sleeping; cut off "
                "tea/coffee/chocolate 6+ hours before bed."
            ),
        ),
        vihara_lifestyle=(
            "Dim screens 45 minutes pre-sleep and wake at the exact same morning hour.",
        ),
        caution_conditions=("pregnancy",),
        avoid_allergens=("dairy", "nutmeg", "sesame", "chamomile"),
        prompt_suggestion=(
            "What gentle bedtime foot massage and breathing habits help settle "
            "evening restlessness?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="headache-pitta-vata",
        title="Tension & Migraine-Prone Head Comfort",
        sanskrit_name="Shirashoola Calm Upchar (शिरःशूल उपचार)",
        dosha_focus="Pitta-Vata balance",
        category="Head & Sensory Calm",
        target_themes=("headache", "migraine", "brow", "eye", "vertigo"),
        summary=(
            "Preventive hydration, cooling sandalwood paste externally, and neck "
            "relaxation between headache episodes."
        ),
        upchar_steps=(
            (
                "Apply a thin cooling layer of pure sandalwood-rosewater paste externally "
                "on forehead/temples during heat tension (keep clear of eyes)."
            ),
            (
                "Drink plain warm or room-temperature water immediately; check you "
                "haven't skipped a meal or overloaded afternoon coffee."
            ),
            "Perform gentle neck trapezius stretches away from harsh sunlight and loud audio.",
        ),
        ahara_diet=(
            (
                "Avoid long meal gaps, aged cheeses, excess sour yogurt, and leftover "
                "fermented batters."
            ),
        ),
        vihara_lifestyle=(
            "Maintain regular bedtime/wake hours even on weekends.",
            "Sudden 'thunderclap' headache or vision/speech weakness demands immediate ER care.",
        ),
        caution_conditions=("pregnancy", "hypertension"),
        avoid_allergens=("sandalwood", "rosewater"),
        prompt_suggestion=(
            "What hydration and meal-timing routines help prevent everyday tension headaches?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="tvak-skin-pitta",
        title="Itchy Skin, Heat Rashes & Pitta Cooling",
        sanskrit_name="Twak Vikara Calm Upchar (त्वक विकार उपचार)",
        dosha_focus="Pitta-Rakta cooling",
        category="Skin & Allergy Care",
        target_themes=("skin", "rash", "hives", "itchy", "dry skin"),
        summary=(
            "Gentle external cooling, cotton breathability, and blood-cooling whole "
            "foods for mild heat rashes."
        ),
        upchar_steps=(
            (
                "Pat fresh inner aloe vera gel lightly onto clean intact itchy skin "
                "patches (patch-test small spot first)."
            ),
            (
                "Use lukewarm-to-cool bathing water — avoid scalding hot showers or harsh "
                "fragranced body washes."
            ),
            "Drink cooling coriander-fennel infused water during humid hot weather.",
        ),
        ahara_diet=(
            (
                "Favor cucumber, pomegranate, ash gourd, and soaked sabja/chia hydration; "
                "pause extra spicy chutneys and shellfish if hives flare."
            ),
        ),
        vihara_lifestyle=(
            (
                "Wear loose breathable cotton fabrics and rinse sweat quickly after "
                "outdoor humidity."
            ),
            (
                "Urgent warning: any lip/throat swelling with hives is anaphylaxis — go "
                "straight to ER."
            ),
        ),
        caution_conditions=("pregnancy",),
        avoid_allergens=("aloe", "coriander"),
        prompt_suggestion=(
            "What gentle Pitta-cooling hygiene and food habits calm mild summer heat itching?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="netra-eye-strain",
        title="Screen Eye Strain & Tired Eyes",
        sanskrit_name="Netra Paricharya (नेत्र परिचर्या)",
        dosha_focus="Alochaka Pitta soothing",
        category="Eyes & Sensory Care",
        target_themes=("eyes", "eye redness", "watery eyes", "blurred vision", "eyebrow pain"),
        summary=(
            "Natural cold-water blinking splashes, palming relaxation, and screen "
            "breaks to soothe tired eyes cleanly."
        ),
        upchar_steps=(
            (
                "Follow 20-20-20 rest: every 20 minutes of screen work, look 20 feet away "
                "for 20 seconds."
            ),
            (
                "Perform soothing Palming: rub clean palms briskly till warm and cup them "
                "lightly over closed eyes (no eyeball pressure) for 30 seconds."
            ),
            (
                "Place clean cotton pads moistened with cool pure rosewater externally "
                "over CLOSED eyelids for 5 minutes."
            ),
        ),
        ahara_diet=(
            (
                "Include vitamin-A/antioxidant-rich carrots, spinach, amla, and soaked "
                "almonds cleanly."
            ),
        ),
        vihara_lifestyle=(
            (
                "Never pour unsterile homemade mixtures directly onto eyeballs; consult "
                "an ophthalmologist for pain or sudden blur."
            ),
        ),
        caution_conditions=(),
        avoid_allergens=("rosewater", "almonds"),
        prompt_suggestion=(
            "What non-contact eye relaxation habits help reduce digital screen strain?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="prameha-metabolic-routine",
        title="Metabolic Wellness, Blood Sugar & Kapha Care",
        sanskrit_name="Prameha Dinacharya (प्रमेह दिनचर्या)",
        dosha_focus="Kapha-Meda balance",
        category="Metabolic & Daily Lifestyle",
        target_themes=("diabetes", "weight", "fatigue", "thirst", "pcos", "hypertension"),
        summary=(
            "Active daily movement, bitter/astringent whole grains, and soaked methi "
            "seed routines supporting healthy metabolism."
        ),
        upchar_steps=(
            (
                "Soak 1 tsp fenugreek (Methi) seeds overnight in room-temperature water "
                "and drink/chew calmly before breakfast (monitor glucose if on "
                "medicines!)."
            ),
            (
                "Build high-fiber barley (Jau), ragi/millet, moong, and seasonal green "
                "vegetables into daily lunch."
            ),
        ),
        ahara_diet=(
            (
                "Prioritize bitter-astringent tastes (methi greens, karela, amla) and "
                "pair carbs cleanly with dal/protein."
            ),
            "Minimize refined white sugar, juices, and late-night desserts.",
        ),
        vihara_lifestyle=(
            "Walk briskly for 15–20 minutes after meals and keep sleep regular.",
            (
                "Always monitor sugars closely and never alter prescribed diabetes doses "
                "without your doctor."
            ),
        ),
        caution_conditions=("diabetes", "pregnancy", "hypoglycemia"),
        avoid_allergens=("fenugreek", "barley"),
        prompt_suggestion=(
            "How can soaked methi and brisk post-meal walks support daily metabolic routine?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="stree-menstrual-comfort",
        title="Menstrual Cramp Calm & Hormonal Routine",
        sanskrit_name="Artava Comfort Upchar (आर्तव विश्राम)",
        dosha_focus="Apana Vata regulation",
        category="Women's Wellness",
        target_themes=("menstrual", "period", "cramps", "pcos", "pelvis", "irregular"),
        summary=(
            "Warm abdominal comfort, calm gentle breathing, and cumin-fennel-ginger "
            "teas for smooth cycle balance."
        ),
        upchar_steps=(
            (
                "Hold a warm water bag over lower abdomen/lower back while resting with "
                "knees comfortably supported."
            ),
            "Sip warm jeera-fennel-ginger infusion during mild cramping days.",
        ),
        ahara_diet=(
            (
                "Warm iron-rich cooked meals (soaked raisins, sesame laddoo in "
                "moderation, green dal) and warm fluids."
            ),
            "Minimize ice-cold drinks and very dry spicy snacks during heavy days.",
        ),
        vihara_lifestyle=(
            (
                "Gentle restorative breathing; see a gynecologist promptly for severe "
                "pain, fainting, or sudden missed-period pelvic pain."
            ),
        ),
        caution_conditions=("pregnancy",),
        avoid_allergens=("sesame", "fennel", "ginger"),
        prompt_suggestion=(
            "What warming beverages and gentle rest postures help ease mild menstrual cramps?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="ojas-daily-dinacharya",
        title="Daily Dinacharya & Immune Vitality (Ojas)",
        sanskrit_name="Swasthavritta Dinacharya (स्वस्थवृत्त दिनचर्या)",
        dosha_focus="Tridoshic Ojas maintenance",
        category="Daily Preventive Care",
        target_themes=("general", "wellness", "immunity", "prevent", "stress", "mouth ulcers"),
        summary=(
            "Foundational Ayurvedic daily rhythm (tongue cleaning, warm morning "
            "water, oil pulling, timed meals) building steady vitality."
        ),
        upchar_steps=(
            (
                "Start mornings gently: clean tongue gently with a clean copper/steel "
                "scraper (Jihwa Nirlekhana), rinse mouth, and sip 1 glass lukewarm water."
            ),
            (
                "Swish 1 tsp warm sesame or coconut oil gently inside mouth for 2–3 "
                "minutes (Gandusha/Kavala), spit into bin (not sink), and rinse warm."
            ),
            (
                "Pair 1 fresh seasonal fruit/amla with afternoon warmth and steady 7+ "
                "hour nightly sleep."
            ),
        ),
        ahara_diet=(
            (
                "Eat only when previous meal has digested, fill half stomach with food, "
                "quarter water, quarter room for digestion."
            ),
        ),
        vihara_lifestyle=(
            (
                "Consistent morning wake time, 30 min daylight movement, and calm screen "
                "shutdown at night."
            ),
        ),
        caution_conditions=(),
        avoid_allergens=("sesame", "coconut"),
        prompt_suggestion=(
            "How does a simple morning tongue-cleaning and warm-water Dinacharya "
            "support daily wellbeing?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="vibandha-constipation-fiber",
        title="Sluggish Bowels & Mild Constipation Care",
        sanskrit_name="Vibandha & Anulomana Upchar (विबन्ध उपचार)",
        dosha_focus="Vata-pacifying warmth & lubrication",
        category="Digestive Health",
        target_themes=("constipation", "hard stools", "straining", "bowel", "fiber", "gas"),
        summary=(
            "Gentle warmth, soaked fruits, and soft mucilage fiber supporting "
            "regular comfortable morning bowel movement without harsh stimulant laxatives."
        ),
        upchar_steps=(
            (
                "Soak 2 dried figs (Anjeer) or 8–10 black raisins cleanly in warm water for "
                "3–4 hours and eat in the morning or evening."
            ),
            (
                "Take 1 tsp plain Isabgol (psyllium husk) stirred in a full glass of lukewarm "
                "water before sleep (always follow with extra plain water)."
            ),
            "Sip 1 glass comfortably lukewarm water upon waking in a relaxed seated posture.",
        ),
        ahara_diet=(
            (
                "Favor ripe papaya, stewed apple/pear, well-cooked lauki/tori, warm dal soup "
                "with 1/2 tsp ghee, and whole oats/porridge."
            ),
            (
                "Pause dry puffed snacks, excessive tea/coffee, cold dry sandwiches, and "
                "holding natural urges."
            ),
        ),
        vihara_lifestyle=(
            "Keep a consistent unhurried morning bathroom routine; walk 20 minutes daily.",
            (
                "Seek prompt clinician review for sudden severe abdominal pain, vomiting, "
                "blood in stool, or new constipation after age 50."
            ),
        ),
        caution_conditions=("pregnancy", "diabetes", "bowel obstruction"),
        avoid_allergens=("psyllium", "raisins", "dairy"),
        prompt_suggestion=(
            "What gentle dietary fiber and warm hydration habits help occasional sluggish bowels?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="mukha-paka-mouth-ulcers",
        title="Soothing Mouth Ulcers & Oral Heat",
        sanskrit_name="Mukha Paka Calm Upchar (मुखपाक उपचार)",
        dosha_focus="Pitta-cooling oral care",
        category="Eyes, ENT & Dental",
        target_themes=("mouth ulcers", "canker", "oral heat", "tongue soreness", "gum"),
        summary=(
            "Soothing cooling oral rinses and mild bland foods to calm stinging Pitta "
            "mouth ulcers comfortably while tissue heals."
        ),
        upchar_steps=(
            (
                "Gently swish and spit cool or room-temperature brewed licorice (Mulethi) "
                "or coriander water twice daily after meals."
            ),
            (
                "Dab a clean drop of pure cold-pressed coconut oil or cow ghee gently onto "
                "the sore spot before bed."
            ),
            (
                "Sip plain coconut water or buttermilk with unrefined mishri (if sugar-tolerant) "
                "to cool systemic Pitta."
            ),
        ),
        ahara_diet=(
            "Choose bland lukewarm khichdi, soft curds, ripe banana, and bottle gourd.",
            (
                "Temporarily skip acidic tomatoes, sour pickles, sharp chilies, piping hot "
                "drinks, and crusty sharp biscuits."
            ),
        ),
        vihara_lifestyle=(
            "Brush softly with an ultra-soft bristle brush and stay hydrated.",
            (
                "Consult a doctor or dentist if a mouth ulcer does not heal within 14 days, "
                "recurs frequently (check B12/iron), or causes fever."
            ),
        ),
        caution_conditions=("hypertension", "diabetes", "pregnancy"),
        avoid_allergens=("coconut", "dairy", "licorice", "coriander"),
        prompt_suggestion=(
            "What mild cooling mouth rinses and soothing soft foods help calm minor mouth ulcers?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="kasa-dry-cough-voice",
        title="Dry Tickly Cough & Hoarse Voice Care",
        sanskrit_name="Vataja Kasa & Swarabheda (वातिक कास उपचार)",
        dosha_focus="Vata-Kapha soothing",
        category="Respiratory & Throat",
        target_themes=("dry cough", "hoarseness", "throat tickle", "voice", "cough"),
        summary=(
            "Warm demulcent infusions and voice rest that coat a dry irritated throat "
            "calmly without over-drying respiratory mucosa."
        ),
        upchar_steps=(
            (
                "Simmer 1/2 tsp crushed Mulethi (licorice) root or 4–5 Tulsi leaves with a "
                "thin ginger slice in water for 5 minutes; strain and sip warm (skip "
                "licorice if blood pressure is elevated)."
            ),
            (
                "For adults without diabetes or honey allergy, 1/2 tsp raw honey melted on a "
                "spoon slowly coats throat tickle before rest (NEVER give honey under 1 year)."
            ),
            "Breathe gentle warm shower mist or plain steam to moisturize dry vocal cords.",
        ),
        ahara_diet=(
            "Sip warm lentil broths, stewed pear, lukewarm water, and warm turmeric milk.",
            "Avoid chilled fizzy sodas, dry salted chips, shouting, and dry dusty smoke.",
        ),
        vihara_lifestyle=(
            "Rest voice strictly for 24–48 hours; keep throat wrapped comfortably in cool drafts.",
            (
                "Consult a clinician promptly if cough lasts >2 weeks, produces blood, or "
                "comes with chest pain/shortness of breath."
            ),
        ),
        caution_conditions=("hypertension", "diabetes", "pregnancy", "asthma"),
        avoid_allergens=("honey", "licorice", "tulsi", "ginger", "dairy"),
        prompt_suggestion=(
            "What gentle warm herbal infusions and moisture habits ease a mild dry tickly cough?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="danta-gum-clove-rinse",
        title="Gum Tenderness & Warm Clove-Salt Rinse",
        sanskrit_name="Dantamula Kavala Upchar (दन्तमूल कवल)",
        dosha_focus="Kapha-Pitta oral hygiene",
        category="Eyes, ENT & Dental",
        target_themes=("gum", "toothache", "dental", "mouth", "halitosis", "clove"),
        summary=(
            "Gentle astringent lukewarm salt-turmeric and aromatic clove-water swishes "
            "for temporary comfort around irritated gums before dental evaluation."
        ),
        upchar_steps=(
            (
                "Rinse thoroughly for 30 seconds after meals with 1 cup lukewarm water mixed "
                "with 1/2 tsp salt and 1/4 tsp turmeric powder."
            ),
            (
                "Simmer 1 whole clove cleanly in a cup of water for 4 minutes, cool to warm "
                "room temperature, strain, and use briefly as an aromatic swish (avoid "
                "undiluted clove essential oil directly on gums)."
            ),
            ("Finish evenings with mild sesame-oil Gandusha swish (spit out) if jaw feels calm."),
        ),
        ahara_diet=(
            "Favor soft room-temperature foods and plain crisp apple/guava gently chewed.",
            "Avoid very sugary sticky sweets, ice-cold biting, and chewing on the sore side.",
        ),
        vihara_lifestyle=(
            "Clean softly with gentle circular strokes and floss lightly.",
            (
                "See a dentist urgently if cheek swells, fever starts, pus drains, or sharp "
                "throbbing wakes you at night."
            ),
        ),
        caution_conditions=("hypertension", "pregnancy"),
        avoid_allergens=("clove", "turmeric", "sesame"),
        prompt_suggestion=(
            "How does a warm diluted salt-water and mild clove infusion rinse help temporary "
            "gum tenderness?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="chhardi-motion-nausea",
        title="Motion Nausea & Queasy Stomach Settling",
        sanskrit_name="Chhardi & Hrillasa Calm (छर्दि उपचार)",
        dosha_focus="Vata-Pitta settling",
        category="Digestive Health",
        target_themes=("nausea", "motion sickness", "vomiting", "queasy", "travel", "dizzy"),
        summary=(
            "Crisp ginger, cooling cardamom aroma, and small-sip hydration habits to "
            "settle mild motion queasiness and light stomach upset."
        ),
        upchar_steps=(
            (
                "Chew 1 small green cardamom pod (Elaichi) or sniff freshly crushed cardamom "
                "during road/boat travel."
            ),
            (
                "Take tiny sips of ginger-lemon-fennel warm water (2 thin ginger slices steeped "
                "4 min, pinch roasted cumin)."
            ),
            "Take slow nasal inhalations of fresh cool outdoor breeze sitting near front window.",
        ),
        ahara_diet=(
            "Have a small dry pre-travel snack like plain puffed rice (murmura) or dry toast.",
            (
                "Skip heavy greasy parathas, milky coffees, and reading screens inside moving "
                "vehicles."
            ),
        ),
        vihara_lifestyle=(
            "Fix gaze steadily on the distant horizon and sit facing forward.",
            (
                "Seek prompt medical care for repeated vomiting unable to keep fluids down, "
                "severe headache/neck stiffness, or pregnancy hyperemesis."
            ),
        ),
        caution_conditions=("pregnancy", "ulcer", "gallbladder"),
        avoid_allergens=("ginger", "fennel", "cumin"),
        prompt_suggestion=(
            "What gentle ginger, cardamom, and travel seating habits calm mild motion sickness?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="gharmaja-summer-heat-care",
        title="Summer Prickly Heat & Cooling Hydration",
        sanskrit_name="Gharmaja & Daha Prashamana (दाह प्रशमन)",
        dosha_focus="Pitta-cooling hydration",
        category="Skin & Allergy Care",
        target_themes=("heat rash", "prickly heat", "sweating", "summer heat", "dehydration"),
        summary=(
            "Traditional summer cooling compresses and light mineral-rich hydration like "
            "barley-fennel water to soothe prickly heat."
        ),
        upchar_steps=(
            (
                "Wash heat-rash skin gently in cool water, pat dry softly with cotton towel, "
                "and apply clean cotton-pad rosewater compress for 5–8 minutes."
            ),
            (
                "Apply thin paste of fresh sandalwood or plain multani mitti briefly over "
                "intact prickly-heat back/neck skin and rinse cool before fully cracking dry."
            ),
            (
                "Drink lightly salted thin buttermilk (Chaas) with roasted cumin at lunch or "
                "soaked sabja (basil) seeds in lemon-coriander water mid-morning."
            ),
        ),
        ahara_diet=(
            "Emphasize watermelon, muskmelon, cucumber, kokum sharbat, and tender coconut water.",
            "Minimize deep-fried street snacks, excess red chili, and midday caffeine.",
        ),
        vihara_lifestyle=(
            (
                "Wear loose light-colored cotton and schedule outdoor errands before 11 am / "
                "after 5 pm."
            ),
            (
                "Confusion, dizziness without sweating, or high fever in heat is medical emergency "
                "(heat stroke) — seek immediate emergency cooling/care."
            ),
        ),
        caution_conditions=("diabetes", "hypertension", "kidney"),
        avoid_allergens=("rosewater", "sandalwood", "dairy", "coconut", "coriander"),
        prompt_suggestion=(
            "What safe Pitta-cooling summer compresses and drinks calm mild prickly heat?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="kesha-scalp-oil-care",
        title="Dry Flaky Scalp & Gentle Shiroabhyanga",
        sanskrit_name="Darunaka & Shiroabhyanga (दारुणक उपचार)",
        dosha_focus="Vata-Pitta scalp nourishment",
        category="Skin, Hair & Scalp",
        target_themes=("scalp", "dandruff", "dry hair", "flaky", "head massage", "stress"),
        summary=(
            "Gentle fingertip scalp oiling, mild cooling washes, and clean linen hygiene "
            "to ease dry winter scalp tightness."
        ),
        upchar_steps=(
            (
                "Massage 1–2 tsp lukewarm pure coconut or mild hibiscus-infused oil using flat "
                "fingertips gently across scalp 1–2 hours before bathing (never scratch briskly)."
            ),
            (
                "Soak 1 tsp fenugreek (Methi) seeds overnight, blend into smooth rinse paste if "
                "tolerated, apply briefly to itchy dry flakes for 15 minutes, and rinse well "
                "with lukewarm water (patch-test behind ear first!)."
            ),
            "Wash hair gently with mild lukewarm water rather than scalding hot shower jets.",
        ),
        ahara_diet=(
            (
                "Include soaked almonds, curry leaves in dal, fresh amla, flax/pumpkin seeds, "
                "and ghee."
            ),
            "Reduce overly salty snacks and dry erratic late nights.",
        ),
        vihara_lifestyle=(
            "Use your own clean comb/pillowcase washed weekly in mild detergent.",
            "Consult a dermatologist for thick yellowish crusts, sudden hair patches, or pus.",
        ),
        caution_conditions=(),
        avoid_allergens=("coconut", "fenugreek", "sesame", "almonds"),
        prompt_suggestion=("How does light Shiroabhyanga head oil massage soothe mild dry scalp?"),
    ),
    AyurvedicUpcharGuide(
        guide_id="mamsa-muscle-cramp-recovery",
        title="Night Leg Cramps & Post-Walk Muscle Recovery",
        sanskrit_name="Mamsa-Vata Shamaka Upchar (मांसगत वात)",
        dosha_focus="Vata-pacifying warmth",
        category="Musculoskeletal & Joints",
        target_themes=("muscle cramps", "calf cramp", "leg ache", "spasm", "walking", "tired legs"),
        summary=(
            "Hydration balance, upward warm oil strokes, and gentle pre-bed calf stretches "
            "to ease recurring nighttime leg tightness."
        ),
        upchar_steps=(
            (
                "During an acute calf cramp, sit calmly and pull toes gently toward your "
                "shin while straightening the knee softly."
            ),
            (
                "Before bed after long standing, massage calves gently upward toward knees "
                "with slightly warm sesame oil, then wipe clean or apply a warm compress towel."
            ),
            (
                "Ensure plain steady fluid intake all day; pair water with potassium-rich "
                "meals like banana, coconut water, or light lentil soup."
            ),
        ),
        ahara_diet=(
            (
                "Eat balanced minerals: green leafy vegetables, soaked raisins, banana, toasted "
                "sesame til, and warm milk/ragi malt."
            ),
            "Avoid long dehydration stretches followed by heavy late caffeine.",
        ),
        vihara_lifestyle=(
            "Do 60 seconds of slow wall-calf stretching every evening pre-sleep.",
            (
                "Seek urgent medical review if one calf becomes acutely swollen, warm, red, "
                "or persistently painful (rule out blood clot)."
            ),
        ),
        caution_conditions=("kidney", "diabetes", "pregnancy"),
        avoid_allergens=("sesame", "coconut", "dairy", "raisins"),
        prompt_suggestion=(
            "What gentle calf stretches, warm oil strokes, and mineral hydration reduce "
            "occasional night leg cramps?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="hrid-stress-pranayama",
        title="Daily Stress Calm, Anxiety Breath & Pranayama",
        sanskrit_name="Sattvavajaya & Pranayama (सत्त्वावजय चिकित्सा)",
        dosha_focus="Vata-Pitta calming",
        category="Sleep & Stress Calm",
        target_themes=("stress", "anxiety", "restless", "breath", "worry", "tension"),
        summary=(
            "Structured slow exhalation breathwork (Anulom-Vilom & Bhramari), warm sensory "
            "grounding, and mild herbal tea to settle daily mental overload."
        ),
        upchar_steps=(
            (
                "Sit comfortably with relaxed shoulders and practice 4–5 minutes of gentle "
                "Anulom-Vilom (alternate-nostril breathing without breathless strain)."
            ),
            (
                "When chest/mind feels keyed up, practice lengthening exhale gently (inhale 4 "
                "counts, exhale 6 counts cleanly through nose) for 8–10 cycles."
            ),
            (
                "Sip a warm cup of rose-petal or tulsi-chamomile herbal infusion mid-afternoon "
                "instead of extra coffee."
            ),
        ),
        ahara_diet=(
            "Regular warm whole meals protect blood-sugar dips that amplify Vata restlessness.",
            "Taper caffeinated tea/coffee/energy drinks after 2 pm cleanly.",
        ),
        vihara_lifestyle=(
            "Get 15 minutes morning natural light outdoors and step away from scrolling at night.",
            (
                "Always reach out to a doctor, counselor, or Urgent Help immediately if panic "
                "chest pain occurs or mood distress feels overwhelming."
            ),
        ),
        caution_conditions=(),
        avoid_allergens=("chamomile", "tulsi", "rosewater"),
        prompt_suggestion=(
            "How do slow longer-exhale breathing and afternoon herbal infusions support calm focus?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="atisara-mild-loose-stools",
        title="Mild Loose Stools & Gut-Settling Kanji",
        sanskrit_name="Atisara & Grahi Care (अतिसार उपचार)",
        dosha_focus="Kapha-Pitta binding hydration",
        category="Digestive Health",
        target_themes=("diarrhea", "loose stools", "stomach", "dehydration", "cramps"),
        summary=(
            "Gentle oral rehydration first paired with light spiced rice water (Mand/Kanji), "
            "roasted cumin buttermilk, and soft binding foods."
        ),
        upchar_steps=(
            (
                "Prioritize standard WHO/clean ORS or thin homemade sugar-salt hydration water "
                "sipped every 10–15 minutes to prevent fluid loss."
            ),
            (
                "Cook soft white rice with extra water until mushy, drink warm strained rice "
                "broth (Tandula Mand) lightly spiced with a pinch of roasted cumin."
            ),
            (
                "Once nausea settles, enjoy soft mashed ripe banana or lightly grated stewed "
                "apple with a pinch of nutmeg/cardamom."
            ),
        ),
        ahara_diet=(
            "Light diluted salted buttermilk (Takra) at lunch with dry toast or moong khichdi.",
            (
                "Temporarily hold raw salads, cold dairy milk, heavy fried snacks, chilies, and "
                "artificial sweeteners."
            ),
        ),
        vihara_lifestyle=(
            "Rest warmly and keep strict handwashing hygiene.",
            (
                "Seek IMMEDIATE medical care if stools are bloody/black, high fever hits, diarrhea "
                "lasts >48 hours (24 hours for young kids/elderly), or dizziness/dry mouth worsens."
            ),
        ),
        caution_conditions=("diabetes", "kidney", "hypertension", "pregnancy"),
        avoid_allergens=("dairy", "cumin", "nutmeg"),
        prompt_suggestion=(
            "What light binding rice broth and hydration habits pair safely alongside ORS for "
            "mild stomach upset?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="arsha-mild-sitting-comfort",
        title="Sitting Comfort, Soft Fiber & Warm Sitz Support",
        sanskrit_name="Arsha Apana-Vata Support (अर्श परिचर्या)",
        dosha_focus="Vata-Pitta soothing",
        category="Digestive Health",
        target_themes=("constipation", "straining", "discomfort", "fiber", "buttermilk"),
        summary=(
            "Non-straining fiber routines, lukewarm shallow sitz baths, and cooling buttermilk "
            "to keep mild lower-bowel irritation calm."
        ),
        upchar_steps=(
            (
                "Sit in a clean shallow lukewarm plain-water bath (Avagaha Sweda / sitz bath) "
                "for 10–12 minutes once or twice daily and pat completely dry softly."
            ),
            (
                "Mix 1/2 glass fresh buttermilk (Takra) at midday lunch with roasted cumin and "
                "pinch ginger to keep digestion smooth."
            ),
            "Soak 2 washed figs overnight to ensure stools stay completely soft cleanly.",
        ),
        ahara_diet=(
            "Daily hydration plus cooked gourds, papaya, oats, and moderate sesame-oil warmth.",
            (
                "Avoid long toilet phone sitting, harsh straining, red chili pickles, and heavy "
                "alcohol."
            ),
        ),
        vihara_lifestyle=(
            (
                "Stand and walk 3 minutes every hour during desk jobs; elevate feet lightly on "
                "a low stool."
            ),
            (
                "Promptly see a doctor if you notice fresh rectal bleeding, firm painful lump, "
                "anemia, or unexplained weight change."
            ),
        ),
        caution_conditions=("pregnancy", "diabetes", "ulcer"),
        avoid_allergens=("dairy", "cumin", "ginger", "sesame"),
        prompt_suggestion=(
            "How do lukewarm sitz baths and gentle stool-softening foods ease mild lower-bowel "
            "irritation?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="shotha-ankle-heaviness",
        title="Desk & Standing Leg Heaviness Support",
        sanskrit_name="Pada-Shotha Lightness (पाद शोथ परिचर्या)",
        dosha_focus="Kapha-Vata circulation",
        category="Musculoskeletal & Joints",
        target_themes=("ankle swelling", "tired legs", "desk", "circulation", "water retention"),
        summary=(
            "Simple leg elevation, coriander-barley light fluids, and ankle pumps after "
            "long standing/desk shifts for mild dependent heaviness."
        ),
        upchar_steps=(
            (
                "Rest flat for 15 minutes in the evening with calves propped softly on 1–2 "
                "pillows above heart level."
            ),
            (
                "Sip 1 cup plain mild barley (Jau) or coriander-seed warm water mid-morning if "
                "no fluid restriction applies."
            ),
            "Perform 20 gentle ankle-circle and calf-pump flexes every hour at your desk.",
        ),
        ahara_diet=(
            (
                "Lightly cooked warm moong dal, bottle gourd, ginger-garlic moderation, and crisp "
                "greens."
            ),
            "Limit ultra-salty papads, packaged chips, and pickled foods that retain fluid.",
        ),
        vihara_lifestyle=(
            "Avoid crossing legs for long stretches; choose supportive cushioned footwear.",
            (
                "URGENT medical check needed for sudden swelling in only ONE leg, warm calf pain, "
                "or leg swelling with breathlessness/kidney/heart history."
            ),
        ),
        caution_conditions=("kidney", "hypertension", "heart", "pregnancy"),
        avoid_allergens=("coriander", "barley", "ginger", "garlic"),
        prompt_suggestion=(
            "What gentle ankle stretches and low-salt habits relieve mild evening desk-shift leg "
            "heaviness?"
        ),
    ),
    AyurvedicUpcharGuide(
        guide_id="ritucharya-monsoon-digestion",
        title="Monsoon & Weather-Shift Digestion Guard",
        sanskrit_name="Varsha-Sandhi Ritucharya (वर्षा ऋतुचर्या)",
        dosha_focus="Vata-Kapha immunity",
        category="Daily Preventive Care",
        target_themes=("monsoon", "immunity", "indigestion", "seasonal", "cold", "water"),
        summary=(
            "Seasonal Ayurvedic transition habits — freshly boiled warm ginger-coriander water "
            "and light freshly cooked food when humidity weakens gut Agni."
        ),
        upchar_steps=(
            (
                "Boil drinking water cleanly with 1/2 tsp coriander seeds + tiny crush dry "
                "ginger (Shunthi) during cool humid monsoon weeks."
            ),
            (
                "Keep kitchen hygiene strict: consume warm freshly prepared soups and khichdi "
                "rather than sitting chilled leftovers."
            ),
            "Dry damp feet completely after commuting and dust shoes/socks hygienically cleanly.",
        ),
        ahara_diet=(
            "Light moong khichdi with 1/2 tsp cow ghee, gentle garlic-pepper rasam, washed fruit.",
            (
                "Avoid raw uncovered street chutneys, cut roadside fruit, and heavy damp curd at "
                "night."
            ),
        ),
        vihara_lifestyle=(
            "Avoid daytime napping right after heavy humid lunches; stretch lightly indoors.",
            (
                "Any high fever, severe vomiting, watery diarrhea, or skin infection needs timely "
                "medical testing during monsoon season."
            ),
        ),
        caution_conditions=("ulcer", "pregnancy"),
        avoid_allergens=("ginger", "coriander", "garlic", "black pepper", "dairy"),
        prompt_suggestion=(
            "How does Ritucharya suggest adjusting warm water and freshly cooked meals during "
            "monsoon weather shifts?"
        ),
    ),
)
