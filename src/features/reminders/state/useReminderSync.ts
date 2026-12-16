import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useHabitStore } from '@/features/habits/state/habitStore';

import { useRemindersStore } from './remindersStore';

/**
 * Keeps scheduled reminders in step with the data they depend on: reschedules at start-up,
 * after any habit change (name, days, pause, delete, sync) and when the language changes.
 * Never asks for permission by itself.
 */
export function useReminderSync(): void {
  const habitsVersion = useHabitStore((s) => s.version);
  const { i18n } = useTranslation();
  const language = i18n.language;
  useEffect(() => {
    void useRemindersStore.getState().apply(false);
  }, [habitsVersion, language]);
}
