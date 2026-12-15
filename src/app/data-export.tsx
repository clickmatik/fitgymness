import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, StackScreen } from '@/components/ui';
import { useDataExport } from '@/features/privacy/state/useDataExport';
import { useTheme } from '@/theme/ThemeProvider';

const INCLUDED = ['account', 'profile', 'workouts', 'routines', 'diary', 'goals', 'settings'] as const;

export default function DataExportScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { status, run } = useDataExport();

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
        loading={status.kind === 'working'}
        accessibilityHint={t('privacy.export.buttonHint')}
        onPress={() => void run()}
      />

      <View accessibilityLiveRegion="polite" style={{ marginTop: spacing.md }}>
        {status.kind === 'done' ? (
          <AppText variant="body" align="center">
            {t('privacy.export.done', {
              workouts: status.summary.workouts,
              sets: status.summary.sets,
              routines: status.summary.routines,
              entries: status.summary.diaryEntries,
            })}
          </AppText>
        ) : status.kind === 'unavailable' ? (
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
