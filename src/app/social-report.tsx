import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, StackScreen, TextField } from '@/components/ui';
import { ToggleRow } from '@/features/social/components/SocialParts';
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportReason } from '@/features/social/domain/social';
import { useSocialStore } from '@/features/social/state/socialStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Report a person (optionally one of their posts) for moderation, and optionally block them. */
export default function SocialReportScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ userId?: string; eventId?: string; name?: string }>();
  const report = useSocialStore((s) => s.report);
  const block = useSocialStore((s) => s.block);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = params.name ?? '';

  const onSend = async () => {
    if (!params.userId || !reason) return;
    setBusy(true);
    const ok = await report(params.userId, params.eventId ?? null, reason, note.trim().slice(0, REPORT_NOTE_MAX));
    if (ok && alsoBlock) await block(params.userId);
    setBusy(false);
    if (!ok) return notify(t('social.errorTitle'), t('social.actionFailed'));
    notify(t('social.report'), t('social.reportDone'));
    router.back();
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="heading">{t('social.reportTitle', { name })}</AppText>
      <AppText variant="body" tone="secondary">
        {t('social.reportIntro', { name })}
      </AppText>
      <Card style={{ gap: spacing.md }}>
        <AppText variant="bodyStrong">{t('social.reportReason')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {REPORT_REASONS.map((r) => (
            <Chip key={r} label={t(`social.reason.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        <TextField label={t('social.reportNote')} value={note} onChangeText={setNote} maxLength={REPORT_NOTE_MAX} multiline />
        <ToggleRow label={t('social.reportBlockToo')} value={alsoBlock} onChange={setAlsoBlock} />
        <Button label={t('social.reportSend')} icon="flag-outline" variant="danger" loading={busy} disabled={!reason || !params.userId} onPress={() => void onSend()} />
      </Card>
    </StackScreen>
  );
}
