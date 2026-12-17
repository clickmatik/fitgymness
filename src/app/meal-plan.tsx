import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconButton, StackScreen } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { addDays, dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { planWeek, weekFromParam, weekStartOf, type PlanItem } from '@/features/nutrition/domain/mealPlan';
import { useMealPlanStore } from '@/features/nutrition/state/mealPlanStore';
import { useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Weekly meal plan: recipes or free text per day and meal, Monday to Sunday. */
export default function MealPlanScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ week?: string }>();
  const today = localDateKey(new Date());
  const [week, setWeek] = useState(() => weekFromParam(params.week, today));
  const items = useMealPlanStore((s) => (s.week === week ? s.items : []));
  const loaded = useMealPlanStore((s) => s.week === week && s.loaded);
  const error = useMealPlanStore((s) => s.week === week && s.error);
  const load = useMealPlanStore((s) => s.load);
  const repeatPrevious = useMealPlanStore((s) => s.repeatPrevious);
  const recipes = useRecipesStore((s) => s.recipes);
  const refreshRecipes = useRecipesStore((s) => s.refresh);
  const [repeatNote, setRepeatNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void load(week);
  }, [load, week]);
  useEffect(() => {
    void refreshRecipes();
  }, [refreshRecipes]);

  const lang = i18n.language;
  const range = `${new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(dateFromKey(week))} – ${new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(dateFromKey(addDays(week, 6)))}`;
  const thisWeek = weekStartOf(today);
  const relative = week === thisWeek ? t('mealPlan.thisWeek') : week === addDays(thisWeek, 7) ? t('mealPlan.nextWeek') : week === addDays(thisWeek, -7) ? t('mealPlan.lastWeek') : null;
  const shift = (days: number) => {
    setWeek((w) => addDays(w, days));
    setRepeatNote(null);
  };

  const titleOf = (i: PlanItem) => (i.recipeId ? (recipes.find((r) => r.id === i.recipeId)?.name ?? i.title) : i.title);
  const recipeGone = (i: PlanItem) => i.recipeId != null && !recipes.some((r) => r.id === i.recipeId);

  const onRepeat = async () => {
    if (items.length > 0) {
      const ok = await confirmAsync({
        title: t('mealPlan.repeatTitle'),
        message: t('mealPlan.repeatBody'),
        confirmLabel: t('mealPlan.repeat'),
        cancelLabel: t('common.cancel'),
      });
      if (!ok) return;
    }
    setBusy(true);
    const n = await repeatPrevious(week);
    setBusy(false);
    if (n == null) return notify(t('mealPlan.saveFailed'), t('errors.database'));
    setRepeatNote(n === 0 ? t('mealPlan.repeatNone') : t('mealPlan.repeatDone', { count: n }));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <IconButton icon="chevron-back" accessibilityLabel={t('mealPlan.prevWeek')} onPress={() => shift(-7)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${relative ? `${relative}, ` : ''}${range}. ${t('mealPlan.goThisWeek')}`}
          onPress={() => {
            setWeek(thisWeek);
            setRepeatNote(null);
          }}
          style={{ flex: 1, alignItems: 'center', minHeight: touchTarget, justifyContent: 'center' }}
        >
          <AppText variant="bodyStrong">{relative ?? range}</AppText>
          {relative ? (
            <AppText variant="caption" tone="secondary">
              {range}
            </AppText>
          ) : null}
        </Pressable>
        <IconButton icon="chevron-forward" accessibilityLabel={t('mealPlan.nextWeekA11y')} onPress={() => shift(7)} />
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button label={t('mealPlan.repeat')} variant="secondary" icon="repeat-outline" fullWidth loading={busy} onPress={() => void onRepeat()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={t('mealPlan.toShopping')}
            variant="secondary"
            icon="cart-outline"
            fullWidth
            disabled={!items.some((i) => i.recipeId)}
            onPress={() => router.push({ pathname: '/meal-plan-shopping', params: { week } })}
          />
        </View>
      </View>
      {repeatNote ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {repeatNote}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
      {loaded && items.length === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('mealPlan.emptyWeek')}
        </AppText>
      ) : null}

      {planWeek(items, week).map((day) => {
        const dayName = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric' }).format(dateFromKey(day.date));
        const planned = day.meals.filter((m) => m.items.length > 0);
        return (
          <Card key={day.date} style={{ gap: spacing.sm }} testID={`plan-day-${day.date}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1, textTransform: 'capitalize' }}>
                {dayName}
              </AppText>
              {day.date === today ? (
                <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                  {t('nutrition.today')}
                </AppText>
              ) : null}
            </View>
            {planned.map((m) => (
              <View key={m.meal} style={{ gap: spacing.xs }}>
                <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                  {t(`nutrition.meals.${m.meal}`)}
                </AppText>
                {m.items.map((i) => {
                  const title = titleOf(i);
                  const detail = [i.recipeId ? t('recipes.servings', { count: i.servings, formatted: formatAmount(i.servings, lang, 2) }) : null, recipeGone(i) ? t('mealPlan.recipeGone') : null]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <Pressable
                      key={i.id}
                      accessibilityRole="button"
                      accessibilityLabel={[t(`nutrition.meals.${m.meal}`), title, detail].filter(Boolean).join(', ')}
                      accessibilityHint={t('mealPlan.itemHint')}
                      onPress={() => router.push({ pathname: '/meal-plan-item', params: { id: i.id } })}
                      style={({ pressed }) => ({ minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, opacity: pressed ? 0.7 : 1 })}
                    >
                      <Icon name={i.recipeId ? 'restaurant-outline' : 'create-outline'} size={18} color={colors.textSecondary} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="body">{title}</AppText>
                        {detail ? (
                          <AppText variant="caption" tone="secondary">
                            {detail}
                          </AppText>
                        ) : null}
                      </View>
                      <Icon name="chevron-forward" size={18} color={colors.textSecondary} />
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <Button
              label={t('mealPlan.addToDay')}
              accessibilityLabel={t('mealPlan.addToDayA11y', { day: dayName })}
              icon="add"
              variant="ghost"
              onPress={() => router.push({ pathname: '/meal-plan-item', params: { date: day.date } })}
            />
          </Card>
        );
      })}

      <AppText variant="caption" tone="secondary">
        {t('mealPlan.note')}
      </AppText>
    </StackScreen>
  );
}
