import { BarlowSemiCondensed_500Medium } from '@expo-google-fonts/barlow-semi-condensed/500Medium';
import { BarlowSemiCondensed_600SemiBold } from '@expo-google-fonts/barlow-semi-condensed/600SemiBold';
import { BarlowSemiCondensed_700Bold } from '@expo-google-fonts/barlow-semi-condensed/700Bold';
import { BarlowSemiCondensed_800ExtraBold } from '@expo-google-fonts/barlow-semi-condensed/800ExtraBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/features/auth/state/authStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { usePushSetup } from '@/features/notifications/state/usePushSetup';
import { useReminderSync } from '@/features/reminders/state/useReminderSync';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useSubscriptionStore } from '@/features/subscription/state/subscriptionStore';
import { isApplyingRemoteProfile, useSyncStore } from '@/features/sync/state/syncStore';
import { useCustomExercisesStore } from '@/features/exercises/state/customExercisesStore';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
// Importing the i18n module also initializes i18next before the first render.
import { resolveLanguage } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    BarlowSemiCondensed_500Medium,
    BarlowSemiCondensed_600SemiBold,
    BarlowSemiCondensed_700Bold,
    BarlowSemiCondensed_800ExtraBold,
  });
  // Keep the splash until fonts are ready; if loading fails, fall back to system fonts.
  if (!fontsLoaded && !fontError) return null;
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
    // The user's own exercises load first: restoring a workout needs their tracking types.
    // Restores any in-progress workout after an app kill (offline-first recovery).
    void useCustomExercisesStore
      .getState()
      .refresh()
      .finally(() => void initWorkouts());
  }, [initWorkouts]);

  useSyncTriggers();
  useReminderSync();
  usePushSetup();

  // The plan follows the signed-in account (no account = Free).
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  useEffect(() => {
    void useSubscriptionStore.getState().refresh();
  }, [userId]);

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
          headerTitleStyle: { fontFamily: fontFamilies.text['600'], fontSize: 17 },
          headerBackTitleStyle: { fontFamily: fontFamilies.text['500'] },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="auth" options={{ title: t('auth.title'), presentation: 'modal' }} />
        <Stack.Screen name="reset-password" options={{ title: t('auth.resetTitle') }} />
        <Stack.Screen name="auth-callback" options={{ title: t('auth.title') }} />
        <Stack.Screen name="subscription" options={{ title: t('subscription.title') }} />
        <Stack.Screen name="legal" options={{ title: t('legal.privacy') }} />
        <Stack.Screen name="profile" options={{ title: t('profile.title') }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
        <Stack.Screen name="exercise-progress" options={{ title: t('progress.exerciseTitle') }} />
        <Stack.Screen name="exercise-detail" options={{ title: t('exerciseDetail.title') }} />
        <Stack.Screen name="home-cards" options={{ title: t('homeCards.title') }} />
        <Stack.Screen name="exercise-custom" options={{ title: t('customExercise.titleNew'), presentation: 'modal' }} />
        <Stack.Screen name="nutrition-calculator" options={{ title: t('nutrition.calc.title') }} />
        <Stack.Screen name="hydration" options={{ title: t('hydration.title') }} />
        <Stack.Screen name="habits" options={{ title: t('habits.title') }} />
        <Stack.Screen name="sleep" options={{ title: t('sleep.title') }} />
        <Stack.Screen name="body" options={{ title: t('body.title') }} />
        <Stack.Screen name="muscle-map" options={{ title: t('muscleMap.title') }} />
        <Stack.Screen name="victory" options={{ title: t('victory.title') }} />
        <Stack.Screen name="share-card" options={{ title: t('share.title') }} />
        <Stack.Screen name="journal" options={{ title: t('journal.title') }} />
        <Stack.Screen name="progress-photos" options={{ title: t('photos.title') }} />
        <Stack.Screen name="breathing" options={{ title: t('breathing.title') }} />
        <Stack.Screen name="social" options={{ title: t('social.title') }} />
        <Stack.Screen name="social-profile" options={{ title: t('social.editProfile') }} />
        <Stack.Screen name="social-report" options={{ title: t('social.report') }} />
        <Stack.Screen name="social-rivalry" options={{ title: t('social.rivalryOptIn') }} />
        <Stack.Screen name="admin-reports" options={{ title: t('moderation.title') }} />
        <Stack.Screen name="week-summary" options={{ title: t('weekSummary.title') }} />
        <Stack.Screen name="reminders" options={{ title: t('reminders.title') }} />
        <Stack.Screen name="saved-meals" options={{ title: t('savedMeals.title') }} />
        <Stack.Screen name="custom-foods" options={{ title: t('customFoods.title') }} />
        <Stack.Screen name="recipes" options={{ title: t('recipes.title') }} />
        <Stack.Screen name="recipe-edit" options={{ title: t('recipes.newTitle') }} />
        <Stack.Screen name="recipe-ingredient" options={{ title: t('recipes.ingredient.newTitle') }} />
        <Stack.Screen name="recipe-log" options={{ title: t('recipes.log'), presentation: 'modal' }} />
        <Stack.Screen name="shopping" options={{ title: t('shopping.title') }} />
        <Stack.Screen name="shopping-item" options={{ title: t('shopping.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="shopping-recipe" options={{ title: t('shopping.fromRecipe') }} />
        <Stack.Screen name="cook-with-pantry" options={{ title: t('cook.title') }} />
        <Stack.Screen name="meal-plan" options={{ title: t('mealPlan.title') }} />
        <Stack.Screen name="meal-plan-item" options={{ title: t('mealPlan.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="meal-plan-shopping" options={{ title: t('mealPlan.toShopping') }} />
        <Stack.Screen name="pantry" options={{ title: t('pantry.title') }} />
        <Stack.Screen name="pantry-item" options={{ title: t('pantry.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="custom-food-edit" options={{ title: t('customFoods.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="copy-meal" options={{ title: t('copyMeal.title'), presentation: 'modal' }} />
        <Stack.Screen name="text-log" options={{ title: t('textLog.title'), presentation: 'modal' }} />
        <Stack.Screen name="saved-meal-new" options={{ title: t('savedMeals.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="habit-edit" options={{ title: t('habits.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="data-export" options={{ title: t('privacy.export.title') }} />
        <Stack.Screen name="diary-entry" options={{ title: t('nutrition.entry.newTitle'), presentation: 'modal' }} />
        <Stack.Screen name="basic-foods" options={{ title: t('nutrition.basicFoods.title'), presentation: 'modal' }} />
        <Stack.Screen name="food-search" options={{ title: t('nutrition.foodSearch.title'), presentation: 'modal' }} />
        <Stack.Screen name="barcode-scan" options={{ title: t('nutrition.barcodeScan.title'), presentation: 'modal' }} />
        <Stack.Screen name="workout/active" options={{ title: t('workout.title'), presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="workout/session" options={{ title: t('pastWorkout.title') }} />
        <Stack.Screen name="workout/exercises" options={{ title: t('library.title'), presentation: 'modal' }} />
        <Stack.Screen name="workout/swap" options={{ title: t('swap.title'), presentation: 'modal' }} />
        <Stack.Screen name="interval-timer" options={{ title: t('intervals.title') }} />
        <Stack.Screen name="one-rep-max" options={{ title: t('oneRm.title') }} />
        <Stack.Screen name="plates" options={{ title: t('plates.title') }} />
        <Stack.Screen name="workout-history" options={{ title: t('workoutHistory.title') }} />
        <Stack.Screen name="nutrition-trend" options={{ title: t('trend.title') }} />
        <Stack.Screen name="workout/shorten" options={{ title: t('shorten.title'), presentation: 'modal' }} />
        <Stack.Screen name="routine/edit" options={{ title: t('routines.newTitle') }} />
        <Stack.Screen name="routine/folder" options={{ title: t('routineFolders.title') }} />
        <Stack.Screen name="routine/templates" options={{ title: t('routineTemplates.title') }} />
        <Stack.Screen name="routine/import" options={{ title: t('routineShare.importTitle') }} />
        <Stack.Screen name="workout/summary" options={{ title: t('summary.title'), presentation: 'fullScreenModal', gestureEnabled: false, headerBackVisible: false }} />
      </Stack>
    </NavigationThemeProvider>
  );
}

/** Starts auth and runs sync on sign-in, app foreground and finished workouts. */
function useSyncTriggers() {
  const initAuth = useAuthStore((s) => s.init);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const lastFinished = useWorkoutStore((s) => s.lastFinished);
  const syncNow = useSyncStore((s) => s.syncNow);
  const refreshPending = useSyncStore((s) => s.refreshPending);

  useEffect(() => initAuth(), [initAuth]);

  useEffect(() => {
    void syncNow();
  }, [userId, lastFinished, syncNow]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncNow();
      else void refreshPending();
    });
    return () => sub.remove();
  }, [syncNow, refreshPending]);

  // Profile-relevant settings changes must reach the server profile.
  useEffect(
    () =>
      useSettingsStore.subscribe((now, prev) => {
        if (isApplyingRemoteProfile()) return;
        if (
          now.displayName !== prev.displayName ||
          now.language !== prev.language ||
          now.weightUnit !== prev.weightUnit ||
          now.wellbeingMode !== prev.wellbeingMode
        ) {
          useProfileStore.getState().markProfileDirty();
        }
      }),
    [],
  );
}
