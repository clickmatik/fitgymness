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

/** Starts a workout from a routine (or resumes the active one) and opens the logger. */
export function useStartRoutine() {
  const startFromRoutine = useWorkoutStore((s) => s.startFromRoutine);
  const active = useWorkoutStore((s) => s.active);
  return async (routineId: string): Promise<'started' | 'busy' | 'failed'> => {
    if (active) return 'busy';
    const ok = await startFromRoutine(routineId);
    if (!ok) return 'failed';
    router.push('/workout/active');
    return 'started';
  };
}

/** Starts a new workout repeating a finished one and opens the logger. */
export function useRepeatWorkout() {
  const startFromSession = useWorkoutStore((s) => s.startFromSession);
  const active = useWorkoutStore((s) => s.active);
  return async (sessionId: string): Promise<'started' | 'busy' | 'failed'> => {
    if (active) return 'busy';
    const ok = await startFromSession(sessionId);
    if (!ok) return 'failed';
    router.push('/workout/active');
    return 'started';
  };
}
