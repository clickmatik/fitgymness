import { journalAverages, validateJournal, type JournalEntry } from '../journal';

const entry = (date: string, mood: number | null, energy: number | null, stress: number | null): JournalEntry =>
  ({ id: date, date, mood, energy, stress, note: null, updatedAt: '' }) as JournalEntry;

describe('journal', () => {
  it('needs at least one value and trims the note', () => {
    expect(validateJournal({ mood: null, energy: null, stress: null, note: '   ' })).toEqual({ ok: false, error: 'empty' });
    expect(validateJournal({ mood: null, energy: null, stress: null, note: '  hoy bien ' })).toEqual({ ok: true, draft: { mood: null, energy: null, stress: null, note: 'hoy bien' } });
    expect(validateJournal({ mood: 9 as never, energy: 3, stress: null, note: null })).toEqual({ ok: true, draft: { mood: null, energy: 3, stress: null, note: null } });
    expect(validateJournal({ mood: 3, energy: null, stress: null, note: 'x'.repeat(2001) })).toEqual({ ok: false, error: 'noteTooLong' });
  });

  it('averages logged values only', () => {
    expect(journalAverages([entry('a', 4, null, 2), entry('b', 3, null, null), entry('c', null, null, 5)])).toEqual({ mood: 3.5, energy: null, stress: 3.5, days: 3 });
    expect(journalAverages([])).toEqual({ mood: null, energy: null, stress: null, days: 0 });
  });
});
