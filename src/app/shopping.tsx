import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconButton, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { shoppingQuantityText } from '@/features/nutrition/components/shoppingFormat';
import { PANTRY_ITEMS_MAX } from '@/features/nutrition/domain/pantry';
import { SHOPPING_ITEMS_MAX, SHOPPING_NAME_MAX, shoppingSections, validateShoppingInput, type ShoppingItem } from '@/features/nutrition/domain/shopping';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { useShoppingStore } from '@/features/nutrition/state/shoppingStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Shopping list: quick add, items by aisle, tick what is bought, clear the bought ones. */
export default function ShoppingScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const items = useShoppingStore((s) => s.items);
  const loaded = useShoppingStore((s) => s.loaded);
  const error = useShoppingStore((s) => s.error);
  const notice = useShoppingStore((s) => s.notice);
  const refresh = useShoppingStore((s) => s.refresh);
  const add = useShoppingStore((s) => s.add);
  const toggle = useShoppingStore((s) => s.toggle);
  const removeChecked = useShoppingStore((s) => s.removeChecked);
  const clearNotice = useShoppingStore((s) => s.clearNotice);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const moveBought = usePantryStore((s) => s.moveBought);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  // A confirmation belongs to the visit it was made for.
  useEffect(() => () => clearNotice(), [clearNotice]);

  const sections = shoppingSections(items, i18n.language);
  const pending = items.filter((i) => !i.checked).length;
  const bought = items.length - pending;

  const noticeText = notice
    ? [
        notice.recipe ? t('shopping.fromRecipeDone', { name: notice.recipe }) : null,
        notice.inserted > 0 ? t('shopping.addedNew', { count: notice.inserted }) : null,
        notice.merged > 0 ? t('shopping.addedMerged', { count: notice.merged }) : null,
        notice.inserted === 0 && notice.merged === 0 ? t('shopping.alreadyThere') : null,
      ]
        .filter(Boolean)
        .join(' ')
    : null;

  const onQuickAdd = async () => {
    const v = validateShoppingInput({ name, amount: '', unit: 'unit', category: 'other' });
    if (!v.ok) return setNameError(t(`shopping.error.${v.errors.name}`, { max: SHOPPING_NAME_MAX }));
    setBusy(true);
    const res = await add([v.value]);
    setBusy(false);
    if (!res.ok) return notify(t('shopping.saveFailed'), res.reason === 'limit' ? t('shopping.limit', { max: SHOPPING_ITEMS_MAX }) : t('errors.database'));
    setName('');
    setNameError(null);
  };

  const onClearBought = async () => {
    const ok = await confirmAsync({
      title: t('shopping.clearTitle'),
      message: t('shopping.clearBody', { count: bought }),
      confirmLabel: t('shopping.clear'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if ((await removeChecked()) == null) notify(t('shopping.saveFailed'), t('errors.database'));
  };

  const onToPantry = async () => {
    setMoving(true);
    const res = await moveBought();
    setMoving(false);
    if (!res.ok) return notify(t('pantry.saveFailed'), res.reason === 'limit' ? t('pantry.limit', { max: PANTRY_ITEMS_MAX }) : t('errors.database'));
    router.push('/pantry');
  };

  const row = (item: ShoppingItem, index: number) => {
    const quantity = shoppingQuantityText(item, t, i18n.language);
    return (
      <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.border }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.checked }}
          aria-checked={item.checked}
          accessibilityLabel={quantity ? `${item.name}, ${quantity}` : item.name}
          onPress={() => void toggle(item.id).then((ok) => !ok && notify(t('shopping.saveFailed'), t('errors.database')))}
          style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, opacity: pressed ? 0.7 : 1 })}
        >
          <Icon name={item.checked ? 'checkbox' : 'square-outline'} size={24} color={item.checked ? colors.accentText : colors.textSecondary} />
          <AppText variant="body" tone={item.checked ? 'secondary' : 'primary'} style={{ flex: 1, textDecorationLine: item.checked ? 'line-through' : 'none' }}>
            {item.name}
          </AppText>
          {quantity ? (
            <AppText variant="caption" tone="secondary" tabular>
              {quantity}
            </AppText>
          ) : null}
        </Pressable>
        <IconButton icon="create-outline" accessibilityLabel={t('shopping.editA11y', { name: item.name })} onPress={() => router.push({ pathname: '/shopping-item', params: { id: item.id } })} />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <TextField
            label={t('shopping.quickAdd')}
            placeholder={t('shopping.quickAddPlaceholder')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setNameError(null);
            }}
            onSubmitEditing={() => void onQuickAdd()}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={SHOPPING_NAME_MAX + 10}
            accessibilityLabel={t('shopping.quickAdd')}
            error={nameError}
          />
          <Button label={t('shopping.add')} icon="add" onPress={() => void onQuickAdd()} loading={busy} fullWidth />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={t('shopping.withDetails')} variant="secondary" icon="options-outline" fullWidth onPress={() => router.push('/shopping-item')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('shopping.fromRecipe')} variant="secondary" icon="restaurant-outline" fullWidth onPress={() => router.push('/shopping-recipe')} />
            </View>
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
            <AppText variant="bodyStrong">{t('shopping.emptyTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('shopping.emptyBody')}
            </AppText>
          </Card>
        ) : null}
        {items.length > 0 ? (
          <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
            {t('shopping.counts', { pending, bought })}
          </AppText>
        ) : null}

        {sections.map((s) => (
          <View key={s.key} style={{ gap: spacing.sm }} testID={`shopping-section-${s.key}`}>
            <SectionHeader title={s.key === 'bought' ? t('shopping.bought', { count: s.items.length }) : t(`shopping.categories.${s.key}`)} />
            <Card style={{ paddingVertical: 0 }}>{s.items.map(row)}</Card>
            {s.key === 'bought' ? (
              <>
                <Button label={t('shopping.toPantry')} icon="file-tray-stacked-outline" variant="secondary" loading={moving} onPress={() => void onToPantry()} />
                <Button label={t('shopping.clear')} icon="trash-outline" variant="ghost" onPress={() => void onClearBought()} />
              </>
            ) : null}
          </View>
        ))}

        <AppText variant="caption" tone="secondary">
          {t('shopping.note')}
        </AppText>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
