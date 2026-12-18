import { useEffect } from 'react';
import { Animated, Pressable, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { AppText, Icon, type IconName } from '@/components/ui';
import { useHaptics } from '@/lib/haptics';
import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

export const TAB_ICONS: Record<string, { active: IconName; inactive: IconName }> = {
  index: { active: 'home', inactive: 'home-outline' },
  gym: { active: 'barbell', inactive: 'barbell-outline' },
  nutrition: { active: 'nutrition', inactive: 'nutrition-outline' },
  coach: { active: 'sparkles', inactive: 'sparkles-outline' },
  progress: { active: 'stats-chart', inactive: 'stats-chart-outline' },
};

/**
 * Bottom navigation: hairline-topped bar, the active tab marked by a green
 * pill behind its icon (springs in). Same press/long-press events as the
 * default tab bar so navigation behaviour is unchanged.
 */
export function AppTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, spacing } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        backgroundColor: colors.tabBar,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: spacing.sm,
        paddingBottom: Math.max(insets.bottom, spacing.sm),
        paddingHorizontal: spacing.xs,
      }}
    >
      {state.routes.map((route, index) => {
        const title = descriptors[route.key]?.options.title;
        const focused = state.index === index;
        const label = typeof title === 'string' ? title : route.name;
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });
        return <TabItem key={route.key} label={label} name={route.name} focused={focused} onPress={onPress} onLongPress={onLongPress} />;
      })}
    </View>
  );
}

function TabItem({ label, name, focused, onPress, onLongPress }: { label: string; name: string; focused: boolean; onPress: () => void; onLongPress: () => void }) {
  const { colors, radii } = useTheme();
  const haptics = useHaptics();
  const reduced = useReducedMotion();
  const progress = useAnimatedValue(focused ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      progress.setValue(focused ? 1 : 0);
      return;
    }
    Animated.spring(progress, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 22, bounciness: 8 }).start();
  }, [focused, reduced, progress]);
  const icons = TAB_ICONS[name];
  const color = focused ? colors.accentText : colors.textTertiary;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      aria-selected={focused}
      accessibilityLabel={label}
      onPress={() => {
        if (!focused) haptics.light();
        onPress();
      }}
      onLongPress={onLongPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: touchTarget + 8, gap: 3 }}
    >
      <View style={{ width: 56, height: 30, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={{
            position: 'absolute',
            width: 56,
            height: 30,
            borderRadius: radii.pill,
            backgroundColor: colors.accentMuted,
            opacity: progress,
            transform: [{ scaleX: progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
          }}
        />
        {icons ? <Icon name={focused ? icons.active : icons.inactive} size={22} color={color} /> : null}
      </View>
      <AppText variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 13, fontWeight: focused ? '700' : '500', color: focused ? colors.textPrimary : colors.textTertiary }}>
        {label}
      </AppText>
    </Pressable>
  );
}
