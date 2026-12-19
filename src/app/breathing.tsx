import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, SegmentedControl, StackScreen } from '@/components/ui';
import { BREATHING_MINUTES, BREATHING_PATTERNS, breathAt, sessionSeconds, type BreathingPatternId, type BreathState } from '@/features/breathing/domain/breathing';
import { formatDuration } from '@/lib/time';
import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';

const PATTERNS = Object.keys(BREATHING_PATTERNS) as BreathingPatternId[];
const SIZE = 220;

/** Guided breathing: a circle that grows when you breathe in and shrinks when you breathe out. */
export default function BreathingScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const reduced = useReducedMotion();
  const [pattern, setPattern] = useState<BreathingPatternId>('calm');
  const [minutes, setMinutes] = useState<number>(3);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const scale = useAnimatedValue(0.55);
  const lastPhase = useRef<string | null>(null);

  const state: BreathState | null = startedAt == null ? null : breathAt(pattern, minutes, now - startedAt);

  useEffect(() => {
    if (startedAt == null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt]);

  // Animate the circle once per phase change: grow on inhale, shrink on exhale, stay on holds.
  useEffect(() => {
    if (!state || state.done) return;
    const key = `${state.cycles}:${state.phase}`;
    if (lastPhase.current === key) return;
    lastPhase.current = key;
    const target = state.phase === 'inhale' || state.phase === 'hold' ? 1 : 0.55;
    if (reduced) {
      scale.setValue(target);
      return;
    }
    Animated.timing(scale, { toValue: target, duration: state.secondsLeft * 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
  }, [state, reduced, scale]);

  const start = () => {
    lastPhase.current = null;
    scale.setValue(0.55);
    setNow(Date.now());
    setStartedAt(Date.now());
  };
  const stop = () => {
    setStartedAt(null);
    lastPhase.current = null;
    scale.stopAnimation();
    scale.setValue(0.55);
  };

  const total = sessionSeconds(pattern, minutes);
  const left = state ? Math.max(0, Math.ceil(total - (now - (startedAt ?? now)) / 1000)) : total;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('breathing.intro')}
      </AppText>
      <SegmentedControl
        accessibilityLabel={t('breathing.patternA11y')}
        value={pattern}
        onChange={(v) => {
          stop();
          setPattern(v as BreathingPatternId);
        }}
        segments={PATTERNS.map((p) => ({ value: p, label: t(`breathing.pattern.${p}`) }))}
      />
      <AppText variant="caption" tone="secondary">
        {t(`breathing.patternDesc.${pattern}`)}
      </AppText>
      <SegmentedControl
        accessibilityLabel={t('breathing.minutesA11y')}
        value={String(minutes)}
        onChange={(v) => {
          stop();
          setMinutes(Number(v));
        }}
        segments={BREATHING_MINUTES.map((m) => ({ value: String(m), label: t('breathing.minutes', { count: m }) }))}
      />

      <Card style={{ alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxl }}>
        <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View
            style={{ position: 'absolute', width: SIZE, height: SIZE, borderRadius: radii.pill, backgroundColor: colors.accentMuted, borderWidth: 2, borderColor: colors.accent, transform: [{ scale }] }}
          />
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={state ? (state.done ? t('breathing.done') : t(`breathing.phase.${state.phase}`)) : t('breathing.ready')} style={{ alignItems: 'center' }}>
            <AppText variant="title" align="center">
              {state ? (state.done ? t('breathing.done') : t(`breathing.phase.${state.phase}`)) : t('breathing.ready')}
            </AppText>
            {state && !state.done ? (
              <AppText variant="display" tabular align="center">
                {state.secondsLeft}
              </AppText>
            ) : null}
          </View>
        </View>
        <AppText variant="caption" tone="secondary" tabular>
          {t('breathing.left', { time: formatDuration(left) })}
        </AppText>
      </Card>

      {state && !state.done ? <Button label={t('breathing.stop')} icon="stop-outline" variant="secondary" onPress={stop} /> : <Button label={state?.done ? t('breathing.again') : t('breathing.start')} icon="play-outline" size="lg" onPress={start} />}
      <AppText variant="caption" tone="tertiary">
        {t('breathing.safety')}
      </AppText>
    </StackScreen>
  );
}
