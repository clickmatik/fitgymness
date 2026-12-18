import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button } from '@/components/ui';
import { useHaptics } from '@/lib/haptics';

import { useRestTimerStore } from '../state/restTimerStore';
import { formatDuration } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Automatic rest timer started when a set is completed. Based on an absolute
 * end time so it stays correct if the JS thread is paused.
 * While mounted, foreground notifications for the rest are silenced
 * (the countdown + haptic already signal it); in the background the OS alert fires.
 */
export function RestTimer({ endsAt, onAdd, onSkip }: { endsAt: number; onAdd: () => void; onSkip: () => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radii, shadows } = useTheme();
  const haptics = useHaptics();
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const onDone = useRef(onSkip);
  const notify = useRef(haptics.success);
  useEffect(() => {
    onDone.current = onSkip;
    notify.current = haptics.success;
  });

  const setVisible = useRestTimerStore((s) => s.setVisible);
  useEffect(() => {
    setVisible(true);
    return () => setVisible(false);
  }, [setVisible]);

  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) {
        clearInterval(id);
        notify.current();
        onDone.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceElevated, borderRadius: radii.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.accentGlow, boxShadow: shadows.raised }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('workout.rest')}
        </AppText>
        <AppText variant="metric" tabular tone="accent">
          {formatDuration(remaining)}
        </AppText>
      </View>
      <Button label={t('workout.restAdd')} variant="outline" size="sm" onPress={onAdd} />
      <Button label={t('workout.restSkip')} variant="ghost" size="sm" onPress={onSkip} />
    </View>
  );
}
