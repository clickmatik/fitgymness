import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { CIQUAL_URL } from '@/features/nutrition/domain/basicFoods';
import { offProductUrl } from '@/features/nutrition/domain/foodSearch';
import {
  INGREDIENT_NAME_MAX,
  ingredientOrigin,
  inputFromIngredient,
  prefillFromPick,
  recipeTotals,
  validateIngredient,
  type IngredientError,
  type IngredientField,
  type IngredientInput,
  type IngredientPrefill,
} from '@/features/nutrition/domain/recipes';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useRecipeDraftStore } from '@/features/nutrition/state/recipeDraftStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { newId } from '@/lib/id';
import { useTheme } from '@/theme/ThemeProvider';

/** Add or edit one ingredient of the recipe being edited: a food by weight with its values per 100 g. */
export default function RecipeIngredientScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ index?: string }>();
  const putIngredient = useRecipeDraftStore((s) => s.putIngredient);
  const removeIngredient = useRecipeDraftStore((s) => s.removeIngredient);
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const index = params.index != null && /^\d+$/.test(params.index) ? Number(params.index) : null;
  // Read once: the draft can change underneath (e.g. after a removal) without changing this form.
  const [existing] = useState(() => (index != null ? (useRecipeDraftStore.getState().ingredients[index] ?? null) : null));

  const [form, setForm] = useState<IngredientInput>(() => inputFromIngredient(existing, 100));
  const [errors, setErrors] = useState<Partial<Record<IngredientField, IngredientError>>>({});
  // Published values the ingredient started from (Ciqual / Open Food Facts), if any.
  const [baseline, setBaseline] = useState<IngredientPrefill['baseline']>(() =>
    existing && existing.source !== 'manual' && existing.externalId ? { source: existing.source, externalId: existing.externalId, per100g: existing.per100g } : null,
  );
  const [needsCheck, setNeedsCheck] = useState(false);

  // Only foods picked from this screen apply (each pick has a new nonce).
  const pick = useFoodSearchStore((s) => s.pick);
  const [appliedNonce, setAppliedNonce] = useState(() => useFoodSearchStore.getState().pick?.nonce ?? 0);
  if (pick && pick.nonce !== appliedNonce) {
    setAppliedNonce(pick.nonce);
    const prefill = prefillFromPick(pick.item, i18n.language);
    setForm(prefill.input);
    setBaseline(prefill.baseline);
    setNeedsCheck(prefill.needsCheck);
    setErrors({});
  }

  useEffect(() => {
    navigation.setOptions({ title: existing ? t('recipes.ingredient.editTitle') : t('recipes.ingredient.newTitle') });
  }, [navigation, existing, t]);

  if (index != null && !existing) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('recipes.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const set = (patch: Partial<IngredientInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    const keys = Object.keys(patch) as IngredientField[];
    if (keys.some((k) => k in errors)) {
      setErrors((e) => {
        const next = { ...e };
        for (const k of keys) delete next[k];
        return next;
      });
    }
  };
  const err = (field: IngredientField) => (errors[field] ? t(`recipes.ingredient.error.${errors[field]}`, { max: INGREDIENT_NAME_MAX }) : null);

  const preview = validateIngredient(form);
  const origin = preview.ok ? ingredientOrigin(preview.value.per100g, baseline) : ingredientOrigin({ kcal: null, proteinG: null, carbsG: null, fatG: null }, null);
  const amountKcal = preview.ok ? recipeTotals([preview.value], 1).total.kcal : null;

  const onSave = () => {
    const v = validateIngredient(form);
    if (!v.ok) return setErrors(v.errors);
    const o = ingredientOrigin(v.value.per100g, baseline);
    putIngredient(index, { id: existing?.id ?? newId(), ...v.value, source: o.source, externalId: o.externalId });
    router.back();
  };

  const onRemove = () => {
    if (index == null) return;
    removeIngredient(index);
    router.back();
  };

  const num = (field: 'kcal' | 'protein' | 'carbs' | 'fat', label: string) => (
    <TextField label={label} value={form[field]} onChangeText={(v) => set({ [field]: v })} keyboardType="decimal-pad" maxLength={7} accessibilityLabel={label} error={err(field)} />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary">
            {t('recipes.ingredient.pickIntro')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={t('nutrition.basicFoods.open')} variant="secondary" icon="leaf-outline" fullWidth accessibilityHint={t('recipes.ingredient.pickHint')} onPress={() => router.push('/basic-foods')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('customFoods.title')} variant="secondary" icon="create-outline" fullWidth accessibilityHint={t('recipes.ingredient.pickHint')} onPress={() => router.push('/custom-foods')} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={t('nutrition.foodSearch.open')} variant="secondary" icon="search-outline" fullWidth accessibilityHint={t('recipes.ingredient.pickHint')} onPress={() => router.push('/food-search')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={t('nutrition.barcodeScan.open')}
                variant="secondary"
                icon="barcode-outline"
                fullWidth
                accessibilityHint={t('recipes.ingredient.pickHint')}
                onPress={() => {
                  useFoodSearchStore.getState().resetLookup();
                  router.push('/barcode-scan');
                }}
              />
            </View>
          </View>
        </View>

        <TextField
          label={t('recipes.ingredient.name')}
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={INGREDIENT_NAME_MAX + 10}
          accessibilityLabel={t('recipes.ingredient.name')}
          error={err('name')}
        />
        <TextField
          label={t('recipes.ingredient.grams')}
          hint={t('recipes.ingredient.gramsHint')}
          value={form.grams}
          onChangeText={(grams) => set({ grams })}
          keyboardType="decimal-pad"
          maxLength={7}
          accessibilityLabel={t('recipes.ingredient.grams')}
          error={err('grams')}
        />

        {hideNumbers ? (
          <AppText variant="caption" tone="secondary">
            {t('recipes.ingredient.wellbeingNote')}
          </AppText>
        ) : (
          <>
            <SectionHeader title={t('recipes.ingredient.per100Title')} />
            <AppText variant="caption" tone="secondary">
              {t('recipes.ingredient.per100Hint')}
            </AppText>
            {num('kcal', t('recipes.ingredient.kcal'))}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>{num('protein', t('recipes.ingredient.protein'))}</View>
              <View style={{ flex: 1 }}>{num('carbs', t('recipes.ingredient.carbs'))}</View>
              <View style={{ flex: 1 }}>{num('fat', t('recipes.ingredient.fat'))}</View>
            </View>
            {preview.ok && amountKcal != null ? (
              <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
                {t('recipes.ingredient.amountResult', { grams: formatAmount(preview.value.amountG, i18n.language), kcal: formatAmount(amountKcal, i18n.language, 0) })}
              </AppText>
            ) : null}
          </>
        )}

        {origin.source === 'open_food_facts' ? (
          <View style={{ gap: spacing.xs }}>
            {needsCheck && !hideNumbers ? (
              <AppText variant="caption" tone="warning">
                {t('nutrition.foodSearch.needsCheck')}
              </AppText>
            ) : null}
            <AppText variant="caption" tone="secondary">
              {t('recipes.ingredient.offAttribution')}
            </AppText>
            <Button label={t('nutrition.foodSearch.viewProduct')} variant="ghost" icon="open-outline" onPress={() => void Linking.openURL(offProductUrl(origin.externalId as string))} />
          </View>
        ) : origin.source === 'ciqual' ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" tone="secondary">
              {t('recipes.ingredient.ciqualAttribution', { code: origin.externalId })}
            </AppText>
            <Button label={t('nutrition.basicFoods.ciqualLink')} variant="ghost" icon="open-outline" onPress={() => void Linking.openURL(CIQUAL_URL)} />
          </View>
        ) : baseline && preview.ok ? (
          <AppText variant="caption" tone="secondary">
            {t('nutrition.foodSearch.editedNote')}
          </AppText>
        ) : null}

        <Button label={existing ? t('recipes.ingredient.update') : t('recipes.ingredient.add')} onPress={onSave} fullWidth size="lg" />
        {existing ? <Button label={t('recipes.ingredient.remove')} icon="trash-outline" variant="danger" onPress={onRemove} /> : null}
        <AppText variant="caption" tone="secondary">
          {t('recipes.ingredient.draftNote')}
        </AppText>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
