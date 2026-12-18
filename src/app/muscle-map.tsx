import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, SegmentedControl, StackScreen } from '@/components/ui';
import type { MuscleGroup } from '@/features/exercises/domain/types';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { daysSince, heatLevel, MUSCLE_MAP_WEEKS, type MuscleMap, type MuscleMapWeeks, type MuscleRow } from '@/features/workouts/domain/muscleMap';
import { useMuscleMap } from '@/features/workouts/state/useMuscleMap';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

const NAME_WIDTH = 92;
const TOTAL_WIDTH = 40;
/** Opacity of the accent for heat steps 1–4 (one hue, light → strong). Step 0 is the empty surface. */
const HEAT_OPACITY = [0, 0.28, 0.5, 0.75, 1] as const;

/**
 * Muscle map: counted sets per muscle and week from real workouts, and when each muscle was last
 * trained. Colours compare weeks and muscles with each other only: no targets, no "too little".
 */
export default function MuscleMapScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [weeks, setWeeks] = useState<MuscleMapWeeks>(4);
  const [includeSecondary, setIncludeSecondary] = useState(false);
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  const { map, loading, error } = useMuscleMap(weeks, includeSecondary);
  const row = map?.rows.find((r) => r.muscle === selected) ?? null;
  const nothingEver = map ? map.rows.every((r) => r.lastDate == null) : false;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('muscleMap.intro')}
      </AppText>
      <SegmentedControl
        accessibilityLabel={t('muscleMap.periodA11y')}
        value={String(weeks)}
        onChange={(v) => setWeeks(Number(v) as MuscleMapWeeks)}
        segments={MUSCLE_MAP_WEEKS.map((w) => ({ value: String(w), label: t('muscleMap.weeks', { count: w }) }))}
      />
      <SecondaryToggle value={includeSecondary} onChange={setIncludeSecondary} />

      {error ? (
        <AppText variant="caption" tone="danger">
          {t('stats.loadError')}
        </AppText>
      ) : loading || !map ? null : nothingEver ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('progress.noData')}
          </AppText>
        </Card>
      ) : (
        <>
          <Card style={{ gap: spacing.md }}>
            <Grid map={map} weeksCount={weeks} selected={selected} onSelect={(m) => setSelected((cur) => (cur === m ? null : m))} />
            <Legend max={map.max} />
          </Card>
          {row ? <Detail row={row} weeks={map.weeks} includeSecondary={includeSecondary} /> : (
            <AppText variant="caption" tone="secondary">
              {t('muscleMap.tapHint')}
            </AppText>
          )}
        </>
      )}

      <AppText variant="caption" tone="secondary">
        {t(includeSecondary ? 'muscleMap.noteSecondary' : 'muscleMap.note')}
        {map && map.unknownSets > 0 ? ` ${t('stats.unknownSets', { count: map.unknownSets })}` : ''}
      </AppText>
    </StackScreen>
  );
}

function SecondaryToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const label = t('muscleMap.secondaryLabel');
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      aria-checked={value}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{label}</AppText>
        <AppText variant="caption" tone="secondary">
          {t('muscleMap.secondaryDesc')}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        thumbColor={colors.textPrimary}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

function useFormat() {
  const { i18n } = useTranslation();
  const num = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  const weekFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const date = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return weekFmt.format(new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  };
  return { num: (v: number) => num.format(v), date };
}

function useLastText() {
  const { t } = useTranslation();
  const { date } = useFormat();
  return (lastDate: string | null) => {
    if (!lastDate) return t('muscleMap.lastNever');
    const days = daysSince(lastDate, localDateKey(new Date()));
    if (days <= 0) return t('muscleMap.lastToday');
    if (days === 1) return t('muscleMap.lastYesterday');
    return t('muscleMap.lastDays', { count: days, date: date(lastDate) });
  };
}

function Grid({ map, weeksCount, selected, onSelect }: { map: MuscleMap; weeksCount: number; selected: MuscleGroup | null; onSelect: (m: MuscleGroup) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const { num, date } = useFormat();
  const lastText = useLastText();
  const first = map.weeks[0];
  const last = map.weeks[map.weeks.length - 1];
  return (
    <View>
      <View
        style={{ flexDirection: 'row', alignItems: 'flex-end', paddingBottom: spacing.xs }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <View style={{ width: NAME_WIDTH }} />
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="caption" tone="secondary">
            {first ? date(first) : ''}
          </AppText>
          <AppText variant="caption" tone="secondary">
            {last && last !== first ? date(last) : ''}
          </AppText>
        </View>
        <AppText variant="caption" tone="secondary" align="right" style={{ width: TOTAL_WIDTH }}>
          {t('muscleMap.totalShort')}
        </AppText>
      </View>
      {map.rows.map((r) => {
        const name = t(`muscles.${r.muscle}`);
        const isSelected = r.muscle === selected;
        return (
          <Pressable
            key={r.muscle}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            aria-selected={isSelected}
            accessibilityLabel={t('muscleMap.rowA11y', { name, total: num(r.total), count: r.total, weeks: weeksCount, last: lastText(r.lastDate) })}
            onPress={() => onSelect(r.muscle)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              minHeight: touchTarget,
              borderRadius: radii.sm,
              // A border, not a fill: a fill would hide the empty cells of the selected row.
              borderWidth: 1,
              borderColor: isSelected ? colors.textSecondary : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <AppText variant="caption" numberOfLines={1} style={{ width: NAME_WIDTH, paddingLeft: spacing.xs, fontWeight: isSelected ? '700' : '400' }}>
              {name}
            </AppText>
            <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
              {r.cells.map((c, i) => {
                const level = heatLevel(c.value, map.max);
                return (
                  <View
                    key={map.weeks[i]}
                    style={{ flex: 1, height: 26, borderRadius: 4, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}
                  >
                    {level > 0 ? <View style={{ flex: 1, backgroundColor: colors.accentText, opacity: HEAT_OPACITY[level] }} /> : null}
                  </View>
                );
              })}
            </View>
            <AppText variant="caption" tabular align="right" style={{ width: TOTAL_WIDTH, paddingRight: spacing.xs }}>
              {r.total > 0 ? num(r.total) : '—'}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function Legend({ max }: { max: number }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { num } = useFormat();
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <AppText variant="caption" tone="secondary">
          {t('muscleMap.less')}
        </AppText>
        {HEAT_OPACITY.map((o, level) => (
          <View key={level} style={{ width: 18, height: 14, borderRadius: 3, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}>
            {level > 0 ? <View style={{ flex: 1, backgroundColor: colors.accentText, opacity: o }} /> : null}
          </View>
        ))}
        <AppText variant="caption" tone="secondary">
          {t('muscleMap.more')}
        </AppText>
      </View>
      <AppText variant="caption" tone="secondary">
        {max > 0 ? t('muscleMap.legendMax', { value: num(max), count: max }) : t('muscleMap.emptyPeriod')}
      </AppText>
    </View>
  );
}

function Detail({ row, weeks, includeSecondary }: { row: MuscleRow; weeks: string[]; includeSecondary: boolean }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { num, date } = useFormat();
  const lastText = useLastText();
  const items = row.cells.map((c, i) => ({ ...c, week: weeks[i] as string })).reverse();
  return (
    <Card style={{ gap: spacing.sm }} accessibilityLiveRegion="polite" testID="muscle-detail">
      <AppText variant="bodyStrong">{t(`muscles.${row.muscle}`)}</AppText>
      <AppText variant="caption" tone="secondary">
        {t('muscleMap.lastLabel', { last: lastText(row.lastDate) })}
      </AppText>
      <View>
        {items.map((c, i) => (
          <View
            key={c.week}
            accessible
            style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
          >
            <AppText variant="caption">{t('muscleMap.weekOf', { date: date(c.week) })}</AppText>
            <AppText variant="caption" tabular tone={c.value > 0 ? undefined : 'secondary'}>
              {c.value === 0
                ? t('muscleMap.none')
                : includeSecondary && c.secondary > 0
                  ? t('muscleMap.cellWithSecondary', { value: num(c.value), direct: c.direct, secondary: c.secondary })
                  : t('muscleMap.cell', { value: num(c.value), count: c.value })}
            </AppText>
          </View>
        ))}
      </View>
    </Card>
  );
}
