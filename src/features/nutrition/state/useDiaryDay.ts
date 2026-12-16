import { useEffect, useState } from 'react';

import type { DiaryEntry } from '../domain/types';
import { getDiaryRepository } from './diaryStore';

export interface DiaryDay {
  entries: DiaryEntry[];
  loaded: boolean;
  error: boolean;
}

/** Diary entries of any day (read-only view, e.g. to copy from it). */
export function useDiaryDay(date: string): DiaryDay {
  const [state, setState] = useState<(DiaryDay & { date: string }) | null>(null);
  useEffect(() => {
    let cancelled = false;
    getDiaryRepository()
      .then((repo) => repo.listDay(date))
      .then((entries) => !cancelled && setState({ date, entries, loaded: true, error: false }))
      .catch(() => !cancelled && setState({ date, entries: [], loaded: true, error: true }));
    return () => {
      cancelled = true;
    };
  }, [date]);
  return state && state.date === date ? state : { entries: [], loaded: false, error: false };
}
