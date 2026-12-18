import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Chip, StackScreen, TextField } from '@/components/ui';
import { CUSTOM_NAME_MAX, EMPTY_CUSTOM_FORM, formFromRecord, type CustomExerciseErrors, type CustomExerciseForm } from '@/features/exercises/domain/customExercises';
import { EQUIPMENT, MOVEMENT_PATTERNS, MUSCLE_GROUPS, TRACKING_TYPES } from '@/features/exercises/domain/types';
import { useCustomExercisesStore } from '@/features/exercises/state/customExercisesStore';
import { useTheme } from '@/theme/ThemeProvider';

function ChoiceGroup<T extends string>({
  title,
  values,
  selected,
  label,
  onChange,
  error,
  disabled,
  hint,
}: {
  title: string;
  values: readonly T[];
  selected: T | null;
  label: (v: T) => string;
  onChange: (v: T) => void;
  error?: string | null;
  disabled?: boolean;
  hint?: string;
}) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={title}>
      <AppText variant="bodyStrong">{title}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {values.map((v) => (
          <Chip key={v} label={label(v)} selected={selected === v} onPress={disabled ? undefined : () => onChange(v)} />
        ))}
      </View>
      {hint ? (
        <AppText variant="caption" tone="secondary">
          {hint}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" style={{ color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** Create (no id) or edit (id = row id) one of the user's own exercises. */
export default function CustomExerciseScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const record = useCustomExercisesStore((s) => (id ? s.records.find((r) => r.id === id && r.deletedAt == null) : undefined));
  const save = useCustomExercisesStore((s) => s.save);
  const editing = !!id;
  const [form, setForm] = useState<CustomExerciseForm>(() => (record ? formFromRecord(record) : EMPTY_CUSTOM_FORM));
  const [errors, setErrors] = useState<CustomExerciseErrors>({});
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);

  const update = (patch: Partial<CustomExerciseForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch) as (keyof CustomExerciseForm)[]) if (k !== 'unilateral') delete next[k];
      return next;
    });
  };

  const choose = (e: string | undefined) => (e ? t('customExercise.errors.choose') : null);

  const onSave = async () => {
    setSaving(true);
    setSaveError(false);
    const result = await save(record?.id ?? null, form);
    setSaving(false);
    if (result.ok) {
      router.back();
      return;
    }
    if ('dbError' in result) setSaveError(true);
    else setErrors(result.errors);
  };

  if (editing && !record) {
    return (
      <StackScreen>
        <Stack.Screen options={{ title: t('customExercise.titleEdit') }} />
        <AppText variant="body" tone="secondary">
          {t('exerciseDetail.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const nameError =
    errors.name === 'required'
      ? t('customExercise.errors.required')
      : errors.name === 'tooLong'
        ? t('customExercise.errors.tooLong', { max: CUSTOM_NAME_MAX })
        : errors.name === 'duplicate'
          ? t('customExercise.errors.duplicate')
          : null;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <Stack.Screen options={{ title: editing ? t('customExercise.titleEdit') : t('customExercise.titleNew') }} />
      <TextField
        label={t('customExercise.name')}
        placeholder={t('customExercise.namePlaceholder')}
        value={form.name}
        onChangeText={(name) => update({ name })}
        maxLength={CUSTOM_NAME_MAX + 20}
        autoCapitalize="sentences"
        error={nameError}
      />
      <ChoiceGroup
        title={t('customExercise.primaryMuscle')}
        values={MUSCLE_GROUPS}
        selected={form.primaryMuscle}
        label={(v) => t(`muscles.${v}`)}
        onChange={(primaryMuscle) => update({ primaryMuscle })}
        error={choose(errors.primaryMuscle)}
      />
      <ChoiceGroup
        title={t('customExercise.equipment')}
        values={EQUIPMENT}
        selected={form.equipment}
        label={(v) => t(`equipment.${v}`)}
        onChange={(equipment) => update({ equipment })}
        error={choose(errors.equipment)}
      />
      <ChoiceGroup
        title={t('customExercise.movement')}
        values={MOVEMENT_PATTERNS}
        selected={form.movement}
        label={(v) => t(`movement.${v}`)}
        onChange={(movement) => update({ movement })}
        error={choose(errors.movement)}
      />
      <ChoiceGroup
        title={t('customExercise.tracking')}
        values={editing ? TRACKING_TYPES.filter((v) => v === form.tracking) : TRACKING_TYPES}
        selected={form.tracking}
        label={(v) => t(`tracking.${v}`)}
        onChange={(tracking) => update({ tracking })}
        error={choose(errors.tracking)}
        disabled={editing}
        hint={t('customExercise.trackingLocked')}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong">{t('customExercise.unilateral')}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('customExercise.unilateralHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('customExercise.unilateral')}
          value={form.unilateral}
          onValueChange={(unilateral) => update({ unilateral })}
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        />
      </View>
      {saveError ? (
        <AppText variant="caption" style={{ color: colors.danger }} accessibilityLiveRegion="assertive">
          {t('customExercise.saveError')}
        </AppText>
      ) : null}
      <View style={{ marginTop: spacing.md }}>
        <Button label={t('customExercise.save')} icon="checkmark" size="lg" fullWidth loading={saving} disabled={saving} onPress={() => void onSave()} />
      </View>
    </StackScreen>
  );
}
