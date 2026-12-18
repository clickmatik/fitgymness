import { SEED_EXERCISES } from '../data/seedExercises';
import type { Difficulty, Equipment, Exercise, MovementPattern, MuscleGroup } from './types';

const byId = new Map(SEED_EXERCISES.map((e) => [e.id, e] as const));
let customById = new Map<string, Exercise>();
let libraryList: readonly Exercise[] = SEED_EXERCISES;

/**
 * Installs the user's own exercises (archived ones included, so history keeps their names).
 * Called by the custom-exercises store whenever its data changes.
 */
export function setCustomExercises(list: readonly Exercise[]): void {
  customById = new Map(list.filter((e) => !byId.has(e.id)).map((e) => [e.id, e] as const));
  libraryList = [...SEED_EXERCISES, ...[...customById.values()].filter((e) => !e.archived)];
}

/** Catalog + the user's own exercises, archived ones included. */
export function getExercise(id: string): Exercise | undefined {
  return byId.get(id) ?? customById.get(id);
}

/** What the library lists: the catalog plus the user's active exercises. */
export function libraryExercises(): readonly Exercise[] {
  return libraryList;
}

export function exerciseName(exercise: Exercise | undefined, language: string): string {
  if (!exercise) return '—';
  return language.startsWith('es') ? exercise.name.es : exercise.name.en;
}

/** Accent- and case-insensitive normalization for search. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export interface ExerciseFilter {
  query?: string;
  muscle?: MuscleGroup | null;
  equipment?: Equipment | null;
  difficulty?: Difficulty | null;
  movement?: MovementPattern | null;
  /** When set, only exercises whose id is in this set are kept (favorites view). */
  onlyIds?: ReadonlySet<string> | null;
  /** When set, only exercises doable with this equipment are kept ("with my equipment"). */
  availableEquipment?: ReadonlySet<Equipment> | null;
  /** Exercises to hide (e.g. the ones the user avoids). */
  excludeIds?: ReadonlySet<string> | null;
  /** When true, only the user's own (custom) exercises are kept ("Tuyos" view). */
  onlyCustom?: boolean;
}

/** Filters the catalog. Search matches both languages so bilingual users find exercises either way. */
export function filterExercises(list: readonly Exercise[], filter: ExerciseFilter): Exercise[] {
  const q = normalizeSearch(filter.query ?? '');
  const tokens = q.split(/\s+/).filter(Boolean);
  return list.filter((e) => {
    if (filter.muscle && !e.primaryMuscles.includes(filter.muscle) && !e.secondaryMuscles.includes(filter.muscle)) {
      return false;
    }
    if (filter.equipment && e.equipment !== filter.equipment) return false;
    if (filter.difficulty && e.difficulty !== filter.difficulty) return false;
    if (filter.movement && e.movement !== filter.movement) return false;
    if (filter.onlyIds && !filter.onlyIds.has(e.id)) return false;
    if (filter.availableEquipment && !filter.availableEquipment.has(e.equipment)) return false;
    if (filter.excludeIds && filter.excludeIds.has(e.id)) return false;
    if (filter.onlyCustom && !e.custom) return false;
    if (tokens.length === 0) return true;
    const haystack = normalizeSearch(`${e.name.es} ${e.name.en}`);
    return tokens.every((t) => haystack.includes(t));
  });
}

/** Number of active (non-search) filters, for the "Filters (n)" badge. */
export function activeFilterCount(filter: ExerciseFilter): number {
  return [filter.muscle, filter.equipment, filter.difficulty, filter.movement, filter.onlyIds, filter.availableEquipment, filter.excludeIds, filter.onlyCustom ? true : null].filter((v) => v != null).length;
}

/**
 * Exercises that train the same main muscle with the same movement pattern,
 * so they can stand in when a machine is busy or missing. Ranked: same
 * tracking type first, then a different piece of equipment first (the usual
 * reason to look for an alternative), then by how many muscles overlap.
 * This is a classification match, not a coaching recommendation.
 */
export function alternativesFor(exercise: Exercise, list: readonly Exercise[], limit = 5, avoided?: ReadonlySet<string>): Exercise[] {
  const main = exercise.primaryMuscles[0];
  if (!main) return [];
  const all = new Set([...exercise.primaryMuscles, ...exercise.secondaryMuscles]);
  const scored = list
    .filter((e) => e.id !== exercise.id && e.movement === exercise.movement && e.primaryMuscles.includes(main))
    .map((e) => {
      const overlap = [...e.primaryMuscles, ...e.secondaryMuscles].filter((m) => all.has(m)).length;
      const score = (e.tracking === exercise.tracking ? 100 : 0) + (e.equipment !== exercise.equipment ? 10 : 0) + overlap;
      return { e, score };
    });
  // Avoided exercises can still be alternatives, but only after every other candidate.
  const rank = (e: Exercise) => (avoided?.has(e.id) ? 1 : 0);
  scored.sort((a, b) => rank(a.e) - rank(b.e) || b.score - a.score || a.e.id.localeCompare(b.e.id));
  return scored.slice(0, limit).map((s) => s.e);
}
