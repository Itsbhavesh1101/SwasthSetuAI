export type GoalChoice =
  "weight_loss" | "build_muscle" | "maintain_health" | "manage_spikes" | "heart_health";

export type DietType =
  "balanced" | "mediterranean" | "low_carb" | "keto" | "dash" | "vegetarian" | "vegan" | "paleo";

export type IntensityChoice = "gentle" | "balanced" | "aggressive";
export type CaffeineSensitivity = "low" | "normal" | "high";
export type GlucoseUnit = "mg/dL" | "mmol/L";
export type MeasurementSystem = "metric" | "imperial";

export type FitnessEntryType =
  "food" | "exercise" | "water" | "check_in" | "vitals" | "glucose" | "insulin" | "meds";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type FitnessProfile = {
  goal_choice: GoalChoice;
  diet_preference: DietType;
  intensity_choice: IntensityChoice;
  target_weight_kg: number | null;
  activity_multiplier: number | null;
  water_goal_ml: number;
  step_goal: number;
  glucose_unit: GlucoseUnit;
  measurement_system: MeasurementSystem;
  caffeine_sensitivity: CaffeineSensitivity;
  bedtime_hour: number;
  custom_calorie_goal: number | null;
};

export type NutritionGoals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
};

export type CaffeineLimitSummary = {
  limit_mg: number;
  general_max_mg: number;
  cutoff_hour: number;
  bedtime_hour: number;
  has_caution_context: boolean;
  caution_conditions: string[];
  reasons: string[];
};

export type MetabolicOverview = {
  weight_kg: number | null;
  height_cm: number | null;
  age_years: number | null;
  administrative_sex: string | null;
  pregnancy_status: string | null;
  bmi: number | null;
  bmr: number | null;
  tdee: number | null;
  activity_multiplier: number;
  goals: NutritionGoals | null;
  caffeine_limit: CaffeineLimitSummary | null;
};

export type DailyTotals = {
  calories: number;
  protein_grams: number;
  carbs_grams: number;
  fat_grams: number;
  fiber_grams: number;
};

export type DailyWellness = {
  sleep_hours: number | null;
  sleep_quality: number | null;
  stress_level: number | null;
  steps: number;
  step_goal: number;
  water_ml: number;
  water_goal_ml: number;
  exercise_minutes: number;
  caffeine_mg: number;
};

export type FoodBreakdownItem = {
  name: string;
  portion: string | null;
  grams: number | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  provenance: string;
};

export type FitnessEntry = {
  entry_id: string;
  patient_id: string;
  local_date: string;
  measured_at: string;
  entry_type: FitnessEntryType;
  title: string;
  meal_type: MealType | null;
  notes: string | null;
  photo_id: string | null;
  calories: number | null;
  protein_grams: number | null;
  carbs_grams: number | null;
  fat_grams: number | null;
  fiber_grams: number | null;
  exercise_type: string | null;
  exercise_duration_minutes: number | null;
  water_ml: number | null;
  sleep_hours: number | null;
  sleep_quality: number | null;
  stress_level: number | null;
  steps: number | null;
  glucose_value: number | null;
  glucose_reading_type: string | null;
  insulin_units: number | null;
  insulin_type: string | null;
  medication_name: string | null;
  medication_dosage: string | null;
  weight_kg: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  a1c_value: number | null;
  metadata: Record<string, unknown>;
  created_at: string | null;
};

export type ClinicalContextSummary = {
  allergies: string[];
  conditions: string[];
  medications: string[];
};

export type FitnessDayOverview = {
  local_date: string;
  today: string;
  profile: FitnessProfile;
  metabolic: MetabolicOverview;
  totals: DailyTotals;
  wellness: DailyWellness;
  entries: FitnessEntry[];
  logged_dates: string[];
  clinical_context: ClinicalContextSummary;
  ai_consent_active: boolean;
  ai_configured: boolean;
  notice_version: string;
  scope: string[];
};

export type SnapMealAnalysis = {
  meal_name: string;
  meal_type: MealType | null;
  confidence: number;
  source: string;
  items: FoodBreakdownItem[];
};

export type MealIngredient = {
  name: string;
  quantity: string;
  category: string;
};

export type FitnessMeal = {
  meal_id: string;
  day_number: number;
  meal_type: MealType;
  name: string;
  description: string;
  ingredients: MealIngredient[];
  instructions: string;
  calories: number;
  protein_grams: number;
  carbs_grams: number;
  fat_grams: number;
  prep_minutes: number;
  sort_order: number;
};

export type FitnessGroceryItem = {
  item_id: string;
  meal_plan_id: string;
  name: string;
  quantity: string;
  category: string;
  days: number[];
  is_checked: boolean;
  sort_order: number;
};

export type FitnessMealPlan = {
  plan_id: string;
  name: string;
  diet_type: DietType;
  duration_days: number;
  target_daily_calories: number;
  macro_ratios: Record<string, number>;
  meals: FitnessMeal[];
  grocery_items: FitnessGroceryItem[];
  created_at: string;
};
