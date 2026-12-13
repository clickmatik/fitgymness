import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

export function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xxl, marginBottom: spacing.md }}>
      <AppText variant="overline" tone="secondary" accessibilityRole="header" uppercase>
        {title}
      </AppText>
      {right}
    </View>
  );
}
