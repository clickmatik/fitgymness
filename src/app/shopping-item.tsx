import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Chip, StackScreen, TextField } from '@/components/ui';
import { numberText } from '@/features/nutrition/domain/entryForm';
import {
  INPUT_UNITS,
  inputFromItem,
  SHOPPING_CATEGORIES,
  SHOPPING_ITEMS_MAX,
  SHOPPING_NAME_MAX,
  validateShoppingInput,
  type ShoppingError,
  type ShoppingField,
  type ShoppingInput,
} from '@/features/nutrition/domain/shopping';
import { useShoppingStore } from '@/features/nutrition/state/shoppingStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Add an item with quantity and aisle, or edit / delete one. */
export default function ShoppingItemScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useShoppingStore((s) => (id ? s.items.find((i) => i.id === id) : undefined));
  const add = useShoppingStore((s) => s.add);
  const update = useShoppingStore((s) => s.update);
  const remove = useShoppingStore((s) => s.remove);
  const [form, setForm] = useState<ShoppingInput>(() => inputFromItem(existing ?? null, (n) => numberText(n)));
  const [errors, setErrors] = useState<Partial<Record<ShoppingField, ShoppingError>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: id ? t('shopping.editTitle') : t('shopping.newTitle') });
  }, [navigation, id, t]);

  if (id && !existing) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('shopping.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const set = (patch: Partial<ShoppingInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };
  const err = (field: ShoppingField) => (errors[field] ? t(`shopping.error.${errors[field]}`, { max: SHOPPING_NAME_MAX }) : null);

  const onSave = async () => {
    const v = validateShoppingInput(form);
    if (!v.ok) return setErrors(v.errors);
    setBusy(true);
    if (existing) {
      const ok = await update(existing.id, v.value);
      setBusy(false);
      if (ok) return router.back();
      return notify(t('shopping.saveFailed'), t('errors.database'));
    }
    const res = await add([v.value]);
    setBusy(false);
    if (res.ok) return router.back();
    notify(t('shopping.saveFailed'), res.reason === 'limit' ? t('shopping.limit', { max: SHOPPING_ITEMS_MAX }) : t('errors.database'));
  };

  const onDelete = async () => {
    if (!existing) return;
    const ok = await confirmAsync({
      title: t('shopping.deleteTitle'),
      message: t('shopping.deleteBody', { name: existing.name }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (await remove(existing.id)) router.back();
    else notify(t('shopping.saveFailed'), t('errors.database'));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <TextField
          label={t('shopping.name')}
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={SHOPPING_NAME_MAX + 10}
          accessibilityLabel={t('shopping.name')}
          error={err('name')}
          autoFocus={!id}
        />
        <TextField
          label={t('shopping.amount')}
          hint={t('shopping.amountHint')}
          value={form.amount}
          onChangeText={(amount) => set({ amount })}
          keyboardType="decimal-pad"
          maxLength={8}
          accessibilityLabel={t('shopping.amount')}
          error={err('amount')}
        />
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
            {t('shopping.unit')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {INPUT_UNITS.map((u) => (
              <Chip key={u} label={t(`shopping.units.${u}`)} accessibilityLabel={t(`shopping.unitNames.${u}`)} selected={form.unit === u} onPress={() => set({ unit: u })} />
            ))}
          </View>
        </View>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
            {t('shopping.category')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {SHOPPING_CATEGORIES.map((c) => (
              <Chip key={c} label={t(`shopping.categories.${c}`)} selected={form.category === c} onPress={() => set({ category: c })} />
            ))}
          </View>
        </View>
        {!existing ? (
          <AppText variant="caption" tone="secondary">
            {t('shopping.mergeNote')}
          </AppText>
        ) : null}
        <Button label={existing ? t('shopping.saveChanges') : t('shopping.addToList')} onPress={() => void onSave()} loading={busy} fullWidth size="lg" />
        {existing ? <Button label={t('shopping.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
