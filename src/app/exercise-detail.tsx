import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, StackScreen } from '@/components/ui';
import { alternativesFor, exerciseName, libraryExercises } from '@/features/exercises/domain/catalog';
import { customRowIdFor, useCustomExercisesStore, useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useFavoritesStore } from '@/features/exercises/state/favoritesStore';
import { toggleAvoided } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { confirmAsync } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
    >
      <AppText variant="body" tone="secondary">
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </AppText>
    </View>
  );
}

/** Exercise detail: classification, favorite, history link and alternatives. No unverified technique text. */
export default function ExerciseDetailScreen() {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = id ? getExercise(id) : undefined;
  const favorites = useFavoritesStore((s) => s.ids);
  const loaded = useFavoritesStore((s) => s.loaded);
  const toggle = useFavoritesStore((s) => s.toggle);
  const removeCustom = useCustomExercisesStore((s) => s.remove);
  const avoidedList = useProfileStore((s) => s.preferences.avoidedExercises);
  const avoided = useMemo(() => new Set(avoidedList), [avoidedList]);
  const [error, setError] = useState<'favorite' | 'delete' | null>(null);

  useEffect(() => {
    if (!loaded) void useFavoritesStore.getState().refresh();
  }, [loaded]);

  if (!exercise) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('exerciseDetail.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const name = exerciseName(exercise, i18n.language);
  const isFavorite = favorites.has(exercise.id);
  const isAvoided = avoided.has(exercise.id);
  const alternatives = alternativesFor(exercise, libraryExercises(), 5, avoided);
  // Favorite (preferred) and avoided are opposite answers: setting one clears the other.
  const setAvoided = (value: boolean) => {
    const { preferences, updatePreferences } = useProfileStore.getState();
    if (preferences.avoidedExercises.includes(exercise.id) === value) return;
    updatePreferences({ avoidedExercises: toggleAvoided(preferences.avoidedExercises, exercise.id) });
  };
  const editable = !!exercise.custom && !exercise.archived;
  const muscles = (list: readonly string[]) => (list.length > 0 ? list.map((m) => t(`muscles.${m}`)).join(', ') : t('exerciseDetail.none'));

  return (
    <StackScreen>
      <AppText variant="title" accessibilityRole="header">
        {name}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {exercise.archived ? null : (
          <Button
            label={isFavorite ? t('exerciseDetail.unfavorite') : t('exerciseDetail.favorite')}
            icon={isFavorite ? 'star' : 'star-outline'}
            variant="secondary"
            accessibilityState={{ selected: isFavorite }}
            onPress={async () => {
              setError(null);
              if (!(await toggle(exercise.id))) return setError('favorite');
              if (!isFavorite) setAvoided(false);
            }}
          />
        )}
        {exercise.archived ? null : (
          <Button
            label={isAvoided ? t('exerciseDetail.unavoid') : t('exerciseDetail.avoid')}
            icon={isAvoided ? 'ban' : 'ban-outline'}
            variant="secondary"
            accessibilityState={{ selected: isAvoided }}
            onPress={async () => {
              setError(null);
              setAvoided(!isAvoided);
              if (!isAvoided && isFavorite && !(await toggle(exercise.id))) setError('favorite');
            }}
          />
        )}
        <Button
          label={t('exerciseDetail.viewProgress')}
          icon="stats-chart-outline"
          variant="ghost"
          onPress={() => router.push({ pathname: '/exercise-progress', params: { id: exercise.id } })}
        />
      </View>
      {editable ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <Button
            label={t('exerciseDetail.edit')}
            icon="create-outline"
            variant="secondary"
            onPress={() => {
              const rowId = customRowIdFor(exercise.id);
              if (rowId) router.push({ pathname: '/exercise-custom', params: { id: rowId } });
            }}
          />
          <Button
            label={t('exerciseDetail.delete')}
            icon="trash-outline"
            variant="danger"
            onPress={async () => {
              const rowId = customRowIdFor(exercise.id);
              if (!rowId) return;
              const ok = await confirmAsync({
                title: t('exerciseDetail.deleteTitle'),
                message: t('exerciseDetail.deleteBody'),
                confirmLabel: t('exerciseDetail.delete'),
                cancelLabel: t('common.cancel'),
                destructive: true,
              });
              if (!ok) return;
              setError(null);
              if (await removeCustom(rowId)) router.back();
              else setError('delete');
            }}
          />
        </View>
      ) : null}
      {isAvoided ? (
        <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
          {t('exerciseDetail.avoidedNote')}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" style={{ color: colors.danger }} accessibilityLiveRegion="assertive">
          {error === 'favorite' ? t('library.favoriteError') : t('exerciseDetail.deleteError')}
        </AppText>
      ) : null}

      <Card>
        <InfoRow label={t('exerciseDetail.primaryMuscles', { count: exercise.primaryMuscles.length })} value={muscles(exercise.primaryMuscles)} />
        {exercise.custom ? null : <InfoRow label={t('exerciseDetail.secondaryMuscles')} value={muscles(exercise.secondaryMuscles)} />}
        <InfoRow label={t('exerciseDetail.equipment')} value={t(`equipment.${exercise.equipment}`)} />
        <InfoRow label={t('exerciseDetail.movement')} value={t(`movement.${exercise.movement}`)} />
        {exercise.difficulty ? <InfoRow label={t('exerciseDetail.difficulty')} value={t(`difficulty.${exercise.difficulty}`)} /> : null}
        <InfoRow label={t('exerciseDetail.tracking')} value={t(`tracking.${exercise.tracking}`)} />
        <InfoRow label={t('exerciseDetail.unilateral')} value={exercise.unilateral ? t('exerciseDetail.yes') : t('exerciseDetail.no')} last />
      </Card>

      <SectionHeader title={t('exerciseDetail.techniqueTitle')} />
      <Card style={{ flexDirection: 'row', gap: spacing.md }}>
        <Icon name="information-circle-outline" size={22} color={colors.info} />
        <AppText variant="body" tone="secondary" style={{ flex: 1 }}>
          {exercise.archived ? t('exerciseDetail.archivedNotice') : exercise.custom ? t('exerciseDetail.customNotice') : t('exerciseDetail.techniquePending')}
        </AppText>
      </Card>

      <SectionHeader title={t('exerciseDetail.alternatives')} />
      {alternatives.length === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('exerciseDetail.noAlternatives')}
        </AppText>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {alternatives.map((alt, i) => {
            const altName = exerciseName(alt, i18n.language);
            return (
              <Pressable
                key={alt.id}
                accessibilityRole="button"
                accessibilityLabel={t('library.open', { name: altName })}
                onPress={() => router.push({ pathname: '/exercise-detail', params: { id: alt.id } })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  minHeight: 56,
                  paddingVertical: spacing.sm,
                  borderBottomWidth: i === alternatives.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{altName}</AppText>
                  <AppText variant="caption" tone="secondary">
                    {[t(`equipment.${alt.equipment}`), alt.custom ? t('library.mine') : alt.difficulty ? t(`difficulty.${alt.difficulty}`) : null, avoided.has(alt.id) ? t('library.avoidedTag') : null].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                <Icon name="chevron-forward" size={20} color={colors.textSecondary} />
              </Pressable>
            );
          })}
        </Card>
      )}
      <AppText variant="caption" tone="secondary">
        {t('exerciseDetail.alternativesNote')}
      </AppText>
    </StackScreen>
  );
}
