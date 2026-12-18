import { Redirect } from 'expo-router';
import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, type IconName } from '@/components/ui';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { ActiveWorkoutDock } from '@/features/workouts/components/ActiveWorkoutDock';
import { useStoresHydrated } from '@/lib/useStoresHydrated';
import { useTheme } from '@/theme/ThemeProvider';

const TAB_ICONS: Record<string, { active: IconName; inactive: IconName }> = {
  index: { active: 'home', inactive: 'home-outline' },
  gym: { active: 'barbell', inactive: 'barbell-outline' },
  nutrition: { active: 'nutrition', inactive: 'nutrition-outline' },
  coach: { active: 'sparkles', inactive: 'sparkles-outline' },
  progress: { active: 'stats-chart', inactive: 'stats-chart-outline' },
};

/** Exactly five tabs (FITGYMNESS_MASTER §3.1). Do not add more. */
export default function TabLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const hydrated = useStoresHydrated();
  const onboarded = useProfileStore((s) => !!s.onboardingCompletedAt);
  if (!hydrated) return null; // wait for saved profile before deciding (web loads storage async)
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      // The in-progress workout card sits right above the tab bar on every tab.
      tabBar={(props) => (
        <View>
          <ActiveWorkoutDock />
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border },
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        tabBarIcon: ({ focused, color }) => {
          const icons = TAB_ICONS[route.name];
          return icons ? <Icon name={focused ? icons.active : icons.inactive} color={typeof color === 'string' ? color : undefined} size={24} /> : null;
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="gym" options={{ title: t('tabs.gym') }} />
      <Tabs.Screen name="nutrition" options={{ title: t('tabs.nutrition') }} />
      <Tabs.Screen name="coach" options={{ title: t('tabs.coach') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
    </Tabs>
  );
}
