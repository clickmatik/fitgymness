import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Chip, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import { entrySummary } from '@/features/nutrition/components/MealSection';
import { formatAmount } from '@/features/nutrition/components/format';
import { isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { validateEntryForm, type EntryFormField, type EntryFormInput, type ValueBasis } from '@/features/nutrition/domain/entryForm';
import { kcalFromMacros, kcalLooksInconsistent } from '@/features/nutrition/domain/nutrients';
import { MEAL_TYPES, type DiaryEntry, type MealType } from '@/features/nutrition/domain/types';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

const text = (v: number | null) => (v == null ? '' : String(v).replace('.', ','));

function formFromEntry(e: DiaryEntry): EntryFormInput {
  return { name: e.name, meal: e.meal, basis: 'serving', grams: text(e.amountG), kcal: text(e.kcal), protein: text(e.proteinG), carbs: text(e.carbsG), fat: text(e.fatG) };
}

export default function DiaryEntryScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ id?: string; date?: string; meal?: string }>();
  const id = params.id ?? null;
  const date = params.date && isDateKey(params.date) ? params.date : localDateKey(new Date());
  const initialMeal: MealType = MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : 'breakfast';
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const recent = useDiaryStore((s) => s.recent);
  const getEntry = useDiaryStore((s) => s.get);
  const save = useDiaryStore((s) => s.save);
  const remove = useDiaryStore((s) => s.remove);

  const [form, setForm] = useState<EntryFormInput>({ name: '', meal: initialMeal, basis: 'serving', grams: '', kcal: '', protein: '', carbs: '', fat: '' });
  const [errors, setErrors] = useState<Partial<Record<EntryFormField, string>>>({});
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void getEntry(id).then((e) => {
      if (cancelled) return;
      if (e) setForm(formFromEntry(e));
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [id, getEntry]);

  const set = (patch: Partial<EntryFormInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    // An edited field (or a basis change, which changes the limits) drops its stale error.
    const keys = Object.keys(patch) as (keyof EntryFormInput)[];
    if (keys.some((k) => k in errors || k === 'basis')) {
      setErrors((e) => {
        const next = { ...e };
        for (const k of keys) delete next[k as EntryFormField];
        if (keys.includes('basis')) return {};
        return next;
      });
    }
  };
  const err = (field: EntryFormField) => (errors[field] ? t(`nutrition.entry.errors.${errors[field]}`) : null);

  // In wellbeing mode numbers are neither shown nor asked for.
  const effective: EntryFormInput = wellbeingMode ? { ...form, basis: 'serving', kcal: '', protein: '', carbs: '', fat: '' } : form;
  const preview = validateEntryForm(effective);
  const scaledLine = !wellbeingMode && form.basis === 'per100g' && preview.ok ? entrySummary(preview.value, t, i18n.language) : '';
  const implied = preview.ok ? kcalFromMacros(preview.value) : null;
  const showKcalCheck = !wellbeingMode && preview.ok && kcalLooksInconsistent(preview.value) && implied != null;

  const onSave = async () => {
    const result = validateEntryForm(effective);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    // Editing in wellbeing mode keeps the numbers already stored.
    let value = result.value;
    if (wellbeingMode && id) {
      const existing = await getEntry(id);
      if (existing) value = { ...value, kcal: existing.kcal, proteinG: existing.proteinG, carbsG: existing.carbsG, fatG: existing.fatG };
    }
    const ok = await save(id, date, value);
    setBusy(false);
    if (!ok) return notify(t('nutrition.entry.saveFailed'), t('errors.database'));
    router.back();
  };

  const onDelete = async () => {
    if (!id) return;
    const ok = await confirmAsync({
      title: t('nutrition.entry.deleteConfirmTitle'),
      message: t('nutrition.entry.deleteConfirmBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (await remove(id)) router.back();
  };

  const fillFromRecent = (e: DiaryEntry) => setForm({ ...formFromEntry(e), meal: form.meal });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: id ? t('nutrition.entry.editTitle') : t('nutrition.entry.newTitle') }} />
      <StackScreen>
        {!loaded ? null : (
          <View style={{ gap: spacing.lg }}>
            {!id && recent.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                  {t('nutrition.entry.recent')}
                </AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                  {recent.map((r) => (
                    <View key={r.id} accessible={false}>
                      <Chip label={r.name} onPress={() => fillFromRecent(r)} />
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <TextField
              label={t('nutrition.entry.name')}
              placeholder={t('nutrition.entry.namePlaceholder')}
              value={form.name}
              onChangeText={(name) => set({ name })}
              maxLength={120}
              autoFocus={!id}
              error={err('name')}
            />

            <View style={{ gap: spacing.sm }}>
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                {t('nutrition.entry.meal')}
              </AppText>
              <SegmentedControl
                accessibilityLabel={t('nutrition.entry.meal')}
                value={form.meal}
                onChange={(meal) => set({ meal })}
                segments={MEAL_TYPES.map((m) => ({ value: m, label: t(`nutrition.meals.${m}`) }))}
              />
            </View>

            {wellbeingMode ? (
              <>
                <TextField label={t('nutrition.entry.gramsOptional')} value={form.grams} onChangeText={(grams) => set({ grams })} keyboardType="decimal-pad" error={err('grams')} />
                <AppText variant="caption" tone="secondary">
                  {t('nutrition.entry.wellbeingNote')}
                </AppText>
              </>
            ) : (
              <>
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                    {t('nutrition.entry.basis')}
                  </AppText>
                  <SegmentedControl<ValueBasis>
                    accessibilityLabel={t('nutrition.entry.basis')}
                    value={form.basis}
                    onChange={(basis) => set({ basis })}
                    segments={[
                      { value: 'serving', label: t('nutrition.entry.basisServing') },
                      { value: 'per100g', label: t('nutrition.entry.basisPer100') },
                    ]}
                  />
                </View>
                <TextField
                  label={form.basis === 'per100g' ? t('nutrition.entry.grams') : t('nutrition.entry.gramsOptional')}
                  value={form.grams}
                  onChangeText={(grams) => set({ grams })}
                  keyboardType="decimal-pad"
                  error={err('grams')}
                />
                <TextField label={t('nutrition.entry.kcal')} value={form.kcal} onChangeText={(kcal) => set({ kcal })} keyboardType="decimal-pad" error={err('kcal')} />
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <TextField label={t('nutrition.entry.protein')} value={form.protein} onChangeText={(protein) => set({ protein })} keyboardType="decimal-pad" error={err('protein')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField label={t('nutrition.entry.carbs')} value={form.carbs} onChangeText={(carbs) => set({ carbs })} keyboardType="decimal-pad" error={err('carbs')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField label={t('nutrition.entry.fat')} value={form.fat} onChangeText={(fat) => set({ fat })} keyboardType="decimal-pad" error={err('fat')} />
                  </View>
                </View>
                <AppText variant="caption" tone="secondary">
                  {t('nutrition.entry.valuesHint')}
                </AppText>
                {scaledLine && preview.ok ? (
                  <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
                    {t('nutrition.entry.per100Result', { grams: formatAmount(preview.value.amountG ?? 0, i18n.language), summary: scaledLine })}
                  </AppText>
                ) : null}
                {showKcalCheck ? (
                  <AppText variant="caption" tone="warning" accessibilityLiveRegion="polite">
                    {t('nutrition.entry.kcalCheck', { kcal: formatAmount(implied as number, i18n.language, 0) })}
                  </AppText>
                ) : null}
              </>
            )}

            <Button label={t('nutrition.entry.save')} size="lg" fullWidth loading={busy} onPress={() => void onSave()} />
            {id ? <Button label={t('nutrition.entry.delete')} variant="danger" icon="trash-outline" onPress={() => void onDelete()} /> : null}
          </View>
        )}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
