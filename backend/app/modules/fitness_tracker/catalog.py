"""Deterministic food nutrition estimator and allergy-aware meal plan templates."""

from __future__ import annotations

from dataclasses import dataclass

from app.modules.fitness_tracker.domain import (
    DietType,
    FoodBreakdownItem,
    GroceryCategory,
    MealType,
)


@dataclass(frozen=True, slots=True)
class FoodReferenceItem:
    keywords: tuple[str, ...]
    name: str
    default_portion: str
    grams: float
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float


@dataclass(frozen=True, slots=True)
class MealTemplate:
    meal_type: MealType
    name: str
    description: str
    diets: tuple[DietType, ...]
    tags: tuple[str, ...]
    ingredients: tuple[tuple[str, str, GroceryCategory], ...]
    instructions: str
    base_calories: int
    protein: float
    carbs: float
    fat: float
    prep_minutes: int


FOOD_CATALOG: tuple[FoodReferenceItem, ...] = (
    FoodReferenceItem(
        ("roti", "chapati", "phulka", "wheat bread"),
        "Whole Wheat Roti (Chapati)",
        "2 medium rotis",
        80.0,
        210.0,
        6.5,
        42.0,
        1.6,
        5.8,
    ),
    FoodReferenceItem(
        ("dal", "tadka", "lentil", "moong", "masoor"),
        "Dal Tadka (Cooked Lentils)",
        "1 bowl (220 g)",
        220.0,
        230.0,
        12.5,
        32.0,
        5.8,
        8.2,
    ),
    FoodReferenceItem(
        ("rice", "basmati", "jeera rice", "chawal"),
        "Steamed Basmati Rice",
        "1 cup cooked (160 g)",
        160.0,
        205.0,
        4.2,
        45.0,
        0.5,
        0.8,
    ),
    FoodReferenceItem(
        ("brown rice",),
        "Steamed Brown Rice",
        "1 cup cooked (180 g)",
        180.0,
        216.0,
        5.0,
        45.0,
        1.8,
        3.5,
    ),
    FoodReferenceItem(
        ("paneer", "cottage cheese"),
        "Grilled Paneer Cubes",
        "100 g portion",
        100.0,
        265.0,
        18.0,
        3.5,
        20.0,
        0.0,
    ),
    FoodReferenceItem(
        ("idli", "sambar"),
        "Steamed Idli with Sambar",
        "3 idlis + 1 cup sambar",
        280.0,
        310.0,
        10.5,
        56.0,
        4.2,
        6.0,
    ),
    FoodReferenceItem(
        ("dosa", "masala dosa"),
        "Masala Dosa with Chutney",
        "1 dosa",
        240.0,
        365.0,
        8.5,
        58.0,
        11.0,
        4.8,
    ),
    FoodReferenceItem(
        ("poha", "flattened rice"),
        "Vegetable Poha",
        "1 medium plate (200 g)",
        200.0,
        255.0,
        5.5,
        44.0,
        6.2,
        3.8,
    ),
    FoodReferenceItem(
        ("upma",),
        "Vegetable Rava Upma",
        "1 bowl (200 g)",
        200.0,
        260.0,
        6.8,
        41.0,
        7.4,
        3.4,
    ),
    FoodReferenceItem(
        ("khichdi",),
        "Moong Dal Khichdi",
        "1 generous bowl (260 g)",
        260.0,
        310.0,
        12.0,
        50.0,
        6.0,
        5.6,
    ),
    FoodReferenceItem(
        ("oat", "oats", "oatmeal", "porridge"),
        "Rolled Oats Bowl",
        "1 bowl (50 g dry + milk)",
        250.0,
        290.0,
        11.0,
        42.0,
        7.5,
        6.5,
    ),
    FoodReferenceItem(
        ("egg", "eggs", "omelette", "omelet", "boiled egg"),
        "Boiled / Omelette Eggs",
        "2 large eggs",
        100.0,
        155.0,
        12.6,
        1.1,
        10.8,
        0.0,
    ),
    FoodReferenceItem(
        ("chicken", "grilled chicken", "chicken breast", "tandoori"),
        "Grilled Chicken Breast",
        "150 g cooked",
        150.0,
        248.0,
        46.0,
        0.0,
        5.4,
        0.0,
    ),
    FoodReferenceItem(
        ("fish", "salmon", "rohu", "tuna"),
        "Herb-Seared Fish Fillet",
        "150 g fillet",
        150.0,
        235.0,
        33.0,
        0.0,
        10.5,
        0.0,
    ),
    FoodReferenceItem(
        ("tofu", "soya", "soy"),
        "Spiced Stir-Fried Tofu",
        "140 g serving",
        140.0,
        195.0,
        17.0,
        4.5,
        11.5,
        2.0,
    ),
    FoodReferenceItem(
        ("curd", "yogurt", "dahi", "greek yogurt", "raita"),
        "Plain Curd / Greek Yogurt",
        "1 cup (150 g)",
        150.0,
        118.0,
        10.2,
        7.4,
        5.0,
        0.0,
    ),
    FoodReferenceItem(
        ("salad", "sprout", "sprouts", "greens", "cucumber"),
        "Fresh Sprouts & Vegetable Salad",
        "1 large bowl (200 g)",
        200.0,
        135.0,
        8.2,
        19.0,
        2.4,
        6.5,
    ),
    FoodReferenceItem(
        ("banana",),
        "Medium Banana",
        "1 banana (120 g)",
        120.0,
        105.0,
        1.3,
        27.0,
        0.4,
        3.1,
    ),
    FoodReferenceItem(
        ("apple",),
        "Fresh Apple",
        "1 medium apple (180 g)",
        180.0,
        95.0,
        0.5,
        25.0,
        0.3,
        4.4,
    ),
    FoodReferenceItem(
        ("almond", "almonds", "nuts", "walnut", "peanut"),
        "Roasted Almonds / Mixed Nuts",
        "1 handful (28 g)",
        28.0,
        164.0,
        6.0,
        6.1,
        14.2,
        3.5,
    ),
    FoodReferenceItem(
        ("chai", "tea", "coffee", "latte", "espresso"),
        "Milk Chai / Coffee",
        "1 cup (200 ml)",
        200.0,
        85.0,
        3.2,
        11.0,
        2.8,
        0.0,
    ),
    FoodReferenceItem(
        ("protein shake", "whey", "smoothie"),
        "Protein Shake",
        "1 scoop in 250 ml water/milk",
        280.0,
        160.0,
        25.0,
        8.0,
        2.8,
        1.5,
    ),
)

MEAL_TEMPLATES: tuple[MealTemplate, ...] = (
    MealTemplate(
        MealType.BREAKFAST,
        "Moong Chilla with Mint Curd",
        "High-protein savory lentil crepes seasoned with ginger and coriander.",
        (DietType.BALANCED, DietType.VEGETARIAN, DietType.MEDITERRANEAN, DietType.DASH),
        ("dairy",),
        (
            ("Split yellow moong dal", "1 cup soaked", GroceryCategory.PANTRY_AND_GRAINS),
            ("Fresh spinach & coriander", "1 bunch", GroceryCategory.PRODUCE),
            ("Low-fat plain curd", "150 g", GroceryCategory.DAIRY_AND_EGGS),
            ("Ginger & cumin seeds", "1 tbsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        (
            "Blend soaked moong with ginger, fold in chopped greens, "
            "and pan-sear cleanly with minimal oil."
        ),
        390,
        22.0,
        48.0,
        10.0,
        20,
    ),
    MealTemplate(
        MealType.BREAKFAST,
        "Vegetable Oats & Chia Bowl",
        "Warm savory or lightly spiced rolled oats with toasted seeds.",
        (DietType.VEGAN, DietType.BALANCED, DietType.DASH, DietType.VEGETARIAN),
        ("oats", "gluten"),
        (
            ("Rolled oats", "60 g", GroceryCategory.PANTRY_AND_GRAINS),
            ("Carrots, peas & bell pepper", "1 cup diced", GroceryCategory.PRODUCE),
            ("Chia seeds", "1 tbsp", GroceryCategory.PANTRY_AND_GRAINS),
            ("Turmeric & black pepper", "1 tsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Sauté vegetables lightly, simmer oats in water until creamy, and top with chia.",
        360,
        13.0,
        56.0,
        9.0,
        15,
    ),
    MealTemplate(
        MealType.BREAKFAST,
        "Spinach Mushroom Herb Omelette & Avocado",
        "Low-glycemic egg scramble paired with potassium-rich greens.",
        (DietType.KETO, DietType.LOW_CARB, DietType.PALEO, DietType.MEDITERRANEAN),
        ("egg",),
        (
            ("Whole eggs", "3 large", GroceryCategory.DAIRY_AND_EGGS),
            ("Baby spinach & mushrooms", "2 cups", GroceryCategory.PRODUCE),
            ("Avocado slices", "1/2 medium", GroceryCategory.PRODUCE),
            ("Olive oil & herbs", "1 tbsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Wilting spinach and mushrooms in olive oil before folding into whisked eggs.",
        420,
        24.0,
        9.0,
        32.0,
        12,
    ),
    MealTemplate(
        MealType.LUNCH,
        "Dal Tadka, 2 Whole Wheat Rotis & Kachumber",
        "Everyday balanced thali plate rich in soluble fiber and plant protein.",
        (DietType.BALANCED, DietType.VEGETARIAN, DietType.VEGAN, DietType.DASH),
        ("wheat", "gluten"),
        (
            ("Toor / yellow lentils", "100 g dry", GroceryCategory.PANTRY_AND_GRAINS),
            ("Whole wheat atta", "120 g", GroceryCategory.PANTRY_AND_GRAINS),
            ("Cucumber, tomato & red onion", "1 large bowl", GroceryCategory.PRODUCE),
            ("Garlic, mustard seeds & cumin", "2 tsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Pressure cook lentils with turmeric, temper with garlic-cumin, and pair with hot rotis.",
        540,
        21.0,
        82.0,
        12.0,
        30,
    ),
    MealTemplate(
        MealType.LUNCH,
        "Mediterranean Grilled Chicken / Tofu Quinoa Bowl",
        "Lean protein over tri-color quinoa with olives, cucumber, and lemon dressing.",
        (DietType.MEDITERRANEAN, DietType.BALANCED, DietType.LOW_CARB),
        (),
        (
            ("Lean chicken breast or firm tofu", "160 g", GroceryCategory.PROTEINS),
            ("Cooked quinoa", "1 cup", GroceryCategory.PANTRY_AND_GRAINS),
            ("Cherry tomatoes, cucumber & olives", "1.5 cups", GroceryCategory.PRODUCE),
            ("Extra-virgin olive oil & lemon", "1.5 tbsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Grill seasoned protein thoroughly and toss over warm quinoa with crisp vegetables.",
        560,
        38.0,
        44.0,
        22.0,
        25,
    ),
    MealTemplate(
        MealType.LUNCH,
        "Cauliflower Rice Paneer & Pepper Skillet",
        "Low-carb spiced paneer stir-fry served on toasted cumin cauliflower rice.",
        (DietType.KETO, DietType.LOW_CARB, DietType.VEGETARIAN),
        ("dairy",),
        (
            ("Fresh paneer cubes", "150 g", GroceryCategory.DAIRY_AND_EGGS),
            ("Grated cauliflower", "250 g", GroceryCategory.PRODUCE),
            ("Bell peppers & zucchini", "1.5 cups", GroceryCategory.PRODUCE),
            ("Ghee or olive oil & garam masala", "1.5 tbsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Sear paneer until golden, toss peppers, and fold alongside briskly sautéed cauliflower.",
        510,
        27.0,
        14.0,
        38.0,
        20,
    ),
    MealTemplate(
        MealType.SNACK,
        "Roasted Makhana & Sprouted Moong Bowl",
        "Crunchy lotus seeds with lemon-tossed sprouted green moong.",
        (DietType.BALANCED, DietType.VEGETARIAN, DietType.VEGAN, DietType.DASH),
        (),
        (
            ("Fox nuts (makhana)", "35 g", GroceryCategory.PANTRY_AND_GRAINS),
            ("Steamed moong sprouts", "1 cup", GroceryCategory.PRODUCE),
            ("Fresh lemon & chaat spice", "1 tsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Dry-roast makhana cleanly with turmeric and serve beside lemon-kissed moong sprouts.",
        220,
        10.0,
        34.0,
        4.5,
        10,
    ),
    MealTemplate(
        MealType.SNACK,
        "Greek Yogurt Berries & Walnuts",
        "Steady-energy protein snack with omega-3 walnuts and berries.",
        (DietType.MEDITERRANEAN, DietType.LOW_CARB, DietType.KETO, DietType.VEGETARIAN),
        ("dairy", "walnut", "tree nut", "nut"),
        (
            ("Plain Greek yogurt", "150 g", GroceryCategory.DAIRY_AND_EGGS),
            ("Mixed berries", "80 g", GroceryCategory.PRODUCE),
            ("Walnut halves", "20 g", GroceryCategory.OTHER),
        ),
        "Swirl fresh berries over cold Greek yogurt and sprinkle crushed walnuts before serving.",
        245,
        16.0,
        14.0,
        14.0,
        5,
    ),
    MealTemplate(
        MealType.DINNER,
        "Herb-Baked Salmon / Tofu with Steamed Broccoli",
        "Light anti-inflammatory evening meal gentle on post-dinner glucose.",
        (
            DietType.MEDITERRANEAN,
            DietType.PALEO,
            DietType.KETO,
            DietType.LOW_CARB,
            DietType.DASH,
            DietType.BALANCED,
            DietType.VEGAN,
        ),
        ("fish", "soy"),
        (
            ("Salmon fillet or spiced tofu", "170 g", GroceryCategory.PROTEINS),
            ("Broccoli florets & green beans", "2 cups", GroceryCategory.PRODUCE),
            ("Olive oil, garlic & lemon", "1.5 tbsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Bake seasoned protein at 200°C for 16 minutes and serve with steamed greens.",
        460,
        34.0,
        14.0,
        28.0,
        22,
    ),
    MealTemplate(
        MealType.DINNER,
        "Moong Khichdi & Roasted Bottle Gourd",
        "Easily digestible fermented-spice lentil rice dinner for calm recovery.",
        (DietType.BALANCED, DietType.VEGETARIAN, DietType.VEGAN, DietType.DASH),
        (),
        (
            ("Basmati rice & yellow moong dal", "90 g combined", GroceryCategory.PANTRY_AND_GRAINS),
            ("Bottle gourd (lauki) & carrots", "200 g diced", GroceryCategory.PRODUCE),
            ("Asafoetida, cumin & coriander", "1 tsp", GroceryCategory.SPICES_AND_CONDIMENTS),
        ),
        "Simmer rice, moong, and diced vegetables softly with tempering of cumin and ginger.",
        445,
        16.5,
        74.0,
        8.5,
        25,
    ),
)


def estimate_item_nutrition(text: str) -> FoodBreakdownItem:
    """Estimate calories and macros from an item string cleanly using catalog matches."""
    cleaned = text.strip() or "Mixed Meal Item"
    lowered = cleaned.lower()
    multiplier = 1.0
    for token in lowered.split():
        if token in {"2", "two", "double"}:
            multiplier = 2.0
            break
        if token in {"half", "0.5", "1/2"}:
            multiplier = 0.5
            break

    matched: list[FoodReferenceItem] = []
    for ref in FOOD_CATALOG:
        if any(kw in lowered for kw in ref.keywords):
            matched.append(ref)

    if matched:
        primary = matched[0]
        total_grams = sum(item.grams for item in matched) * multiplier
        return FoodBreakdownItem(
            name=cleaned,
            portion=primary.default_portion if multiplier == 1.0 else f"{multiplier:g}x portion",
            grams=round(total_grams, 1),
            calories=round(sum(item.calories for item in matched) * multiplier, 1),
            protein=round(sum(item.protein for item in matched) * multiplier, 1),
            carbs=round(sum(item.carbs for item in matched) * multiplier, 1),
            fat=round(sum(item.fat for item in matched) * multiplier, 1),
            fiber=round(sum(item.fiber for item in matched) * multiplier, 1),
            provenance="deterministic_catalog",
        )

    # Balanced fallback estimate for arbitrary homemade meals when offline
    return FoodBreakdownItem(
        name=cleaned,
        portion="1 standard serving",
        grams=250.0,
        calories=round(340.0 * multiplier, 1),
        protein=round(14.0 * multiplier, 1),
        carbs=round(42.0 * multiplier, 1),
        fat=round(12.0 * multiplier, 1),
        fiber=round(5.0 * multiplier, 1),
        provenance="deterministic_estimate",
    )


def build_offline_meal_breakdown(description: str) -> tuple[str, list[FoodBreakdownItem]]:
    """Split comma/and-separated food text into detailed nutrition line items."""
    parts = [
        segment.strip()
        for chunk in description.replace(" and ", ",").replace("+", ",").split(",")
        for segment in (chunk,)
        if segment.strip()
    ]
    if not parts:
        parts = ["Balanced Home Meal"]
    items = [estimate_item_nutrition(part) for part in parts[:8]]
    title = parts[0] if len(parts) == 1 else f"{parts[0]} + {len(parts) - 1} more"
    return title[:140], items


def generate_offline_meal_plan(
    *,
    diet_type: DietType,
    target_daily_calories: int,
    duration_days: int,
    allergy_labels: tuple[str, ...] = (),
) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    """Generate multi-day meals calibrated to calorie goal and excluded allergens."""
    allergy_tokens = {
        word.strip().lower() for label in allergy_labels for word in label.replace(",", " ").split()
    }
    slots = (MealType.BREAKFAST, MealType.LUNCH, MealType.SNACK, MealType.DINNER)
    meals_out: list[dict[str, object]] = []
    grocery_map: dict[tuple[str, GroceryCategory], dict[str, object]] = {}

    for day in range(1, duration_days + 1):
        day_templates: list[MealTemplate] = []
        for idx, slot in enumerate(slots):
            candidates = [
                tpl
                for tpl in MEAL_TEMPLATES
                if tpl.meal_type is slot
                and (diet_type in tpl.diets or diet_type is DietType.BALANCED)
                and not any(tag in allergy_tokens for tag in tpl.tags)
            ]
            if not candidates:
                candidates = [
                    tpl
                    for tpl in MEAL_TEMPLATES
                    if tpl.meal_type is slot and not any(tag in allergy_tokens for tag in tpl.tags)
                ] or [tpl for tpl in MEAL_TEMPLATES if tpl.meal_type is slot]
            chosen = candidates[(day + idx - 1) % len(candidates)]
            day_templates.append(chosen)

        raw_day_cals = max(sum(tpl.base_calories for tpl in day_templates), 1)
        scale = min(max(target_daily_calories / raw_day_cals, 0.7), 1.6)

        for sort_idx, tpl in enumerate(day_templates):
            scaled_cals = round(tpl.base_calories * scale)
            meals_out.append(
                {
                    "day_number": day,
                    "meal_type": tpl.meal_type.value,
                    "name": tpl.name,
                    "description": tpl.description,
                    "ingredients": [
                        {"name": ing_name, "quantity": qty, "category": cat.value}
                        for ing_name, qty, cat in tpl.ingredients
                    ],
                    "instructions": tpl.instructions,
                    "calories": scaled_cals,
                    "protein_grams": round(tpl.protein * scale, 1),
                    "carbs_grams": round(tpl.carbs * scale, 1),
                    "fat_grams": round(tpl.fat * scale, 1),
                    "prep_minutes": tpl.prep_minutes,
                    "sort_order": sort_idx,
                }
            )
            for ing_name, qty, cat in tpl.ingredients:
                key = (ing_name, cat)
                if key not in grocery_map:
                    grocery_map[key] = {
                        "name": ing_name,
                        "quantity": qty,
                        "category": cat.value,
                        "days": [day],
                    }
                else:
                    days_list = grocery_map[key]["days"]
                    assert isinstance(days_list, list)
                    if day not in days_list:
                        days_list.append(day)

    grocery_out = [
        {**entry, "sort_order": idx}
        for idx, entry in enumerate(
            sorted(grocery_map.values(), key=lambda x: (str(x["category"]), str(x["name"])))
        )
    ]
    return meals_out, grocery_out
