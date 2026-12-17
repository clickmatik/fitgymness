import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, SectionHeader, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import { BodyLineChart } from '@/features/body/components/BodyLineChart';
import { BodySyncCard } from '@/features/body/components/BodySyncCard';
import {
  BODY_FIELDS,
  BODY_MEASUREMENTS,
  MEASUREMENT_CM_RANGE,
  bodyChanges,
  loggedFields,
  validateBodyEntry,
  type BodyErrors,
  type BodyField,
  type BodyLog,
} from '@/features/body/domain/body';
import { bodySeries, seriesExtent } from '@/features/body/domain/bodyChart';
import { useBodyLogs, useBodyStore } from '@/features/body/state/bodyStore';
import { DaySwitcher } from '@/features/nutrition/components/DaySwitcher';
import { addDays, dateFromKey, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { formatLength, formatLengthInput, formatWeight, formatWeightInput, fromCm, fromKg, type LengthUnit, type WeightUnit } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

type Period = '30' | '90' | 'all';
const HISTORY_MAX = 20;

/**
 * Optional bodyweight and measurements, one entry per day. Shows plain changes between the first
 * and the latest entry of a period: no targets, no BMI, no colours that judge a change.
 */
export default function BodyScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lang = i18n.language;
  const unit = useSettingsStore((s) => s.weightUnit);
  const lengthUnit = useSettingsStore((s) => s.lengthUnit);
  const params = useLocalSearchParams<{ date?: string }>();
  const today = localDateKey(new Date());
  const [date, setDate] = useState(() => (params.date && isDateKey(params.date) && params.date <= today ? params.date : today));
  const [period, setPeriod] = useState<Period>('90');
  const [chartField, setChartField] = useState<BodyField>('weight');
  const all = useBodyLogs('0000-01-01', today);
  const day = useBodyLogs(date, date);
  const existing = day.logs[0] ?? null;
  const [savedFor, setSavedFor] = useState<string | null>(null);
  const shift = (d: number) => {
    const next = addDays(date, d);
    if (next <= today) setDate(next);
  };

  const fmt = useFormatters(unit, lengthUnit, lang);
  const longDate = (key: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(key));
  const shortDate = (key: string) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(dateFromKey(key));
  const from = period === 'all' ? '0000-01-01' : addDays(today, -(Number(period) - 1));
  const periodLogs = all.logs.filter((l) => l.date >= from);
  const changes = bodyChanges(periodLogs);
  const chartFields = changes.map((c) => c.field);
  const shownField = chartFields.includes(chartField) ? chartField : chartFields[0];

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('body.intro')}
      </AppText>
      <DaySwitcher date={date} onShift={shift} onToday={() => setDate(today)} />

      {day.loaded ? (
        <EntryForm
          key={`${date}:${unit}:${lengthUnit}:${existing ? `${existing.id}:${existing.updatedAt}` : 'none'}`}
          date={date}
          unit={unit}
          lengthUnit={lengthUnit}
          lang={lang}
          existing={existing}
          onSaved={() => setSavedFor(date)}
          onEdited={() => setSavedFor(null)}
        />
      ) : null}
      {savedFor === date ? (
        <AppText variant="caption" tone="secondary" align="center" accessibilityLiveRegion="polite">
          {t('body.saved')}
        </AppText>
      ) : null}

      <SectionHeader title={t('body.changesTitle')} />
      <SegmentedControl
        accessibilityLabel={t('body.periodA11y')}
        value={period}
        onChange={setPeriod}
        segments={[
          { value: '30', label: t('body.period30') },
          { value: '90', label: t('body.period90') },
          { value: 'all', label: t('body.periodAll') },
        ]}
      />
      {all.error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
      {all.loaded && changes.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('body.noChanges')}
          </AppText>
        </Card>
      ) : changes.length > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          {changes.map((c, i) => (
            <View
              key={c.field}
              accessible
              style={{ paddingVertical: spacing.md, gap: spacing.xs, borderBottomWidth: i === changes.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
                <AppText variant="bodyStrong">{t(`body.field.${c.field}`)}</AppText>
                <AppText variant="bodyStrong" tabular>
                  {fmt.value(c.field, c.last.value)}
                </AppText>
              </View>
              <AppText variant="caption" tone="secondary">
                {c.entries === 1
                  ? t('body.oneEntry', { date: shortDate(c.last.date) })
                  : t('body.changeSince', { change: fmt.change(c.field, c.change), from: fmt.value(c.field, c.first.value), date: shortDate(c.first.date), count: c.entries })}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      {shownField ? (
        <ChartSection
          field={shownField}
          fields={chartFields}
          onField={setChartField}
          logs={periodLogs}
          to={today}
          unit={unit}
          lengthUnit={lengthUnit}
          lang={lang}
        />
      ) : null}

      <SectionHeader title={t('body.historyTitle')} />
      {all.loaded && all.logs.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('body.noEntries')}
          </AppText>
        </Card>
      ) : all.logs.length > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          {all.logs.slice(0, HISTORY_MAX).map((l, i, list) => {
            const summary = loggedFields(l)
              .map((f) => `${t(`body.field.${f}`)} ${fmt.value(f, l[f] as number)}`)
              .join(' · ');
            return (
              <Pressable
                key={l.id}
                accessibilityRole="button"
                accessibilityLabel={t('body.openEntryA11y', { date: longDate(l.date), values: summary })}
                onPress={() => setDate(l.date)}
                style={({ pressed }) => ({
                  minHeight: touchTarget + 12,
                  justifyContent: 'center',
                  paddingVertical: spacing.sm,
                  borderBottomWidth: i === list.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <AppText variant="bodyStrong">{longDate(l.date)}</AppText>
                <AppText variant="caption" tone="secondary">
                  {summary}
                </AppText>
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      {all.logs.length > HISTORY_MAX ? (
        <AppText variant="caption" tone="secondary">
          {t('body.historyMore', { count: HISTORY_MAX })}
        </AppText>
      ) : null}
      <BodySyncCard />
      <AppText variant="caption" tone="secondary">
        {t('body.note')}
      </AppText>
    </StackScreen>
  );
}

/** Display value of a stored body value (kg or cm) in the user's units. */
const toDisplay = (f: BodyField, v: number, unit: WeightUnit, lengthUnit: LengthUnit) => (f === 'weight' ? fromKg(v, unit) : fromCm(v, lengthUnit));

function useFormatters(unit: WeightUnit, lengthUnit: LengthUnit, lang: string) {
  const { t } = useTranslation();
  const num = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const unitOf = (f: BodyField) => (f === 'weight' ? t(`common.${unit}`) : t(`common.${lengthUnit}`));
  return {
    unitOf,
    value: (f: BodyField, v: number) => `${f === 'weight' ? formatWeight(v, unit, lang) : formatLength(v, lengthUnit, lang)} ${unitOf(f)}`,
    /** A value already in display units. */
    display: (f: BodyField, v: number) => `${num.format(Math.round(v * 10) / 10)} ${unitOf(f)}`,
    change: (f: BodyField, v: number) => {
      const shown = Math.round(toDisplay(f, v, unit, lengthUnit) * 10) / 10;
      if (shown === 0) return t('body.noChange', { unit: unitOf(f) });
      return `${shown > 0 ? '+' : '−'}${num.format(Math.abs(shown))} ${unitOf(f)}`;
    },
  };
}

/** Field chips and the line chart of the chosen field over the period. */
function ChartSection({ field, fields, onField, logs, to, unit, lengthUnit, lang }: {
  field: BodyField;
  fields: BodyField[];
  onField: (f: BodyField) => void;
  logs: BodyLog[];
  to: string;
  unit: WeightUnit;
  lengthUnit: LengthUnit;
  lang: string;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const fmt = useFormatters(unit, lengthUnit, lang);
  const shortDate = (key: string) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(dateFromKey(key));
  const series = bodySeries(logs, field).map((p) => ({ ...p, value: toDisplay(field, p.value, unit, lengthUnit) }));
  const extent = seriesExtent(series);
  const axis = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  // Smallest y range: about 2 kg / 2 cm (4 lb / 1 in), so tiny wobbles are not drawn as cliffs.
  const minSpan = field === 'weight' ? (unit === 'kg' ? 2 : 4) : lengthUnit === 'cm' ? 2 : 1;
  const name = t(`body.field.${field}`);
  const first = series[0];
  const last = series[series.length - 1];
  // The x axis runs from the first entry of this field in the period to today.
  const from = first?.date ?? to;
  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title={t('body.chartTitle')} />
      {fields.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('body.chartFieldA11y')}>
          {fields.map((f) => (
            <Chip key={f} label={t(`body.field.${f}`)} selected={f === field} onPress={() => onField(f)} />
          ))}
        </View>
      ) : null}
      <Card>
        {series.length < 2 || !extent || !first || !last ? (
          <AppText variant="body" tone="secondary">
            {t('body.chartNeedTwo', { field: name.toLowerCase() })}
          </AppText>
        ) : (
          <BodyLineChart
            key={`${field}:${from}`}
            series={series}
            from={from}
            to={to}
            minSpan={minSpan}
            formatValue={(v) => fmt.display(field, v)}
            formatAxis={(v) => axis.format(v)}
            formatDate={shortDate}
            accessibilityLabel={t('body.chartA11y', {
              field: name,
              count: series.length,
              from: shortDate(from),
              to: shortDate(to),
              first: fmt.display(field, first.value),
              last: fmt.display(field, last.value),
              min: fmt.display(field, extent.min.value),
              max: fmt.display(field, extent.max.value),
            })}
          />
        )}
      </Card>
      {series.length >= 2 ? (
        <AppText variant="caption" tone="secondary">
          {t('body.chartHint')}
        </AppText>
      ) : null}
    </View>
  );
}

/** The form for one day; remounted (via key) when the day or its stored entry changes. */
function EntryForm({ date, unit, lengthUnit, lang, existing, onSaved, onEdited }: {
  date: string;
  unit: WeightUnit;
  lengthUnit: LengthUnit;
  lang: string;
  existing: BodyLog | null;
  onSaved: () => void;
  onEdited: () => void;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const save = useBodyStore((s) => s.save);
  const remove = useBodyStore((s) => s.remove);
  const [initialTexts] = useState<Record<BodyField, string>>(() => {
    const out = {} as Record<BodyField, string>;
    for (const f of BODY_FIELDS) {
      const v = existing?.[f];
      out[f] = v == null ? '' : f === 'weight' ? formatWeightInput(v, unit, lang) : formatLengthInput(v, lengthUnit, lang);
    }
    return out;
  });
  const [texts, setTexts] = useState(initialTexts);
  const [errors, setErrors] = useState<BodyErrors>({});

  const set = (f: BodyField, v: string) => {
    setTexts((cur) => ({ ...cur, [f]: v }));
    setErrors({});
    onEdited();
  };
  const lengthLabel = t(`common.${lengthUnit}`);
  // The accepted range in the user's unit, rounded inwards (10–300 cm ≈ 4–118,1 in).
  const oneDecimal = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const rangeText = {
    min: oneDecimal.format(Math.ceil(fromCm(MEASUREMENT_CM_RANGE[0], lengthUnit) * 10) / 10),
    max: oneDecimal.format(Math.floor(fromCm(MEASUREMENT_CM_RANGE[1], lengthUnit) * 10) / 10),
    unit: lengthLabel,
  };
  const fieldError = (f: BodyField) => (errors[f] ? t(`body.error.${errors[f]}.${f === 'weight' ? 'weight' : 'measure'}`, rangeText) : null);
  const onSave = async () => {
    const check = validateBodyEntry(texts, unit, lengthUnit);
    if (!check.ok) return setErrors(check.errors);
    // A value left as shown keeps its stored precision (e.g. 82.5 kg shown as 181,9 lb).
    const values = { ...check.values };
    for (const f of BODY_FIELDS) if (existing?.[f] != null && texts[f] === initialTexts[f]) values[f] = existing[f];
    if (await save(date, values)) onSaved();
    else notify(t('body.saveFailedTitle'), t('errors.database'));
  };
  const onDelete = async () => {
    const ok = await confirmAsync({ title: t('body.deleteTitle'), message: t('body.deleteBody'), confirmLabel: t('body.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    onEdited();
    if (!(await remove(date))) notify(t('body.saveFailedTitle'), t('errors.database'));
  };

  const field = (f: BodyField, label: string) => (
    <TextField
      label={label}
      value={texts[f]}
      onChangeText={(v) => set(f, v)}
      placeholder={t('body.optional')}
      keyboardType="decimal-pad"
      maxLength={6}
      error={fieldError(f)}
      accessibilityLabel={label}
    />
  );

  return (
    <View style={{ gap: spacing.md }}>
      {field('weight', t('body.weightLabel', { unit: t(`common.${unit}`) }))}
      <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
        {t('body.measurementsTitle', { unit: lengthLabel })}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md }}>
        {BODY_MEASUREMENTS.map((m) => (
          <View key={m} style={{ flexBasis: '45%', flexGrow: 1 }}>
            {field(m, t('body.measureLabel', { name: t(`body.field.${m}`), unit: lengthLabel }))}
          </View>
        ))}
      </View>
      <AppText variant="caption" tone="secondary">
        {t('body.measureHint')}
      </AppText>
      {errors.empty ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {t('body.error.empty')}
        </AppText>
      ) : null}
      <Button label={existing ? t('body.update') : t('body.save')} onPress={() => void onSave()} fullWidth size="lg" />
      {existing ? <Button label={t('body.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
    </View>
  );
}
