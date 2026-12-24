/**
 * Pantry at home (FITGYMNESS_MASTER §5.5 "pantry inventory with user-entered expiry dates", §5.6
 * "pantry subtraction"): what the user has in the cupboard, fridge or freezer, with an optional
 * quantity and an optional date they typed from the package. The app only reminds them of that
 * date; it never judges whether a food is still safe to eat.
 *
 * Quantities use the shopping list units (g / ml / pieces) so the two lists can talk to each
 * other: bought items move into the pantry, and what the pantry already has is subtracted when a
 * recipe or the week's plan is sent to the shopping list.
 */
import { parseDecimalInput } from '@/lib/units';

import { addDays, isDateKey } from './dates';
import {
  AMOUNT_MAX,
  shoppingKey,
  toStoredQuantity,
  displayQuantity,
  SHOPPING_NAME_MAX,
  type InputUnit,
  type ShoppingAddition,
  type ShoppingCategory,
  type ShoppingItem,
  type ShoppingUnit,
} from './shopping';

export const PANTRY_NAME_MAX = SHOPPING_NAME_MAX;
export const PANTRY_ITEMS_MAX = 500;
/** "Use soon": the date is today or within this many days (or already past). */
export const PANTRY_SOON_DAYS = 3;
/** A typed date may be up to a year in the past (already expired) and up to 10 years ahead. */
export const EXPIRY_PAST_DAYS = 366;
export const EXPIRY_FUTURE_DAYS = 3660;

export const PANTRY_LOCATIONS = ['pantry', 'fridge', 'freezer'] as const;
export type PantryLocation = (typeof PANTRY_LOCATIONS)[number];
export const isPantryLocation = (v: unknown): v is PantryLocation => PANTRY_LOCATIONS.includes(v as PantryLocation);

export interface PantryItem {
  id: string;
  name: string;
  amount: number | null;
  unit: ShoppingUnit | null;
  location: PantryLocation;
  /** YYYY-MM-DD typed by the user, or null. */
  expiresOn: string | null;
  updatedAt: string;
}

/** What is stored for a new or edited item: amount and unit are both null, or both set. */
export interface PantryValue {
  name: string;
  amount: number | null;
  unit: ShoppingUnit | null;
  location: PantryLocation;
  expiresOn: string | null;
}

const round = (v: number, d: number) => Math.round(Number((v * 10 ** d).toPrecision(12))) / 10 ** d;
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Year, month, day of a YYYY-MM-DD key. */
const parts = (k: string): [number, number, number] => [Number(k.slice(0, 4)), Number(k.slice(5, 7)), Number(k.slice(8, 10))];

/** Whole days from `from` to `to` (both YYYY-MM-DD), calendar based. */
export function daysUntil(from: string, to: string): number {
  const utc = (k: string) => {
    const [y, m, d] = parts(k);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

const isRealDate = (y: number, m: number, d: number) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};
const key = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export type ExpiryError = 'invalidDate' | 'outOfRange';

/**
 * A typed date, day first: "17/12/2026", "17/12/26", "17-12" or "17.12" ('/', '-', '.' or spaces).
 * Without a year it is the next such date: this year, or next year if this year's was more than
 * 60 days ago (so "3/1" typed in December is next January). Empty → no date.
 */
export function parseExpiryInput(raw: string, today: string): { ok: true; value: string | null } | { ok: false; error: ExpiryError } {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };
  const m = /^(\d{1,2})\s*[/.\-\s]\s*(\d{1,2})(?:\s*[/.\-\s]\s*(\d{2}|\d{4}))?$/.exec(text);
  if (!m) return { ok: false, error: 'invalidDate' };
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const thisYear = Number(today.slice(0, 4));
  let y: number;
  if (m[3] == null) {
    y = thisYear;
    if (isRealDate(y, mo, d) && daysUntil(today, key(y, mo, d)) < -60) y += 1;
    // 29/2 typed in a year without it: look for the next leap year inside the range.
    if (!isRealDate(y, mo, d) && mo === 2 && d === 29) while (!isRealDate(y, mo, d) && y < thisYear + 8) y += 1;
  } else y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (!isRealDate(y, mo, d)) return { ok: false, error: 'invalidDate' };
  const value = key(y, mo, d);
  const days = daysUntil(today, value);
  if (days < -EXPIRY_PAST_DAYS || days > EXPIRY_FUTURE_DAYS) return { ok: false, error: 'outOfRange' };
  return { ok: true, value };
}

/** The edit form's text for a stored date: "17/12/2026". */
export function expiryInputText(expiresOn: string | null): string {
  if (!expiresOn || !isDateKey(expiresOn)) return '';
  const [y, m, d] = parts(expiresOn);
  return `${d}/${m}/${y}`;
}

export type ExpiryStatus = { kind: 'none' } | { kind: 'expired' | 'today' | 'soon' | 'later'; days: number };

/** Where a date stands from `today`: past, today, within 3 days, or later. */
export function expiryStatus(expiresOn: string | null, today: string): ExpiryStatus {
  if (!expiresOn || !isDateKey(expiresOn)) return { kind: 'none' };
  const days = daysUntil(today, expiresOn);
  if (days < 0) return { kind: 'expired', days: -days };
  if (days === 0) return { kind: 'today', days: 0 };
  if (days <= PANTRY_SOON_DAYS) return { kind: 'soon', days };
  return { kind: 'later', days };
}

const useSoon = (item: Pick<PantryItem, 'expiresOn'>, today: string) => {
  const s = expiryStatus(item.expiresOn, today);
  return s.kind === 'expired' || s.kind === 'today' || s.kind === 'soon';
};

/** Quick dates for the form: in 3 days, a week, a month. */
export function quickExpiryDates(today: string): { key: 'days3' | 'week' | 'month'; date: string }[] {
  const [y, m, d] = parts(today);
  // Same day next month, or the month's last day (31/1 → 28/2 or 29/2).
  const nm = m === 12 ? 1 : m + 1;
  const ny = m === 12 ? y + 1 : y;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return [
    { key: 'days3', date: addDays(today, 3) },
    { key: 'week', date: addDays(today, 7) },
    { key: 'month', date: key(ny, nm, Math.min(d, last)) },
  ];
}

export interface PantryInput {
  name: string;
  amount: string;
  unit: InputUnit;
  location: PantryLocation;
  expiry: string;
}
export type PantryField = 'name' | 'amount' | 'expiry';
export type PantryError = 'required' | 'tooLong' | 'invalidNumber' | 'tooLarge' | ExpiryError;

/** Name required (≤ 80); quantity optional (> 0, ≤ 100 kg / 100 l / 999 pieces); date optional. */
export function validatePantryInput(
  input: PantryInput,
  today: string,
): { ok: true; value: PantryValue } | { ok: false; errors: Partial<Record<PantryField, PantryError>> } {
  const errors: Partial<Record<PantryField, PantryError>> = {};
  const name = clean(input.name);
  if (name === '') errors.name = 'required';
  else if (name.length > PANTRY_NAME_MAX) errors.name = 'tooLong';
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
  const expiry = parseExpiryInput(input.expiry, today);
  if (!expiry.ok) errors.expiry = expiry.error;
  if (Object.keys(errors).length > 0 || !expiry.ok) return { ok: false, errors };
  return { ok: true, value: { name, amount: quantity?.amount ?? null, unit: quantity?.unit ?? null, location: input.location, expiresOn: expiry.value } };
}

/** The edit form for an item (quantity shown in kg / l when large). */
export function pantryInputFromItem(item: Pick<PantryItem, 'name' | 'amount' | 'unit' | 'location' | 'expiresOn'> | null, numberText: (n: number) => string): PantryInput {
  if (!item) return { name: '', amount: '', unit: 'unit', location: 'pantry', expiry: '' };
  const base = { name: item.name, location: item.location, expiry: expiryInputText(item.expiresOn) };
  if (item.amount == null || item.unit == null) return { ...base, amount: '', unit: 'unit' };
  const shown = displayQuantity(item.amount, item.unit);
  return { ...base, amount: numberText(shown.amount), unit: shown.unit };
}

export interface PantrySection {
  /** 'soon': dated today, within 3 days or already past, whatever the place. */
  key: 'soon' | PantryLocation;
  items: PantryItem[];
}

/** "Use soon" first (oldest date first), then each place by name. */
export function pantrySections(items: readonly PantryItem[], today: string, language: string): PantrySection[] {
  const byName = (a: PantryItem, b: PantryItem) => a.name.localeCompare(b.name, language, { sensitivity: 'base' }) || a.id.localeCompare(b.id);
  const sections: PantrySection[] = [];
  const soon = items.filter((i) => useSoon(i, today)).sort((a, b) => (a.expiresOn as string).localeCompare(b.expiresOn as string) || byName(a, b));
  if (soon.length) sections.push({ key: 'soon', items: soon });
  for (const l of PANTRY_LOCATIONS) {
    const list = items.filter((i) => i.location === l && !useSoon(i, today)).sort(byName);
    if (list.length) sections.push({ key: l, items: list });
  }
  return sections;
}

/** Plan for adding to the pantry: which items grow, which are new. */
export interface PantryAddPlan {
  updates: { id: string; amount: number }[];
  inserts: PantryValue[];
}

const addAmounts = (a: number, b: number, unit: ShoppingUnit) => Math.min(AMOUNT_MAX[unit], round(a + b, 1));

/**
 * Merges new items into the pantry. An item joins one with the same name, place and kind of
 * unit only when neither has a date (two packs with different dates stay apart, so the earlier
 * date is not lost). Quantities add up; two items without quantity stay one; a quantity never
 * joins an item without one.
 */
export function planPantryAdd(existing: readonly Pick<PantryItem, 'id' | 'name' | 'amount' | 'unit' | 'location' | 'expiresOn'>[], additions: readonly PantryValue[]): PantryAddPlan {
  const updates = new Map<string, number>();
  const inserts: PantryValue[] = [];
  const same = (a: { name: string; unit: ShoppingUnit | null; location: PantryLocation; expiresOn: string | null }, b: PantryValue) =>
    a.expiresOn == null && b.expiresOn == null && a.location === b.location && a.unit === b.unit && shoppingKey(a.name) === shoppingKey(b.name);
  for (const add of additions) {
    const target = existing.find((e) => same(e, add));
    if (target) {
      if (target.amount != null && add.amount != null && add.unit) updates.set(target.id, addAmounts(updates.get(target.id) ?? target.amount, add.amount, add.unit));
      continue;
    }
    const pending = inserts.find((i) => same(i, add));
    if (pending) {
      if (pending.amount != null && add.amount != null && add.unit) pending.amount = addAmounts(pending.amount, add.amount, add.unit);
      continue;
    }
    inserts.push({ ...add });
  }
  return { updates: [...updates].map(([id, amount]) => ({ id, amount })), inserts };
}

/** Where a bought product usually goes. Household products (cleaning etc.) are not food: null. */
export function locationForCategory(category: ShoppingCategory): PantryLocation | null {
  if (category === 'household') return null;
  if (category === 'frozen') return 'freezer';
  if (category === 'dairyEggs' || category === 'meatFish') return 'fridge';
  return 'pantry';
}

/** Bought shopping items → pantry items (no date: the user adds it if they want). */
export function pantryFromBought(items: readonly Pick<ShoppingItem, 'id' | 'name' | 'amount' | 'unit' | 'category' | 'checked'>[]): { ids: string[]; values: PantryValue[]; skipped: number } {
  const ids: string[] = [];
  const values: PantryValue[] = [];
  let skipped = 0;
  for (const i of items) {
    if (!i.checked) continue;
    const location = locationForCategory(i.category);
    if (!location) {
      skipped += 1;
      continue;
    }
    ids.push(i.id);
    values.push({ name: i.name, amount: i.amount, unit: i.unit, location, expiresOn: null });
  }
  return { ids, values, skipped };
}

/** A finished pantry item back on the shopping list (no quantity: the user decides how much). */
export function shoppingFromPantry(item: Pick<PantryItem, 'name' | 'location'>): ShoppingAddition {
  return { name: item.name, amount: null, unit: null, category: item.location === 'freezer' ? 'frozen' : 'other' };
}

export interface PantryCover {
  /** What still goes to the list, or null when the pantry already has enough. */
  addition: ShoppingAddition | null;
  /** What the pantry has for it: an amount in the line's unit, `null` amount for "some", or null for nothing. */
  have: { amount: number | null; unit: ShoppingUnit | null } | null;
}

/**
 * Subtracts what the pantry has from lines going to the shopping list (same order as given).
 * A line uses pantry items with the same name and the same kind of unit (summed), each
 * gram counted once across lines. A pantry item without quantity means "I have some": the line
 * is skipped only when no measured item matched. Items whose date has passed do not count.
 */
export function subtractPantry(additions: readonly ShoppingAddition[], pantry: readonly PantryItem[], today: string): PantryCover[] {
  const available = new Map<string, number>();
  const some = new Set<string>();
  for (const p of pantry) {
    const s = expiryStatus(p.expiresOn, today);
    if (s.kind === 'expired') continue;
    const k = shoppingKey(p.name);
    if (p.amount != null && p.unit) available.set(`${k}|${p.unit}`, round((available.get(`${k}|${p.unit}`) ?? 0) + p.amount, 1));
    else some.add(k);
  }
  return additions.map((a) => {
    const k = shoppingKey(a.name);
    if (a.amount != null && a.unit) {
      const slot = `${k}|${a.unit}`;
      const avail = available.get(slot) ?? 0;
      if (avail > 0) {
        const used = Math.min(avail, a.amount);
        available.set(slot, round(avail - used, 1));
        const rest = round(a.amount - used, 1);
        return { addition: rest > 0 ? { ...a, amount: rest } : null, have: { amount: used, unit: a.unit } };
      }
    }
    if (some.has(k)) return { addition: null, have: { amount: null, unit: null } };
    return { addition: a, have: null };
  });
}

export interface CookOption {
  recipeId: string;
  name: string;
  total: number;
  /** Ingredients (by name) found in the pantry, quantities ignored. */
  have: number;
  missing: string[];
  /** Uses something to eat soon (its date is today or within PANTRY_SOON_DAYS). */
  usesSoon: boolean;
}

/**
 * "Cook with what you have": recipes ranked by how many of their ingredients are at home
 * (same name rule as the pantry subtraction; items past their date do not count). Only recipes
 * with at least one ingredient at home are listed; fewest missing first, then those that use
 * something to eat soon, then by name. Quantities are not checked: it is a suggestion.
 */
export function cookWithPantry(
  recipes: readonly { id: string; name: string; ingredients: readonly { name: string }[] }[],
  pantry: readonly PantryItem[],
  today: string,
  language: string,
): CookOption[] {
  const fresh = pantry.filter((p) => expiryStatus(p.expiresOn, today).kind !== 'expired');
  const atHome = new Set(fresh.map((p) => shoppingKey(p.name)));
  const soon = new Set(fresh.filter((p) => useSoon(p, today)).map((p) => shoppingKey(p.name)));
  const out: CookOption[] = [];
  for (const r of recipes) {
    const names = [...new Map(r.ingredients.map((i) => [shoppingKey(i.name), i.name.trim()])).entries()];
    if (names.length === 0) continue;
    const have = names.filter(([k]) => atHome.has(k));
    if (have.length === 0) continue;
    out.push({
      recipeId: r.id,
      name: r.name,
      total: names.length,
      have: have.length,
      missing: names.filter(([k]) => !atHome.has(k)).map(([, n]) => n),
      usesSoon: have.some(([k]) => soon.has(k)),
    });
  }
  const collator = new Intl.Collator(language, { sensitivity: 'base' });
  return out.sort((a, b) => a.missing.length - b.missing.length || Number(b.usesSoon) - Number(a.usesSoon) || collator.compare(a.name, b.name));
}

export interface PantryUse {
  itemId: string;
  name: string;
  /** Amount before and after, in the item's unit (grams). `after` 0 = used up. */
  before: number;
  after: number;
  unit: ShoppingUnit;
}

/**
 * What cooking `servings` of a recipe takes from the pantry (session 76, "Restar de la despensa").
 * Only measured items in grams with the same name as an ingredient (shoppingKey) and not past their
 * date are used, those with the earliest date first. Items without a quantity ("I have some") and
 * other units are left alone. Nothing is applied here: the user confirms the list first.
 */
export function pantryUsage(
  ingredients: readonly { name: string; amountG: number }[],
  recipeServings: number,
  servings: number,
  pantry: readonly PantryItem[],
  today: string,
): PantryUse[] {
  const factor = servings / Math.max(1, recipeServings);
  const left = new Map<string, number>();
  const uses = new Map<string, PantryUse>();
  const byDate = [...pantry]
    .filter((p) => p.amount != null && p.amount > 0 && p.unit === 'g' && expiryStatus(p.expiresOn, today).kind !== 'expired')
    .sort((a, b) => (a.expiresOn ?? '9999-12-31').localeCompare(b.expiresOn ?? '9999-12-31') || a.name.localeCompare(b.name));
  for (const ing of ingredients) {
    let need = round(ing.amountG * factor, 1);
    const key = shoppingKey(ing.name);
    for (const p of byDate) {
      if (need <= 0) break;
      if (shoppingKey(p.name) !== key) continue;
      const have = left.get(p.id) ?? (p.amount as number);
      if (have <= 0) continue;
      const take = Math.min(have, need);
      const after = round(have - take, 1);
      left.set(p.id, after);
      need = round(need - take, 1);
      uses.set(p.id, { itemId: p.id, name: p.name, before: p.amount as number, after, unit: 'g' });
    }
  }
  return [...uses.values()];
}
