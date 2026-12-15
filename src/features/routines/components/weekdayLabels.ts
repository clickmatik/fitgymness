/** A known Monday (local), used only to get localized weekday names by index (Monday = 0). */
const REFERENCE_MONDAY = { y: 2026, m: 11, d: 14 };

export function weekdayName(index: number, locale: string, style: 'narrow' | 'short' | 'long'): string {
  const date = new Date(REFERENCE_MONDAY.y, REFERENCE_MONDAY.m, REFERENCE_MONDAY.d + index, 12);
  const name = new Intl.DateTimeFormat(locale, { weekday: style }).format(date);
  return style === 'long' ? name : name.replace(/\.$/, '');
}
