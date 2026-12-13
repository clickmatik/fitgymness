import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button } from '@/components/ui';
import { useHaptics } from '@/lib/haptics';
import { formatDuration } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Automatic rest timer started when a set is completed. Based on an absolute
 * end time so it stays correct if the JS thread is paused.
 * (Background notifications when the app is closed: Phase 1.)
 */
export function RestTimer({ endsAt, onAdd, onSkip }: { endsAt: number; onAdd: () => void; onSkip: () => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const haptics = useHaptics();
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const onDone = useRef(onSkip);
  const notify = useRef(haptics.success);
  useEffect(() => {
    onDone.current = onSkip;
    notify.current = haptics.success;
  });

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
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceElevated, borderRadius: radii.lg, padding: spacing.md }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('workout.rest')}
        </AppText>
        <AppText variant="metric" tabular tone="accent">
          {formatDuration(remaining)}
        </AppText>
      </View>
      <Button label={t('workout.restAdd')} variant="secondary" onPress={onAdd} />
      <Button label={t('workout.restSkip')} variant="ghost" onPress={onSkip} />
    </View>
  );
}
