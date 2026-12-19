import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, StackScreen } from '@/components/ui';
import { RIVALRY_PHRASE_IDS, rivalryPhrase, type RivalryPhraseId } from '@/content/rivalry';
import { exerciseName, getExercise } from '@/features/exercises/domain/catalog';
import type { RivalryResult } from '@/features/social/domain/social';
import { useSocialStore } from '@/features/social/state/socialStore';
import { useTheme } from '@/theme/ThemeProvider';

/** Friendly Rivalry: pick one of the fixed phrases and tease a friend you just overtook. */
export default function SocialRivalryScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ userId?: string; exerciseId?: string; name?: string }>();
  const send = useSocialStore((s) => s.sendRivalry);
  const [phrase, setPhrase] = useState<RivalryPhraseId | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RivalryResult | 'error' | null>(null);
  const name = params.name ?? '';
  const exercise = params.exerciseId ? getExercise(params.exerciseId) : undefined;
  const exName = exercise ? exerciseName(exercise, i18n.language) : (params.exerciseId ?? '');

  const onSend = async () => {
    if (!params.userId || !params.exerciseId || !phrase) return;
    setBusy(true);
    const r = await send(params.userId, params.exerciseId, phrase);
    setBusy(false);
    setResult(r);
    if (r === 'sent') setTimeout(() => router.back(), 900);
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="heading">{t('social.teaseTitle', { name })}</AppText>
      <AppText variant="body" tone="secondary">
        {t('social.teaseIntro', { exercise: exName })}
      </AppText>
      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.sm }}>
          {RIVALRY_PHRASE_IDS.map((id) => (
            <Chip key={id} label={rivalryPhrase(id, i18n.language)} selected={phrase === id} onPress={() => setPhrase(id)} />
          ))}
        </View>
        <Button label={t('social.teaseSend')} icon="flash-outline" loading={busy} disabled={!phrase || result === 'sent'} onPress={() => void onSend()} />
        {result ? (
          <AppText variant="caption" tone={result === 'sent' ? 'accent' : 'secondary'} accessibilityLiveRegion="polite">
            {t(`social.teaseResult.${result}`)}
          </AppText>
        ) : null}
      </Card>
      <AppText variant="caption" tone="tertiary">
        {t('social.teaseNote')}
      </AppText>
    </StackScreen>
  );
}
