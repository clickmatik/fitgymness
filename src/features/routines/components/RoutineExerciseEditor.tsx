import { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, IconButton } from '@/components/ui';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { parseDecimalInput } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { MAX_TARGET_SETS, MIN_TARGET_SETS, normalizeRepRange, parseRestInput, REST_OPTIONS } from '../domain/routine';
import type { RoutineExercise } from '../domain/types';

export function RoutineExerciseEditor({
  exercise,
  title,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
  superset,
  onLinkNext,
  onUnlink,
}: {
  exercise: RoutineExercise;
  title: string;
  isFirst: boolean;
  isLast: boolean;
  onChange: (patch: Partial<Omit<RoutineExercise, 'id' | 'position'>>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  superset: { label: string; position: number; size: number } | null;
  onLinkNext: () => void;
  onUnlink: () => void;
}) {
  const { t } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing } = useTheme();
  const tracking = getExercise(exercise.exerciseId)?.tracking ?? 'weight_reps';
  const usesReps = tracking === 'weight_reps' || tracking === 'bodyweight_reps';
  const isPresetRest = exercise.restSeconds == null || (REST_OPTIONS as readonly number[]).includes(exercise.restSeconds);
  const [customOpen, setCustomOpen] = useState(!isPresetRest);
  const showCustom = customOpen || !isPresetRest;

  return (
    <Card style={[{ gap: spacing.md, paddingHorizontal: spacing.md }, superset ? { borderLeftWidth: 4, borderLeftColor: colors.accent } : null]}>
      {superset ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs }}>
          <Icon name="link" size={14} color={colors.accentText} />
          <AppText variant="overline" tone="accent">
            {t('supersets.badge', { label: superset.label, position: superset.position + 1, size: superset.size })}
          </AppText>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="heading" tone="accent" style={{ flex: 1, paddingLeft: spacing.xs }} accessibilityRole="header" numberOfLines={2}>
          {title}
        </AppText>
        <IconButton icon="chevron-up" size={18} disabled={isFirst} accessibilityLabel={`${t('workout.moveUp')}: ${title}`} onPress={() => onMove(-1)} />
        <IconButton icon="chevron-down" size={18} disabled={isLast} accessibilityLabel={`${t('workout.moveDown')}: ${title}`} onPress={() => onMove(1)} />
        <IconButton icon="trash-outline" size={18} color={colors.danger} accessibilityLabel={`${t('workout.removeExercise')}: ${title}`} onPress={onRemove} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xs }}>
        <AppText variant="bodyStrong" style={{ flex: 1 }}>
          {t('routines.sets')}
        </AppText>
        <IconButton
          icon="remove"
          filled
          disabled={exercise.targetSets <= MIN_TARGET_SETS}
          accessibilityLabel={t('routines.fewerSets', { name: title })}
          onPress={() => onChange({ targetSets: exercise.targetSets - 1 })}
        />
        <AppText variant="heading" tabular style={{ minWidth: 28, textAlign: 'center' }} accessibilityLiveRegion="polite">
          {exercise.targetSets}
        </AppText>
        <IconButton
          icon="add"
          filled
          disabled={exercise.targetSets >= MAX_TARGET_SETS}
          accessibilityLabel={t('routines.moreSets', { name: title })}
          onPress={() => onChange({ targetSets: exercise.targetSets + 1 })}
        />
      </View>

      {usesReps ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs }}>
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t('routines.repRange')}
          </AppText>
          <RepInput
            label={t('routines.repMin', { name: title })}
            value={exercise.repMin}
            onCommit={(v) => onChange(normalizeRepRange(v, exercise.repMax))}
          />
          <AppText variant="body" tone="secondary">
            –
          </AppText>
          <RepInput
            label={t('routines.repMax', { name: title })}
            value={exercise.repMax}
            onCommit={(v) => onChange(normalizeRepRange(exercise.repMin, v))}
          />
        </View>
      ) : null}

      <View style={{ gap: spacing.sm, paddingHorizontal: spacing.xs }}>
        <AppText variant="bodyStrong">{t('routines.rest')}</AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Chip
            label={t('routines.restDefault')}
            selected={!showCustom && exercise.restSeconds == null}
            onPress={() => {
              setCustomOpen(false);
              onChange({ restSeconds: null });
            }}
          />
          {REST_OPTIONS.map((sec) => (
            <Chip
              key={sec}
              label={t('routines.restChip', { seconds: sec })}
              selected={!showCustom && exercise.restSeconds === sec}
              onPress={() => {
                setCustomOpen(false);
                onChange({ restSeconds: sec });
              }}
            />
          ))}
          <Chip label={isPresetRest ? t('routines.restCustom') : formatRest(exercise.restSeconds as number)} selected={showCustom} onPress={() => setCustomOpen(true)} />
        </ScrollView>
        {showCustom ? <RestInput label={t('routines.restCustomLabel', { name: title })} value={isPresetRest ? null : exercise.restSeconds} onCommit={(sec) => onChange({ restSeconds: sec })} /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {superset ? (
          <Button label={t('supersets.unlink')} accessibilityLabel={`${t('supersets.unlink')}: ${title}`} icon="unlink-outline" variant="ghost" onPress={onUnlink} />
        ) : null}
        {!isLast && !(superset && superset.position < superset.size - 1) ? (
          <Button label={t('supersets.linkNext')} accessibilityLabel={`${t('supersets.linkNext')}: ${title}`} icon="link-outline" variant="ghost" onPress={onLinkNext} />
        ) : null}
      </View>
    </Card>
  );
}

function formatRest(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m === 0 ? `${s} s` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Free rest time: seconds or m:ss, 15 s – 10 min. Commits on blur / submit; invalid input shows an error and keeps the last value. */
function RestInput({ label, value, onCommit }: { label: string; value: number | null; onCommit: (seconds: number) => void }) {
  const { t } = useTranslation();
  const { colors, radii, spacing, typography } = useTheme();
  const [text, setText] = useState(value == null ? '' : String(value));
  const [invalid, setInvalid] = useState(false);
  const commit = () => {
    if (text.trim() === '') return setInvalid(false);
    const sec = parseRestInput(text);
    setInvalid(sec == null);
    if (sec != null) onCommit(sec);
  };
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={t('routines.restCustomHint')}
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (invalid) setInvalid(false);
          }}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
          selectTextOnFocus
          maxLength={5}
          placeholder="75"
          placeholderTextColor={colors.textSecondary}
          style={{
            width: 88,
            height: touchTarget,
            borderRadius: radii.sm,
            backgroundColor: colors.surfaceElevated,
            color: colors.textPrimary,
            textAlign: 'center',
            borderWidth: invalid ? 1 : 0,
            borderColor: colors.danger,
            ...typography.bodyStrong,
            fontVariant: ['tabular-nums'],
          }}
        />
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
          {t('routines.restCustomHint')}
        </AppText>
      </View>
      {invalid ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="assertive">
          {t('routines.restCustomInvalid')}
        </AppText>
      ) : null}
    </View>
  );
}

function RepInput({ label, value, onCommit }: { label: string; value: number | null; onCommit: (v: number | null) => void }) {
  const { colors, radii, typography } = useTheme();
  const display = value == null ? '' : String(value);
  const [text, setText] = useState(display);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(display);
  }, [display]);
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      onChangeText={setText}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        const parsed = text.trim() === '' ? null : parseDecimalInput(text);
        onCommit(parsed == null ? null : Math.round(parsed));
        setText(display);
      }}
      keyboardType="number-pad"
      selectTextOnFocus
      maxLength={3}
      placeholder="—"
      placeholderTextColor={colors.textSecondary}
      style={{
        width: 56,
        height: touchTarget,
        borderRadius: radii.sm,
        backgroundColor: colors.surfaceElevated,
        color: colors.textPrimary,
        textAlign: 'center',
        ...typography.bodyStrong,
        fontVariant: ['tabular-nums'],
      }}
    />
  );
}
