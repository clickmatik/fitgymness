import type { TFunction } from 'i18next';

import { hoursMinutes } from '../domain/sleep';

/** "7 h 30 min" / "7 h" / "45 min". */
export function formatSleepDuration(minutes: number, t: TFunction): string {
  const { hours, minutes: m } = hoursMinutes(minutes);
  if (hours === 0) return t('sleep.durationMin', { minutes: m });
  if (m === 0) return t('sleep.durationH', { hours });
  return t('sleep.durationHMin', { hours, minutes: m });
}
