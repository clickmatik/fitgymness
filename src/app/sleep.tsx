import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { DaySwitcher } from '@/features/nutrition/components/DaySwitcher';
import { addDays, dateFromKey, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { clockFromMinutes } from '@/features/onboarding/domain/dailyRoutine';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { formatSleepDuration } from '@/features/sleep/components/format';
import { durationOf, SLEEP_QUALITIES, summarize, validateSleep, type SleepError, type SleepQuality } from '@/features/sleep/domain/sleep';
import { useSleepNights, useSleepStore } from '@/features/sleep/state/sleepStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/**
 * Log a night (bedtime, wake-up, how you felt) and see the last 7 nights. It is time in bed as
 * the user reports it, not measured sleep, and no night is judged.
 */
export default function SleepScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lang = i18n.language;
  const params = useLocalSearchParams<{ date?: string }>();
  const today = localDateKey(new Date());
  const [date, setDate] = useState(() => (params.date && isDateKey(params.date) && params.date <= today ? params.date : today));
  const nights = useSleepNights(today, 7);
  const night = useSleepNights(date, 1);
  const existing = night.logs[0] ?? null;
  const prefs = useProfileStore((s) => s.preferences);
  // "Saved" lives here: the form remounts with the stored values right after saving.
  const [savedFor, setSavedFor] = useState<string | null>(null);
  const shift = (d: number) => {
    const next = addDays(date, d);
    if (next <= today) setDate(next);
  };

  const qualityLabel = (q: SleepQuality) => t(`sleep.quality.${q}`);
  const longDate = (key: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(key));
  const summary = summarize(nights.logs);
  const fmtQuality = (v: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(v);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="caption" tone="secondary" align="center">
        {t('sleep.nightEnding')}
      </AppText>
      <DaySwitcher date={date} onShift={shift} onToday={() => setDate(today)} />

      {night.loaded ? (
        <NightForm
          key={`${date}:${existing ? `${existing.id}:${existing.updatedAt}` : 'none'}`}
          date={date}
          initialBed={existing ? clockFromMinutes(existing.bedMinutes) : clockFromMinutes(prefs.bedtimeMinutes)}
          initialWake={existing ? clockFromMinutes(existing.wakeMinutes) : clockFromMinutes(prefs.wakeMinutes)}
          initialQuality={existing?.quality ?? null}
          hasEntry={!!existing}
          onSaved={() => setSavedFor(date)}
          onEdited={() => setSavedFor(null)}
        />
      ) : null}
      {savedFor === date ? (
        <AppText variant="caption" tone="secondary" align="center" accessibilityLiveRegion="polite">
          {t('sleep.saved')}
        </AppText>
      ) : null}

      <SectionHeader title={t('sleep.lastNights')} />
      {nights.error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
      {nights.loaded && nights.logs.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('sleep.noNights')}
          </AppText>
        </Card>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {summary.averageMinutes != null ? (
            <View style={{ paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing.xs }}>
              <AppText variant="bodyStrong">{t('sleep.average', { count: summary.nights, duration: formatSleepDuration(summary.averageMinutes, t) })}</AppText>
              {summary.averageQuality != null ? (
                <AppText variant="caption" tone="secondary">
                  {t('sleep.averageQuality', { value: fmtQuality(summary.averageQuality) })}
                </AppText>
              ) : null}
            </View>
          ) : null}
          {nights.logs.map((l, i) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={t('sleep.openNightA11y', { date: longDate(l.date), duration: formatSleepDuration(durationOf(l), t) })}
              onPress={() => setDate(l.date)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: touchTarget + 12,
                borderBottomWidth: i === nights.logs.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{longDate(l.date)}</AppText>
                <AppText variant="caption" tone="secondary">
                  {`${clockFromMinutes(l.bedMinutes)} – ${clockFromMinutes(l.wakeMinutes)}${l.quality ? ` · ${qualityLabel(l.quality)}` : ''}`}
                </AppText>
              </View>
              <AppText variant="bodyStrong" tabular>
                {formatSleepDuration(durationOf(l), t)}
              </AppText>
            </Pressable>
          ))}
        </Card>
      )}
      <AppText variant="caption" tone="secondary">
        {t('sleep.reference')}
      </AppText>
    </StackScreen>
  );
}

/** The form for one night; remounted (via key) when the night or its stored entry changes. */
function NightForm({ date, initialBed, initialWake, initialQuality, hasEntry, onSaved, onEdited }: {
  date: string;
  initialBed: string;
  initialWake: string;
  initialQuality: SleepQuality | null;
  hasEntry: boolean;
  onSaved: () => void;
  onEdited: () => void;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const save = useSleepStore((s) => s.save);
  const remove = useSleepStore((s) => s.remove);
  const [bed, setBed] = useState(initialBed);
  const [wake, setWake] = useState(initialWake);
  const [quality, setQuality] = useState<SleepQuality | null>(initialQuality);
  const [errors, setErrors] = useState<SleepError[]>([]);

  const check = validateSleep(bed, wake, quality);
  const err = (keys: SleepError[]) => {
    const e = errors.find((x) => keys.includes(x));
    return e ? t(`sleep.error.${e}`) : null;
  };
  const onSave = async () => {
    if (!check.ok) return setErrors(check.errors);
    if (await save(date, check.draft)) onSaved();
    else notify(t('sleep.saveFailedTitle'), t('errors.database'));
  };
  const onDelete = async () => {
    const ok = await confirmAsync({ title: t('sleep.deleteTitle'), message: t('sleep.deleteBody'), confirmLabel: t('sleep.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    onEdited();
    if (!(await remove(date))) notify(t('sleep.saveFailedTitle'), t('errors.database'));
  };
  const qualityLabel = (q: SleepQuality) => t(`sleep.quality.${q}`);

  return (
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <TextField
              label={t('sleep.bedtime')}
              value={bed}
              onChangeText={(v) => {
                setBed(v);
                setErrors([]);
                onEdited();
              }}
              placeholder="23:30"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={err(['bedEmpty', 'bedInvalid'])}
              accessibilityLabel={t('sleep.bedtime')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label={t('sleep.wake')}
              value={wake}
              onChangeText={(v) => {
                setWake(v);
                setErrors([]);
                onEdited();
              }}
              placeholder="07:00"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={err(['wakeEmpty', 'wakeInvalid'])}
              accessibilityLabel={t('sleep.wake')}
            />
          </View>
        </View>
        {err(['tooShort', 'tooLong']) ? (
          <AppText variant="caption" tone="danger">
            {err(['tooShort', 'tooLong'])}
          </AppText>
        ) : check.ok ? (
          <AppText variant="body" accessibilityLiveRegion="polite">
            {t('sleep.inBed', { duration: formatSleepDuration(check.draft.durationMinutes, t) })}
          </AppText>
        ) : null}

        <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
          {t('sleep.qualityTitle')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {SLEEP_QUALITIES.map((q) => (
            <Chip
              key={q}
              label={qualityLabel(q)}
              selected={quality === q}
              onPress={() => {
                setQuality(quality === q ? null : q);
                onEdited();
              }}
            />
          ))}
        </View>
        <AppText variant="caption" tone="secondary">
          {t('sleep.qualityHint')}
        </AppText>

        <Button label={hasEntry ? t('sleep.update') : t('sleep.save')} onPress={() => void onSave()} fullWidth size="lg" />
        {hasEntry ? <Button label={t('sleep.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
      </View>
  );
}
