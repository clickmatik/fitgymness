import { SEED_EXERCISES } from '../data/seedExercises';
import type { Equipment, Exercise, MuscleGroup } from './types';

const byId = new Map(SEED_EXERCISES.map((e) => [e.id, e] as const));

export function getExercise(id: string): Exercise | undefined {
  return byId.get(id);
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
    if (tokens.length === 0) return true;
    const haystack = normalizeSearch(`${e.name.es} ${e.name.en}`);
    return tokens.every((t) => haystack.includes(t));
  });
}
