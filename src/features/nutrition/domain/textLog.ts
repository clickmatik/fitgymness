/**
 * "Escribe lo que has comido" (session 72): turns free text such as
 * "150 g de arroz cocido, 2 huevos y un plátano" into diary rows the user reviews before saving.
 * Rule-based and on-device (no AI, no network). It never invents amounts: grams are only filled
 * when the text gives grams/ml/kg, or a piece count of one of the user's own foods with a usual
 * serving; anything else asks the user. Values come from Ciqual or the user's own foods.
 */
import { foodName, normalizeForSearch, per100gForDiary, searchBasicFoods, type CiqualFood } from './basicFoods';
import { filterCustomFoods, type CustomFood } from './customFoods';
import type { ValidEntry } from './entryForm';
import { scalePer100g } from './nutrients';
import type { EntryOrigin, MealType, Nutrients } from './types';

export type TextUnit = 'g' | 'ml' | 'piece';

export interface ParsedItem {
  /** The piece of text this item came from, as typed. */
  text: string;
  quantity: number | null;
  unit: TextUnit | null;
  /** Words left to look up. */
  query: string;
}

export type FoodCandidate = { kind: 'ciqual'; food: CiqualFood } | { kind: 'custom'; food: CustomFood };

export interface TextLogRow {
  item: ParsedItem;
  candidates: FoodCandidate[];
  /** Index into candidates, or null when nothing matched. */
  chosen: number | null;
  /** Grams eaten as text for the form ('' = the user must type it). */
  grams: string;
  include: boolean;
}

export const MAX_TEXT_LENGTH = 600;
export const MAX_ITEMS = 15;
const MAX_CANDIDATES = 4;
const MAX_GRAMS = 5000;

const NUMBER_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  a: 1, an: 1, one: 1, half: 0.5, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const UNITS: Record<string, { unit: TextUnit; factor: number }> = {
  g: { unit: 'g', factor: 1 }, gr: { unit: 'g', factor: 1 }, grs: { unit: 'g', factor: 1 }, gramo: { unit: 'g', factor: 1 }, gramos: { unit: 'g', factor: 1 }, gram: { unit: 'g', factor: 1 }, grams: { unit: 'g', factor: 1 },
  kg: { unit: 'g', factor: 1000 }, kilo: { unit: 'g', factor: 1000 }, kilos: { unit: 'g', factor: 1000 },
  ml: { unit: 'ml', factor: 1 }, mililitros: { unit: 'ml', factor: 1 }, millilitres: { unit: 'ml', factor: 1 }, milliliters: { unit: 'ml', factor: 1 },
  l: { unit: 'ml', factor: 1000 }, litro: { unit: 'ml', factor: 1000 }, litros: { unit: 'ml', factor: 1000 }, litre: { unit: 'ml', factor: 1000 }, liter: { unit: 'ml', factor: 1000 },
};
const STOPWORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'of', 'the', 'with', 'some', 'unos', 'unas', 'un', 'una', 'a', 'an', 'poco', 'mi']);

function parseNumber(token: string): number | null {
  const frac = /^(\d+)\/(\d+)$/.exec(token);
  if (frac) return Number(frac[2]) > 0 ? Number(frac[1]) / Number(frac[2]) : null;
  if (/^\d+([.,]\d+)?$/.test(token)) return Number(token.replace(',', '.'));
  return NUMBER_WORDS[token] ?? null;
}

/** Splits the text into items and reads quantity + unit from each one. */
export function parseFoodText(text: string): ParsedItem[] {
  const parts = text
    .slice(0, MAX_TEXT_LENGTH)
    .split(/\n|;|,(?!\d)|\+|\s+y\s+|\s+e\s+|\s+and\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const items: ParsedItem[] = [];
  for (const raw of parts.slice(0, MAX_ITEMS)) {
    // "150g" → "150 g"; keep decimals like 1,5 and 0.5 together.
    const spaced = raw.toLowerCase().replace(/(\d)([a-zñ]+)/gi, '$1 $2');
    let tokens = normalizeForSearch(spaced.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\.(\d)/g, '$1DOT$2').replace(/(\d)\/(\d)/g, '$1SLASH$2'))
      .split(' ')
      .map((t) => t.replace(/(\d)dot(\d)/, '$1.$2').replace(/(\d)slash(\d)/, '$1/$2'))
      .filter(Boolean);
    let quantity: number | null = null;
    let unit: TextUnit | null = null;
    const takeAt = (i: number) => {
      const n = parseNumber(tokens[i] ?? '');
      if (n == null || n <= 0) return false;
      const u = UNITS[tokens[i + 1] ?? ''];
      quantity = u ? n * u.factor : n;
      unit = u ? u.unit : 'piece';
      tokens = [...tokens.slice(0, i), ...tokens.slice(i + (u ? 2 : 1))];
      return true;
    };
    // Quantity first ("2 huevos", "150 g de arroz") or at the end ("arroz 150 g").
    if (!takeAt(0)) {
      const last = tokens.length - 1;
      if (UNITS[tokens[last] ?? ''] && parseNumber(tokens[last - 1] ?? '') != null) takeAt(last - 1);
      else if (parseNumber(tokens[last] ?? '') != null && /^\d/.test(tokens[last] ?? '')) takeAt(last);
    }
    while (tokens.length > 0 && STOPWORDS.has(tokens[0] as string)) tokens.shift();
    const query = tokens.join(' ').trim();
    if (query) items.push({ text: raw, quantity, unit, query });
  }
  return items;
}

function singular(word: string): string {
  if (word.length > 4 && word.endsWith('es') && !word.endsWith('ces')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/** Food candidates for one item: the user's own foods first, then Ciqual basic foods. */
export function findCandidates(query: string, basic: readonly CiqualFood[], custom: readonly CustomFood[], language: string): FoodCandidate[] {
  const words = normalizeForSearch(query).split(' ').filter((w) => w && !STOPWORDS.has(w));
  const tries = [words.join(' '), words.map(singular).join(' '), words.slice(0, 1).map(singular).join(' ')].filter((q, i, a) => q && a.indexOf(q) === i);
  const own: CustomFood[] = [];
  const ciqual: CiqualFood[] = [];
  for (const q of tries) {
    for (const f of filterCustomFoods(custom, q)) if (!own.includes(f)) own.push(f);
    const qWords = q.split(' ');
    const found = searchBasicFoods(basic, q, language);
    // Prefer names in the user's language ("pan" should not match "pan-fried").
    const inOwnLanguage = found.filter((f) => {
      const nameWords = normalizeForSearch(foodName(f, language)).split(' ');
      return qWords.every((w) => nameWords.some((nw) => nw.startsWith(w)));
    });
    for (const f of inOwnLanguage.length > 0 ? inOwnLanguage : found) if (!ciqual.includes(f)) ciqual.push(f);
    if (own.length + ciqual.length >= MAX_CANDIDATES) break;
  }
  const all: FoodCandidate[] = [...own.map((food) => ({ kind: 'custom' as const, food })), ...ciqual.map((food) => ({ kind: 'ciqual' as const, food }))];
  return all.slice(0, MAX_CANDIDATES);
}

function gramsText(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/** Grams for an item and candidate, or '' when the text does not say and we must not guess. */
export function gramsFor(item: ParsedItem, candidate: FoodCandidate | null): string {
  if (item.quantity == null) return '';
  if (item.unit === 'g' || item.unit === 'ml') return item.quantity <= MAX_GRAMS ? gramsText(item.quantity) : '';
  if (item.unit === 'piece' && candidate?.kind === 'custom' && candidate.food.servingG) {
    const g = item.quantity * candidate.food.servingG;
    return g <= MAX_GRAMS ? gramsText(g) : '';
  }
  return '';
}

/** Parses the text and prepares review rows (included when a food matched). */
export function buildTextLogRows(text: string, basic: readonly CiqualFood[], custom: readonly CustomFood[], language: string): TextLogRow[] {
  return parseFoodText(text).map((item) => {
    const candidates = findCandidates(item.query, basic, custom, language);
    const chosen = candidates.length > 0 ? 0 : null;
    return { item, candidates, chosen, grams: gramsFor(item, chosen == null ? null : (candidates[chosen] ?? null)), include: chosen != null };
  });
}

export function candidateName(c: FoodCandidate, language: string): string {
  return c.kind === 'ciqual' ? foodName(c.food, language) : c.food.brand ? `${c.food.name} (${c.food.brand})` : c.food.name;
}

function candidatePer100g(c: FoodCandidate): Nutrients {
  return c.kind === 'ciqual' ? per100gForDiary(c.food) : c.food.per100g;
}

export function parseGrams(text: string): number | null {
  const v = Number(text.trim().replace(',', '.'));
  return Number.isFinite(v) && v > 0 && v <= MAX_GRAMS ? v : null;
}

export type RowProblem = 'noFood' | 'grams' | null;

/** What stops an included row from being saved. */
export function rowProblem(row: TextLogRow): RowProblem {
  if (!row.include) return null;
  if (row.chosen == null || !row.candidates[row.chosen]) return 'noFood';
  return parseGrams(row.grams) == null ? 'grams' : null;
}

/** Diary entries for the included rows; null if any included row has a problem. */
export function entriesFromRows(rows: readonly TextLogRow[], meal: MealType, language: string): { entry: ValidEntry; origin: EntryOrigin }[] | null {
  const out: { entry: ValidEntry; origin: EntryOrigin }[] = [];
  for (const row of rows) {
    if (!row.include) continue;
    if (rowProblem(row)) return null;
    const c = row.candidates[row.chosen as number] as FoodCandidate;
    const grams = parseGrams(row.grams) as number;
    const v = scalePer100g(candidatePer100g(c), grams);
    out.push({
      entry: { name: candidateName(c, language).slice(0, 120), meal, amountG: grams, ...v },
      // Ciqual keeps its attribution; the user's own foods are their own (manual) values.
      origin: c.kind === 'ciqual' ? { source: 'ciqual', externalId: c.food.code } : { source: 'manual' },
    });
  }
  return out;
}
