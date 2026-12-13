import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useWorkoutStore } from './workoutStore';

/** Starts (or resumes) a workout and opens the logger. */
export function useStartWorkout() {
  const { t } = useTranslation();
  const start = useWorkoutStore((s) => s.start);
  const active = useWorkoutStore((s) => s.active);
  return async () => {
    if (!active) await start(t('gym.defaultWorkoutName'));
    router.push('/workout/active');
  };
}
