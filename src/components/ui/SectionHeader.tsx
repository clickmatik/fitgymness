import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

export function SectionHeader({ title, right, subtitle }: { title: string; right?: React.ReactNode; subtitle?: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.xxxl, marginBottom: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="title" accessibilityRole="header" style={{ fontSize: 22, lineHeight: 26 }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="secondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}
