import type { TFunction } from 'i18next';

import { dateFromKey } from '../domain/dates';
import { expiryStatus } from '../domain/pantry';

/** "Fecha: en 3 días", "Fecha pasada hace 2 días", "Fecha: 24 dic" — or null without a date. */
export function pantryExpiryText(expiresOn: string | null, today: string, t: TFunction, language: string): string | null {
  const s = expiryStatus(expiresOn, today);
  if (s.kind === 'none' || !expiresOn) return null;
  if (s.kind === 'expired') return t('pantry.expiry.expired', { count: s.days });
  if (s.kind === 'today') return t('pantry.expiry.today');
  if (s.kind === 'soon') return t('pantry.expiry.soon', { count: s.days });
  const sameYear = expiresOn.slice(0, 4) === today.slice(0, 4);
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(dateFromKey(expiresOn));
  return t('pantry.expiry.later', { date });
}
