import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, StackScreen, TextField } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { decodeShareCode } from '@/features/routines/domain/shareCode';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { newId } from '@/lib/id';
import { useTheme } from '@/theme/ThemeProvider';

/** Paste a shared routine (text with an FGR1 code), preview it and save it as a new routine. */
export default function ImportRoutineScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lookup = useExerciseLookup();
  const save = useRoutineStore((s) => s.save);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const result = useMemo(() => {
    if (text.trim() === '') return null;
    // Only library exercises can be imported: custom ids from another device mean nothing here.
    return decodeShareCode(text, { isKnownExercise: (id) => !!lookup(id) && !lookup(id)?.custom, newId, fallbackName: t('routineShare.fallbackName') });
  }, [text, lookup, t]);

  const onImport = async () => {
    if (!result?.ok) return;
    setBusy(true);
    setFailed(false);
    const id = await save(result.draft);
    setBusy(false);
    if (!id) return setFailed(true);
    router.replace({ pathname: '/routine/edit', params: { id } });
  };

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('routineShare.importIntro')}
      </AppText>
      <TextField
        label={t('routineShare.pasteLabel')}
        value={text}
        onChangeText={setText}
        placeholder={t('routineShare.pastePlaceholder')}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={20_000}
        style={{ minHeight: 120, paddingTop: spacing.md, textAlignVertical: 'top' }}
      />

      {result && !result.ok ? (
        <AppText variant="caption" tone="warning" accessibilityLiveRegion="polite">
          {t(`routineShare.errors.${result.error}`)}
        </AppText>
      ) : null}

      {result?.ok ? (
        <Card style={{ gap: spacing.xs }}>
          <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="list-outline" size={20} color={colors.accentText} />
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {result.draft.name}
            </AppText>
          </View>
          {result.draft.exercises.map((ex) => {
            const e = lookup(ex.exerciseId);
            const reps = ex.repMin != null || ex.repMax != null ? t('routineShare.setsRange', { sets: ex.targetSets, min: ex.repMin ?? ex.repMax, max: ex.repMax ?? ex.repMin }) : t('routineShare.sets', { count: ex.targetSets });
            return (
              <AppText key={ex.id} variant="caption" tone="secondary">
                {`${e ? exerciseName(e, i18n.language) : ex.exerciseId} · ${reps}`}
              </AppText>
            );
          })}
          {result.skipped > 0 ? (
            <AppText variant="caption" tone="warning">
              {t('routineShare.skipped', { count: result.skipped })}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <Button label={t('routineShare.importButton')} icon="download-outline" size="lg" fullWidth disabled={!result?.ok} loading={busy} onPress={() => void onImport()} />
      {failed ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="assertive">
          {t('errors.database')}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="secondary">
        {t('routineShare.importNote')}
      </AppText>
    </StackScreen>
  );
}
