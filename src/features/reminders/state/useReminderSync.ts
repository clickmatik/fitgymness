import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useHabitStore } from '@/features/habits/state/habitStore';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { useRoutineStore } from '@/features/routines/state/routineStore';

import { useRemindersStore } from './remindersStore';

/**
 * Keeps scheduled reminders in step with the data they depend on: reschedules at start-up,
 * after any habit change (name, days, pause, delete, sync), any routine list change (name, planned
 * days, delete, sync), any pantry change and when the language changes.
 * Never asks for permission by itself.
 */
export function useReminderSync(): void {
  const habitsVersion = useHabitStore((s) => s.version);
  const routines = useRoutineStore((s) => s.routines);
  const pantryItems = usePantryStore((s) => s.items);
  const { i18n } = useTranslation();
  const language = i18n.language;
  useEffect(() => {
    void useRemindersStore.getState().apply(false);
  }, [habitsVersion, routines, pantryItems, language]);
}
