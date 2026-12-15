import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { localDateKey } from '../domain/dates';
import type { DiaryEntry } from '../domain/types';
import { getDiaryRepository, useDiaryStore } from './diaryStore';

export interface TodayDiary {
  date: string;
  entries: DiaryEntry[];
  loaded: boolean;
  error: boolean;
}

/**
 * Today's diary entries, whatever day the Nutrition tab is showing. Reloads when the
 * screen gains focus and whenever the diary store changes (an entry saved elsewhere).
 */
export function useTodayDiary(): TodayDiary {
  const [state, setState] = useState<TodayDiary>({ date: localDateKey(new Date()), entries: [], loaded: false, error: false });
  const diaryVersion = useDiaryStore((s) => s.entries);

  useFocusEffect(
    useCallback(() => {
      void diaryVersion; // reload whenever the diary store changes
      let cancelled = false;
      const date = localDateKey(new Date());
      getDiaryRepository()
        .then((repo) => repo.listDay(date))
        .then((entries) => {
          if (!cancelled) setState({ date, entries, loaded: true, error: false });
        })
        .catch(() => {
          if (!cancelled) setState((s) => ({ ...s, date, loaded: true, error: true }));
        });
      return () => {
        cancelled = true;
      };
    }, [diaryVersion]),
  );

  return state;
}
