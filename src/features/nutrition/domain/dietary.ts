/**
 * Diet and allergen preferences, and how they compare with what Open Food Facts publishes.
 *
 * Safety stance: OFF is a collaborative database and may be incomplete or wrong. We only
 * ever say what OFF *declares*; we never call a product "safe" or "allergen-free".
 */

/** The 14 allergens that EU law (Regulation 1169/2011, Annex II) requires labels to declare. */
export const ALLERGENS = [
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soy',
  'milk',
  'nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** OFF allergen taxonomy ids (taxonomies/food/allergens.txt). */
const OFF_ALLERGEN_TAG: Record<Allergen, string> = {
  gluten: 'en:gluten',
  crustaceans: 'en:crustaceans',
  eggs: 'en:eggs',
  fish: 'en:fish',
  peanuts: 'en:peanuts',
  soy: 'en:soybeans',
  milk: 'en:milk',
  nuts: 'en:nuts',
  celery: 'en:celery',
  mustard: 'en:mustard',
  sesame: 'en:sesame-seeds',
  sulphites: 'en:sulphur-dioxide-and-sulphites',
  lupin: 'en:lupin',
  molluscs: 'en:molluscs',
};
const ALLERGEN_BY_TAG = new Map<string, Allergen>(ALLERGENS.map((a) => [OFF_ALLERGEN_TAG[a], a]));

export const DIETS = ['omnivore', 'vegetarian', 'vegan', 'pescatarian'] as const;
export type Diet = (typeof DIETS)[number];

/** OFF ingredient analysis: 'yes' | 'no' | 'maybe' as published, null when unknown or absent. */
export type DietStatus = 'yes' | 'no' | 'maybe' | null;

export interface ProductDietaryInfo {
  /** Allergens OFF lists as ingredients (`allergens_tags`). */
  allergens: Allergen[];
  /** Allergens OFF lists as possible traces (`traces_tags`). */
  traces: Allergen[];
  vegan: DietStatus;
  vegetarian: DietStatus;
}

export const EMPTY_DIETARY_INFO: ProductDietaryInfo = { allergens: [], traces: [], vegan: null, vegetarian: null };

/** Keeps known allergens, once each, in the canonical order. */
export function normalizeAllergens(values: readonly unknown[] | null | undefined): Allergen[] {
  const set = new Set(values ?? []);
  return ALLERGENS.filter((a) => set.has(a));
}

export function normalizeDiet(value: unknown): Diet | null {
  return typeof value === 'string' && (DIETS as readonly string[]).includes(value) ? (value as Diet) : null;
}

function allergensFromTags(tags: unknown): Allergen[] {
  if (!Array.isArray(tags)) return [];
  return normalizeAllergens(tags.map((t) => (typeof t === 'string' ? ALLERGEN_BY_TAG.get(t.trim().toLowerCase()) : undefined)));
}

function statusFromAnalysis(tags: readonly string[], kind: 'vegan' | 'vegetarian'): DietStatus {
  if (tags.includes(`en:non-${kind}`)) return 'no';
  if (tags.includes(`en:maybe-${kind}`)) return 'maybe';
  if (tags.includes(`en:${kind}`)) return 'yes';
  return null;
}

/** OFF product fields → dietary info. Unknown tags are ignored; missing fields mean "not declared". */
export function parseDietaryInfo(raw: Record<string, unknown>): ProductDietaryInfo {
  const analysis = Array.isArray(raw.ingredients_analysis_tags)
    ? raw.ingredients_analysis_tags.filter((t): t is string => typeof t === 'string').map((t) => t.trim().toLowerCase())
    : [];
  const allergens = allergensFromTags(raw.allergens_tags);
  return {
    allergens,
    // A trace already listed as an ingredient adds nothing.
    traces: allergensFromTags(raw.traces_tags).filter((a) => !allergens.includes(a)),
    vegan: statusFromAnalysis(analysis, 'vegan'),
    vegetarian: statusFromAnalysis(analysis, 'vegetarian'),
  };
}

export interface DietaryCheck {
  /** The user's allergens that OFF declares as ingredients. */
  contains: Allergen[];
  /** The user's allergens that OFF declares as possible traces. */
  mayContain: Allergen[];
  /** 'no' = OFF says the product does not fit the diet; 'maybe' = OFF is not sure. */
  diet: 'no' | 'maybe' | null;
  /** True when the user declared allergens or a checkable diet, so a "nothing declared" note is useful. */
  relevant: boolean;
}

/**
 * Compares a product with the user's preferences. Pescatarian and omnivore diets cannot be
 * judged from OFF's analysis (it has no "contains meat" flag), so they never produce a warning.
 */
export function checkDietary(info: ProductDietaryInfo, prefs: { diet: Diet | null; allergens: readonly Allergen[] }): DietaryCheck {
  const mine = new Set(prefs.allergens);
  const status = prefs.diet === 'vegan' ? info.vegan : prefs.diet === 'vegetarian' ? info.vegetarian : null;
  return {
    contains: info.allergens.filter((a) => mine.has(a)),
    mayContain: info.traces.filter((a) => mine.has(a)),
    diet: status === 'no' || status === 'maybe' ? status : null,
    relevant: mine.size > 0 || prefs.diet === 'vegan' || prefs.diet === 'vegetarian',
  };
}

export function hasDietaryWarning(check: DietaryCheck): boolean {
  return check.contains.length > 0 || check.mayContain.length > 0 || check.diet != null;
}
