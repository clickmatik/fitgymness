import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { pantryExpiryText } from '@/features/nutrition/components/pantryFormat';
import { shoppingQuantityText } from '@/features/nutrition/components/shoppingFormat';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { expiryStatus, PANTRY_ITEMS_MAX, PANTRY_NAME_MAX, pantrySections, validatePantryInput, type PantryItem } from '@/features/nutrition/domain/pantry';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { useShoppingStore } from '@/features/nutrition/state/shoppingStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Pantry at home: quick add, "use soon" first, then cupboard / fridge / freezer. */
export default function PantryScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { colors, spacing } = useTheme();
  const items = usePantryStore((s) => s.items);
  const loaded = usePantryStore((s) => s.loaded);
  const error = usePantryStore((s) => s.error);
  const notice = usePantryStore((s) => s.notice);
  const refresh = usePantryStore((s) => s.refresh);
  const add = usePantryStore((s) => s.add);
  const moveBought = usePantryStore((s) => s.moveBought);
  const clearNotice = usePantryStore((s) => s.clearNotice);
  const refreshShopping = useShoppingStore((s) => s.refresh);
  const bought = useShoppingStore((s) => s.items.filter((i) => i.checked).length);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const today = localDateKey(new Date());

  useEffect(() => {
    void refresh();
    void refreshShopping();
  }, [refresh, refreshShopping]);
  // A confirmation belongs to the visit it was made for.
  useEffect(() => () => clearNotice(), [clearNotice]);

  const sections = pantrySections(items, today, lang);
  const noticeText = notice
    ? [notice.moved > 0 ? t('pantry.movedDone', { count: notice.moved }) : t('pantry.movedNone'), notice.skipped > 0 ? t('pantry.movedSkipped') : null].filter(Boolean).join(' ')
    : null;

  const onQuickAdd = async () => {
    const v = validatePantryInput({ name, amount: '', unit: 'unit', location: 'pantry', expiry: '' }, today);
    if (!v.ok) return setNameError(v.errors.name ? t(`pantry.error.${v.errors.name}`, { max: PANTRY_NAME_MAX }) : null);
    setBusy(true);
    const res = await add([v.value]);
    setBusy(false);
    if (!res.ok) return notify(t('pantry.saveFailed'), res.reason === 'limit' ? t('pantry.limit', { max: PANTRY_ITEMS_MAX }) : t('errors.database'));
    setName('');
    setNameError(null);
  };

  const onMoveBought = async () => {
    setMoving(true);
    const res = await moveBought();
    setMoving(false);
    if (!res.ok) notify(t('pantry.saveFailed'), res.reason === 'limit' ? t('pantry.limit', { max: PANTRY_ITEMS_MAX }) : t('errors.database'));
  };

  const row = (item: PantryItem, index: number, showPlace: boolean) => {
    const quantity = shoppingQuantityText(item, t, lang);
    const expiry = pantryExpiryText(item.expiresOn, today, t, lang);
    const status = expiryStatus(item.expiresOn, today);
    const place = showPlace ? t(`pantry.locations.${item.location}`) : null;
    const details = [quantity, place].filter(Boolean).join(' · ');
    const label = [item.name, quantity, expiry, t(`pantry.locations.${item.location}`)].filter(Boolean).join(', ');
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t('pantry.editA11y', { name: item.name })}
        onPress={() => router.push({ pathname: '/pantry-item', params: { id: item.id } })}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          minHeight: touchTarget + 8,
          paddingVertical: spacing.sm,
          borderTopWidth: index === 0 ? 0 : 1,
          borderTopColor: colors.border,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body">{item.name}</AppText>
          {details ? (
            <AppText variant="caption" tone="secondary" tabular>
              {details}
            </AppText>
          ) : null}
          {expiry ? (
            <AppText variant="caption" tone={status.kind === 'expired' ? 'warning' : status.kind === 'later' ? 'secondary' : 'accent'}>
              {expiry}
            </AppText>
          ) : null}
        </View>
        <Icon name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <TextField
            label={t('pantry.quickAdd')}
            placeholder={t('pantry.quickAddPlaceholder')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setNameError(null);
            }}
            onSubmitEditing={() => void onQuickAdd()}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={PANTRY_NAME_MAX + 10}
            accessibilityLabel={t('pantry.quickAdd')}
            error={nameError}
          />
          <Button label={t('pantry.add')} icon="add" onPress={() => void onQuickAdd()} loading={busy} fullWidth />
          <Button label={t('cook.open')} icon="restaurant-outline" variant="secondary" fullWidth onPress={() => router.push('/cook-with-pantry')} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={t('pantry.withDetails')} variant="secondary" icon="options-outline" fullWidth onPress={() => router.push('/pantry-item')} />
            </View>
            {bought > 0 ? (
              <View style={{ flex: 1 }}>
                <Button
                  label={t('pantry.fromShopping')}
                  accessibilityLabel={t('pantry.fromShoppingA11y')}
                  variant="secondary"
                  icon="bag-check-outline"
                  fullWidth
                  loading={moving}
                  onPress={() => void onMoveBought()}
                />
              </View>
            ) : null}
          </View>
        </View>

        {noticeText ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            {noticeText}
          </AppText>
        ) : null}
        {error ? (
          <AppText variant="caption" tone="danger">
            {t('errors.database')}
          </AppText>
        ) : null}

        {loaded && items.length === 0 ? (
          <Card style={{ gap: spacing.sm }}>
            <AppText variant="bodyStrong">{t('pantry.emptyTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('pantry.emptyBody')}
            </AppText>
          </Card>
        ) : null}
        {items.length > 0 ? (
          <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
            {t('pantry.count', { count: items.length })}
          </AppText>
        ) : null}

        {sections.map((s) => (
          <View key={s.key} style={{ gap: spacing.sm }} testID={`pantry-section-${s.key}`}>
            <SectionHeader title={s.key === 'soon' ? t('pantry.soon') : t(`pantry.locations.${s.key}`)} />
            <Card style={{ paddingVertical: 0 }}>{s.items.map((item, i) => row(item, i, s.key === 'soon'))}</Card>
          </View>
        ))}

        <AppText variant="caption" tone="secondary">
          {t('pantry.note')}
        </AppText>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
