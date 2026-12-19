import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { AppText, Button, Card, EmptyState, IconBadge, IconButton, SkeletonCard, TextField, type IconName } from '@/components/ui';
import { achievementText } from '@/content/achievements';
import { rivalryPhrase } from '@/content/rivalry';
import { useAuthStore } from '@/features/auth/state/authStore';
import { exerciseName, getExercise } from '@/features/exercises/domain/catalog';
import { useSettingsStore } from '@/features/settings/settingsStore';
import type { AchievementId } from '@/features/victory/domain/achievements';
import { isSupabaseConfigured } from '@/lib/supabase';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { DISPLAY_NAME_MAX, HANDLE_MAX, handleError, normalizeHandle, personName, suggestHandle, type FeedItem, type RivalryItem, type ShareRequest, type SocialProfile } from '../domain/social';
import { useSocialStore, type ShareOutcome } from '../state/socialStore';

/** Shown instead of the social screens when there is no server, no account or no data yet. */
export function SocialGate({ configured, userId, children }: { configured: boolean; userId: string | null; children: React.ReactNode }) {
  const { t } = useTranslation();
  const status = useSocialStore((s) => s.status);
  const refresh = useSocialStore((s) => s.refresh);
  if (!configured) return <EmptyState icon="cloud-offline-outline" body={t('social.notConfigured')} />;
  if (!userId)
    return (
      <EmptyState
        icon="people-outline"
        body={t('social.signedOut')}
        action={<Button label={t('social.signIn')} icon="log-in-outline" onPress={() => router.push({ pathname: '/auth', params: { mode: 'signIn' } })} />}
      />
    );
  if (status === 'error') return <EmptyState icon="cloud-offline-outline" body={t('social.loadFailed')} action={<Button label={t('social.retry')} icon="refresh" variant="secondary" onPress={() => void refresh()} />} />;
  if (status !== 'ready') return <SkeletonCard lines={4} />;
  return <>{children}</>;
}

export function ToggleRow({ label, description, value, onChange }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{label}</AppText>
        {description ? (
          <AppText variant="caption" tone="secondary">
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        thumbColor={colors.textPrimary}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

/** Create or edit the social profile (username, display name, sharing switch). */
export function ProfileForm({ profile, onSaved }: { profile: SocialProfile | null; onSaved?: () => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const save = useSocialStore((s) => s.saveProfile);
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [share, setShare] = useState(profile?.shareActivity ?? false);
  const [rivalry, setRivalry] = useState(profile?.rivalryOptIn ?? false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const onSave = async () => {
    const h = normalizeHandle(handle);
    const err = handleError(h);
    if (err) return setError(t(`social.handleError.${err}`));
    setBusy(true);
    const result = await save({ handle: h, displayName: displayName.trim().slice(0, DISPLAY_NAME_MAX), shareActivity: share, rivalryOptIn: rivalry });
    setBusy(false);
    if (result === 'taken') return setError(t('social.handleError.taken'));
    if (result === 'error') return setError(t('social.actionFailed'));
    setError(null);
    setHandle(h);
    setSaved(true);
    onSaved?.();
  };

  return (
    <View style={{ gap: spacing.md }}>
      <TextField
        label={t('social.displayName')}
        value={displayName}
        maxLength={DISPLAY_NAME_MAX}
        onChangeText={(v) => {
          setDisplayName(v);
          setSaved(false);
          if (!profile && !handle) setHandle(suggestHandle(v));
        }}
      />
      <TextField
        label={t('social.handle')}
        hint={t('social.handleHint')}
        error={error ?? undefined}
        value={handle}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={HANDLE_MAX + 1}
        onChangeText={(v) => {
          setHandle(v);
          setError(null);
          setSaved(false);
        }}
      />
      <ToggleRow
        label={t('social.shareActivity')}
        description={t('social.shareActivityDesc')}
        value={share}
        onChange={(v) => {
          setShare(v);
          setSaved(false);
        }}
      />
      <ToggleRow
        label={t('social.rivalryOptIn')}
        description={t('social.rivalryOptInDesc')}
        value={rivalry}
        onChange={(v) => {
          setRivalry(v);
          setSaved(false);
        }}
      />
      <Button label={saved ? t('social.saved') : profile ? t('social.save') : t('social.create')} icon={saved ? 'checkmark' : undefined} loading={busy} onPress={() => void onSave()} />
    </View>
  );
}

/** One post in the activity feed, with the Support ("¡Ánimo!") button and a report shortcut. */
export function FeedCard({ item, canTease }: { item: FeedItem; canTease?: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const setSupport = useSocialStore((s) => s.setSupport);
  const name = item.mine ? t('social.you') : personName(item);
  const when = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(item.occurredAt));
  const unit = useSettingsStore((s) => s.weightUnit);
  const { line, details, icon } = describe(item, t, i18n.language, unit);

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
        <IconBadge icon={icon} tone={item.mine ? 'neutral' : 'accent'} size={36} />
        <View style={{ flex: 1, gap: 2 }}>
          {item.mine ? (
            <AppText variant="body">{line}</AppText>
          ) : (
            <AppText variant="body">
              <AppText variant="bodyStrong">{name}</AppText> {line}
            </AppText>
          )}
          <AppText variant="caption" tone="secondary">
            {[details, when].filter(Boolean).join(' · ')}
          </AppText>
        </View>
        {!item.mine ? (
          <IconButton
            icon="flag-outline"
            size={18}
            color={colors.textTertiary}
            accessibilityLabel={t('social.reportEventA11y', { name })}
            onPress={() => router.push({ pathname: '/social-report', params: { userId: item.userId, eventId: item.eventId, name } })}
          />
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {!item.mine ? (
          <Button
            size="sm"
            variant={item.supportedByMe ? 'primary' : 'secondary'}
            icon={item.supportedByMe ? 'flame' : 'flame-outline'}
            label={item.supportedByMe ? t('social.supported') : t('social.support')}
            accessibilityLabel={item.supportedByMe ? t('social.unsupportA11y', { name }) : t('social.supportA11y', { name })}
            onPress={() => void setSupport(item.eventId, !item.supportedByMe)}
          />
        ) : null}
        {canTease && item.kind === 'record' ? (
          <Button
            size="sm"
            variant="ghost"
            icon="flash-outline"
            label={t('social.tease')}
            accessibilityLabel={t('social.teaseA11y', { name })}
            onPress={() => router.push({ pathname: '/social-rivalry', params: { userId: item.userId, exerciseId: (item.payload as { exerciseId: string }).exerciseId, name } })}
          />
        ) : null}
        <AppText variant="caption" tone="secondary">
          {t('social.supportCount', { count: item.supportCount })}
        </AppText>
      </View>
    </Card>
  );
}

function describe(item: FeedItem, t: TFunction, language: string, unit: WeightUnit): { line: string; details: string; icon: IconName } {
  const p = item.payload;
  const k = (key: string) => `social.feed.${key}${item.mine ? 'Mine' : ''}`;
  switch (item.kind) {
    case 'workout': {
      const w = p as { name: string; durationMin?: number; exercises?: number; sets?: number };
      const details = [
        w.durationMin != null ? t('social.feed.minutes', { count: w.durationMin }) : null,
        w.exercises != null ? t('social.feed.exercises', { count: w.exercises }) : null,
        w.sets != null ? t('social.feed.sets', { count: w.sets }) : null,
      ]
        .filter(Boolean)
        .join(' · ');
      return { line: t(k('workout'), { name: w.name }), details, icon: 'barbell-outline' };
    }
    case 'achievement': {
      const id = (p as { achievementId: string }).achievementId as AchievementId;
      // An id this app version does not know (newer app on the friend's phone) shows as is.
      const copy = achievementText(id, language) as { title: string } | undefined;
      return { line: t(k('achievement'), { title: copy?.title ?? id }), details: '', icon: 'trophy-outline' };
    }
    case 'record': {
      const r = p as { exerciseId: string; weightKg?: number; reps?: number };
      const exercise = getExercise(r.exerciseId);
      const weight = r.weightKg != null ? `${formatWeight(r.weightKg, unit, language)} ${unit}` : null;
      const details = weight ? (r.reps != null ? `${weight} × ${r.reps}` : weight) : '';
      return { line: t(k('record'), { exercise: exercise ? exerciseName(exercise, language) : r.exerciseId }), details, icon: 'medal-outline' };
    }
    case 'streak':
      return { line: t(k('streak'), { count: (p as { days: number }).days }), details: '', icon: 'flame-outline' };
  }
}

/**
 * "Post for my friends" under a share preview. Shown only to signed-in users of a build with a
 * server; the server refuses it when the user has no profile or sharing is off.
 */
export function PublishToFriends({ request, extra = [] }: { request: ShareRequest; extra?: readonly ShareRequest[] }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ShareOutcome | null>(null);
  const [extraShared, setExtraShared] = useState(0);
  if (!isSupabaseConfigured || !userId) return null;

  const onPublish = async () => {
    setBusy(true);
    const store = useSocialStore.getState();
    if (store.userId !== userId || store.status !== 'ready') await store.load(userId);
    const outcome = await useSocialStore.getState().share(request);
    let shared = 0;
    if (outcome === 'shared' || outcome === 'duplicate') {
      // Records go with the workout; each is idempotent on the server, so a retry never duplicates.
      for (const r of extra) if ((await useSocialStore.getState().share(r)) === 'shared') shared += 1;
    }
    setBusy(false);
    setExtraShared(shared);
    setResult(outcome);
  };
  const ok = result === 'shared' || result === 'duplicate';

  return (
    <View style={{ gap: spacing.sm }}>
      <Button label={t('social.publish')} icon="people-outline" variant="secondary" size="lg" loading={busy} disabled={ok} onPress={() => void onPublish()} />
      {result ? (
        <AppText variant="caption" tone={ok ? 'accent' : 'secondary'} align="center" accessibilityLiveRegion="polite">
          {result === 'shared' && extraShared > 0 ? t('social.publishedRecords', { count: extraShared }) : t(`social.publishResult.${result}`)}
        </AppText>
      ) : (
        <AppText variant="caption" tone="tertiary" align="center">
          {t('social.publishNote')}
        </AppText>
      )}
    </View>
  );
}

/** One tease, received or sent, with the numbers the server compared. */
export function RivalryRow({ item, last }: { item: RivalryItem; last: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  const mute = useSocialStore((s) => s.muteRivalry);
  const name = personName(item);
  const exercise = getExercise(item.exerciseId);
  const exName = exercise ? exerciseName(exercise, i18n.language) : item.exerciseId;
  const fmt = (kg: number, reps: number) => `${formatWeight(kg, unit, i18n.language)} ${unit} × ${reps}`;
  const received = item.direction === 'received';
  const numbers = t('social.rivalryNumbers', { ahead: fmt(item.senderWeightKg, item.senderReps), behind: fmt(item.recipientWeightKg, item.recipientReps) });
  return (
    <View style={{ paddingVertical: spacing.sm, gap: 2, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
      <AppText variant="bodyStrong">{t(received ? 'social.rivalryReceived' : 'social.rivalrySent', { name, exercise: exName })}</AppText>
      <AppText variant="body">«{rivalryPhrase(item.phraseId, i18n.language)}»</AppText>
      <AppText variant="caption" tone="secondary">
        {numbers}
      </AppText>
      {received ? (
        <View style={{ flexDirection: 'row' }}>
          <Button
            size="sm"
            variant="ghost"
            icon="notifications-off-outline"
            label={t('social.rivalryMute')}
            accessibilityLabel={t('social.rivalryMuteA11y', { name })}
            onPress={() => void mute(item.userId, true)}
          />
        </View>
      ) : null}
    </View>
  );
}
