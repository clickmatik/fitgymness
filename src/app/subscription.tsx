import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, SegmentedControl, StackScreen, StatusBadge } from '@/components/ui';
import { PRICING } from '@/config/pricing';
import { annualPerMonth, annualSavingPercent, FREE_FEATURES, LOCKED_PRO_FEATURES, PRO_FEATURES } from '@/features/subscription/domain/plans';
import { usePlan, useSubscriptionStore } from '@/features/subscription/state/subscriptionStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Free vs Pro. Payments are NOT active (RevenueCat comes later): the buy and restore
 * buttons are disabled and say so. Never simulates a purchase in a release build.
 */
export default function SubscriptionScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const plan = usePlan();
  const devPlan = useSubscriptionStore((s) => s.devPlan);
  const setDevPlan = useSubscriptionStore((s) => s.setDevPlan);
  const money = (v: number) => new Intl.NumberFormat(i18n.language, { style: 'currency', currency: PRICING.currency }).format(v);
  const saving = annualSavingPercent(PRICING.proMonthly, PRICING.proAnnual);

  useEffect(() => {
    void useSubscriptionStore.getState().refresh();
  }, []);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('subscription.currentPlan')}
        </AppText>
        <AppText variant="title">{plan === 'pro' ? t('subscription.pro') : t('subscription.free')}</AppText>
        {devPlan ? <StatusBadge kind="sample" label={t('subscription.devSimulated')} /> : null}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <StatusBadge kind="notConnected" label={t('subscription.paymentsOff')} />
        <AppText variant="caption" tone="secondary">
          {t('subscription.paymentsOffNote')}
        </AppText>
      </Card>

      <SectionHeader title={t('subscription.proTitle')} />
      <PlanCard title={t('subscription.monthly')} price={t('subscription.perMonth', { price: money(PRICING.proMonthly) })} />
      <PlanCard
        title={t('subscription.annual')}
        price={t('subscription.perYear', { price: money(PRICING.proAnnual) })}
        detail={t('subscription.annualDetail', { perMonth: money(annualPerMonth(PRICING.proAnnual)), saving })}
      />
      <Button label={t('subscription.restore')} variant="ghost" disabled />
      <AppText variant="caption" tone="secondary">
        {t('subscription.renewalNote')}
      </AppText>

      <SectionHeader title={t('subscription.proIncludes')} />
      <Card style={{ gap: spacing.sm }}>
        {PRO_FEATURES.map((f) => (
          <Row key={f} icon="star" color={colors.accentText} label={t(`subscription.features.${f}`)} note={LOCKED_PRO_FEATURES.has(f) ? t('subscription.comingSoon') : t('subscription.freeForNow')} />
        ))}
        <AppText variant="caption" tone="secondary">
          {t('subscription.proHonesty')}
        </AppText>
      </Card>

      <SectionHeader title={t('subscription.freeIncludes')} />
      <Card style={{ gap: spacing.sm }}>
        {FREE_FEATURES.map((f) => (
          <Row key={f} icon="checkmark-circle" color={colors.textSecondary} label={t(`subscription.free_features.${f}`)} />
        ))}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md }}>
        <Button label={t('legal.privacy')} variant="ghost" onPress={() => router.push({ pathname: '/legal', params: { doc: 'privacy' } })} />
        <Button label={t('legal.terms')} variant="ghost" onPress={() => router.push({ pathname: '/legal', params: { doc: 'terms' } })} />
      </View>

      {__DEV__ ? (
        <Card style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <StatusBadge kind="sample" label={t('subscription.devOnly')} />
          <AppText variant="caption" tone="secondary">
            {t('subscription.devNote')}
          </AppText>
          <SegmentedControl
            accessibilityLabel={t('subscription.devSimulate')}
            value={devPlan ?? 'real'}
            onChange={(v) => setDevPlan(v === 'real' ? null : v)}
            segments={[
              { value: 'real', label: t('subscription.devReal') },
              { value: 'free', label: t('subscription.free') },
              { value: 'pro', label: t('subscription.pro') },
            ]}
          />
        </Card>
      ) : null}
    </StackScreen>
  );
}

function PlanCard({ title, price, detail }: { title: string; price: string; detail?: string }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <Card style={{ gap: spacing.sm }}>
      <AppText variant="bodyStrong">{title}</AppText>
      <AppText variant="heading" tabular>
        {price}
      </AppText>
      {detail ? (
        <AppText variant="caption" tone="accent">
          {detail}
        </AppText>
      ) : null}
      <Button label={t('subscription.buySoon')} disabled accessibilityLabel={`${title}: ${t('subscription.buySoon')}`} />
    </Card>
  );
}

function Row({ icon, color, label, note }: { icon: 'star' | 'checkmark-circle'; color: string; label: string; note?: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} accessible accessibilityLabel={note ? `${label}. ${note}` : label}>
      <Icon name={icon} size={18} color={color} />
      <AppText variant="body" style={{ flex: 1 }}>
        {label}
      </AppText>
      {note ? (
        <AppText variant="caption" tone="secondary">
          {note}
        </AppText>
      ) : null}
    </View>
  );
}
