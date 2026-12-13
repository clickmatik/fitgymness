import { View } from 'react-native';

import { AppText } from './AppText';

export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`} style={{ flex: 1 }}>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <AppText variant="metric" tabular>
          {value}
        </AppText>
        {unit ? (
          <AppText variant="caption" tone="secondary">
            {unit}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
