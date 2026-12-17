import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { dateFromKey, isDateKey, localDateKey, mealForTime } from '@/features/nutrition/domain/dates';
import { PLAN_SERVINGS_MAX, PLAN_SERVINGS_MIN, PLAN_SLOT_MAX, PLAN_TITLE_MAX, validatePlanInput, weekDates, weekStartOf, type PlanError, type PlanField, type PlanItem } from '@/features/nutrition/domain/mealPlan';
import { filterRecipes } from '@/features/nutrition/domain/recipes';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/domain/types';
import { useMealPlanStore } from '@/features/nutrition/state/mealPlanStore';
import { useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

type Kind = 'recipe' | 'text';

/** Add a recipe or free text to a day and meal of the plan, or change / remove / log one. */
export default function MealPlanItemScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ id?: string; date?: string; meal?: string }>();
  const getItem = useMealPlanStore((s) => s.get);
  const [existing, setExisting] = useState<PlanItem | null | undefined>(() => (params.id ? undefined : null));

  useEffect(() => {
    navigation.setOptions({ title: params.id ? t('mealPlan.editTitle') : t('mealPlan.newTitle') });
  }, [navigation, params.id, t]);
  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    void getItem(params.id).then((i) => !cancelled && setExisting(i));
    return () => {
      cancelled = true;
    };
  }, [params.id, getItem]);

  if (existing === undefined) return <StackScreen>{null}</StackScreen>;
  if (params.id && existing === null) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('mealPlan.notFound')}
        </AppText>
      </StackScreen>
    );
  }
  const date = existing?.date ?? (params.date && isDateKey(params.date) ? params.date : localDateKey(new Date()));
  const meal: MealType = existing?.meal ?? (MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : mealForTime(new Date()));
  return <PlanItemForm existing={existing} initialDate={date} initialMeal={meal} />;
}

function PlanItemForm({ existing, initialDate, initialMeal }: { existing: PlanItem | null; initialDate: string; initialMeal: MealType }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lang = i18n.language;
  const recipes = useRecipesStore((s) => s.recipes);
  const recipesLoaded = useRecipesStore((s) => s.loaded);
  const refreshRecipes = useRecipesStore((s) => s.refresh);
  const add = useMealPlanStore((s) => s.add);
  const update = useMealPlanStore((s) => s.update);
  const remove = useMealPlanStore((s) => s.remove);
  const [date, setDate] = useState(initialDate);
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [kind, setKind] = useState<Kind>(existing && !existing.recipeId ? 'text' : 'recipe');
  const [recipeId, setRecipeId] = useState<string | null>(existing?.recipeId ?? null);
  const [text, setText] = useState(existing && !existing.recipeId ? existing.title : '');
  const [servings, setServings] = useState(() => formatAmount(existing?.servings ?? 1, lang, 2));
  const [query, setQuery] = useState('');
  const [errors, setErrors] = useState<Partial<Record<PlanField, PlanError>>>({});
  const [noRecipe, setNoRecipe] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refreshRecipes();
  }, [refreshRecipes]);

  const chosen = recipes.find((r) => r.id === recipeId) ?? null;
  // A planned recipe deleted since: keep its title until the user picks another.
  const goneTitle = existing?.recipeId && existing.recipeId === recipeId && !chosen ? existing.title : null;
  const dayLabel = (d: string) => new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric' }).format(dateFromKey(d));
  const dayFull = (d: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(d));

  const onSave = async () => {
    const title = kind === 'recipe' ? (chosen?.name ?? goneTitle ?? '') : text;
    if (kind === 'recipe' && !chosen && !goneTitle) {
      setNoRecipe(true);
      return;
    }
    const v = validatePlanInput({ title, servings, recipeId: kind === 'recipe' ? recipeId : null });
    if (!v.ok) return setErrors(v.errors);
    setBusy(true);
    const draft = { date, meal, recipeId: v.value.recipeId, title: v.value.title, servings: v.value.servings };
    const res = existing ? await update(existing.id, draft) : await add(draft);
    setBusy(false);
    if (res.ok) return router.back();
    notify(t('mealPlan.saveFailed'), res.reason === 'slotFull' ? t('mealPlan.slotFull', { max: PLAN_SLOT_MAX }) : t('errors.database'));
  };

  const onDelete = async () => {
    if (!existing) return;
    const ok = await confirmAsync({
      title: t('mealPlan.deleteTitle'),
      message: t('mealPlan.deleteBody', { name: existing.title, day: dayFull(existing.date) }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (await remove(existing.id)) router.back();
    else notify(t('mealPlan.saveFailed'), t('errors.database'));
  };

  const results = filterRecipes(recipes, query);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
            {t('mealPlan.day')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {weekDates(weekStartOf(date)).map((d) => (
              <Chip key={d} label={dayLabel(d)} accessibilityLabel={dayFull(d)} selected={d === date} onPress={() => setDate(d)} />
            ))}
          </View>
        </View>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
            {t('nutrition.entry.meal')}
          </AppText>
          <SegmentedControl accessibilityLabel={t('nutrition.entry.meal')} value={meal} onChange={setMeal} segments={MEAL_TYPES.map((m) => ({ value: m, label: t(`nutrition.meals.${m}`) }))} />
        </View>
        <SegmentedControl<Kind>
          accessibilityLabel={t('mealPlan.kind')}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setErrors({});
            setNoRecipe(false);
          }}
          segments={[
            { value: 'recipe', label: t('mealPlan.kindRecipe') },
            { value: 'text', label: t('mealPlan.kindText') },
          ]}
        />

        {kind === 'recipe' ? (
          <View style={{ gap: spacing.sm }}>
            {goneTitle ? (
              <AppText variant="caption" tone="warning">
                {t('mealPlan.recipeGoneLong', { name: goneTitle })}
              </AppText>
            ) : null}
            {recipesLoaded && recipes.length === 0 ? (
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="body" tone="secondary">
                  {t('mealPlan.noRecipes')}
                </AppText>
                <Button label={t('recipes.new')} icon="add" variant="secondary" onPress={() => router.push('/recipe-edit')} />
              </Card>
            ) : null}
            {recipes.length > 6 ? <TextField label={t('recipes.searchLabel')} value={query} onChangeText={setQuery} autoCorrect={false} maxLength={80} accessibilityLabel={t('recipes.searchLabel')} /> : null}
            {results.length > 0 ? (
              <Card style={{ paddingVertical: 0 }} testID="plan-recipes">
                {results.map((r, i) => {
                  const selected = r.id === recipeId;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      aria-checked={selected}
                      accessibilityLabel={r.name}
                      onPress={() => {
                        setRecipeId(r.id);
                        setNoRecipe(false);
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
                    >
                      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.accentText : colors.textSecondary} />
                      <AppText variant="body" style={{ flex: 1 }}>
                        {r.name}
                      </AppText>
                    </Pressable>
                  );
                })}
              </Card>
            ) : null}
            {noRecipe ? (
              <AppText variant="caption" tone="danger">
                {t('mealPlan.error.noRecipe')}
              </AppText>
            ) : null}
          </View>
        ) : (
          <TextField
            label={t('mealPlan.text')}
            placeholder={t('mealPlan.textPlaceholder')}
            value={text}
            onChangeText={(v) => {
              setText(v);
              setErrors({});
            }}
            maxLength={PLAN_TITLE_MAX + 10}
            accessibilityLabel={t('mealPlan.text')}
            error={errors.title ? t(`mealPlan.error.${errors.title}`, { max: PLAN_TITLE_MAX }) : null}
          />
        )}

        <TextField
          label={t('mealPlan.servings')}
          value={servings}
          onChangeText={(v) => {
            setServings(v);
            setErrors({});
          }}
          keyboardType="decimal-pad"
          maxLength={5}
          accessibilityLabel={t('mealPlan.servings')}
          error={errors.servings ? t('mealPlan.error.servingsInvalid', { min: formatAmount(PLAN_SERVINGS_MIN, lang), max: PLAN_SERVINGS_MAX }) : null}
        />

        <Button label={existing ? t('mealPlan.saveChanges') : t('mealPlan.addToPlan')} onPress={() => void onSave()} loading={busy} fullWidth size="lg" />
        {existing?.recipeId && chosen && existing.recipeId === recipeId ? (
          <Button
            label={t('mealPlan.logToDiary')}
            icon="add-circle-outline"
            variant="secondary"
            onPress={() => router.push({ pathname: '/recipe-log', params: { id: chosen.id, date: existing.date, meal: existing.meal, servings: String(existing.servings) } })}
          />
        ) : null}
        {existing ? <Button label={t('mealPlan.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
