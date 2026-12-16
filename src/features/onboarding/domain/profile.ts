/** Onboarding / profile domain (FITGYMNESS_MASTER §5.1). Pure functions only. */

import { EQUIPMENT, type Equipment } from '@/features/exercises/domain/types';

export const FITNESS_GOALS = ['strength', 'muscle', 'endurance', 'health', 'weight_management', 'mobility'] as const;
export type FitnessGoal = (typeof FITNESS_GOALS)[number];

export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const TRAINING_LOCATIONS = ['gym', 'home', 'outdoor', 'mixed'] as const;
export type TrainingLocation = (typeof TRAINING_LOCATIONS)[number];

/** Equipment the user can declare. Bodyweight / no equipment is always available, so it is not asked. */
export const SELECTABLE_EQUIPMENT: readonly Equipment[] = EQUIPMENT.filter((e) => e !== 'bodyweight' && e !== 'none');
const ALWAYS_AVAILABLE: readonly Equipment[] = ['bodyweight', 'none'];

/** Keeps only known, selectable values, once each, in catalog order. */
export function normalizeEquipment(values: readonly unknown[] | null | undefined): Equipment[] {
  const set = new Set(values ?? []);
  return SELECTABLE_EQUIPMENT.filter((e) => set.has(e));
}

/**
 * Equipment usable for exercise suggestions, or null when the user has not said
 * (unknown ≠ nothing: never hide exercises on a guess).
 */
export function availableEquipment(declared: readonly Equipment[]): ReadonlySet<Equipment> | null {
  const list = normalizeEquipment(declared);
  return list.length === 0 ? null : new Set([...list, ...ALWAYS_AVAILABLE]);
}

export const MINIMUM_AGE = 18;

export interface TrainingPreferences {
  goals: FitnessGoal[];
  experience: ExperienceLevel | null;
  weeklyDays: number | null;
  sessionMinutes: number | null;
  location: TrainingLocation | null;
  /** Equipment the user has (gym or home); empty = not declared. */
  equipment: Equipment[];
  limitations: string;
}

export const EMPTY_PREFERENCES: TrainingPreferences = {
  goals: [],
  experience: null,
  weeklyDays: null,
  sessionMinutes: null,
  location: null,
  equipment: [],
  limitations: '',
};

/** Fills fields added after a profile was stored (older app versions). */
export function withPreferenceDefaults(stored: Partial<TrainingPreferences> | null | undefined): TrainingPreferences {
  return { ...EMPTY_PREFERENCES, ...(stored ?? {}), equipment: normalizeEquipment(stored?.equipment) };
}

/** Parses a YYYY-MM-DD date strictly (no rollover like 2001-02-31). */
export function parseIsoDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

/** Builds a YYYY-MM-DD string from day/month/year inputs; null when invalid. */
export function composeIsoDate(day: string, month: string, year: string): string | null {
  if (!/^\d{1,2}$/.test(day.trim()) || !/^\d{1,2}$/.test(month.trim()) || !/^\d{4}$/.test(year.trim())) return null;
  const iso = `${year.trim()}-${month.trim().padStart(2, '0')}-${day.trim().padStart(2, '0')}`;
  return parseIsoDate(iso) ? iso : null;
}

/** Completed years between birth date and `today` (UTC calendar dates). */
export function ageOn(birthIso: string, today: Date): number | null {
  const b = parseIsoDate(birthIso);
  if (!b) return null;
  let age = today.getUTCFullYear() - b.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < b.getUTCMonth() || (today.getUTCMonth() === b.getUTCMonth() && today.getUTCDate() < b.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export type BirthDateCheck = 'ok' | 'invalid' | 'underage' | 'implausible';

export function checkBirthDate(birthIso: string | null, today: Date): BirthDateCheck {
  if (!birthIso) return 'invalid';
  const age = ageOn(birthIso, today);
  if (age == null || age < 0) return 'invalid';
  if (age < MINIMUM_AGE) return 'underage';
  if (age > 110) return 'implausible';
  return 'ok';
}

export function toggleGoal(goals: readonly FitnessGoal[], goal: FitnessGoal): FitnessGoal[] {
  return goals.includes(goal) ? goals.filter((g) => g !== goal) : [...goals, goal];
}
