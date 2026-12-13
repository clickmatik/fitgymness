import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useSettingsStore } from '@/features/settings/settingsStore';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
// Importing the i18n module also initializes i18next before the first render.
import { resolveLanguage } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

export default function RootLayout() {
  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { colors, scheme } = useTheme();
  const { t, i18n } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const initWorkouts = useWorkoutStore((s) => s.init);

  useEffect(() => {
    const target = resolveLanguage(language);
    if (i18n.language !== target) void i18n.changeLanguage(target);
  }, [language, i18n]);

  useEffect(() => {
    // Restores any in-progress workout after an app kill (offline-first recovery).
    void initWorkouts();
  }, [initWorkouts]);

  const navTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accentText,
        background: colors.background,
        card: colors.background,
        text: colors.textPrimary,
        border: colors.border,
      },
    };
  }, [scheme, colors]);

  return (
    <NavigationThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.textPrimary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ title: t('profile.title') }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
        <Stack.Screen name="workout/active" options={{ title: t('workout.title'), presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="workout/exercises" options={{ title: t('library.title'), presentation: 'modal' }} />
        <Stack.Screen name="workout/summary" options={{ title: t('summary.title'), presentation: 'fullScreenModal', gestureEnabled: false, headerBackVisible: false }} />
      </Stack>
    </NavigationThemeProvider>
  );
}
