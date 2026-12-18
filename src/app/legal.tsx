import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, StackScreen, StatusBadge } from '@/components/ui';
import { legalText, type LegalDoc } from '@/content/legal';
import { useTheme } from '@/theme/ThemeProvider';

/** Privacy policy / terms of use (DRAFT, pending legal review — shown as such). */
export default function LegalScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const which: LegalDoc = doc === 'terms' ? 'terms' : 'privacy';
  const text = legalText(which, i18n.language);
  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <Stack.Screen options={{ title: text.title }} />
      <Card style={{ gap: spacing.sm }}>
        <StatusBadge kind="sample" label={t('legal.draftBadge')} />
        <AppText variant="caption" tone="secondary">
          {t('legal.draftNote')}
        </AppText>
      </Card>
      <AppText variant="caption" tone="secondary">
        {text.updated}
      </AppText>
      {text.sections.map((section) => (
        <View key={section.title} style={{ gap: spacing.sm }}>
          <AppText variant="heading" accessibilityRole="header">
            {section.title}
          </AppText>
          {section.paragraphs.map((p) => (
            <AppText key={p} variant="body" tone="secondary">
              {p}
            </AppText>
          ))}
        </View>
      ))}
    </StackScreen>
  );
}
