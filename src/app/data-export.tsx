import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, StackScreen } from '@/components/ui';
import { useDataExport } from '@/features/privacy/state/useDataExport';
import { useTheme } from '@/theme/ThemeProvider';

const INCLUDED = ['account', 'profile', 'workouts', 'routines', 'diary', 'water', 'habits', 'sleep', 'savedMeals', 'customFoods', 'recipes', 'shopping', 'mealPlan', 'pantry', 'body', 'goals', 'settings'] as const;

export default function DataExportScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { status, run } = useDataExport();
  const working = status.kind === 'working' ? status.exportKind : null;

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('privacy.export.intro')}
      </AppText>

      <SectionHeader title={t('privacy.export.includedTitle')} />
      <Card style={{ gap: spacing.md }}>
        {INCLUDED.map((key) => (
          <View key={key} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
            <Icon name="checkmark-circle-outline" size={20} color={colors.accentText} />
            <AppText variant="body" style={{ flex: 1 }}>
              {t(`privacy.export.included.${key}`)}
            </AppText>
          </View>
        ))}
        <AppText variant="caption" tone="secondary">
          {t('privacy.export.notIncluded')}
        </AppText>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <Icon name="lock-closed-outline" size={20} color={colors.warning} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t('privacy.export.sensitiveTitle')}
          </AppText>
        </View>
        <AppText variant="caption" tone="secondary">
          {t('privacy.export.sensitiveBody')}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {t('privacy.export.serverNote')}
        </AppText>
      </Card>

      <Button
        label={t('privacy.export.button')}
        icon="download-outline"
        size="lg"
        fullWidth
        loading={working === 'json'}
        disabled={working !== null}
        accessibilityHint={t('privacy.export.buttonHint')}
        onPress={() => void run('json')}
      />

      <SectionHeader title={t('privacy.export.csv.title')} />
      <Card style={{ gap: spacing.md }}>
        <AppText variant="body" tone="secondary">
          {t('privacy.export.csv.intro')}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {t('privacy.export.csv.format')}
        </AppText>
        <Button
          label={t('privacy.export.csv.workoutsButton')}
          icon="barbell-outline"
          variant="secondary"
          fullWidth
          loading={working === 'workoutsCsv'}
          disabled={working !== null}
          accessibilityHint={t('privacy.export.csv.workoutsHint')}
          onPress={() => void run('workoutsCsv')}
        />
        <Button
          label={t('privacy.export.csv.diaryButton')}
          icon="nutrition-outline"
          variant="secondary"
          fullWidth
          loading={working === 'diaryCsv'}
          disabled={working !== null}
          accessibilityHint={t('privacy.export.csv.diaryHint')}
          onPress={() => void run('diaryCsv')}
        />
      </Card>

      <View accessibilityLiveRegion="polite" style={{ marginTop: spacing.md }}>
        {status.kind === 'done' ? (
          <AppText variant="body" align="center">
            {status.exportKind === 'json'
              ? t('privacy.export.done', {
                  workouts: status.summary.workouts,
                  sets: status.summary.sets,
                  routines: status.summary.routines,
                  entries: status.summary.diaryEntries,
                  water: status.summary.waterLogs,
                  habits: status.summary.habits,
                  nights: status.summary.sleepNights,
                  savedMeals: status.summary.savedMeals,
                  customFoods: status.summary.customFoods,
                  recipes: status.summary.recipes,
                  shopping: status.summary.shoppingItems,
                  plan: status.summary.plannedMeals,
                  pantry: status.summary.pantryItems,
                  body: status.summary.bodyEntries,
                  journal: status.summary.journalDays,
                })
              : t(`privacy.export.csv.done.${status.exportKind}`, { rows: status.rows })}
          </AppText>
        ) : null}
        {status.kind === 'done' && status.exportKind === 'json' && status.summary.serverRecords !== 'notSignedIn' ? (
          <AppText variant="caption" tone={status.summary.serverRecords === 'included' ? 'secondary' : 'warning'} align="center" style={{ marginTop: spacing.xs }}>
            {status.summary.serverRecords === 'included' ? t('privacy.export.serverIncluded') : t('privacy.export.serverUnavailable')}
          </AppText>
        ) : null}
        {status.kind === 'done' ? null : status.kind === 'unavailable' ? (
          <AppText variant="body" tone="warning" align="center">
            {t('privacy.export.unavailable')}
          </AppText>
        ) : status.kind === 'error' ? (
          <AppText variant="body" tone="danger" align="center">
            {t('privacy.export.error')}
          </AppText>
        ) : null}
      </View>
    </StackScreen>
  );
}
