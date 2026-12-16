import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon, IconButton } from '@/components/ui';
import type { TrackingType } from '@/features/exercises/domain/types';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useHaptics } from '@/lib/haptics';
import { formatWeight, formatWeightInput, parseDecimalInput, toKg } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import type { SetPatch } from '../data/workoutRepository';
import { canCompleteSet } from '../domain/calculations';
import { currentEffort, effortOptions, effortPatch } from '../domain/effort';
import { toggleSide } from '../domain/sides';
import type { SetType, WorkoutSet } from '../domain/types';

const SET_TYPE_CYCLE: SetType[] = ['working', 'warmup', 'drop', 'failure'];

export interface SetRowProps {
  set: WorkoutSet;
  index: number;
  workingIndex: number | null;
  tracking: TrackingType;
  /** Shows the left/right selector (also shown when the set already records a side). */
  unilateral?: boolean;
  previous: WorkoutSet | undefined;
  onChange: (patch: SetPatch) => void;
  onRemove: () => void;
  onCompleted: () => void;
}

/**
 * One editable set. Inputs keep local text while typing (so "82," isn't
 * clobbered) and persist each valid value immediately.
 */
export function SetRow({ set, index, workingIndex, tracking, unilateral = false, previous, onChange, onRemove, onCompleted }: SetRowProps) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  const effortScale = useSettingsStore((s) => s.effortScale);
  const haptics = useHaptics();
  const n = index + 1;

  const typeLetter = set.setType === 'working' ? String(workingIndex ?? n) : t(`workout.setTypes.${set.setType}`);
  const showWeight = tracking === 'weight_reps';
  const showReps = tracking === 'weight_reps' || tracking === 'bodyweight_reps';
  const showDuration = tracking === 'duration' || tracking === 'distance_duration';
  const showDistance = tracking === 'distance_duration';
  const completable = canCompleteSet(tracking, set);

  const previousLabel = (() => {
    if (!previous) return '—';
    if (tracking === 'weight_reps' && previous.weightKg != null) return `${formatWeight(previous.weightKg, unit, i18n.language)}×${previous.reps ?? 0}`;
    if (showReps && previous.reps != null) return `${previous.reps}`;
    if (previous.durationSeconds != null) return `${previous.durationSeconds}s`;
    return '—';
  })();

  const showEffort = set.completed && effortScale !== 'off' && set.setType !== 'warmup';
  const showSide = unilateral || set.side != null;

  return (
    <View>
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: spacing.xs,
        paddingHorizontal: spacing.xs,
        borderRadius: radii.md,
        backgroundColor: set.completed ? colors.accentMuted : 'transparent',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('workout.setTypeLabel', { type: t(`workout.setTypeNames.${set.setType}`) })}
        onPress={() => {
          const next = SET_TYPE_CYCLE[(SET_TYPE_CYCLE.indexOf(set.setType) + 1) % SET_TYPE_CYCLE.length] as SetType;
          onChange({ setType: next });
        }}
        style={{ width: 32, height: touchTarget, alignItems: 'center', justifyContent: 'center' }}
      >
        <AppText variant="bodyStrong" tone={set.setType === 'working' ? 'primary' : 'accent'} tabular>
          {typeLetter}
        </AppText>
      </Pressable>

      <AppText variant="caption" tone="secondary" tabular style={{ width: 58 }} numberOfLines={1} accessibilityLabel={`${t('workout.previous')}: ${previousLabel}`}>
        {previousLabel}
      </AppText>

      {showWeight ? (
        <NumberCell
          label={`${t('workout.weight')} (${unit}), ${t('workout.set')} ${n}`}
          value={set.weightKg == null ? '' : formatWeightInput(set.weightKg, unit, i18n.language)}
          decimal
          onCommit={(v) => onChange({ weightKg: v == null ? null : toKg(v, unit) })}
        />
      ) : null}
      {showReps ? (
        <NumberCell label={`${t('workout.reps')}, ${t('workout.set')} ${n}`} value={set.reps == null ? '' : String(set.reps)} onCommit={(v) => onChange({ reps: v == null ? null : Math.round(v) })} />
      ) : null}
      {showDistance ? (
        <NumberCell label={`${t('workout.distance')}, ${t('workout.set')} ${n}`} value={set.distanceMeters == null ? '' : String(set.distanceMeters)} onCommit={(v) => onChange({ distanceMeters: v })} />
      ) : null}
      {showDuration ? (
        <NumberCell label={`${t('workout.time')}, ${t('workout.set')} ${n}`} value={set.durationSeconds == null ? '' : String(set.durationSeconds)} onCommit={(v) => onChange({ durationSeconds: v == null ? null : Math.round(v) })} />
      ) : null}

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: set.completed, disabled: !completable && !set.completed }}
        aria-checked={set.completed}
        accessibilityLabel={set.completed ? t('workout.markUndone', { n }) : t('workout.markDone', { n })}
        disabled={!completable && !set.completed}
        onPress={() => {
          const completed = !set.completed;
          onChange({ completed });
          if (completed) {
            haptics.success();
            onCompleted();
          }
        }}
        style={{
          width: touchTarget,
          height: touchTarget,
          borderRadius: radii.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: set.completed ? colors.accent : colors.surfaceElevated,
          opacity: !completable && !set.completed ? 0.4 : 1,
        }}
      >
        <Icon name="checkmark" size={22} color={set.completed ? colors.textOnAccent : colors.textSecondary} />
      </Pressable>
      <IconButton icon="close" size={18} color={colors.textSecondary} accessibilityLabel={t('workout.removeSet', { n })} onPress={onRemove} />
    </View>
    {showSide ? (
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: 32 + 6 + spacing.xs, paddingBottom: spacing.xs }}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('sides.groupLabel', { n })}
      >
        <AppText variant="caption" tone="secondary" style={{ width: 34, fontWeight: '700' }}>
          {t('sides.short')}
        </AppText>
        {(['left', 'right'] as const).map((side) => {
          const selected = set.side === side;
          return (
            <Pressable
              key={side}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              accessibilityLabel={t('sides.optionLabel', { side: t(`sides.${side}`), n })}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => {
                haptics.light();
                onChange({ side: toggleSide(set.side, side) });
              }}
              style={{
                flex: 1,
                maxWidth: 120,
                height: 34,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? colors.accent : colors.surfaceElevated,
              }}
            >
              <AppText variant="caption" style={{ fontWeight: '800', color: selected ? colors.textOnAccent : colors.textPrimary }}>
                {t(`sides.${side}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    ) : null}
    {showEffort ? (
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: 32 + 6 + spacing.xs, paddingBottom: spacing.xs }}
        accessibilityRole="radiogroup"
        accessibilityLabel={t(`workout.effort.${effortScale}Label`, { n })}
      >
        <AppText variant="caption" tone="secondary" style={{ width: 34, fontWeight: '700' }}>
          {t(`workout.effort.${effortScale}`)}
        </AppText>
        {effortOptions(effortScale).map((value) => {
          const selected = currentEffort(effortScale, set) === value;
          const label = effortScale === 'rir' && value === 5 ? '5+' : String(value);
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              accessibilityLabel={`${t(`workout.effort.${effortScale}`)} ${label}`}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => {
                haptics.light();
                onChange(effortPatch(effortScale, value, set));
              }}
              style={{
                flex: 1,
                maxWidth: 52,
                height: 34,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? colors.accent : colors.surfaceElevated,
              }}
            >
              <AppText variant="caption" tabular style={{ fontWeight: '800', color: selected ? colors.textOnAccent : colors.textPrimary }}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    ) : null}
    </View>
  );
}

function NumberCell({ label, value, decimal, onCommit }: { label: string; value: string; decimal?: boolean; onCommit: (v: number | null) => void }) {
  const { colors, radii, typography } = useTheme();
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      onChangeText={(raw) => {
        setText(raw);
        if (raw.trim() === '') return onCommit(null);
        const parsed = parseDecimalInput(raw);
        if (parsed != null) onCommit(decimal ? parsed : Math.floor(parsed));
      }}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        setText(value);
      }}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      selectTextOnFocus
      maxLength={7}
      placeholder="0"
      placeholderTextColor={colors.textSecondary}
      style={{
        flex: 1,
        minWidth: 48,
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
