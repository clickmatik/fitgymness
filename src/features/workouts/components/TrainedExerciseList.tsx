import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import type { TrainedExerciseRow } from '../data/workoutRepository';

export function TrainedExerciseList({
  rows,
  emptyText,
  onOpen,
}: {
  rows: TrainedExerciseRow[];
  emptyText: string;
  onOpen: (exerciseId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing } = useTheme();
  if (rows.length === 0) {
    return (
      <AppText variant="body" tone="secondary">
        {emptyText}
      </AppText>
    );
  }
  const dateFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  return (
    <View>
      {rows.map((r, idx) => {
        const name = exerciseName(getExercise(r.exerciseId), i18n.language);
        return (
          <Pressable
            key={r.exerciseId}
            accessibilityRole="button"
            accessibilityLabel={t('progress.openExercise', { name })}
            onPress={() => onOpen(r.exerciseId)}
            style={({ pressed }) => ({
              minHeight: touchTarget,
              paddingVertical: spacing.md,
              borderTopWidth: idx === 0 ? 0 : 1,
              borderTopColor: colors.border,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {name}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {t('progress.sessionCount', { count: r.sessionCount })} · {t('progress.lastTrained', { date: dateFmt.format(new Date(r.lastStartedAt)) })}
              </AppText>
            </View>
            <Icon name="chevron-forward" size={18} color={colors.textSecondary} />
          </Pressable>
        );
      })}
    </View>
  );
}
