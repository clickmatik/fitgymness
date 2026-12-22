import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, IconBadge, IconButton, type IconName } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { sumNutrients } from '../domain/nutrients';
import type { DiaryEntry, MealType } from '../domain/types';
import { formatAmount } from './format';

const MEAL_ICONS: Record<MealType, IconName> = { breakfast: 'sunny-outline', lunch: 'restaurant-outline', dinner: 'moon-outline', snack: 'cafe-outline' };

export function entrySummary(e: Pick<DiaryEntry, 'kcal' | 'proteinG' | 'carbsG' | 'fatG'>, t: (k: string) => string, language: string): string {
  const parts: string[] = [];
  if (e.kcal != null) parts.push(`${formatAmount(e.kcal, language, 0)} ${t('nutrition.kcal')}`);
  const macro = (v: number | null, key: string) => (v == null ? null : `${t(key)} ${formatAmount(v, language)} g`);
  for (const p of [macro(e.proteinG, 'nutrition.proteinShort'), macro(e.carbsG, 'nutrition.carbsShort'), macro(e.fatG, 'nutrition.fatShort')]) if (p) parts.push(p);
  return parts.join(' · ');
}

export function MealSection({
  meal,
  entries,
  hideNumbers,
  onAdd,
  onOpen,
  onSave,
  onCopy,
  onWrite,
}: {
  meal: MealType;
  entries: DiaryEntry[];
  hideNumbers: boolean;
  onAdd: () => void;
  onOpen: (id: string) => void;
  /** Save this meal's foods as a saved meal (shown when the meal has foods). */
  onSave?: () => void;
  /** Copy foods from a meal of another day into this one. */
  onCopy?: () => void;
  /** Opens "Escribe lo que has comido" for this meal. */
  onWrite?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const title = t(`nutrition.meals.${meal}`);
  const total = sumNutrients(entries);
  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconBadge icon={MEAL_ICONS[meal]} tone={entries.length > 0 ? 'accent' : 'neutral'} size={36} />
        <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </AppText>
        {!hideNumbers && total.missing.kcal < entries.length ? (
          <AppText variant="bodyStrong" tabular>
            {formatAmount(total.kcal, i18n.language, 0)}
            <AppText variant="caption" tone="tertiary">{` ${t('nutrition.kcal')}`}</AppText>
          </AppText>
        ) : null}
      </View>
      {entries.length === 0 ? (
        <AppText variant="caption" tone="tertiary">
          {t('nutrition.emptyMeal')}
        </AppText>
      ) : (
        entries.map((e, idx) => {
          const summary = hideNumbers ? '' : entrySummary(e, t, i18n.language);
          const amount = e.amountG != null ? `${formatAmount(e.amountG, i18n.language)} g` : '';
          return (
            <Pressable
              key={e.id}
              accessibilityRole="button"
              accessibilityLabel={t('nutrition.openEntry', { name: e.name })}
              accessibilityHint={[amount, summary].filter(Boolean).join('. ')}
              onPress={() => onOpen(e.id)}
              style={({ pressed }) => ({
                minHeight: touchTarget,
                justifyContent: 'center',
                paddingVertical: spacing.sm,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderTopColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                  {e.name}
                </AppText>
                {amount ? (
                  <AppText variant="caption" tone="secondary" tabular>
                    {amount}
                  </AppText>
                ) : null}
              </View>
              {summary ? (
                <AppText variant="caption" tone="secondary" tabular>
                  {summary}
                </AppText>
              ) : null}
            </Pressable>
          );
        })
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs }}>
        <View style={{ flex: 1 }}>
          <Button label={t('nutrition.addTo', { meal: title })} icon="add" variant="secondary" size="sm" fullWidth onPress={onAdd} />
        </View>
        {onWrite ? <IconButton icon="create-outline" accessibilityLabel={t('textLog.openA11y', { meal: title })} onPress={onWrite} color={colors.textSecondary} /> : null}
        {onCopy ? <IconButton icon="copy-outline" accessibilityLabel={t('copyMeal.openA11y', { meal: title })} onPress={onCopy} color={colors.textSecondary} /> : null}
        {onSave && entries.length > 0 ? (
          <IconButton icon="bookmark-outline" accessibilityLabel={t('savedMeals.saveFromA11y', { meal: title })} onPress={onSave} color={colors.textSecondary} />
        ) : null}
      </View>
    </Card>
  );
}
