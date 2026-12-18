/**
 * The data summary the AI coach receives (FITGYMNESS_MASTER §5.7: permission-scoped context).
 * Pure and deterministic: built on the device from local data, only when the user has agreed to
 * share it, and shown to the user before sending. Only what was logged is included; unknown
 * values are left out, never guessed. No names, emails or ids.
 */
import type { TrainingPreferences } from '@/features/onboarding/domain/profile';
import type { WeekSummary } from '@/features/wellbeing/domain/weekSummary';

/** Must stay ≤ the server limit (COACH_LIMITS.maxContextChars in supabase/functions/_shared/coach.ts). */
export const COACH_CONTEXT_MAX_CHARS = 4000;
export const COACH_CONTEXT_MAX_WORKOUTS = 8;

export interface CoachRecentWorkout {
  name: string;
  /** ISO start time. */
  startedAt: string;
  endedAt: string | null;
  exerciseCount: number;
  setCount: number;
  volumeKg: number;
}

export interface CoachContextInput {
  locale: 'es' | 'en';
  /** Local date (YYYY-MM-DD). */
  today: string;
  age: number | null;
  preferences: TrainingPreferences;
  /** Wellbeing mode hides numbers about food; the coach then gets no nutrition numbers either. */
  wellbeingMode: boolean;
  week: WeekSummary | null;
  /** Most recent first. */
  recentWorkouts: readonly CoachRecentWorkout[];
}

const LABELS = {
  es: {
    title: 'Resumen de Fitgymness',
    today: 'Hoy',
    age: 'Edad',
    goals: 'Objetivos',
    experience: 'Experiencia',
    days: 'Días por semana',
    minutes: 'Minutos por sesión',
    location: 'Dónde entrena',
    equipment: 'Material',
    limitations: 'Limitaciones que indicó',
    diet: 'Alimentación',
    allergens: 'Alergias o intolerancias',
    wellbeing: 'Modo bienestar activo: no habla de calorías ni de números de comida',
    week: 'Esta semana (lunes a hoy)',
    workouts: 'entrenos',
    sets: 'series',
    min: 'min',
    diaryDays: 'días con comidas apuntadas',
    waterDays: 'días con agua apuntada',
    waterAvg: 'media',
    habits: 'hábitos marcados',
    sleep: 'noches de sueño apuntadas',
    sleepAvg: 'media en cama',
    recent: 'Últimos entrenos',
    exercises: 'ejercicios',
    volume: 'volumen',
    noWorkouts: 'Sin entrenos terminados todavía',
  },
  en: {
    title: 'Fitgymness summary',
    today: 'Today',
    age: 'Age',
    goals: 'Goals',
    experience: 'Experience',
    days: 'Days per week',
    minutes: 'Minutes per session',
    location: 'Trains at',
    equipment: 'Equipment',
    limitations: 'Limitations they mentioned',
    diet: 'Diet',
    allergens: 'Allergies or intolerances',
    wellbeing: 'Wellbeing mode on: no talk of calories or food numbers',
    week: 'This week (Monday to today)',
    workouts: 'workouts',
    sets: 'sets',
    min: 'min',
    diaryDays: 'days with meals logged',
    waterDays: 'days with water logged',
    waterAvg: 'average',
    habits: 'habits ticked',
    sleep: 'nights of sleep logged',
    sleepAvg: 'average in bed',
    recent: 'Recent workouts',
    exercises: 'exercises',
    volume: 'volume',
    noWorkouts: 'No finished workouts yet',
  },
} as const;

const clean = (s: string, max: number) => {
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

const hours = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, '0')} min`;

/** Builds the summary text. Lines with unknown values are omitted. Capped at COACH_CONTEXT_MAX_CHARS. */
export function buildCoachContext(input: CoachContextInput): string {
  const L = LABELS[input.locale];
  const p = input.preferences;
  const lines: string[] = [`${L.title}. ${L.today}: ${input.today}.`];
  if (input.age != null) lines.push(`${L.age}: ${input.age}`);
  if (p.goals.length) lines.push(`${L.goals}: ${p.goals.join(', ')}`);
  if (p.experience) lines.push(`${L.experience}: ${p.experience}`);
  if (p.weeklyDays != null) lines.push(`${L.days}: ${p.weeklyDays}`);
  if (p.sessionMinutes != null) lines.push(`${L.minutes}: ${p.sessionMinutes}`);
  if (p.location) lines.push(`${L.location}: ${p.location}`);
  if (p.equipment.length) lines.push(`${L.equipment}: ${p.equipment.join(', ')}`);
  if (p.limitations.trim()) lines.push(`${L.limitations}: "${clean(p.limitations, 300)}"`);
  if (p.diet) lines.push(`${L.diet}: ${p.diet}`);
  if (p.allergens.length) lines.push(`${L.allergens}: ${p.allergens.join(', ')}`);
  if (input.wellbeingMode) lines.push(L.wellbeing);

  const w = input.week;
  if (w && !w.empty) {
    const parts = [`${w.workouts.count} ${L.workouts} (${w.workouts.sets} ${L.sets}, ${w.workouts.minutes} ${L.min})`];
    if (w.nutrition.daysLogged > 0) parts.push(`${w.nutrition.daysLogged} ${L.diaryDays}`);
    if (w.water.daysLogged > 0) parts.push(`${w.water.daysLogged} ${L.waterDays}${w.water.averageMl != null ? ` (${L.waterAvg} ${w.water.averageMl} ml)` : ''}`);
    if (w.habits.active > 0) parts.push(`${w.habits.done}/${w.habits.planned} ${L.habits}`);
    if (w.sleep.nights > 0) parts.push(`${w.sleep.nights} ${L.sleep}${w.sleep.averageMinutes != null ? ` (${L.sleepAvg} ${hours(w.sleep.averageMinutes)})` : ''}`);
    lines.push(`${L.week}: ${parts.join('; ')}`);
  }

  const recent = input.recentWorkouts.slice(0, COACH_CONTEXT_MAX_WORKOUTS);
  if (recent.length === 0) {
    lines.push(`${L.recent}: ${L.noWorkouts}`);
  } else {
    lines.push(`${L.recent}:`);
    for (const r of recent) {
      const mins = r.endedAt ? Math.max(0, Math.round((Date.parse(r.endedAt) - Date.parse(r.startedAt)) / 60000)) : null;
      const volume = r.volumeKg > 0 ? `, ${L.volume} ${Math.round(r.volumeKg)} kg` : '';
      lines.push(`- ${r.startedAt.slice(0, 10)} "${clean(r.name, 60)}": ${r.exerciseCount} ${L.exercises}, ${r.setCount} ${L.sets}${mins != null ? `, ${mins} ${L.min}` : ''}${volume}`);
    }
  }

  let text = lines.join('\n');
  // Drop the oldest workout lines first if the summary is ever too long.
  while (text.length > COACH_CONTEXT_MAX_CHARS && lines.length > 1) {
    lines.pop();
    text = lines.join('\n');
  }
  return text.slice(0, COACH_CONTEXT_MAX_CHARS);
}
