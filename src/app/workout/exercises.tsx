import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Chip, Icon, IconButton } from '@/components/ui';
import { activeFilterCount, exerciseName, filterExercises, libraryExercises, type ExerciseFilter } from '@/features/exercises/domain/catalog';
import type { Difficulty, Equipment, MovementPattern, MuscleGroup } from '@/features/exercises/domain/types';
import { useCustomExercisesStore } from '@/features/exercises/state/customExercisesStore';
import { useFavoritesStore } from '@/features/exercises/state/favoritesStore';
import { availableEquipment } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useRoutineDraftStore } from '@/features/routines/state/routineStore';
import { useSessionEditStore } from '@/features/workouts/state/sessionEditStore';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useTheme } from '@/theme/ThemeProvider';

const MUSCLE_FILTERS: MuscleGroup[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'cardio'];
const EQUIPMENT_FILTERS: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'cardio_machine'];
const DIFFICULTY_FILTERS: Difficulty[] = ['beginner', 'intermediate', 'advanced'];
const MOVEMENT_FILTERS: MovementPattern[] = ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'squat', 'hinge', 'lunge', 'isolation', 'core', 'cardio'];

function ChipRow<T extends string>({ title, values, selected, label, onChange }: { title: string; values: readonly T[]; selected: T | null; label: (v: T) => string; onChange: (v: T | null) => void }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" tone="secondary">
        {title}
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {values.map((v) => (
          <Chip key={v} label={label(v)} selected={selected === v} onPress={() => onChange(selected === v ? null : v)} />
        ))}
      </ScrollView>
    </View>
  );
}

/** Exercise library. mode=add → active workout; mode=session → finished workout being edited; mode=routine → routine editor draft; mode=browse opens the detail. */
export default function ExercisePickerScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const addExercise = useWorkoutStore((s) => s.addExercise);
  const active = useWorkoutStore((s) => s.active);
  const addToRoutine = useRoutineDraftStore((s) => s.addExercise);
  const editedSession = useSessionEditStore((s) => s.session);
  const addToSession = useSessionEditStore((s) => s.addExercise);
  const favorites = useFavoritesStore((s) => s.ids);
  const favoritesLoaded = useFavoritesStore((s) => s.loaded);
  const toggleFavorite = useFavoritesStore((s) => s.toggle);
  const customVersion = useCustomExercisesStore((s) => s.version);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [movement, setMovement] = useState<MovementPattern | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyCustom, setOnlyCustom] = useState(false);
  const declaredEquipment = useProfileStore((s) => s.preferences.equipment);
  const myEquipment = useMemo(() => availableEquipment(declaredEquipment), [declaredEquipment]);
  const [onlyMyEquipment, setOnlyMyEquipment] = useState(false);
  const equipmentSet = onlyMyEquipment ? myEquipment : null;
  const avoidedList = useProfileStore((s) => s.preferences.avoidedExercises);
  const avoided = useMemo(() => new Set(avoidedList), [avoidedList]);
  const [hideAvoided, setHideAvoided] = useState(false);
  const excludeIds = hideAvoided && avoided.size > 0 ? avoided : null;
  const [showMore, setShowMore] = useState(false);
  const [favoriteError, setFavoriteError] = useState(false);
  const canAdd = (mode === 'add' && !!active) || (mode === 'session' && !!editedSession) || mode === 'routine';

  useEffect(() => {
    if (!favoritesLoaded) void useFavoritesStore.getState().refresh();
  }, [favoritesLoaded]);

  const filter: ExerciseFilter = { query, muscle, equipment, difficulty, movement, onlyIds: onlyFavorites ? favorites : null, availableEquipment: equipmentSet, excludeIds, onlyCustom };
  const extraCount = activeFilterCount({ equipment, difficulty, movement });
  const anyFilter = activeFilterCount(filter) > 0;

  const results = useMemo(() => {
    void customVersion; // the library list changes when the user's own exercises do
    const list = filterExercises(libraryExercises(), { query, muscle, equipment, difficulty, movement, onlyIds: onlyFavorites ? favorites : null, availableEquipment: equipmentSet, excludeIds, onlyCustom });
    return list.sort((a, b) => exerciseName(a, i18n.language).localeCompare(exerciseName(b, i18n.language), i18n.language));
  }, [query, muscle, equipment, difficulty, movement, onlyFavorites, favorites, equipmentSet, excludeIds, onlyCustom, i18n.language, customVersion]);

  const clearFilters = () => {
    setMuscle(null);
    setEquipment(null);
    setDifficulty(null);
    setMovement(null);
    setOnlyFavorites(false);
    setOnlyCustom(false);
    setOnlyMyEquipment(false);
    setHideAvoided(false);
  };

  const onToggleFavorite = async (id: string) => {
    setFavoriteError(false);
    const ok = await toggleFavorite(id);
    if (!ok) setFavoriteError(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radii.md, paddingHorizontal: spacing.md, gap: spacing.sm }}>
          <Icon name="search" size={18} color={colors.textSecondary} />
          <TextInput
            accessibilityLabel={t('library.searchPlaceholder')}
            placeholder={t('library.searchPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            clearButtonMode="while-editing"
            style={{ flex: 1, height: 46, color: colors.textPrimary, ...typography.body }}
          />
        </View>
        <Button
          label={t('library.create')}
          icon="add"
          variant="secondary"
          accessibilityHint={t('library.createHint')}
          onPress={() => router.push('/exercise-custom')}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Chip label={t('library.favorites')} selected={onlyFavorites} onPress={() => setOnlyFavorites(!onlyFavorites)} />
          <Chip label={t('library.yours')} selected={onlyCustom} onPress={() => setOnlyCustom(!onlyCustom)} />
          {myEquipment ? (
            <Chip label={t('library.myEquipment')} selected={onlyMyEquipment} onPress={() => setOnlyMyEquipment(!onlyMyEquipment)} />
          ) : null}
          {avoided.size > 0 ? (
            <Chip label={t('library.hideAvoided')} selected={hideAvoided} onPress={() => setHideAvoided(!hideAvoided)} />
          ) : null}
          <Chip label={t('library.allMuscles')} selected={muscle === null} onPress={() => setMuscle(null)} />
          {MUSCLE_FILTERS.map((m) => (
            <Chip key={m} label={t(`muscles.${m}`)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showMore }}
            accessibilityLabel={showMore ? t('library.hideFilters') : extraCount > 0 ? t('library.moreFiltersCount', { count: extraCount }) : t('library.moreFilters')}
            onPress={() => setShowMore(!showMore)}
            hitSlop={8}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name="options-outline" size={18} color={colors.accentText} />
            <AppText variant="bodyStrong" style={{ color: colors.accentText }}>
              {showMore ? t('library.hideFilters') : extraCount > 0 ? t('library.moreFiltersCount', { count: extraCount }) : t('library.moreFilters')}
            </AppText>
          </Pressable>
          {anyFilter ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('library.clearFilters')}
              onPress={clearFilters}
              hitSlop={8}
              style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <AppText variant="caption" tone="secondary">
                {t('library.clearFilters')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
        {showMore ? (
          <View style={{ gap: spacing.md }}>
            <ChipRow title={t('library.filterEquipment')} values={EQUIPMENT_FILTERS} selected={equipment} label={(v) => t(`equipment.${v}`)} onChange={setEquipment} />
            <ChipRow title={t('library.filterDifficulty')} values={DIFFICULTY_FILTERS} selected={difficulty} label={(v) => t(`difficulty.${v}`)} onChange={setDifficulty} />
            <ChipRow title={t('library.filterMovement')} values={MOVEMENT_FILTERS} selected={movement} label={(v) => t(`movement.${v}`)} onChange={setMovement} />
          </View>
        ) : null}
        <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
          {t('library.resultCount', { count: results.length })}
        </AppText>
        {favoriteError ? (
          <AppText variant="caption" style={{ color: colors.danger }} accessibilityLiveRegion="assertive">
            {t('library.favoriteError')}
          </AppText>
        ) : null}
      </View>
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: insets.bottom + spacing.xxl }}
        ListEmptyComponent={
          <AppText variant="body" tone="secondary" style={{ marginTop: spacing.xl }}>
            {onlyCustom && !libraryExercises().some((e) => e.custom) ? t('library.noYours') : onlyFavorites && favorites.size === 0 ? t('library.noFavorites') : t('library.noResults')}
          </AppText>
        }
        ListFooterComponent={
          <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xl }}>
            {t('library.seedNotice')}
          </AppText>
        }
        renderItem={({ item }) => {
          const name = exerciseName(item, i18n.language);
          const subtitle = [
            item.primaryMuscles.map((m) => t(`muscles.${m}`)).join(', '),
            t(`equipment.${item.equipment}`),
            item.custom ? t('library.mine') : item.difficulty ? t(`difficulty.${item.difficulty}`) : null,
            avoided.has(item.id) ? t('library.avoidedTag') : null,
          ]
            .filter(Boolean)
            .join(' · ');
          const isFavorite = favorites.has(item.id);
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={canAdd ? t('library.add', { name }) : t('library.open', { name })}
                accessibilityHint={subtitle}
                onPress={async () => {
                  if (!canAdd) {
                    router.push({ pathname: '/exercise-detail', params: { id: item.id } });
                    return;
                  }
                  if (mode === 'routine') addToRoutine(item.id);
                  else if (mode === 'session') await addToSession(item.id);
                  else await addExercise(item.id);
                  router.back();
                }}
                style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{name}</AppText>
                  <AppText variant="caption" tone="secondary">
                    {subtitle}
                  </AppText>
                </View>
                {canAdd ? <Icon name="add-circle" size={28} color={colors.accentText} /> : <Icon name="chevron-forward" size={20} color={colors.textSecondary} />}
              </Pressable>
              <IconButton
                icon={isFavorite ? 'star' : 'star-outline'}
                color={isFavorite ? colors.accentText : colors.textSecondary}
                accessibilityLabel={isFavorite ? t('library.favoriteRemove', { name }) : t('library.favoriteAdd', { name })}
                accessibilityState={{ selected: isFavorite }}
                onPress={() => void onToggleFavorite(item.id)}
              />
            </View>
          );
        }}
      />
    </View>
  );
}
