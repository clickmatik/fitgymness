import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { localDateKey } from '@/features/nutrition/domain/dates';
import { weekStartOf } from '@/features/nutrition/domain/mealPlan';
import { ageOn } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useWeekSummary } from '@/features/wellbeing/state/useWeekSummary';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';

import { buildCoachContext } from '../domain/context';

/** The data summary the coach would receive right now, built from local data. */
export function useCoachContext(): { locale: 'es' | 'en'; context: string } {
  const { i18n } = useTranslation();
  const locale: 'es' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'es';
  const today = localDateKey(new Date());
  const { summary } = useWeekSummary(weekStartOf(today));
  const preferences = useProfileStore((s) => s.preferences);
  const birthDate = useProfileStore((s) => s.birthDate);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const history = useWorkoutStore((s) => s.history);

  const context = useMemo(
    () =>
      buildCoachContext({
        locale,
        today,
        age: birthDate ? ageOn(birthDate, new Date()) : null,
        preferences,
        wellbeingMode,
        week: summary,
        recentWorkouts: history,
      }),
    [locale, today, birthDate, preferences, wellbeingMode, summary, history],
  );
  return { locale, context };
}
