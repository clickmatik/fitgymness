import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, StackScreen, TextField } from '@/components/ui';
import { CIQUAL_CITATION } from '@/features/nutrition/domain/basicFoods';
import { CIQUAL_FOODS } from '@/features/nutrition/domain/ciqualFoods.generated';
import { isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { buildTextLogRows, candidateName, entriesFromRows, gramsFor, MAX_TEXT_LENGTH, rowProblem, type TextLogRow } from '@/features/nutrition/domain/textLog';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/domain/types';
import { useCustomFoodsStore } from '@/features/nutrition/state/customFoodsStore';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** "Escribe lo que has comido": free text → reviewed diary rows (on-device rules, no AI). */
export default function TextLogScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const date = params.date && isDateKey(params.date) ? params.date : localDateKey(new Date());
  const [meal, setMeal] = useState<MealType>(MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : 'breakfast');
  const customFoods = useCustomFoodsStore((s) => s.foods);
  const refreshCustom = useCustomFoodsStore((s) => s.refresh);
  const addMany = useDiaryStore((s) => s.addMany);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<TextLogRow[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refreshCustom();
  }, [refreshCustom]);

  const interpret = () => setRows(buildTextLogRows(text, CIQUAL_FOODS, customFoods, i18n.language));
  const update = (i: number, patch: Partial<TextLogRow>) => setRows((rs) => (rs ? rs.map((r, j) => (j === i ? { ...r, ...patch } : r)) : rs));
  const included = rows?.filter((r) => r.include).length ?? 0;
  const blocked = rows?.some((r) => rowProblem(r) != null) ?? false;

  const save = async () => {
    if (!rows) return;
    const entries = entriesFromRows(rows, meal, i18n.language);
    if (!entries || entries.length === 0) return;
    setBusy(true);
    const ok = await addMany(date, entries);
    setBusy(false);
    if (ok) router.back();
    else notify(t('textLog.title'), t('errors.database'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="body" tone="secondary">
        {t('textLog.intro')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {MEAL_TYPES.map((m) => (
          <Chip key={m} label={t(`nutrition.meals.${m}`)} accessibilityLabel={t('textLog.mealA11y', { meal: t(`nutrition.meals.${m}`) })} selected={meal === m} onPress={() => setMeal(m)} />
        ))}
      </View>
      <TextField
        label={t('textLog.label')}
        placeholder={t('textLog.placeholder')}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setRows(null);
        }}
        multiline
        maxLength={MAX_TEXT_LENGTH}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
      />
      <Button label={t('textLog.interpret')} icon="list-outline" variant="secondary" onPress={interpret} disabled={text.trim() === ''} fullWidth />
      {rows && rows.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('textLog.nothing')}
          </AppText>
        </Card>
      ) : null}
      {rows?.map((row, i) => (
        <ReviewRow key={`${i}:${row.item.text}`} row={row} onChange={(patch) => update(i, patch)} />
      ))}
      {rows && rows.length > 0 ? (
        <>
          <AppText variant="caption" tone="secondary">
            {t('textLog.footnote', { citation: CIQUAL_CITATION })}
          </AppText>
          <Button
            label={t('textLog.add', { count: included, meal: t(`nutrition.meals.${meal}`) })}
            icon="add"
            onPress={() => void save()}
            loading={busy}
            disabled={included === 0 || blocked}
            fullWidth
          />
          {blocked ? (
            <AppText variant="caption" tone="danger">
              {t('textLog.fixFirst')}
            </AppText>
          ) : null}
        </>
      ) : null}
    </StackScreen>
  );
}

function ReviewRow({ row, onChange }: { row: TextLogRow; onChange: (patch: Partial<TextLogRow>) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const problem = rowProblem(row);
  const chosen = row.chosen == null ? null : (row.candidates[row.chosen] ?? null);
  return (
    <Card style={{ gap: spacing.sm }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: row.include, disabled: row.candidates.length === 0 }}
        aria-checked={row.include}
        accessibilityLabel={t('textLog.includeA11y', { text: row.item.text })}
        disabled={row.candidates.length === 0}
        onPress={() => onChange({ include: !row.include })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget }}
      >
        <Icon name={row.include ? 'checkbox' : 'square-outline'} size={24} color={row.include ? colors.accentText : colors.textSecondary} />
        <AppText variant="bodyStrong" style={{ flex: 1 }}>
          {`«${row.item.text}»`}
        </AppText>
      </Pressable>
      {row.candidates.length === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('textLog.notFound')}
        </AppText>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {row.candidates.map((c, j) => (
              <Chip
                key={c.kind === 'ciqual' ? c.food.code : c.food.id}
                label={candidateName(c, i18n.language)}
                icon={c.kind === 'custom' ? 'person-outline' : undefined}
                accessibilityLabel={t('textLog.chooseA11y', { name: candidateName(c, i18n.language) })}
                selected={row.chosen === j}
                onPress={() => onChange({ chosen: j, grams: row.grams || gramsFor(row.item, c) })}
              />
            ))}
          </View>
          {row.include ? (
            <TextField
              label={t('textLog.grams')}
              value={row.grams}
              onChangeText={(v) => onChange({ grams: v })}
              keyboardType="decimal-pad"
              error={problem === 'grams' ? t('textLog.gramsNeeded') : undefined}
              hint={row.item.unit === 'ml' ? t('textLog.mlHint') : row.item.unit === 'piece' && chosen?.kind === 'ciqual' ? t('textLog.pieceHint') : undefined}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}
