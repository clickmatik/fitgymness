import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { AppText, Button, Card, Chip, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { JOURNAL_LEVELS, JOURNAL_NOTE_MAX, journalAverages, validateJournal, type JournalEntry, type JournalLevel } from '@/features/journal/domain/journal';
import { useJournalEntries, useJournalStore } from '@/features/journal/state/journalStore';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

type Field = 'mood' | 'energy' | 'stress';
const FIELDS: Field[] = ['mood', 'energy', 'stress'];

/**
 * Private journal: how you feel today (mood, energy, stress: all optional) and a note.
 * Stays on this device. No scores, no judgement: averages only over the days you wrote.
 */
export default function JournalScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const today = localDateKey(new Date());
  const [date, setDate] = useState(today);
  const { entries, loaded } = useJournalEntries(today, 30);
  const current = entries.find((e) => e.date === date) ?? null;
  const longDate = (key: string) => new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${key}T12:00:00`));
  const avg = journalAverages(entries);
  const fmt = (v: number | null) => (v == null ? '—' : new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(v));

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="body" tone="secondary">
        {t('journal.intro')}
      </AppText>
      <Card style={{ gap: spacing.md }}>
        <AppText variant="bodyStrong">{date === today ? t('journal.today') : longDate(date)}</AppText>
        {loaded ? <EntryForm key={date} date={date} entry={current} onDone={() => setDate(today)} /> : null}
      </Card>

      <SectionHeader title={t('journal.last30')} />
      {entries.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('journal.empty')}
          </AppText>
        </Card>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          <View style={{ paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <AppText variant="caption" tone="secondary">
              {t('journal.averages', { count: avg.days, mood: fmt(avg.mood), energy: fmt(avg.energy), stress: fmt(avg.stress) })}
            </AppText>
          </View>
          {entries.map((e, i) => (
            <Pressable
              key={e.id}
              accessibilityRole="button"
              accessibilityLabel={t('journal.openA11y', { date: longDate(e.date) })}
              onPress={() => setDate(e.date)}
              style={({ pressed }) => ({ minHeight: touchTarget + 8, justifyContent: 'center', paddingVertical: spacing.sm, borderBottomWidth: i === entries.length - 1 ? 0 : 1, borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 })}
            >
              <AppText variant="bodyStrong">{longDate(e.date)}</AppText>
              <AppText variant="caption" tone="secondary" numberOfLines={2}>
                {summaryLine(e, t)}
              </AppText>
            </Pressable>
          ))}
        </Card>
      )}
      <AppText variant="caption" tone="tertiary">
        {t('journal.privacy')}
      </AppText>
    </StackScreen>
  );
}

function summaryLine(e: JournalEntry, t: TFunction): string {
  const parts = FIELDS.filter((f) => e[f] != null).map((f) => `${t(`journal.${f}`)} ${e[f] as number}/5`);
  if (e.note) parts.push(e.note.length > 80 ? `${e.note.slice(0, 80)}…` : e.note);
  return parts.join(' · ');
}

/** The form for one day; remounted (via key) when the day or its stored entry changes. */
function EntryForm({ date, entry, onDone }: { date: string; entry: JournalEntry | null; onDone: () => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const save = useJournalStore((s) => s.save);
  const remove = useJournalStore((s) => s.remove);
  const [values, setValues] = useState<Record<Field, JournalLevel | null>>({ mood: entry?.mood ?? null, energy: entry?.energy ?? null, stress: entry?.stress ?? null });
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState(false);

  const onSave = async () => {
    const check = validateJournal({ ...values, note });
    if (!check.ok) return setError(t(`journal.error.${check.error}`));
    if (await save(date, check.draft)) setSavedAt(true);
    else notify(t('journal.saveFailed'), t('errors.database'));
  };
  const onDelete = async () => {
    const ok = await confirmAsync({ title: t('journal.deleteTitle'), message: t('journal.deleteBody'), confirmLabel: t('journal.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    if (await remove(date)) onDone();
    else notify(t('journal.saveFailed'), t('errors.database'));
  };

  return (
    <View style={{ gap: spacing.md }}>
      {FIELDS.map((f) => (
        <View key={f} style={{ gap: spacing.xs }}>
          <AppText variant="caption" tone="secondary">
            {t(`journal.${f}Question`)}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' }}>
            <AppText variant="caption" tone="tertiary">
              {t(`journal.${f}Low`)}
            </AppText>
            {JOURNAL_LEVELS.map((v) => (
              <Chip
                key={v}
                label={String(v)}
                selected={values[f] === v}
                accessibilityLabel={t('journal.levelA11y', { field: t(`journal.${f}`), value: v })}
                onPress={() => {
                  setValues((s) => ({ ...s, [f]: s[f] === v ? null : v }));
                  setError(null);
                  setSavedAt(false);
                }}
              />
            ))}
            <AppText variant="caption" tone="tertiary">
              {t(`journal.${f}High`)}
            </AppText>
          </View>
        </View>
      ))}
      <TextField
        label={t('journal.note')}
        value={note}
        onChangeText={(v) => {
          setNote(v);
          setError(null);
          setSavedAt(false);
        }}
        multiline
        maxLength={JOURNAL_NOTE_MAX}
        placeholder={t('journal.notePlaceholder')}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
        error={error}
      />
      <Button label={savedAt ? t('journal.saved') : t('journal.save')} icon={savedAt ? 'checkmark' : 'save-outline'} onPress={() => void onSave()} />
      {entry ? <Button label={t('journal.delete')} icon="trash-outline" variant="ghost" onPress={() => void onDelete()} /> : null}
    </View>
  );
}
