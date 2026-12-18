import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppTabBar } from '@/components/navigation/AppTabBar';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { ActiveWorkoutDock } from '@/features/workouts/components/ActiveWorkoutDock';
import { useStoresHydrated } from '@/lib/useStoresHydrated';
import { useReducedMotion } from '@/lib/useReducedMotion';

/** Exactly five tabs (FITGYMNESS_MASTER §3.1). Do not add more. */
export default function TabLayout() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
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
          <AppTabBar {...props} />
        </View>
      )}
      screenOptions={{
        headerShown: false,
        // Short cross-fade between tabs; none when the OS asks for reduced motion.
        animation: reduced ? 'none' : 'fade',
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="gym" options={{ title: t('tabs.gym') }} />
      <Tabs.Screen name="nutrition" options={{ title: t('tabs.nutrition') }} />
      <Tabs.Screen name="coach" options={{ title: t('tabs.coach') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
    </Tabs>
  );
}
