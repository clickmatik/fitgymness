import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getDb } from '@/db/client';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useCoachStore } from '@/features/coach/state/coachStore';
import { exerciseName, getExercise } from '@/features/exercises/domain/catalog';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { supabase } from '@/lib/supabase';

import { deliverExportFile } from '../data/exportFile';
import { fetchServerRecords } from '../data/serverRecords';
import { ExportRepository } from '../data/exportRepository';
import {
  csvFormatFor,
  diaryCsv,
  DIARY_COLUMNS,
  exportFileNameFor,
  SET_COLUMNS,
  workoutSetsCsv,
  type CsvTranslations,
  type ExportKind,
} from '../domain/csvExport';
import { buildExport, pickPlainData, serializeExport, summarizeExport, type ExportSummary, type ServerRecordsInput } from '../domain/exportData';

export type ExportStatus =
  | { kind: 'idle' }
  | { kind: 'working'; exportKind: ExportKind }
  | { kind: 'done'; exportKind: 'json'; summary: ExportSummary }
  | { kind: 'done'; exportKind: 'workoutsCsv' | 'diaryCsv'; rows: number }
  | { kind: 'unavailable' }
  | { kind: 'error' };

/** Builds the personal data export from this device and hands it to the share sheet / browser download. */
export function useDataExport() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<ExportStatus>({ kind: 'idle' });

  const csvTranslations = (): CsvTranslations => ({
    yes: t('privacy.export.csv.yes'),
    no: t('privacy.export.csv.no'),
    setHeader: Object.fromEntries(SET_COLUMNS.map((c) => [c, t(`privacy.export.csv.setColumns.${c}`)])) as CsvTranslations['setHeader'],
    diaryHeader: Object.fromEntries(DIARY_COLUMNS.map((c) => [c, t(`privacy.export.csv.diaryColumns.${c}`)])) as CsvTranslations['diaryHeader'],
    setType: (type) => t(`workout.setTypeNames.${type}`, { defaultValue: type }),
    side: (side) => t(`sides.${side}`, { defaultValue: side }),
    meal: (meal) => t(`nutrition.meals.${meal}`, { defaultValue: meal }),
    source: (source) => t(`privacy.export.csv.sources.${source}`, { defaultValue: source }),
    localDate: (iso) => localDateKey(new Date(iso)),
  });

  const run = async (exportKind: ExportKind = 'json') => {
    if (status.kind === 'working') return;
    setStatus({ kind: 'working', exportKind });
    try {
      const rows = await new ExportRepository(await getDb()).readAll();
      const user = useAuthStore.getState().session?.user;
      // Server-only records go in the full (JSON) export; CSVs are tables of workouts/diary only.
      let serverRecords: ServerRecordsInput | undefined;
      if (exportKind === 'json') {
        if (!user) serverRecords = { status: 'notSignedIn' };
        else serverRecords = supabase ? await fetchServerRecords(supabase, user.created_at ?? null) : { status: 'unavailable' };
      }
      const now = new Date();
      const data = buildExport({
        exportedAt: now.toISOString(),
        appVersion: Constants.expoConfig?.version ?? null,
        about: t('privacy.export.fileAbout'),
        account: user ? { userId: user.id, email: user.email ?? null } : null,
        profile: pickPlainData(useProfileStore.getState(), ['birthDate', 'preferences', 'onboardingCompletedAt', 'cloudConsentAt']),
        settings: pickPlainData(useSettingsStore.getState(), [
          'displayName',
          'themePreference',
          'language',
          'weightUnit',
          'hapticsEnabled',
          'wellbeingMode',
          'defaultRestSeconds',
          'effortScale',
          'restAlertsEnabled',
        ]),
        nutritionGoals: pickPlainData(useNutritionGoalsStore.getState(), ['inputs', 'screening', 'targets']),
        rows,
        serverRecords,
        coach: pickPlainData(useCoachStore.getState(), ['consentAt', 'shareData', 'messages']),
        exerciseName: (id) => {
          const exercise = getExercise(id);
          return exercise ? exerciseName(exercise, i18n.language) : null;
        },
      });
      const fileName = exportFileNameFor(exportKind, now);
      const title = t('privacy.export.shareTitle');
      if (exportKind === 'json') {
        const result = await deliverExportFile(fileName, serializeExport(data), title, 'application/json');
        setStatus(result === 'shared' ? { kind: 'done', exportKind, summary: summarizeExport(data) } : { kind: 'unavailable' });
        return;
      }
      const fmt = csvFormatFor(i18n.language);
      const csv = exportKind === 'workoutsCsv' ? workoutSetsCsv(data, fmt, csvTranslations()) : diaryCsv(data, fmt, csvTranslations());
      const result = await deliverExportFile(fileName, csv.text, title, 'text/csv');
      setStatus(result === 'shared' ? { kind: 'done', exportKind, rows: csv.rows } : { kind: 'unavailable' });
    } catch {
      // Never log the export contents (health data).
      setStatus({ kind: 'error' });
    }
  };

  return { status, run };
}
