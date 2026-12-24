import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import {
  INTERVAL_LIMITS,
  INTERVAL_PRESETS,
  intervalAt,
  intervalTotalSeconds,
  parseIntervalField,
  type IntervalConfig,
  type IntervalPresetId,
} from '@/features/workouts/domain/intervals';
import { useHaptics } from '@/lib/haptics';
import { formatDuration } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';

type Field = 'workSeconds' | 'restSeconds' | 'rounds';
const FIELDS: Field[] = ['workSeconds', 'restSeconds', 'rounds'];

/** Interval timer (Tabata, EMOM or custom). Runs while the screen is open. */
export default function IntervalTimerScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const haptics = useHaptics();
  const [preset, setPreset] = useState<IntervalPresetId>('tabata');
  const [custom, setCustom] = useState<Record<Field, string>>({
    workSeconds: String(INTERVAL_PRESETS.custom.workSeconds),
    restSeconds: String(INTERVAL_PRESETS.custom.restSeconds),
    rounds: String(INTERVAL_PRESETS.custom.rounds),
  });
  // Running: startedAt set. Paused: startedAt null and elapsedBefore > 0.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedBefore, setElapsedBefore] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const lastPhase = useRef<string | null>(null);

  const parsed = FIELDS.map((f) => parseIntervalField(custom[f], f));
  const customValid = parsed.every((v) => v != null);
  const config: IntervalConfig | null =
    preset === 'custom'
      ? customValid
        ? { workSeconds: parsed[0] as number, restSeconds: parsed[1] as number, rounds: parsed[2] as number, prepareSeconds: INTERVAL_PRESETS.custom.prepareSeconds }
        : null
      : INTERVAL_PRESETS[preset];

  const running = startedAt != null;
  const elapsed = elapsedBefore + (running ? now - startedAt : 0);
  const started = running || elapsedBefore > 0;
  const state = config && started ? intervalAt(config, elapsed) : null;

  const totalMs = config ? intervalTotalSeconds(config) * 1000 : 0;
  useEffect(() => {
    if (startedAt == null) return;
    const id = setInterval(() => {
      const t = Date.now();
      // Stop ticking at the end; the finished state stays on screen.
      if (elapsedBefore + (t - startedAt) >= totalMs) {
        setElapsedBefore(totalMs);
        setStartedAt(null);
      }
      setNow(t);
    }, 200);
    return () => clearInterval(id);
  }, [startedAt, elapsedBefore, totalMs]);

  // A short vibration when the phase changes, a longer one at the end.
  useEffect(() => {
    if (!state) return;
    const key = `${state.phase}:${state.round}`;
    if (lastPhase.current === key) return;
    const first = lastPhase.current == null;
    lastPhase.current = key;
    if (first) return;
    if (state.phase === 'done') haptics.success();
    else haptics.light();
  }, [state, haptics]);

  const reset = () => {
    setStartedAt(null);
    setElapsedBefore(0);
    lastPhase.current = null;
  };
  const start = () => {
    setNow(Date.now());
    setStartedAt(Date.now());
  };
  const pause = () => {
    setElapsedBefore(elapsed);
    setStartedAt(null);
  };

  const phaseColor = state?.phase === 'work' ? colors.progress : state?.phase === 'rest' ? colors.info : colors.surfaceHighlight;
  const phaseLabel = state ? t(`intervals.phase.${state.phase}`) : t('intervals.ready');
  const big = state ? (state.phase === 'done' ? '0:00' : formatDuration(state.secondsLeft)) : config ? formatDuration(intervalTotalSeconds(config)) : '—';

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('intervals.intro')}
      </AppText>
      <SegmentedControl<IntervalPresetId>
        accessibilityLabel={t('intervals.presetA11y')}
        value={preset}
        onChange={(v) => {
          reset();
          setPreset(v);
        }}
        segments={(['tabata', 'emom', 'custom'] as const).map((p) => ({ value: p, label: t(`intervals.preset.${p}`) }))}
      />
      {preset !== 'custom' ? (
        <AppText variant="caption" tone="secondary">
          {t(`intervals.presetDesc.${preset}`)}
        </AppText>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {FIELDS.map((f, i) => (
            <View key={f} style={{ flex: 1 }}>
              <TextField
                label={t(`intervals.field.${f}`)}
                value={custom[f]}
                onChangeText={(v) => {
                  reset();
                  setCustom({ ...custom, [f]: v });
                }}
                keyboardType="number-pad"
                maxLength={3}
                error={custom[f].trim() !== '' && parsed[i] == null ? t('intervals.range', INTERVAL_LIMITS[f]) : null}
              />
            </View>
          ))}
        </View>
      )}

      <Card
        style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl, borderWidth: 2, borderColor: phaseColor, borderRadius: radii.xl }}
        testID="interval-display"
      >
        {/* Only the phase is announced (not every second) so screen readers are not flooded. */}
        <AppText variant="overline" tone="secondary" uppercase accessibilityLiveRegion="polite">
          {phaseLabel}
        </AppText>
        <AppText variant="hero" tabular accessibilityLabel={state && state.phase !== 'done' ? t('intervals.secondsA11y', { count: state.secondsLeft }) : undefined}>
          {big}
        </AppText>
        {state && state.phase !== 'prepare' && config ? (
          <AppText variant="bodyStrong">{t('intervals.round', { round: state.round, rounds: config.rounds })}</AppText>
        ) : null}
        {state && state.phase !== 'done' ? (
          <AppText variant="caption" tone="secondary">
            {t('intervals.totalLeft', { time: formatDuration(state.totalLeft) })}
          </AppText>
        ) : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          {running ? (
            <Button label={t('intervals.pause')} icon="pause" size="lg" fullWidth variant="secondary" onPress={pause} />
          ) : (
            <Button
              label={state?.phase === 'done' ? t('intervals.again') : started ? t('intervals.resume') : t('intervals.start')}
              icon="play"
              size="lg"
              fullWidth
              disabled={!config}
              onPress={() => {
                if (state?.phase === 'done') {
                  reset();
                  setTimeout(start, 0);
                } else start();
              }}
            />
          )}
        </View>
        {started ? <Button label={t('intervals.reset')} icon="refresh" size="lg" variant="ghost" onPress={reset} /> : null}
      </View>
      <AppText variant="caption" tone="tertiary">
        {t('intervals.note')}
      </AppText>
    </StackScreen>
  );
}
