/**
 * Private journal (FITGYMNESS_MASTER §5.11): optional mood, energy and stress (1–5) and a note,
 * one entry per local day. Pure TS. The values are the user's own feelings: no scores, no
 * judgement, and averages only over days that were logged.
 */
export const JOURNAL_LEVELS = [1, 2, 3, 4, 5] as const;
export type JournalLevel = (typeof JOURNAL_LEVELS)[number];
export const JOURNAL_NOTE_MAX = 2000;

export interface JournalEntry {
  id: string;
  /** Local date (YYYY-MM-DD). */
  date: string;
  mood: JournalLevel | null;
  energy: JournalLevel | null;
  stress: JournalLevel | null;
  note: string | null;
  updatedAt: string;
}

export interface JournalDraft {
  mood: JournalLevel | null;
  energy: JournalLevel | null;
  stress: JournalLevel | null;
  note: string | null;
}

export const normalizeLevel = (v: unknown): JournalLevel | null =>
  typeof v === 'number' && (JOURNAL_LEVELS as readonly number[]).includes(v) ? (v as JournalLevel) : null;

export type JournalError = 'empty' | 'noteTooLong';

/** Cleans a draft: trims the note (blank → null). Fails when nothing is filled in or the note is too long. */
export function validateJournal(draft: JournalDraft): { ok: true; draft: JournalDraft } | { ok: false; error: JournalError } {
  const note = draft.note?.trim() ? draft.note.trim() : null;
  if (note && note.length > JOURNAL_NOTE_MAX) return { ok: false, error: 'noteTooLong' };
  const clean: JournalDraft = { mood: normalizeLevel(draft.mood), energy: normalizeLevel(draft.energy), stress: normalizeLevel(draft.stress), note };
  if (clean.mood == null && clean.energy == null && clean.stress == null && clean.note == null) return { ok: false, error: 'empty' };
  return { ok: true, draft: clean };
}

export interface JournalAverages {
  /** Average of the days that have a value; null when none has. */
  mood: number | null;
  energy: number | null;
  stress: number | null;
  days: number;
}

/** Averages over logged values only (one decimal). Unlogged days are never counted. */
export function journalAverages(entries: readonly JournalEntry[]): JournalAverages {
  const avg = (key: 'mood' | 'energy' | 'stress') => {
    const values = entries.map((e) => e[key]).filter((v): v is JournalLevel => v != null);
    return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
  };
  return { mood: avg('mood'), energy: avg('energy'), stress: avg('stress'), days: entries.length };
}
