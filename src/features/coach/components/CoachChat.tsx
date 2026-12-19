import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Chip, Icon, IconButton, ProfileButton, StatusBadge } from '@/components/ui';
import { useAuthStore } from '@/features/auth/state/authStore';
import { confirmAsync } from '@/lib/dialogs';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { COACH_MAX_MESSAGE_CHARS, validateDraft, type CoachMessage } from '../domain/conversation';
import { useCoachStore } from '../state/coachStore';
import { ProposalCard } from './ProposalCard';
import { useCoachContext } from '../state/useCoachContext';

/**
 * Coach tab: consent → chat. Answers come only from the coach-chat Edge Function; without an AI
 * key on the server they are labelled simulated. The conversation stays on this device.
 */
export function CoachChat() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id ?? null;
  const consentAt = useCoachStore((s) => s.consentAt);
  const bindUser = useCoachStore((s) => s.bindUser);
  const messages = useCoachStore((s) => s.messages);

  useEffect(() => {
    if (userId) bindUser(userId);
  }, [userId, bindUser]);

  const ready = isSupabaseConfigured && !!userId && !!consentAt;
  const hasSimulated = messages.some((m) => m.simulated);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <AppText variant="display" accessibilityRole="header" style={{ flex: 1 }}>
          {t('coach.title')}
        </AppText>
        {ready && messages.length > 0 ? <ChatMenu /> : null}
        <ProfileButton />
      </View>
      {hasSimulated ? (
        <View style={{ marginHorizontal: spacing.xl, marginBottom: spacing.sm }}>
          <StatusBadge kind="sample" label={t('coach.simulatedBanner')} />
        </View>
      ) : null}
      {!isSupabaseConfigured ? (
        <Intro>
          <Card style={{ gap: spacing.md }}>
            <StatusBadge kind="notConnected" label={t('common.notConnected')} />
            <AppText variant="body">{t('coach.notConfigured')}</AppText>
          </Card>
        </Intro>
      ) : !userId ? (
        <Intro>
          <Card style={{ gap: spacing.md }}>
            <AppText variant="body">{t('coach.signedOut')}</AppText>
            <Button label={t('coach.signIn')} icon="log-in-outline" onPress={() => router.push({ pathname: '/auth', params: { mode: 'signIn' } })} />
          </Card>
        </Intro>
      ) : !consentAt ? (
        <Intro>
          <ConsentCard />
        </Intro>
      ) : (
        <Conversation />
      )}
    </KeyboardAvoidingView>
  );
}

function Intro({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const caps = [t('coach.cap1'), t('coach.cap2'), t('coach.cap3'), t('coach.cap4')];
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.huge, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
      <AppText variant="body" tone="secondary">
        {t('coach.intro')}
      </AppText>
      {children}
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="heading">{t('coach.capabilities')}</AppText>
          <StatusBadge kind="pro" label={t('nutrition.pro')} />
        </View>
        {caps.map((c) => (
          <View key={c} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
            <Icon name="checkmark-circle-outline" color={colors.accentText} size={20} />
            <AppText variant="body" style={{ flex: 1 }}>
              {c}
            </AppText>
          </View>
        ))}
      </View>
      <AppText variant="caption" tone="secondary">
        {t('coach.safety')}
      </AppText>
    </ScrollView>
  );
}

function ShareDataRow() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const shareData = useCoachStore((s) => s.shareData);
  const setShareData = useCoachStore((s) => s.setShareData);
  const { context } = useCoachContext();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: spacing.sm }}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t('coach.shareData')}
        accessibilityHint={t('coach.shareDataHint')}
        accessibilityState={{ checked: shareData }}
        onPress={() => setShareData(!shareData)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget }}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('coach.shareData')}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('coach.shareDataHint')}
          </AppText>
        </View>
        <Switch
          value={shareData}
          onValueChange={setShareData}
          trackColor={{ true: colors.accent, false: colors.surfaceElevated }}
          thumbColor={colors.textPrimary}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        />
      </Pressable>
      {shareData ? (
        <>
          <Button label={open ? t('coach.hideSummary') : t('coach.showSummary')} variant="ghost" icon={open ? 'eye-off-outline' : 'eye-outline'} onPress={() => setOpen(!open)} />
          {open ? (
            <View style={{ gap: spacing.xs }} accessibilityLabel={t('coach.summaryTitle')}>
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                {t('coach.summaryTitle')}
              </AppText>
              <AppText variant="caption">{context}</AppText>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function ConsentCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const giveConsent = useCoachStore((s) => s.giveConsent);
  const busy = useCoachStore((s) => s.consentBusy);
  const failed = useCoachStore((s) => s.consentError);
  return (
    <Card style={{ gap: spacing.md }}>
      <AppText variant="heading">{t('coach.consentTitle')}</AppText>
      <AppText variant="body">{t('coach.consentBody')}</AppText>
      <StatusBadge kind="sample" label={t('coach.consentDraft')} />
      <ShareDataRow />
      {failed ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {t('coach.consentError')}
        </AppText>
      ) : null}
      <Button label={t('coach.consentAccept')} icon="sparkles-outline" loading={busy} onPress={() => void giveConsent()} fullWidth />
    </Card>
  );
}

function ChatMenu() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { spacing } = useTheme();
  const clear = useCoachStore((s) => s.clearConversation);
  const withdraw = useCoachStore((s) => s.withdrawConsent);
  const onClear = async () => {
    setOpen(false);
    if (await confirmAsync({ title: t('coach.clearConfirmTitle'), message: t('coach.clearConfirmBody'), confirmLabel: t('coach.clear'), cancelLabel: t('common.cancel'), destructive: true })) clear();
  };
  const onWithdraw = async () => {
    setOpen(false);
    if (await confirmAsync({ title: t('coach.withdrawConfirmTitle'), message: t('coach.withdrawConfirmBody'), confirmLabel: t('coach.withdraw'), cancelLabel: t('common.cancel'), destructive: true })) void withdraw();
  };
  return (
    <View>
      <IconButton icon="ellipsis-horizontal" accessibilityLabel={t('coach.menu')} onPress={() => setOpen(!open)} />
      {open ? (
        <Card style={{ position: 'absolute', top: touchTarget, right: 0, zIndex: 10, gap: spacing.xs, padding: spacing.sm, minWidth: 240 }}>
          <Button label={t('coach.clear')} icon="trash-outline" variant="danger" onPress={() => void onClear()} />
          <Button label={t('coach.withdraw')} icon="hand-left-outline" variant="ghost" onPress={() => void onWithdraw()} />
        </Card>
      ) : null}
    </View>
  );
}

function Bubble({ message }: { message: CoachMessage }) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const mine = message.role === 'user';
  return (
    <View
      accessible
      accessibilityLabel={`${mine ? t('coach.you') : t('coach.coachName')}: ${message.simulated ? `${t('coach.simulated')}. ` : ''}${message.text}`}
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '88%',
        backgroundColor: mine ? colors.accentMuted : colors.surface,
        borderRadius: radii.lg,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      {message.simulated ? <StatusBadge kind="sample" label={t('coach.simulated')} /> : null}
      <AppText variant="body" selectable>
        {message.text}
      </AppText>
    </View>
  );
}

function Conversation() {
  const { t } = useTranslation();
  const { colors, radii, spacing, typography } = useTheme();
  const messages = useCoachStore((s) => s.messages);
  const sending = useCoachStore((s) => s.sending);
  const error = useCoachStore((s) => s.error);
  const plan = useCoachStore((s) => s.plan);
  const remaining = useCoachStore((s) => s.remaining);
  const shareData = useCoachStore((s) => s.shareData);
  const send = useCoachStore((s) => s.send);
  const dismissError = useCoachStore((s) => s.dismissError);
  const { locale, context, routineRefs, loaded } = useCoachContext();
  // Opened with ?ask=weekly (e.g. from the week summary): send the weekly report request once the data is ready.
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  const askHandled = useRef(false);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<ScrollViewInstance>(null);

  const draftError = validateDraft(draft);
  const tooLong = draftError === 'tooLong';
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const canRetry = !!error && !!lastUser && messages[messages.length - 1]?.role === 'user' && (error === 'offline' || error === 'unavailable');

  const submit = async (text: string) => {
    if (validateDraft(text) || sending) return;
    setDraft('');
    await send(text, locale, shareData ? context : '', shareData ? routineRefs : {});
  };

  const retry = async () => {
    if (!lastUser) return;
    // The failed message is already in the conversation: drop it and send it again.
    useCoachStore.setState((s) => ({ messages: s.messages.filter((m) => m.id !== lastUser.id) }));
    setDraft('');
    await send(lastUser.text, locale, shareData ? context : '', shareData ? routineRefs : {});
  };

  useEffect(() => {
    if (ask !== 'weekly' || !loaded || askHandled.current) return;
    askHandled.current = true;
    router.setParams({ ask: undefined });
    void submit(t('coach.weekly.prompt'));
    // submit reads the latest state; run only when the request or readiness changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, loaded]);

  const suggestions = [t('coach.suggestion1'), t('coach.suggestion2'), t('coach.suggestion3')];
  const quotaError = error === 'quotaDaily' || error === 'quotaMonthly';

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingVertical: spacing.md, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 ? (
          <View style={{ gap: spacing.md }}>
            <AppText variant="title">{t('coach.emptyTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('coach.emptyBody')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {suggestions.map((s) => (
                <Chip key={s} label={s} onPress={() => void submit(s)} />
              ))}
              <Chip label={t('coach.weekly.chip')} icon="calendar-outline" accessibilityLabel={t('coach.weekly.chipA11y')} onPress={() => void submit(t('coach.weekly.prompt'))} />
            </View>
            <Card style={{ gap: spacing.sm }}>
              <ShareDataRow />
            </Card>
          </View>
        ) : (
          messages.map((m) => (
            <View key={m.id} style={{ gap: spacing.sm }}>
              <Bubble message={m} />
              {m.role === 'assistant' && m.proposal ? <ProposalCard message={{ ...m, proposal: m.proposal }} /> : null}
            </View>
          ))
        )}
        {sending ? (
          <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
            {t('coach.sending')}
          </AppText>
        ) : null}
        {error ? (
          <Card style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
            <AppText variant="body" tone="danger">
              {t(`coach.errors.${error}`)}
            </AppText>
            {quotaError && plan !== 'pro' ? <AppText variant="caption">{t('coach.errors.quotaFree')}</AppText> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {canRetry ? <Button label={t('coach.retry')} icon="refresh" variant="secondary" onPress={() => void retry()} /> : null}
              {quotaError && plan !== 'pro' ? <Button label={t('coach.seePro')} icon="star-outline" variant="secondary" onPress={() => router.push('/subscription')} /> : null}
              {error === 'signedOut' ? <Button label={t('coach.signIn')} icon="log-in-outline" variant="secondary" onPress={() => router.push({ pathname: '/auth', params: { mode: 'signIn' } })} /> : null}
              <Button label={t('coach.dismiss')} variant="ghost" onPress={dismissError} />
            </View>
          </Card>
        ) : null}
        <AppText variant="caption" tone="secondary">
          {t('coach.safety')}
        </AppText>
      </ScrollView>
      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.surfaceElevated }}>
        {messages.length > 0 && !sending ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip label={t('coach.weekly.chip')} icon="calendar-outline" accessibilityLabel={t('coach.weekly.chipA11y')} onPress={() => void submit(t('coach.weekly.prompt'))} />
          </View>
        ) : null}
        {remaining ? (
          <AppText variant="caption" tone="secondary">
            {t('coach.remaining', { today: remaining.today, month: remaining.month })}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t('coach.inputPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('coach.inputLabel')}
            accessibilityHint={tooLong ? t('coach.tooLong', { max: COACH_MAX_MESSAGE_CHARS }) : undefined}
            multiline
            maxLength={COACH_MAX_MESSAGE_CHARS + 200}
            editable={!sending}
            style={{
              flex: 1,
              minHeight: touchTarget,
              maxHeight: 140,
              borderRadius: radii.md,
              backgroundColor: colors.surface,
              color: colors.textPrimary,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              borderWidth: tooLong ? 1.5 : 0,
              borderColor: colors.danger,
              ...typography.body,
            }}
          />
          <IconButton icon="send" filled accessibilityLabel={t('coach.send')} disabled={!!draftError || sending} onPress={() => void submit(draft)} />
        </View>
        {tooLong ? (
          <AppText variant="caption" tone="danger">
            {t('coach.tooLong', { max: COACH_MAX_MESSAGE_CHARS })}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
