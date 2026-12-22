import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Chip, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import { entrySummary } from '@/features/nutrition/components/MealSection';
import { formatAmount } from '@/features/nutrition/components/format';
import { isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { CIQUAL_URL, formFromBasicFood, hasBelowLimitValues } from '@/features/nutrition/domain/basicFoods';
import { formFromCustomFood } from '@/features/nutrition/domain/customFoods';
import { formFromProduct, numberText, originFor, validateEntryForm, type EntryFormField, type EntryFormInput, type SourceBaseline, type ValueBasis } from '@/features/nutrition/domain/entryForm';
import { offProductUrl } from '@/features/nutrition/domain/foodSearch';
import type { ProductDietaryInfo } from '@/features/nutrition/domain/dietary';
import { DietaryNotice } from '@/features/nutrition/components/DietaryNotice';
import { kcalFromMacros, kcalLooksInconsistent } from '@/features/nutrition/domain/nutrients';
import { MEAL_TYPES, type DiaryEntry, type MealType } from '@/features/nutrition/domain/types';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

function formFromEntry(e: DiaryEntry): EntryFormInput {
  return {
    name: e.name,
    meal: e.meal,
    basis: 'serving',
    grams: numberText(e.amountG),
    kcal: numberText(e.kcal),
    protein: numberText(e.proteinG),
    carbs: numberText(e.carbsG),
    fat: numberText(e.fatG),
  };
}

function baselineFor(e: DiaryEntry, form: EntryFormInput): SourceBaseline | null {
  return e.source !== 'manual' && e.externalId ? { source: e.source, externalId: e.externalId, form } : null;
}

export default function DiaryEntryScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ id?: string; date?: string; meal?: string; fromSearch?: string }>();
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
  // Set when the values came from a published source (Open Food Facts product or Ciqual basic food).
  const [baseline, setBaseline] = useState<SourceBaseline | null>(null);
  const [needsCheck, setNeedsCheck] = useState(false);
  // Allergen / diet data of the food picked in this visit; null = generic food (no data); undefined = none picked.
  const [dietary, setDietary] = useState<ProductDietaryInfo | null | undefined>(undefined);
  // A Ciqual food with "traces" or "< x" values (counted as 0).
  const [belowLimit, setBelowLimit] = useState(false);
  // Picked from "Mis alimentos": the user's own values (a manual entry), kept even in wellbeing mode.
  const [fromCustom, setFromCustom] = useState(false);
  const pick = useFoodSearchStore((s) => s.pick);
  // Picks made before this screen opened are not applied, unless the search screen opened it with one.
  const [appliedNonce, setAppliedNonce] = useState(() => (params.fromSearch === '1' ? 0 : (useFoodSearchStore.getState().pick?.nonce ?? 0)));
  if (pick && pick.nonce !== appliedNonce) {
    setAppliedNonce(pick.nonce);
    const item = pick.item;
    const next =
      item.kind === 'off' ? formFromProduct(item.product, form.meal) : item.kind === 'ciqual' ? formFromBasicFood(item.food, form.meal, i18n.language) : formFromCustomFood(item.food, form.meal);
    setForm(next);
    setBaseline(
      item.kind === 'off' ? { source: 'open_food_facts', externalId: item.product.code, form: next } : item.kind === 'ciqual' ? { source: 'ciqual', externalId: item.food.code, form: next } : null,
    );
    setFromCustom(item.kind === 'custom');
    setNeedsCheck(item.kind === 'off' && item.product.needsCheck);
    setDietary(item.kind === 'off' ? item.product.dietary : item.kind === 'ciqual' ? null : undefined);
    setBelowLimit(item.kind === 'ciqual' && hasBelowLimitValues(item.food));
    setErrors({});
  }
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void getEntry(id).then((e) => {
      if (cancelled) return;
      if (e) {
        const loadedForm = formFromEntry(e);
        setForm(loadedForm);
        setBaseline(baselineFor(e, loadedForm));
      }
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

  const origin = originFor(baseline, form);
  const fromOff = origin.source === 'open_food_facts';
  const fromCiqual = origin.source === 'ciqual';
  const fromSource = origin.source !== 'manual';
  // In wellbeing mode numbers are neither shown nor asked for; published values are kept silently.
  const effective: EntryFormInput = wellbeingMode && !fromSource && !fromCustom ? { ...form, basis: 'serving', kcal: '', protein: '', carbs: '', fat: '' } : form;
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
    if (wellbeingMode && id && !fromSource) {
      const existing = await getEntry(id);
      if (existing) value = { ...value, kcal: existing.kcal, proteinG: existing.proteinG, carbsG: existing.carbsG, fatG: existing.fatG };
    }
    const ok = await save(id, date, value, origin);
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

  const fillFromRecent = (e: DiaryEntry) => {
    const next = { ...formFromEntry(e), meal: form.meal };
    setForm(next);
    setBaseline(baselineFor(e, next));
    setFromCustom(false);
    setNeedsCheck(false);
    setBelowLimit(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: id ? t('nutrition.entry.editTitle') : t('nutrition.entry.newTitle') }} />
      <StackScreen>
        {!loaded ? null : (
          <View style={{ gap: spacing.lg }}>
            {!id ? (
              <Button
                label={t('textLog.open')}
                variant="secondary"
                icon="create-outline"
                fullWidth
                accessibilityHint={t('textLog.openHint')}
                onPress={() => router.replace({ pathname: '/text-log', params: { date, meal: form.meal } })}
              />
            ) : null}
            {!id ? (
              <Button
                label={t('customFoods.title')}
                variant="secondary"
                icon="create-outline"
                fullWidth
                accessibilityHint={t('customFoods.openHint')}
                onPress={() => router.push('/custom-foods')}
              />
            ) : null}
            {!id ? (
              <Button
                label={t('nutrition.basicFoods.open')}
                variant="secondary"
                icon="leaf-outline"
                fullWidth
                accessibilityHint={t('nutrition.basicFoods.openHint')}
                onPress={() => router.push('/basic-foods')}
              />
            ) : null}
            {!id ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={t('nutrition.foodSearch.open')}
                    variant="secondary"
                    icon="search-outline"
                    fullWidth
                    accessibilityHint={t('nutrition.foodSearch.openHint')}
                    onPress={() => router.push('/food-search')}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label={t('nutrition.barcodeScan.open')}
                    variant="secondary"
                    icon="barcode-outline"
                    fullWidth
                    accessibilityHint={t('nutrition.barcodeScan.openHint')}
                    onPress={() => {
                      useFoodSearchStore.getState().resetLookup();
                      router.push('/barcode-scan');
                    }}
                  />
                </View>
              </View>
            ) : null}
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
            {dietary !== undefined && baseline ? <DietaryNotice info={dietary} /> : null}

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
                <TextField
                  label={fromSource && form.basis === 'per100g' ? t('nutrition.entry.grams') : t('nutrition.entry.gramsOptional')}
                  value={form.grams}
                  onChangeText={(grams) => set({ grams })}
                  keyboardType="decimal-pad"
                  error={err('grams')}
                />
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

            {fromOff ? (
              <View style={{ gap: spacing.xs }}>
                {needsCheck && !wellbeingMode ? (
                  <AppText variant="caption" tone="warning">
                    {t('nutrition.foodSearch.needsCheck')}
                  </AppText>
                ) : null}
                <AppText variant="caption" tone="secondary">
                  {t('nutrition.foodSearch.entryAttribution')}
                </AppText>
                <Button
                  label={t('nutrition.foodSearch.viewProduct')}
                  variant="ghost"
                  icon="open-outline"
                  onPress={() => void Linking.openURL(offProductUrl(origin.externalId))}
                />
              </View>
            ) : fromCiqual ? (
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" tone="secondary">
                  {t('nutrition.basicFoods.entryAttribution', { code: origin.externalId })}
                </AppText>
                {belowLimit && !wellbeingMode ? (
                  <AppText variant="caption" tone="secondary">
                    {t('nutrition.basicFoods.belowLimitNote')}
                  </AppText>
                ) : null}
                <Button label={t('nutrition.basicFoods.ciqualLink')} variant="ghost" icon="open-outline" onPress={() => void Linking.openURL(CIQUAL_URL)} />
              </View>
            ) : baseline ? (
              <AppText variant="caption" tone="secondary">
                {t('nutrition.foodSearch.editedNote')}
              </AppText>
            ) : null}

            <Button label={t('nutrition.entry.save')} size="lg" fullWidth loading={busy} onPress={() => void onSave()} />
            {id ? <Button label={t('nutrition.entry.delete')} variant="danger" icon="trash-outline" onPress={() => void onDelete()} /> : null}
          </View>
        )}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
