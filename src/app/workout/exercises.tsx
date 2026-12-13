import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText, Chip, Icon } from '@/components/ui';
import { SEED_EXERCISES } from '@/features/exercises/data/seedExercises';
import { exerciseName, filterExercises } from '@/features/exercises/domain/catalog';
import type { MuscleGroup } from '@/features/exercises/domain/types';
import { useRoutineDraftStore } from '@/features/routines/state/routineStore';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useTheme } from '@/theme/ThemeProvider';

const MUSCLE_FILTERS: MuscleGroup[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'cardio'];

/** Exercise library. mode=add → active workout; mode=routine → routine editor draft; mode=browse just lists. */
export default function ExercisePickerScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const addExercise = useWorkoutStore((s) => s.addExercise);
  const active = useWorkoutStore((s) => s.active);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const addToRoutine = useRoutineDraftStore((s) => s.addExercise);
  const canAdd = (mode === 'add' && !!active) || mode === 'routine';

  const results = useMemo(() => {
    const list = filterExercises(SEED_EXERCISES, { query, muscle });
    return list.sort((a, b) => exerciseName(a, i18n.language).localeCompare(exerciseName(b, i18n.language), i18n.language));
  }, [query, muscle, i18n.language]);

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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Chip label={t('library.allMuscles')} selected={muscle === null} onPress={() => setMuscle(null)} />
          {MUSCLE_FILTERS.map((m) => (
            <Chip key={m} label={t(`muscles.${m}`)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.xxl }}
        ListEmptyComponent={
          <AppText variant="body" tone="secondary" style={{ marginTop: spacing.xl }}>
            {t('library.noResults')}
          </AppText>
        }
        ListFooterComponent={
          <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xl }}>
            {t('library.seedNotice')}
          </AppText>
        }
        renderItem={({ item }) => {
          const name = exerciseName(item, i18n.language);
          const subtitle = [item.primaryMuscles.map((m) => t(`muscles.${m}`)).join(', '), t(`equipment.${item.equipment}`)].join(' · ');
          return (
            <Pressable
              accessibilityRole={canAdd ? 'button' : 'text'}
              accessibilityLabel={canAdd ? t('library.add', { name }) : `${name}. ${subtitle}`}
              disabled={!canAdd}
              onPress={async () => {
                if (mode === 'routine') addToRoutine(item.id);
                else await addExercise(item.id);
                router.back();
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.md,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{name}</AppText>
                <AppText variant="caption" tone="secondary">
                  {subtitle}
                </AppText>
              </View>
              {canAdd ? <Icon name="add-circle" size={28} color={colors.accentText} /> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
