/**
 * TEMPORARY founder-facing copy. The founder will provide/approve final text
 * (FITGYMNESS_MASTER §4.2). Keep every motivational / social phrase here so it
 * can be replaced without touching UI code. Do not ship to production as-is.
 */
export const CONTENT_STATUS = 'TEMPORARY' as const;

export const SLOGAN = 'WIN YOURSELF.';

export const motivationalMessages = {
  es: [
    'Progreso, no perfección.',
    'Hoy compites contra quien eras ayer.',
    'La constancia gana a la intensidad.',
    'Descansar también es entrenar.',
  ],
  en: [
    'Progress, not perfection.',
    'Today you compete with who you were yesterday.',
    'Consistency beats intensity.',
    'Recovery is part of training.',
  ],
} as const;

/** Deterministic daily pick so the message doesn't flicker between renders. */
export function messageOfTheDay(language: string, date = new Date()): string {
  const list = language.startsWith('es') ? motivationalMessages.es : motivationalMessages.en;
  const dayIndex = Math.floor(date.getTime() / 86_400_000);
  return list[dayIndex % list.length] as string;
}
