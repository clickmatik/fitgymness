/**
 * Friendly Rivalry phrases. TEMPORARY founder copy (the founder will replace them).
 * Sent by id only, so each phone shows them in its own language and nobody can write free text.
 * Rules (FITGYMNESS_MASTER §5.12): friendly teasing about the lift only; never about the body,
 * appearance, food or weight loss; never pushing anyone to try something unsafe.
 */
export const CONTENT_STATUS = 'TEMPORARY' as const;

export const RIVALRY_PHRASE_IDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] as const;
export type RivalryPhraseId = (typeof RIVALRY_PHRASE_IDS)[number];

const phrases: Record<'es' | 'en', Record<RivalryPhraseId, string>> = {
  es: {
    p1: 'Te he adelantado. Tu turno.',
    p2: 'La barra me ha dicho que hoy gano yo.',
    p3: 'Nos vemos en el próximo récord.',
    p4: 'Buen número el tuyo… pero el mío pesa un poco más.',
    p5: 'Sin prisa, con técnica: te espero arriba.',
    p6: 'Esto no ha terminado. ¡Ánimo!',
  },
  en: {
    p1: "I'm ahead. Your move.",
    p2: 'The bar told me today is my day.',
    p3: 'See you at the next record.',
    p4: 'Nice number… mine just weighs a bit more.',
    p5: 'No rush, good form: see you up here.',
    p6: "This isn't over. Keep going!",
  },
};

/** Phrase text for an id in the user's language; unknown ids (newer app) fall back to the first. */
export function rivalryPhrase(id: string, language: string): string {
  const list = phrases[language.startsWith('es') ? 'es' : 'en'];
  return (list as Record<string, string>)[id] ?? list.p1;
}
