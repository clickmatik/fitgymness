/**
 * Program templates → routine drafts. Pure: the template data lives in src/content
 * (founder-reviewable), exercise lookups and ids are injected.
 */
import { alternativesFor } from '@/features/exercises/domain/catalog';
import type { Equipment, Exercise } from '@/features/exercises/domain/types';

import { FOLDER_NAME_MAX, folderKey } from './folders';
import { clampTargetSets, normalizeRepRange, ROUTINE_NAME_MAX } from './routine';
import type { RoutineDraft, RoutineExercise } from './types';
import { normalizeWeekdays } from './weekdays';

type Localized = { es: string; en: string };

export interface TemplateExercise {
  exerciseId: string;
  sets: number;
  /** Rep range; null for timed / distance work. */
  reps: [number, number] | null;
  restSeconds: number | null;
}

export interface TemplateDay {
  name: Localized;
  /** Suggested weekday, 0 = Monday … 6 = Sunday. */
  weekday: number;
  exercises: TemplateExercise[];
}

export interface ProgramTemplate {
  id: string;
  name: Localized;
  description: Localized;
  level: 'beginner' | 'intermediate';
  days: TemplateDay[];
}

const pickLang = (text: Localized, language: string) => (language.startsWith('en') ? text.en : text.es);

/** Equipment the template needs (bodyweight / none excluded), in first-use order. */
export function templateEquipment(template: ProgramTemplate, lookup: (id: string) => Exercise | undefined): Equipment[] {
  const out: Equipment[] = [];
  for (const day of template.days)
    for (const ex of day.exercises) {
      const eq = lookup(ex.exerciseId)?.equipment;
      if (eq && eq !== 'bodyweight' && eq !== 'none' && !out.includes(eq)) out.push(eq);
    }
  return out;
}

/** True / false against the user's equipment; null when the user has not declared any. */
export function fitsEquipment(needed: readonly Equipment[], available: ReadonlySet<Equipment> | null): boolean | null {
  return available ? needed.every((e) => available.has(e)) : null;
}

/** A folder name not already used (case/accent-insensitive): "Name", "Name (2)", … */
export function uniqueFolderName(base: string, existing: readonly string[]): string {
  const taken = new Set(existing.map(folderKey));
  const clean = base.trim().slice(0, FOLDER_NAME_MAX);
  if (!taken.has(folderKey(clean))) return clean;
  for (let n = 2; n < 100; n++) {
    const suffix = ` (${n})`;
    const candidate = `${clean.slice(0, FOLDER_NAME_MAX - suffix.length)}${suffix}`;
    if (!taken.has(folderKey(candidate))) return candidate;
  }
  return clean;
}

export interface Substitution {
  from: string;
  to: string;
}

export interface InstantiateOptions {
  language: string;
  lookup: (id: string) => Exercise | undefined;
  /** Candidate replacements (the library). */
  library: readonly Exercise[];
  avoided: ReadonlySet<string>;
  /** When set, replacements prefer exercises doable with this equipment. */
  available: ReadonlySet<Equipment> | null;
  /** Assign each day to its suggested weekday. */
  planWeekdays: boolean;
  existingFolders: readonly string[];
  newId: () => string;
}

export interface InstantiateResult {
  folder: string;
  drafts: RoutineDraft[];
  substitutions: Substitution[];
}

/** Replacement for an avoided exercise: same pattern, not avoided, fitting equipment when possible. */
function replacementFor(exercise: Exercise, opts: InstantiateOptions): Exercise | null {
  const candidates = alternativesFor(exercise, opts.library, 10, opts.avoided).filter((e) => !opts.avoided.has(e.id) && e.tracking === exercise.tracking);
  return candidates.find((e) => !opts.available || opts.available.has(e.equipment)) ?? candidates[0] ?? null;
}

/**
 * One routine draft per template day, all in a new folder named after the program.
 * Avoided exercises are swapped for an alternative when one exists (kept otherwise: the
 * user can still edit), and unknown exercise ids are dropped.
 */
export function instantiateTemplate(template: ProgramTemplate, opts: InstantiateOptions): InstantiateResult {
  const folder = uniqueFolderName(pickLang(template.name, opts.language), opts.existingFolders);
  const substitutions: Substitution[] = [];
  const drafts = template.days.map((day): RoutineDraft => {
    const exercises: RoutineExercise[] = [];
    for (const item of day.exercises) {
      let exercise = opts.lookup(item.exerciseId);
      if (!exercise) continue;
      if (opts.avoided.has(exercise.id)) {
        const swap = replacementFor(exercise, opts);
        if (swap) {
          if (!substitutions.some((s) => s.from === exercise!.id)) substitutions.push({ from: exercise.id, to: swap.id });
          exercise = swap;
        }
      }
      const reps = item.reps ? normalizeRepRange(item.reps[0], item.reps[1]) : { repMin: null, repMax: null };
      exercises.push({
        id: opts.newId(),
        exerciseId: exercise.id,
        position: exercises.length,
        targetSets: clampTargetSets(item.sets),
        repMin: reps.repMin,
        repMax: reps.repMax,
        restSeconds: item.restSeconds,
        notes: '',
        supersetId: null,
      });
    }
    return {
      id: null,
      name: `${pickLang(day.name, opts.language)}`.slice(0, ROUTINE_NAME_MAX),
      notes: '',
      weekdays: opts.planWeekdays ? normalizeWeekdays(1 << day.weekday) : 0,
      folder,
      exercises,
    };
  });
  return { folder, drafts: drafts.filter((d) => d.exercises.length > 0), substitutions };
}

export const templateName = (t: ProgramTemplate, language: string) => pickLang(t.name, language);
export const templateDescription = (t: ProgramTemplate, language: string) => pickLang(t.description, language);
export const templateDayName = (d: TemplateDay, language: string) => pickLang(d.name, language);
