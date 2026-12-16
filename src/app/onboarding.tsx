import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, TextField } from '@/components/ui';
import { SLOGAN } from '@/content/phrases';
import {
  checkBirthDate,
  composeIsoDate,
  EXPERIENCE_LEVELS,
  FITNESS_GOALS,
  toggleGoal,
  SELECTABLE_EQUIPMENT,
  TRAINING_LOCATIONS,
  type TrainingPreferences,
} from '@/features/onboarding/domain/profile';
import { useAuthStore } from '@/features/auth/state/authStore';
import { ALLERGENS, DIETS, normalizeAllergens } from '@/features/nutrition/domain/dietary';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSyncStore } from '@/features/sync/state/syncStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useStoresHydrated } from '@/lib/useStoresHydrated';
import { useTheme } from '@/theme/ThemeProvider';

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const MINUTES = [30, 45, 60, 75, 90];
const TOTAL_STEPS = 6;

/**
 * Onboarding (FITGYMNESS_MASTER §5.1). Local-first: works without an account.
 * `?mode=edit` reuses the training steps to edit preferences later.
 */
/**
 * The form drafts are seeded from the saved profile, so wait until it has loaded (on web it
 * loads asynchronously): otherwise a direct visit could start from — and save — empty values.
 */
export default function OnboardingRoute() {
  return useStoresHydrated() ? <OnboardingScreen /> : null;
}

function OnboardingScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const editing = mode === 'edit';

  const profile = useProfileStore();
  const displayName = useSettingsStore((s) => s.displayName);
  const setDisplayName = useSettingsStore((s) => s.setDisplayName);

  const [step, setStep] = useState(editing ? 2 : 0);
  const [name, setName] = useState(displayName);
  const [day, setDay] = useState(profile.birthDate?.slice(8, 10) ?? '');
  const [month, setMonth] = useState(profile.birthDate?.slice(5, 7) ?? '');
  const [year, setYear] = useState(profile.birthDate?.slice(0, 4) ?? '');
  const [birthError, setBirthError] = useState<string | null>(null);
  const [underage, setUnderage] = useState(false);
  const [prefs, setPrefs] = useState<TrainingPreferences>(profile.preferences);
  const accountsConfigured = useAuthStore((s) => s.configured);
  const signedIn = useAuthStore((s) => !!s.session);
  const syncStatus = useSyncStore((s) => s.status);

  // Returning user on a new device: once sync restores a completed profile, skip onboarding.
  useEffect(() => {
    if (!editing && profile.onboardingCompletedAt) router.replace('/');
  }, [editing, profile.onboardingCompletedAt]);

  const birthIso = composeIsoDate(day, month, year);
  const lastStep = TOTAL_STEPS - 1;

  const next = () => {
    if (step === 1) {
      const check = checkBirthDate(birthIso, new Date());
      if (check === 'underage') return setUnderage(true);
      if (check !== 'ok') return setBirthError(check === 'implausible' ? t('onboarding.birthImplausible') : t('onboarding.birthInvalid'));
      setBirthError(null);
    }
    if (step < lastStep) return setStep(step + 1);
    // Finish
    if (editing) {
      profile.updatePreferences(prefs);
      router.back();
      return;
    }
    setDisplayName(name);
    profile.completeOnboarding({ birthDate: birthIso as string, preferences: prefs });
    router.replace('/');
  };

  if (underage) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, padding: spacing.xxl, justifyContent: 'center', gap: spacing.lg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <Icon name="heart-outline" size={40} color={colors.accentText} />
        <AppText variant="title" accessibilityRole="header">
          {t('onboarding.underageTitle')}
        </AppText>
        <AppText variant="body" tone="secondary">
          {t('onboarding.underageBody')}
        </AppText>
        <Button
          label={t('onboarding.back')}
          variant="secondary"
          onPress={() => {
            setUnderage(false);
            setYear('');
          }}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={editing ? { title: t('onboarding.editTitle') } : { headerShown: false }} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.xxl, paddingTop: (editing ? 0 : insets.top) + spacing.xl, gap: spacing.xl, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        {!editing ? (
          <View style={{ gap: spacing.sm }}>
            <AppText variant="overline" tone="accent" uppercase>
              {SLOGAN}
            </AppText>
            <ProgressDots step={step} total={TOTAL_STEPS} label={t('onboarding.step', { n: step + 1, total: TOTAL_STEPS })} />
          </View>
        ) : null}

        {step === 0 ? (
          <View style={{ gap: spacing.lg }}>
            <AppText variant="display" accessibilityRole="header">
              {t('onboarding.welcomeTitle')}
            </AppText>
            <AppText variant="body" tone="secondary">
              {t('onboarding.welcomeBody')}
            </AppText>
            <TextField label={t('onboarding.nameLabel')} value={name} onChangeText={setName} maxLength={40} autoComplete="name" placeholder={t('profile.displayNamePlaceholder')} />
            {accountsConfigured && !signedIn ? (
              <Button label={t('onboarding.haveAccount')} icon="log-in-outline" variant="ghost" onPress={() => router.push({ pathname: '/auth', params: { mode: 'signIn' } })} />
            ) : null}
            {signedIn ? (
              <Card style={{ gap: spacing.xs }} accessibilityLiveRegion="polite">
                <AppText variant="bodyStrong">{syncStatus === 'syncing' ? t('onboarding.restoring') : t('onboarding.signedInNoProfile')}</AppText>
                {syncStatus === 'error' ? (
                  <AppText variant="caption" tone="danger">
                    {t('sync.reasons.failed')}
                  </AppText>
                ) : null}
              </Card>
            ) : null}
          </View>
        ) : null}

        {step === 1 ? (
          <View style={{ gap: spacing.lg }}>
            <AppText variant="title" accessibilityRole="header">
              {t('onboarding.birthTitle')}
            </AppText>
            <AppText variant="body" tone="secondary">
              {t('onboarding.birthBody')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <TextField label={t('onboarding.day')} value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label={t('onboarding.month')} value={month} onChangeText={setMonth} keyboardType="number-pad" maxLength={2} />
              </View>
              <View style={{ flex: 1.4 }}>
                <TextField label={t('onboarding.year')} value={year} onChangeText={setYear} keyboardType="number-pad" maxLength={4} />
              </View>
            </View>
            {birthError ? (
              <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
                {birthError}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {step === 2 ? (
          <View style={{ gap: spacing.lg }}>
            <AppText variant="title" accessibilityRole="header">
              {t('onboarding.goalsTitle')}
            </AppText>
            <AppText variant="body" tone="secondary">
              {t('onboarding.goalsBody')}
            </AppText>
            <ChipGroup>
              {FITNESS_GOALS.map((g) => (
                <Chip key={g} label={t(`onboarding.goals.${g}`)} selected={prefs.goals.includes(g)} onPress={() => setPrefs({ ...prefs, goals: toggleGoal(prefs.goals, g) })} />
              ))}
            </ChipGroup>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={{ gap: spacing.lg }}>
            <AppText variant="title" accessibilityRole="header">
              {t('onboarding.trainingTitle')}
            </AppText>
            <Field label={t('onboarding.experience')}>
              <ChipGroup>
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <Chip key={lvl} label={t(`onboarding.experienceLevels.${lvl}`)} selected={prefs.experience === lvl} onPress={() => setPrefs({ ...prefs, experience: lvl })} />
                ))}
              </ChipGroup>
            </Field>
            <Field label={t('onboarding.weeklyDays')}>
              <ChipGroup>
                {DAYS.map((d) => (
                  <Chip key={d} label={String(d)} selected={prefs.weeklyDays === d} onPress={() => setPrefs({ ...prefs, weeklyDays: d })} />
                ))}
              </ChipGroup>
            </Field>
            <Field label={t('onboarding.sessionMinutes')}>
              <ChipGroup>
                {MINUTES.map((m) => (
                  <Chip key={m} label={`${m}`} selected={prefs.sessionMinutes === m} onPress={() => setPrefs({ ...prefs, sessionMinutes: m })} />
                ))}
              </ChipGroup>
            </Field>
          </View>
        ) : null}

        {step === 4 ? (
          <View style={{ gap: spacing.lg }}>
            <AppText variant="title" accessibilityRole="header">
              {t('onboarding.whereTitle')}
            </AppText>
            <Field label={t('onboarding.location')}>
              <ChipGroup>
                {TRAINING_LOCATIONS.map((l) => (
                  <Chip key={l} label={t(`onboarding.locations.${l}`)} selected={prefs.location === l} onPress={() => setPrefs({ ...prefs, location: l })} />
                ))}
              </ChipGroup>
            </Field>
            <Field label={t('onboarding.equipment')}>
              <ChipGroup>
                {SELECTABLE_EQUIPMENT.map((e) => (
                  <Chip
                    key={e}
                    label={t(`equipment.${e}`)}
                    selected={prefs.equipment.includes(e)}
                    onPress={() =>
                      setPrefs({ ...prefs, equipment: prefs.equipment.includes(e) ? prefs.equipment.filter((x) => x !== e) : [...prefs.equipment, e] })
                    }
                  />
                ))}
              </ChipGroup>
              <AppText variant="caption" tone="secondary">
                {t('onboarding.equipmentNote')}
              </AppText>
            </Field>
            <Field label={t('onboarding.exercisePrefs')}>
              <AppText variant="caption" tone="secondary">
                {t('onboarding.exercisePrefsNote')}
              </AppText>
              {prefs.avoidedExercises.length > 0 ? (
                <AppText variant="caption" tone="secondary">
                  {t('onboarding.avoidedCount', { count: prefs.avoidedExercises.length })}
                </AppText>
              ) : null}
            </Field>
            <TextField
              label={t('onboarding.limitations')}
              value={prefs.limitations}
              onChangeText={(v) => setPrefs({ ...prefs, limitations: v })}
              placeholder={t('onboarding.limitationsPlaceholder')}
              hint={t('onboarding.limitationsNote')}
              multiline
              maxLength={1000}
              style={{ minHeight: 88, paddingTop: spacing.md, textAlignVertical: 'top' }}
            />
          </View>
        ) : null}

        {step === 5 ? (
          <View style={{ gap: spacing.lg }}>
            <AppText variant="title" accessibilityRole="header">
              {t('onboarding.foodTitle')}
            </AppText>
            <Field label={t('onboarding.diet')}>
              <ChipGroup>
                {DIETS.map((d) => (
                  <Chip key={d} label={t(`diets.${d}`)} selected={prefs.diet === d} onPress={() => setPrefs({ ...prefs, diet: prefs.diet === d ? null : d })} />
                ))}
              </ChipGroup>
            </Field>
            <Field label={t('onboarding.allergens')}>
              <ChipGroup>
                {ALLERGENS.map((a) => (
                  <Chip
                    key={a}
                    label={t(`allergens.${a}`)}
                    selected={prefs.allergens.includes(a)}
                    onPress={() =>
                      setPrefs({ ...prefs, allergens: normalizeAllergens(prefs.allergens.includes(a) ? prefs.allergens.filter((x) => x !== a) : [...prefs.allergens, a]) })
                    }
                  />
                ))}
              </ChipGroup>
              <AppText variant="caption" tone="secondary">
                {t('onboarding.allergensNote')}
              </AppText>
            </Field>
            {!editing ? (
              <AppText variant="caption" tone="secondary">
                {t('onboarding.wellbeingNote')}
              </AppText>
            ) : null}
          </View>
        ) : null}

        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', gap: spacing.md, paddingBottom: insets.bottom }}>
          {step > (editing ? 2 : 0) ? <Button label={t('onboarding.back')} variant="secondary" onPress={() => setStep(step - 1)} /> : null}
          <View style={{ flex: 1 }}>
            <Button
              label={step === lastStep ? (editing ? t('common.save') : t('onboarding.finish')) : t('onboarding.next')}
              size="lg"
              fullWidth
              disabled={step === 1 && !birthIso}
              onPress={next}
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProgressDots({ step, total, label }: { step: number; total: number; label: string }) {
  const { colors, radii } = useTheme();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: radii.pill, backgroundColor: i <= step ? colors.accent : colors.surfaceElevated }} />
      ))}
    </View>
  );
}

function ChipGroup({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="bodyStrong">{label}</AppText>
      {children}
    </View>
  );
}
