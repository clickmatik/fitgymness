import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, StackScreen } from '@/components/ui';
import { PROGRAM_TEMPLATES } from '@/content/programTemplates';
import { exerciseName, libraryExercises } from '@/features/exercises/domain/catalog';
import type { Exercise } from '@/features/exercises/domain/types';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { availableEquipment } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { folderNames } from '@/features/routines/domain/folders';
import {
  fitsEquipment,
  instantiateTemplate,
  templateDayName,
  templateDescription,
  templateEquipment,
  templateName,
  type ProgramTemplate,
  type Substitution,
} from '@/features/routines/domain/templates';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { weekdayName } from '@/features/routines/components/weekdayLabels';
import { newId } from '@/lib/id';
import { useTheme } from '@/theme/ThemeProvider';

type Created = { folder: string; count: number; substitutions: Substitution[] };

/** Program templates: preview, then create one routine per day in a new folder. */
export default function RoutineTemplatesScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lookup = useExerciseLookup();
  const loaded = useRoutineStore((s) => s.loaded);
  const saveMany = useRoutineStore((s) => s.saveMany);
  const declared = useProfileStore((s) => s.preferences.equipment);
  const avoidedList = useProfileStore((s) => s.preferences.avoidedExercises);
  const available = useMemo(() => availableEquipment(declared), [declared]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [planWeekdays, setPlanWeekdays] = useState(true);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!loaded) void useRoutineStore.getState().refresh();
  }, [loaded]);

  const create = async (template: ProgramTemplate) => {
    setBusy(true);
    setFailed(false);
    const result = instantiateTemplate(template, {
      language: i18n.language,
      lookup,
      library: libraryExercises(),
      avoided: new Set(avoidedList),
      available,
      planWeekdays,
      existingFolders: folderNames(useRoutineStore.getState().routines),
      newId,
    });
    const saved = await saveMany(result.drafts);
    setBusy(false);
    if (saved < result.drafts.length) setFailed(true);
    if (saved > 0) setCreated({ folder: result.folder, count: saved, substitutions: result.substitutions });
  };

  if (created) {
    return (
      <StackScreen>
        <View accessibilityLiveRegion="polite" style={{ gap: spacing.md }}>
          <Icon name="checkmark-circle-outline" size={40} color={colors.accentText} />
          <AppText variant="title" accessibilityRole="header">
            {t('routineTemplates.createdTitle', { count: created.count })}
          </AppText>
          <AppText variant="body" tone="secondary">
            {t('routineTemplates.createdBody', { folder: created.folder })}
          </AppText>
          {created.substitutions.length > 0 ? (
            <Card style={{ gap: spacing.xs }}>
              <AppText variant="bodyStrong">{t('routineTemplates.swappedTitle')}</AppText>
              {created.substitutions.map((s) => (
                <AppText key={s.from} variant="caption" tone="secondary">
                  {t('routineTemplates.swapped', { from: nameOf(lookup, s.from, i18n.language), to: nameOf(lookup, s.to, i18n.language) })}
                </AppText>
              ))}
            </Card>
          ) : null}
          {failed ? (
            <AppText variant="caption" tone="danger">
              {t('routineTemplates.partial')}
            </AppText>
          ) : null}
          <Button label={t('routineTemplates.seeRoutines')} size="lg" fullWidth onPress={() => router.back()} />
        </View>
      </StackScreen>
    );
  }

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('routineTemplates.intro')}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
        <Icon name="information-circle-outline" size={16} color={colors.textSecondary} />
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
          {t('routineTemplates.disclaimer')}
        </AppText>
      </View>

      {PROGRAM_TEMPLATES.map((template) => {
        const name = templateName(template, i18n.language);
        const needed = templateEquipment(template, lookup);
        const fits = fitsEquipment(needed, available);
        const open = openId === template.id;
        return (
          <Card key={template.id} style={{ gap: spacing.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              aria-expanded={open}
              accessibilityLabel={t('routineTemplates.toggle', { name })}
              onPress={() => setOpenId(open ? null : template.id)}
              style={{ minHeight: 44, gap: spacing.xs }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="bodyStrong" style={{ flex: 1 }}>
                  {name}
                </AppText>
                <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
              </View>
              <AppText variant="caption" tone="secondary">
                {[t('routineTemplates.days', { count: template.days.length }), t(`difficulty.${template.level}`)].join(' · ')}
              </AppText>
              <AppText variant="body" tone="secondary">
                {templateDescription(template, i18n.language)}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {needed.length > 0 ? t('routineTemplates.needs', { list: needed.map((e) => t(`equipment.${e}`)).join(', ') }) : t('routineTemplates.needsNothing')}
              </AppText>
              {fits != null ? (
                <AppText variant="caption" tone={fits ? 'accent' : 'warning'}>
                  {fits ? t('routineTemplates.fits') : t('routineTemplates.notFits')}
                </AppText>
              ) : null}
            </Pressable>

            {open ? (
              <View style={{ gap: spacing.md }}>
                {template.days.map((day) => (
                  <View key={day.weekday} style={{ gap: 2 }}>
                    <AppText variant="bodyStrong">
                      {`${templateDayName(day, i18n.language)} · ${weekdayName(day.weekday, i18n.language, 'long')}`}
                    </AppText>
                    {day.exercises.map((ex, i) => (
                      <AppText key={`${ex.exerciseId}-${i}`} variant="caption" tone="secondary">
                        {`${nameOf(lookup, ex.exerciseId, i18n.language)} · ${
                          ex.reps ? t('routineTemplates.setsReps', { sets: ex.sets, min: ex.reps[0], max: ex.reps[1] }) : t('routineTemplates.setsOnly', { count: ex.sets })
                        }${avoidedList.includes(ex.exerciseId) ? ` · ${t('library.avoidedTag')}` : ''}`}
                      </AppText>
                    ))}
                  </View>
                ))}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Chip label={t('routineTemplates.planDays')} selected={planWeekdays} onPress={() => setPlanWeekdays(!planWeekdays)} />
                </View>
                {avoidedList.length > 0 ? (
                  <AppText variant="caption" tone="secondary">
                    {t('routineTemplates.avoidedNote')}
                  </AppText>
                ) : null}
                <Button
                  label={t('routineTemplates.create', { count: template.days.length })}
                  icon="add"
                  loading={busy}
                  onPress={() => void create(template)}
                />
                {failed ? (
                  <AppText variant="caption" tone="danger" accessibilityLiveRegion="assertive">
                    {t('errors.database')}
                  </AppText>
                ) : null}
              </View>
            ) : null}
          </Card>
        );
      })}
    </StackScreen>
  );
}

function nameOf(lookup: (id: string) => Exercise | undefined, id: string, language: string): string {
  const e = lookup(id);
  return e ? exerciseName(e, language) : id;
}
