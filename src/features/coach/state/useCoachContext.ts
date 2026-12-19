import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { addDays, localDateKey } from '@/features/nutrition/domain/dates';
import { weekStartOf } from '@/features/nutrition/domain/mealPlan';
import { ageOn } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { weekdayIndex } from '@/features/routines/domain/weekdays';
import type { Routine } from '@/features/routines/domain/types';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useWeekSummary } from '@/features/wellbeing/state/useWeekSummary';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';

import { assignRoutineRefs, buildCoachContext } from '../domain/context';
import type { ProposalTarget } from '../domain/proposal';

/** Saved routines with their exercises (the list store only has summaries). */
function useFullRoutines(): Routine[] {
  const summaries = useRoutineStore((s) => s.routines);
  const loaded = useRoutineStore((s) => s.loaded);
  const refresh = useRoutineStore((s) => s.refresh);
  const get = useRoutineStore((s) => s.get);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const key = summaries.map((r) => `${r.id}:${r.updatedAt}`).join('|');

  useEffect(() => {
    if (!loaded) void refresh();
  }, [loaded, refresh]);

  useEffect(() => {
    let cancelled = false;
    const ids = key ? key.split('|').map((k) => k.split(':')[0] ?? '') : [];
    void Promise.all(ids.map((id) => get(id).catch(() => null))).then((list) => {
      if (!cancelled) setRoutines(list.filter((r): r is Routine => r != null));
    });
    return () => {
      cancelled = true;
    };
  }, [key, get]);

  return routines;
}

/**
 * The data summary the coach would receive right now, built from local data, plus what each
 * routine reference in it (R1…) stands for.
 */
export function useCoachContext(): { locale: 'es' | 'en'; context: string; routineRefs: Record<string, ProposalTarget>; loaded: boolean } {
  const { i18n } = useTranslation();
  const locale: 'es' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'es';
  const today = localDateKey(new Date());
  const weekStart = weekStartOf(today);
  const { summary, loaded: thisLoaded } = useWeekSummary(weekStart);
  const { summary: lastWeek, loaded: lastLoaded } = useWeekSummary(addDays(weekStart, -7));
  const preferences = useProfileStore((s) => s.preferences);
  const birthDate = useProfileStore((s) => s.birthDate);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const history = useWorkoutStore((s) => s.history);
  const routines = useFullRoutines();

  return useMemo(() => {
    const withRefs = assignRoutineRefs(routines, weekdayIndex(new Date(`${today}T12:00:00`)));
    const context = buildCoachContext({
      locale,
      today,
      age: birthDate ? ageOn(birthDate, new Date()) : null,
      preferences,
      wellbeingMode,
      week: summary,
      lastWeek,
      recentWorkouts: history,
      routines: withRefs.map((r) => ({
        ref: r.ref,
        name: r.name,
        plannedToday: r.plannedToday,
        exercises: r.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.targetSets, repMin: e.repMin, repMax: e.repMax })),
      })),
    });
    const routineRefs: Record<string, ProposalTarget> = {};
    for (const r of withRefs) routineRefs[r.ref] = { routineId: r.id, name: r.name };
    return { locale, context, routineRefs, loaded: thisLoaded && lastLoaded };
  }, [locale, today, birthDate, preferences, wellbeingMode, summary, lastWeek, history, routines, thisLoaded, lastLoaded]);
}
