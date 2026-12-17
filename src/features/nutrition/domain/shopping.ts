/**
 * Shopping list (FITGYMNESS_MASTER §5.6 "smart shopping list", first slice): manual items with an
 * optional quantity, categories, bought checkboxes, and ingredients added from "Mis recetas"
 * (scaled to the servings chosen). The same product added twice is merged into one line when the
 * quantities can be added up honestly (same kind of unit). No prices: estimates come later and
 * must be labelled; nothing here invents a price.
 */
import { parseDecimalInput } from '@/lib/units';

import type { RecipeIngredient } from './recipes';

export const SHOPPING_NAME_MAX = 80;
export const SHOPPING_ITEMS_MAX = 300;

export const SHOPPING_CATEGORIES = ['produce', 'meatFish', 'dairyEggs', 'bakery', 'pantry', 'frozen', 'drinks', 'household', 'other'] as const;
export type ShoppingCategory = (typeof SHOPPING_CATEGORIES)[number];

/** Stored units: grams, millilitres or pieces. A missing quantity has no unit. */
export const SHOPPING_UNITS = ['g', 'ml', 'unit'] as const;
export type ShoppingUnit = (typeof SHOPPING_UNITS)[number];
/** Units the user can type in. */
export const INPUT_UNITS = ['g', 'kg', 'ml', 'l', 'unit'] as const;
export type InputUnit = (typeof INPUT_UNITS)[number];

/** Largest stored quantity per unit: 100 kg, 100 l, 999 pieces. */
export const AMOUNT_MAX: Record<ShoppingUnit, number> = { g: 100_000, ml: 100_000, unit: 999 };

export interface ShoppingItem {
  id: string;
  name: string;
  amount: number | null;
  unit: ShoppingUnit | null;
  category: ShoppingCategory;
  checked: boolean;
  updatedAt: string;
}

/** A line to add: amount and unit are both null, or both set. */
export interface ShoppingAddition {
  name: string;
  amount: number | null;
  unit: ShoppingUnit | null;
  category: ShoppingCategory;
}

const round = (v: number, d: number) => Math.round(Number((v * 10 ** d).toPrecision(12))) / 10 ** d;
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

export const isShoppingCategory = (v: unknown): v is ShoppingCategory => SHOPPING_CATEGORIES.includes(v as ShoppingCategory);
export const isShoppingUnit = (v: unknown): v is ShoppingUnit => SHOPPING_UNITS.includes(v as ShoppingUnit);

/** Same product, ignoring case, accents and spacing ("Tomates " = "tomates"). */
export function shoppingKey(name: string): string {
  return clean(name).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
}

/** Typed quantity → stored unit (kg → g, l → ml), one decimal at most. */
export function toStoredQuantity(amount: number, unit: InputUnit): { amount: number; unit: ShoppingUnit } {
  if (unit === 'kg') return { amount: round(amount * 1000, 1), unit: 'g' };
  if (unit === 'l') return { amount: round(amount * 1000, 1), unit: 'ml' };
  return { amount: round(amount, 1), unit };
}

/** Stored quantity → what to show: 1000 g or more as kg, 1000 ml or more as l. */
export function displayQuantity(amount: number, unit: ShoppingUnit): { amount: number; unit: InputUnit } {
  if (unit === 'g' && amount >= 1000) return { amount: round(amount / 1000, 3), unit: 'kg' };
  if (unit === 'ml' && amount >= 1000) return { amount: round(amount / 1000, 3), unit: 'l' };
  return { amount, unit };
}

export interface ShoppingInput {
  name: string;
  amount: string;
  unit: InputUnit;
  category: ShoppingCategory;
}
export type ShoppingField = 'name' | 'amount';
export type ShoppingError = 'required' | 'tooLong' | 'invalidNumber' | 'tooLarge';

/** Name required (≤ 80); quantity optional (> 0, ≤ 100 kg / 100 l / 999 pieces). */
export function validateShoppingInput(
  input: ShoppingInput,
): { ok: true; value: ShoppingAddition } | { ok: false; errors: Partial<Record<ShoppingField, ShoppingError>> } {
  const errors: Partial<Record<ShoppingField, ShoppingError>> = {};
  const name = clean(input.name);
  if (name === '') errors.name = 'required';
  else if (name.length > SHOPPING_NAME_MAX) errors.name = 'tooLong';
  let quantity: { amount: number; unit: ShoppingUnit } | null = null;
  if (input.amount.trim() !== '') {
    const v = parseDecimalInput(input.amount);
    if (v == null || v <= 0) errors.amount = 'invalidNumber';
    else {
      quantity = toStoredQuantity(v, input.unit);
      if (quantity.amount <= 0) errors.amount = 'invalidNumber';
      else if (quantity.amount > AMOUNT_MAX[quantity.unit]) errors.amount = 'tooLarge';
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, amount: quantity?.amount ?? null, unit: quantity?.unit ?? null, category: input.category } };
}

/** The edit form for an item (quantity shown in kg / l when large). */
export function inputFromItem(item: Pick<ShoppingItem, 'name' | 'amount' | 'unit' | 'category'> | null, numberText: (n: number) => string): ShoppingInput {
  if (!item) return { name: '', amount: '', unit: 'unit', category: 'other' };
  if (item.amount == null || item.unit == null) return { name: item.name, amount: '', unit: 'unit', category: item.category };
  const shown = displayQuantity(item.amount, item.unit);
  return { name: item.name, amount: numberText(shown.amount), unit: shown.unit, category: item.category };
}

/** Plan for adding lines to the list: which items grow, which lines are new. */
export interface AddPlan {
  updates: { id: string; amount: number }[];
  inserts: ShoppingAddition[];
}

const sameUnit = (a: ShoppingUnit | null, b: ShoppingUnit | null) => a === b;
const addAmounts = (a: number | null, b: number | null, unit: ShoppingUnit | null) => (a == null || b == null || unit == null ? null : Math.min(AMOUNT_MAX[unit], round(a + b, 1)));

/**
 * Merges additions into the list. A line joins a pending (not bought) item with the same name
 * and the same kind of unit: quantities add up; two lines without quantity stay one line. A
 * quantity never joins a line without one (that sum would be made up): they stay separate.
 * New lines reuse the category the product had before, when the list has it (bought or not).
 */
export function planAdd(existing: readonly Pick<ShoppingItem, 'id' | 'name' | 'amount' | 'unit' | 'category' | 'checked'>[], additions: readonly ShoppingAddition[]): AddPlan {
  const updates = new Map<string, number>();
  const inserts: ShoppingAddition[] = [];
  const knownCategory = new Map<string, ShoppingCategory>();
  for (const e of existing) if (e.category !== 'other' && !knownCategory.has(shoppingKey(e.name))) knownCategory.set(shoppingKey(e.name), e.category);
  for (const add of additions) {
    const key = shoppingKey(add.name);
    const target = existing.find((e) => !e.checked && shoppingKey(e.name) === key && sameUnit(e.unit, add.unit));
    if (target) {
      if (target.amount != null) updates.set(target.id, addAmounts(updates.get(target.id) ?? target.amount, add.amount, add.unit) as number);
      continue;
    }
    const pending = inserts.find((i) => shoppingKey(i.name) === key && sameUnit(i.unit, add.unit));
    if (pending) {
      pending.amount = addAmounts(pending.amount, add.amount, add.unit);
      continue;
    }
    const category = add.category === 'other' ? (knownCategory.get(key) ?? 'other') : add.category;
    inserts.push({ ...add, category });
  }
  return { updates: [...updates].map(([id, amount]) => ({ id, amount })), inserts };
}

/**
 * Lines for a recipe's ingredients at `servings` servings (the recipe makes `recipeServings`):
 * raw grams scaled and rounded to whole grams (at least 1 g). Excluded ingredient ids are skipped.
 */
export function additionsFromRecipe(
  ingredients: readonly Pick<RecipeIngredient, 'id' | 'name' | 'amountG'>[],
  recipeServings: number,
  servings: number,
  excluded: ReadonlySet<string> = new Set(),
): ShoppingAddition[] {
  const factor = servings / Math.max(1, recipeServings);
  return ingredients
    .filter((i) => !excluded.has(i.id))
    .map((i) => ({ name: clean(i.name).slice(0, SHOPPING_NAME_MAX), amount: Math.min(AMOUNT_MAX.g, Math.max(1, Math.round(i.amountG * factor))), unit: 'g' as const, category: 'other' as const }));
}

export interface ShoppingSection {
  /** A category for pending items; 'bought' for the items already ticked. */
  key: ShoppingCategory | 'bought';
  items: ShoppingItem[];
}

/** Pending items by category (fixed order, by name inside), then the bought ones by name. */
export function shoppingSections(items: readonly ShoppingItem[], language: string): ShoppingSection[] {
  const byName = (a: ShoppingItem, b: ShoppingItem) => a.name.localeCompare(b.name, language, { sensitivity: 'base' }) || a.id.localeCompare(b.id);
  const sections: ShoppingSection[] = [];
  for (const c of SHOPPING_CATEGORIES) {
    const list = items.filter((i) => !i.checked && i.category === c).sort(byName);
    if (list.length) sections.push({ key: c, items: list });
  }
  const bought = items.filter((i) => i.checked).sort(byName);
  if (bought.length) sections.push({ key: 'bought', items: bought });
  return sections;
}

export const BUY_SERVINGS_MIN = 0.5;
export const BUY_SERVINGS_MAX = 200;

/** Servings to shop for ("8" or "2,5"): 0,5 – 200, two decimals at most. */
export function parseServingsToBuy(raw: string): number | null {
  const v = parseDecimalInput(raw);
  if (v == null || v < BUY_SERVINGS_MIN || v > BUY_SERVINGS_MAX) return null;
  return round(v, 2);
}
