import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Icon, SectionHeader, StatusBadge, TabScreen } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

/** Coach shell. No fake chat: the AI coach requires a server-side AI layer (Phase 2). */
export default function CoachScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const caps = [t('coach.cap1'), t('coach.cap2'), t('coach.cap3'), t('coach.cap4')];
  return (
    <TabScreen title={t('coach.title')}>
      <AppText variant="body" tone="secondary">
        {t('coach.intro')}
      </AppText>
      <Card style={{ marginTop: spacing.xl, gap: spacing.md }}>
        <StatusBadge kind="notConnected" label={t('common.notConnected')} />
        <AppText variant="body">{t('coach.notConfigured')}</AppText>
      </Card>
      <SectionHeader title={t('coach.capabilities')} right={<StatusBadge kind="pro" label={t('nutrition.pro')} />} />
      <View style={{ gap: spacing.md }}>
        {caps.map((c) => (
          <View key={c} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
            <Icon name="checkmark-circle-outline" color={colors.accentText} size={20} />
            <AppText variant="body" style={{ flex: 1 }}>
              {c}
            </AppText>
          </View>
        ))}
      </View>
      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xxl }}>
        {t('coach.safety')}
      </AppText>
    </TabScreen>
  );
}
