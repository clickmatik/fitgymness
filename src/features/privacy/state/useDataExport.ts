import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getDb } from '@/db/client';
import { useAuthStore } from '@/features/auth/state/authStore';
import { exerciseName, getExercise } from '@/features/exercises/domain/catalog';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSettingsStore } from '@/features/settings/settingsStore';

import { deliverExportFile } from '../data/exportFile';
import { ExportRepository } from '../data/exportRepository';
import { buildExport, exportFileName, pickPlainData, serializeExport, summarizeExport, type ExportSummary } from '../domain/exportData';

export type ExportStatus = { kind: 'idle' } | { kind: 'working' } | { kind: 'done'; summary: ExportSummary } | { kind: 'unavailable' } | { kind: 'error' };

/** Builds the personal data export from this device and hands it to the share sheet / browser download. */
export function useDataExport() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<ExportStatus>({ kind: 'idle' });

  const run = async () => {
    if (status.kind === 'working') return;
    setStatus({ kind: 'working' });
    try {
      const rows = await new ExportRepository(await getDb()).readAll();
      const user = useAuthStore.getState().session?.user;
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
        exerciseName: (id) => {
          const exercise = getExercise(id);
          return exercise ? exerciseName(exercise, i18n.language) : null;
        },
      });
      const result = await deliverExportFile(exportFileName(now), serializeExport(data), t('privacy.export.shareTitle'));
      setStatus(result === 'shared' ? { kind: 'done', summary: summarizeExport(data) } : { kind: 'unavailable' });
    } catch {
      // Never log the export contents (health data).
      setStatus({ kind: 'error' });
    }
  };

  return { status, run };
}
