import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, IconButton, TextField } from '@/components/ui';
import { addDays, dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { useTheme } from '@/theme/ThemeProvider';

import type { SessionTimesDraft, SessionTimesError } from '../domain/sessionTimes';

/** Date (day by day), start time and duration of a finished workout. Controlled by the screen. */
export function SessionTimesEditor({
  draft,
  onChange,
  error,
  dirty,
  saving,
  onSave,
}: {
  draft: SessionTimesDraft;
  onChange: (draft: SessionTimesDraft) => void;
  error: SessionTimesError | null;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const today = localDateKey(new Date());
  const dayLabel = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(dateFromKey(draft.dateKey));
  const canGoForward = draft.dateKey < today;

  return (
    <View style={{ gap: spacing.md }}>
      <AppText variant="overline" tone="secondary" uppercase accessibilityRole="header">
        {t('sessionTimes.title')}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <IconButton icon="chevron-back" accessibilityLabel={t('sessionTimes.previousDay')} onPress={() => onChange({ ...draft, dateKey: addDays(draft.dateKey, -1) })} />
        <AppText variant="bodyStrong" align="center" style={{ flex: 1 }} accessibilityLiveRegion="polite" accessibilityLabel={t('sessionTimes.dateLabel', { date: dayLabel })}>
          {dayLabel}
        </AppText>
        <IconButton
          icon="chevron-forward"
          accessibilityLabel={t('sessionTimes.nextDay')}
          disabled={!canGoForward}
          accessibilityState={{ disabled: !canGoForward }}
          onPress={() => canGoForward && onChange({ ...draft, dateKey: addDays(draft.dateKey, 1) })}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField
            label={t('sessionTimes.start')}
            value={draft.time}
            onChangeText={(time) => onChange({ ...draft, time })}
            placeholder="18:30"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={error === 'time' ? t('sessionTimes.errors.time') : null}
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label={t('sessionTimes.duration')}
            value={draft.duration}
            onChangeText={(duration) => onChange({ ...draft, duration })}
            placeholder={t('sessionTimes.durationUnknown')}
            keyboardType="number-pad"
            maxLength={3}
            error={error === 'duration' ? t('sessionTimes.errors.duration') : null}
          />
        </View>
      </View>
      {error === 'future' || error === 'date' ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {t(`sessionTimes.errors.${error}`)}
        </AppText>
      ) : null}
      <Button label={t('sessionTimes.save')} icon="time-outline" variant="secondary" disabled={!dirty} loading={saving} onPress={onSave} />
    </View>
  );
}
