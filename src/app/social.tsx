import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, FeatureRow, IconButton, SectionHeader, SegmentedControl, StackScreen, TextField } from '@/components/ui';
import { FeedCard, ProfileForm, RivalryRow, SocialGate } from '@/features/social/components/SocialParts';
import { groupConnections, normalizeHandle, personName, rivalryChances, seenFromFeed, type Connection } from '@/features/social/domain/social';
import { useSocialSeenStore } from '@/features/social/state/seenStore';
import { useSocialStore } from '@/features/social/state/socialStore';
import { useSocialNews, useSocialSession } from '@/features/social/state/useSocial';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

type Tab = 'feed' | 'friends';

/**
 * Friends (FITGYMNESS_MASTER §5.12, first slice): your social profile, friend requests by exact
 * username, the activity your friends chose to share and the Support button. Online only.
 */
export default function SocialScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { configured, userId } = useSocialSession();
  const profile = useSocialStore((s) => s.profile);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="body" tone="secondary">
        {t('social.intro')}
      </AppText>
      <SocialGate configured={configured} userId={userId}>
        {profile ? (
          <SocialHome />
        ) : (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="heading">{t('social.createTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('social.createBody')}
            </AppText>
            <ProfileForm profile={null} />
          </Card>
        )}
      </SocialGate>
    </StackScreen>
  );
}

function SocialHome() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const profile = useSocialStore((s) => s.profile);
  const connections = useSocialStore((s) => s.connections);
  const feed = useSocialStore((s) => s.feed);
  const userId = useSocialStore((s) => s.userId);
  const markSeen = useSocialSeenStore((s) => s.markSeen);
  const news = useSocialNews();
  // What was new when the screen opened stays visible while you are here; it is marked seen at once.
  const [newSupports] = useState(news.supports);
  const [newRivalries] = useState(news.rivalries);
  const rivalries = useSocialStore((s) => s.rivalries);
  const targets = useSocialStore((s) => s.rivalryTargets);
  const markRivalriesSeen = useSocialStore((s) => s.markRivalriesSeen);
  const chances = rivalryChances(feed, new Set(targets));
  useEffect(() => {
    if (userId) markSeen(userId, seenFromFeed(feed));
  }, [userId, feed, markSeen]);
  useEffect(() => {
    void markRivalriesSeen();
  }, [rivalries, markRivalriesSeen]);
  const [tab, setTab] = useState<Tab>('feed');
  const groups = groupConnections(connections);
  if (!profile) return null;

  return (
    <View style={{ gap: spacing.md }}>
      <FeatureRow
        icon="person-circle-outline"
        title={personName(profile) === `@${profile.handle}` ? `@${profile.handle}` : `${personName(profile)} · @${profile.handle}`}
        description={`${profile.shareActivity ? t('social.sharingOn') : t('social.sharingOff')} · ${t('social.editProfile')}`}
        onPress={() => router.push('/social-profile')}
      />
      {newSupports > 0 || newRivalries > 0 ? (
        <Card variant="accent" style={{ gap: spacing.xs }} accessibilityLiveRegion="polite">
          <AppText variant="bodyStrong">{t('social.news')}</AppText>
          {newSupports > 0 ? <AppText variant="body">{t('social.newSupports', { count: newSupports })}</AppText> : null}
          {newRivalries > 0 ? <AppText variant="body">{t('social.newRivalries', { count: newRivalries })}</AppText> : null}
        </Card>
      ) : null}
      <AddFriend />
      {groups.incoming.length > 0 ? <Requests title={t('social.incoming')} list={groups.incoming} incoming /> : null}
      {groups.outgoing.length > 0 ? <Requests title={t('social.outgoing')} list={groups.outgoing} /> : null}
      {rivalries.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t('social.rivalriesTitle')} />
          <Card style={{ paddingVertical: 0 }}>
            {rivalries.slice(0, 5).map((r, i, list) => (
              <RivalryRow key={r.id} item={r} last={i === list.length - 1} />
            ))}
          </Card>
        </View>
      ) : null}
      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        accessibilityLabel={t('social.title')}
        segments={[
          { value: 'feed', label: t('social.tabFeed') },
          { value: 'friends', label: `${t('social.tabFriends')} (${groups.friends.length})` },
        ]}
      />
      {tab === 'feed' ? (
        feed.length === 0 ? (
          <Card>
            <AppText variant="body" tone="secondary">
              {t('social.noFeed')}
            </AppText>
          </Card>
        ) : (
          feed.map((item) => <FeedCard key={item.eventId} item={item} canTease={chances.has(item.eventId)} />)
        )
      ) : groups.friends.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('social.noFriends', { handle: profile.handle })}
          </AppText>
        </Card>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {groups.friends.map((f, i) => (
            <FriendRow key={f.userId} friend={f} last={i === groups.friends.length - 1} />
          ))}
        </Card>
      )}
    </View>
  );
}

function AddFriend() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const sendRequest = useSocialStore((s) => s.sendRequest);
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const onSend = async () => {
    const h = normalizeHandle(handle);
    if (!h) return;
    setBusy(true);
    const result = await sendRequest(h);
    setBusy(false);
    const ok = result === 'sent' || result === 'accepted';
    setMessage({ text: t(`social.requestResult.${result}`), ok });
    if (ok) setHandle('');
  };

  return (
    <Card style={{ gap: spacing.sm }}>
      <AppText variant="bodyStrong">{t('social.addFriend')}</AppText>
      <TextField
        label={t('social.handle')}
        placeholder={t('social.addFriendHint')}
        value={handle}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={(v) => {
          setHandle(v);
          setMessage(null);
        }}
        onSubmitEditing={() => void onSend()}
      />
      <Button label={t('social.sendRequest')} icon="person-add-outline" variant="secondary" loading={busy} disabled={!normalizeHandle(handle)} onPress={() => void onSend()} />
      {message ? (
        <AppText variant="caption" tone={message.ok ? 'accent' : 'secondary'} accessibilityLiveRegion="polite">
          {message.text}
        </AppText>
      ) : null}
    </Card>
  );
}

function Requests({ title, list, incoming }: { title: string; list: Connection[]; incoming?: boolean }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const respond = useSocialStore((s) => s.respond);
  const remove = useSocialStore((s) => s.remove);
  const run = async (fn: () => Promise<boolean>) => {
    if (!(await fn())) notify(t('social.errorTitle'), t('social.actionFailed'));
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={title} />
      <Card style={{ paddingVertical: 0 }}>
        {list.map((c, i) => {
          const name = personName(c);
          return (
            <View
              key={c.friendshipId}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: i === list.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{name}</AppText>
                {c.displayName ? (
                  <AppText variant="caption" tone="secondary">
                    @{c.handle}
                  </AppText>
                ) : null}
              </View>
              {incoming ? (
                <>
                  <Button size="sm" label={t('social.accept')} accessibilityLabel={t('social.acceptA11y', { name })} onPress={() => void run(() => respond(c.friendshipId, true))} />
                  <Button size="sm" variant="ghost" label={t('social.decline')} accessibilityLabel={t('social.declineA11y', { name })} onPress={() => void run(() => respond(c.friendshipId, false))} />
                </>
              ) : (
                <Button size="sm" variant="ghost" label={t('social.cancelRequest')} accessibilityLabel={t('social.cancelA11y', { name })} onPress={() => void run(() => remove(c.userId))} />
              )}
            </View>
          );
        })}
      </Card>
    </View>
  );
}

/** A friend; tapping the options icon shows remove / block / report. */
function FriendRow({ friend, last }: { friend: Connection; last: boolean }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const remove = useSocialStore((s) => s.remove);
  const block = useSocialStore((s) => s.block);
  const [open, setOpen] = useState(false);
  const name = personName(friend);

  const onRemove = async () => {
    const ok = await confirmAsync({ title: t('social.removeTitle', { name }), message: t('social.removeBody'), confirmLabel: t('social.removeFriend'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok && !(await remove(friend.userId))) notify(t('social.errorTitle'), t('social.actionFailed'));
  };
  const onBlock = async () => {
    const ok = await confirmAsync({ title: t('social.blockTitle', { name }), message: t('social.blockBody'), confirmLabel: t('social.block'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok && !(await block(friend.userId))) notify(t('social.errorTitle'), t('social.actionFailed'));
  };

  return (
    <View style={{ paddingVertical: spacing.sm, gap: spacing.sm, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{name}</AppText>
          {friend.displayName ? (
            <AppText variant="caption" tone="secondary">
              @{friend.handle}
            </AppText>
          ) : null}
        </View>
        <IconButton icon={open ? 'chevron-up' : 'ellipsis-horizontal'} accessibilityLabel={t('social.friendActionsA11y', { name })} accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)} />
      </View>
      {open ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button size="sm" variant="secondary" icon="person-remove-outline" label={t('social.removeFriend')} onPress={() => void onRemove()} />
          <Button size="sm" variant="danger" icon="ban-outline" label={t('social.block')} onPress={() => void onBlock()} />
          <Button size="sm" variant="ghost" icon="flag-outline" label={t('social.report')} onPress={() => router.push({ pathname: '/social-report', params: { userId: friend.userId, name } })} />
        </View>
      ) : null}
    </View>
  );
}
