import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useSettingsStore } from '@/features/settings/settingsStore';

/** Haptics that respect the user's setting and silently no-op where unsupported. */
export function useHaptics() {
  const enabled = useSettingsStore((s) => s.hapticsEnabled);
  const active = enabled && Platform.OS !== 'web';
  return {
    light: () => {
      if (active) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    },
    success: () => {
      if (active) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    },
  };
}
