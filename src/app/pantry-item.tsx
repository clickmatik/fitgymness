import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Chip, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import { dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { numberText } from '@/features/nutrition/domain/entryForm';
import {
  expiryInputText,
  PANTRY_ITEMS_MAX,
  PANTRY_LOCATIONS,
  PANTRY_NAME_MAX,
  pantryInputFromItem,
  parseExpiryInput,
  quickExpiryDates,
  validatePantryInput,
  type PantryError,
  type PantryField,
  type PantryInput,
  type PantryLocation,
} from '@/features/nutrition/domain/pantry';
import { INPUT_UNITS } from '@/features/nutrition/domain/shopping';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Add a pantry item with quantity, place and date, or edit / finish one. */
export default function PantryItemScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = usePantryStore((s) => (id ? s.items.find((i) => i.id === id) : undefined));
  const add = usePantryStore((s) => s.add);
  const update = usePantryStore((s) => s.update);
  const finish = usePantryStore((s) => s.finish);
  const [form, setForm] = useState<PantryInput>(() => pantryInputFromItem(existing ?? null, (n) => numberText(n)));
  const [errors, setErrors] = useState<Partial<Record<PantryField, PantryError>>>({});
  const [busy, setBusy] = useState(false);
  const today = localDateKey(new Date());

  useEffect(() => {
    navigation.setOptions({ title: id ? t('pantry.editTitle') : t('pantry.newTitle') });
  }, [navigation, id, t]);

  if (id && !existing) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('pantry.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const set = (patch: Partial<PantryInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };
  const err = (field: PantryField) => (errors[field] ? t(`pantry.error.${errors[field]}`, { max: PANTRY_NAME_MAX }) : null);
  const typed = parseExpiryInput(form.expiry, today);
  const typedDate = typed.ok ? typed.value : null;
  const longDate = (key: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(dateFromKey(key));

  const onSave = async () => {
    const v = validatePantryInput(form, today);
    if (!v.ok) return setErrors(v.errors);
    setBusy(true);
    if (existing) {
      const ok = await update(existing.id, v.value);
      setBusy(false);
      if (ok) return router.back();
      return notify(t('pantry.saveFailed'), t('errors.database'));
    }
    const res = await add([v.value]);
    setBusy(false);
    if (res.ok) return router.back();
    notify(t('pantry.saveFailed'), res.reason === 'limit' ? t('pantry.limit', { max: PANTRY_ITEMS_MAX }) : t('errors.database'));
  };

  const onFinish = async (toList: boolean) => {
    if (!existing) return;
    setBusy(true);
    const ok = await finish(existing.id, toList);
    setBusy(false);
    if (ok) return router.back();
    notify(t('pantry.finishFailed'), t('errors.database'));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <TextField
          label={t('pantry.name')}
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={PANTRY_NAME_MAX + 10}
          accessibilityLabel={t('pantry.name')}
          error={err('name')}
          autoFocus={!id}
        />
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
            {t('pantry.location')}
          </AppText>
          <SegmentedControl<PantryLocation>
            accessibilityLabel={t('pantry.location')}
            value={form.location}
            onChange={(location) => set({ location })}
            segments={PANTRY_LOCATIONS.map((l) => ({ value: l, label: t(`pantry.locations.${l}`) }))}
          />
        </View>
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
          <TextField
            label={t('pantry.expiryField')}
            hint={typedDate ? longDate(typedDate) : t('pantry.expiryHint')}
            value={form.expiry}
            onChangeText={(expiry) => set({ expiry })}
            keyboardType="numbers-and-punctuation"
            maxLength={12}
            accessibilityLabel={t('pantry.expiryField')}
            error={err('expiry')}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {quickExpiryDates(today).map((q) => (
              <Chip
                key={q.key}
                label={t(`pantry.quick.${q.key}`)}
                accessibilityLabel={`${t(`pantry.quick.${q.key}`)}: ${longDate(q.date)}`}
                selected={typedDate === q.date}
                onPress={() => set({ expiry: expiryInputText(q.date) })}
              />
            ))}
            <Chip label={t('pantry.quick.none')} selected={form.expiry.trim() === ''} onPress={() => set({ expiry: '' })} />
          </View>
        </View>
        {!existing ? (
          <AppText variant="caption" tone="secondary">
            {t('pantry.mergeNote')}
          </AppText>
        ) : null}
        <Button label={existing ? t('pantry.saveChanges') : t('pantry.save')} onPress={() => void onSave()} loading={busy} fullWidth size="lg" />
        {existing ? (
          <View style={{ gap: spacing.sm }}>
            <Button label={t('pantry.finishToList')} icon="cart-outline" variant="secondary" disabled={busy} onPress={() => void onFinish(true)} />
            <Button label={t('pantry.finish')} icon="checkmark-done-outline" variant="ghost" disabled={busy} onPress={() => void onFinish(false)} />
          </View>
        ) : null}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
