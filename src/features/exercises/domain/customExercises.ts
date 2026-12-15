import { normalizeSearch } from './catalog';
import { EQUIPMENT, MOVEMENT_PATTERNS, MUSCLE_GROUPS, TRACKING_TYPES, type Equipment, type Exercise, type MovementPattern, type MuscleGroup, type TrackingType } from './types';

export const CUSTOM_PREFIX = 'custom_';
export const CUSTOM_NAME_MAX = 80;

/** A user-created exercise as stored (row id is a UUID; the exercise id is derived from it). */
export interface CustomExerciseRecord {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  equipment: Equipment;
  movement: MovementPattern;
  tracking: TrackingType;
  /** One side at a time: sets can record left/right. */
  unilateral: boolean;
  deletedAt: string | null;
}

/** `custom_` + the UUID's 32 hex digits: fits the server's exercise id rule `^[a-z0-9_]{1,64}$`. */
export function customExerciseId(rowId: string): string {
  const hex = rowId.toLowerCase().replace(/-/g, '');
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new Error('custom exercise row id must be a UUID');
  return CUSTOM_PREFIX + hex;
}

export function isCustomExerciseId(id: string): boolean {
  return /^custom_[0-9a-f]{32}$/.test(id);
}

/** Collapses inner whitespace and trims, so "  Press   Hammer " is stored as "Press Hammer". */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

export function toExercise(record: CustomExerciseRecord): Exercise {
  const name = cleanName(record.name);
  return {
    id: customExerciseId(record.id),
    name: { es: name, en: name },
    primaryMuscles: [record.primaryMuscle],
    secondaryMuscles: [],
    equipment: record.equipment,
    movement: record.movement,
    tracking: record.tracking,
    difficulty: null,
    unilateral: record.unilateral,
    custom: true,
    archived: record.deletedAt != null,
  };
}

export interface CustomExerciseForm {
  name: string;
  primaryMuscle: MuscleGroup | null;
  equipment: Equipment | null;
  movement: MovementPattern | null;
  tracking: TrackingType | null;
  unilateral: boolean;
}

export type ValidCustomExercise = Omit<CustomExerciseRecord, 'id' | 'deletedAt'>;

export type CustomExerciseErrors = Partial<{
  name: 'required' | 'tooLong' | 'duplicate';
  primaryMuscle: 'required';
  equipment: 'required';
  movement: 'required';
  tracking: 'required';
}>;

export type CustomValidation = { ok: true; value: ValidCustomExercise } | { ok: false; errors: CustomExerciseErrors };

/**
 * Validates the create/edit form. Names must be unique (accent- and case-insensitive)
 * among the user's own active exercises, ignoring the one being edited.
 * Catalog names may be reused: "my" version of an exercise is a legitimate need.
 */
export function validateCustomExercise(form: CustomExerciseForm, existing: readonly CustomExerciseRecord[], editingRowId: string | null = null): CustomValidation {
  const errors: CustomExerciseErrors = {};
  const name = cleanName(form.name);
  if (name.length === 0) errors.name = 'required';
  else if (name.length > CUSTOM_NAME_MAX) errors.name = 'tooLong';
  else {
    const key = normalizeSearch(name);
    if (existing.some((r) => r.deletedAt == null && r.id !== editingRowId && normalizeSearch(cleanName(r.name)) === key)) errors.name = 'duplicate';
  }
  if (!form.primaryMuscle || !MUSCLE_GROUPS.includes(form.primaryMuscle)) errors.primaryMuscle = 'required';
  if (!form.equipment || !EQUIPMENT.includes(form.equipment)) errors.equipment = 'required';
  if (!form.movement || !MOVEMENT_PATTERNS.includes(form.movement)) errors.movement = 'required';
  if (!form.tracking || !TRACKING_TYPES.includes(form.tracking)) errors.tracking = 'required';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      primaryMuscle: form.primaryMuscle as MuscleGroup,
      equipment: form.equipment as Equipment,
      movement: form.movement as MovementPattern,
      tracking: form.tracking as TrackingType,
      unilateral: form.unilateral === true,
    },
  };
}

export function formFromRecord(record: CustomExerciseRecord): CustomExerciseForm {
  return { name: record.name, primaryMuscle: record.primaryMuscle, equipment: record.equipment, movement: record.movement, tracking: record.tracking, unilateral: record.unilateral };
}

export const EMPTY_CUSTOM_FORM: CustomExerciseForm = { name: '', primaryMuscle: null, equipment: null, movement: null, tracking: 'weight_reps', unilateral: false };
