import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { sumNutrients } from '../domain/nutrients';
import type { DiaryEntry, MealType } from '../domain/types';
import { formatAmount } from './format';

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
}) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const title = t(`nutrition.meals.${meal}`);
  const total = sumNutrients(entries);
  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <AppText variant="heading" accessibilityRole="header">
          {title}
        </AppText>
        {!hideNumbers && total.missing.kcal < entries.length ? (
          <AppText variant="caption" tone="secondary" tabular>
            {formatAmount(total.kcal, i18n.language, 0)} {t('nutrition.kcal')}
          </AppText>
        ) : null}
      </View>
      {entries.length === 0 ? (
        <AppText variant="caption" tone="secondary">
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
      <Button label={t('nutrition.addTo', { meal: title })} icon="add" variant="ghost" onPress={onAdd} />
      {onCopy || (onSave && entries.length > 0) ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm }}>
          {onCopy ? <Button label={t('copyMeal.open')} accessibilityLabel={t('copyMeal.openA11y', { meal: title })} icon="copy-outline" variant="ghost" onPress={onCopy} /> : null}
          {onSave && entries.length > 0 ? (
            <Button label={t('savedMeals.saveFrom')} accessibilityLabel={t('savedMeals.saveFromA11y', { meal: title })} icon="bookmark-outline" variant="ghost" onPress={onSave} />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
