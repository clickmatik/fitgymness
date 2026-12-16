import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon } from '@/components/ui';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useTheme } from '@/theme/ThemeProvider';

import { checkDietary, hasDietaryWarning, type DietaryCheck, type ProductDietaryInfo } from '../domain/dietary';

/**
 * Warns when Open Food Facts declares one of the user's allergens or a diet conflict.
 * Renders nothing when the user declared no allergens and no checkable diet.
 *
 * - `info` null = a generic food with no allergen data (Ciqual): says so, never "safe".
 * - `compact` (search rows): warnings only.
 */
export function DietaryNotice({ info, compact = false }: { info: ProductDietaryInfo | null; compact?: boolean }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { relevant, check, lines } = useDietaryWarnings(info);
  if (!relevant) return null;

  if (!check) {
    return compact ? null : (
      <AppText variant="caption" tone="secondary">
        {t('nutrition.dietary.genericFood')}
      </AppText>
    );
  }

  if (!hasDietaryWarning(check)) {
    return compact ? null : (
      <AppText variant="caption" tone="secondary">
        {`${t('nutrition.dietary.noneDeclared')} ${t('nutrition.dietary.checkLabel')}`}
      </AppText>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={[...lines, compact ? '' : t('nutrition.dietary.checkLabel')].filter(Boolean).join('. ')}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}
    >
      <Icon name="warning-outline" size={16} color={colors.warning} />
      <View style={{ flex: 1, gap: 2 }}>
        {lines.map((line) => (
          <AppText key={line} variant="caption" tone="warning">
            {line}
          </AppText>
        ))}
        {compact ? null : (
          <AppText variant="caption" tone="secondary">
            {t('nutrition.dietary.checkLabel')}
          </AppText>
        )}
      </View>
    </View>
  );
}

/** The user's dietary warnings for a product, as translated lines (empty when none). */
export function useDietaryWarnings(info: ProductDietaryInfo | null): { relevant: boolean; check: DietaryCheck | null; lines: string[] } {
  const { t } = useTranslation();
  const diet = useProfileStore((s) => s.preferences.diet);
  const allergens = useProfileStore((s) => s.preferences.allergens);
  const relevant = allergens.length > 0 || diet === 'vegan' || diet === 'vegetarian';
  const check = info && relevant ? checkDietary(info, { diet, allergens }) : null;
  const lines: string[] = [];
  if (check) {
    const list = (items: readonly string[]) => items.map((a) => t(`allergens.${a}`)).join(', ');
    if (check.contains.length > 0) lines.push(t('nutrition.dietary.contains', { list: list(check.contains) }));
    if (check.mayContain.length > 0) lines.push(t('nutrition.dietary.mayContain', { list: list(check.mayContain) }));
    if (check.diet) lines.push(t(`nutrition.dietary.${diet === 'vegan' ? 'vegan' : 'vegetarian'}${check.diet === 'no' ? 'No' : 'Maybe'}`));
  }
  return { relevant, check, lines };
}
