import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { CUSTOM_FOOD_BRAND_MAX, CUSTOM_FOOD_NAME_MAX, CUSTOM_FOODS_MAX, inputFromCustomFood, validateCustomFood, type CustomFoodError, type CustomFoodField, type CustomFoodInput } from '@/features/nutrition/domain/customFoods';
import { useCustomFoodsStore } from '@/features/nutrition/state/customFoodsStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Create or edit one of "Mis alimentos": name, optional brand, values per 100 g, usual grams. */
export default function CustomFoodEditScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useCustomFoodsStore((s) => (id ? s.foods.find((f) => f.id === id) : undefined));
  const save = useCustomFoodsStore((s) => s.save);
  const remove = useCustomFoodsStore((s) => s.remove);
  const [form, setForm] = useState<CustomFoodInput>(() => inputFromCustomFood(existing ?? null));
  const [errors, setErrors] = useState<Partial<Record<CustomFoodField, CustomFoodError>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: id ? t('customFoods.editTitle') : t('customFoods.newTitle') });
  }, [navigation, id, t]);

  if (id && !existing) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('customFoods.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const set = (patch: Partial<CustomFoodInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };
  const err = (field: CustomFoodField) => (errors[field] ? t(`customFoods.error.${errors[field]}`, { max: field === 'brand' ? CUSTOM_FOOD_BRAND_MAX : CUSTOM_FOOD_NAME_MAX }) : null);

  const onSave = async () => {
    const v = validateCustomFood(form);
    if (!v.ok) return setErrors(v.errors);
    setBusy(true);
    const res = await save(id ?? null, v.value);
    setBusy(false);
    if (res.ok) return router.back();
    notify(t('customFoods.saveFailed'), res.reason === 'limit' ? t('customFoods.limit', { max: CUSTOM_FOODS_MAX }) : t('errors.database'));
  };

  const onDelete = async () => {
    if (!existing) return;
    const ok = await confirmAsync({
      title: t('customFoods.deleteTitle'),
      message: t('customFoods.deleteBody', { name: existing.name }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (await remove(existing.id)) router.back();
    else notify(t('customFoods.saveFailed'), t('errors.database'));
  };

  const num = (field: 'kcal' | 'protein' | 'carbs' | 'fat' | 'servingG', label: string) => (
    <TextField label={label} value={form[field]} onChangeText={(v) => set({ [field]: v })} keyboardType="decimal-pad" maxLength={7} accessibilityLabel={label} error={err(field)} />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <TextField label={t('customFoods.name')} value={form.name} onChangeText={(v) => set({ name: v })} maxLength={CUSTOM_FOOD_NAME_MAX + 10} accessibilityLabel={t('customFoods.name')} error={err('name')} autoFocus={!id} />
        <TextField label={t('customFoods.brand')} value={form.brand} onChangeText={(v) => set({ brand: v })} maxLength={CUSTOM_FOOD_BRAND_MAX + 10} accessibilityLabel={t('customFoods.brand')} error={err('brand')} />
        <SectionHeader title={t('customFoods.per100Title')} />
        <AppText variant="caption" tone="secondary">
          {t('customFoods.per100Hint')}
        </AppText>
        {num('kcal', t('customFoods.kcal'))}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{num('protein', t('customFoods.protein'))}</View>
          <View style={{ flex: 1 }}>{num('carbs', t('customFoods.carbs'))}</View>
          <View style={{ flex: 1 }}>{num('fat', t('customFoods.fat'))}</View>
        </View>
        {errors.values ? (
          <AppText variant="caption" tone="danger">
            {t(`customFoods.error.${errors.values}`)}
          </AppText>
        ) : null}
        {num('servingG', t('customFoods.servingG'))}
        <Button label={t('customFoods.save')} onPress={() => void onSave()} loading={busy} fullWidth size="lg" />
        {existing ? <Button label={t('customFoods.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
