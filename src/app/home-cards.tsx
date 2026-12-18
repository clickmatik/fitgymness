import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, IconButton, StackScreen } from '@/components/ui';
import { isDefaultLayout, visibleCards } from '@/features/home/domain/homeCards';
import { useHomeLayoutStore } from '@/features/home/state/homeLayoutStore';
import { useTheme } from '@/theme/ThemeProvider';

/** Reorder (arrows, screen-reader friendly) and show/hide the Home cards. */
export default function HomeCardsScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const layout = useHomeLayoutStore((s) => s.layout);
  const move = useHomeLayoutStore((s) => s.move);
  const setHidden = useHomeLayoutStore((s) => s.setHidden);
  const reset = useHomeLayoutStore((s) => s.reset);
  const visibleCount = visibleCards(layout).length;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('homeCards.intro')}
      </AppText>
      <Card style={{ paddingVertical: 0 }}>
        {layout.order.map((id, i) => {
          const name = t(`homeCards.card.${id}`);
          const shown = !layout.hidden.includes(id);
          const locked = shown && visibleCount <= 1;
          return (
            <View
              key={id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xs,
                minHeight: 60,
                borderBottomWidth: i === layout.order.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
              }}
            >
              <AppText variant="bodyStrong" tone={shown ? undefined : 'secondary'} style={{ flex: 1 }}>
                {name}
              </AppText>
              <IconButton icon="chevron-up" accessibilityLabel={t('homeCards.moveUp', { name })} disabled={i === 0} color={i === 0 ? colors.textTertiary : colors.textPrimary} onPress={() => move(id, -1)} />
              <IconButton
                icon="chevron-down"
                accessibilityLabel={t('homeCards.moveDown', { name })}
                disabled={i === layout.order.length - 1}
                color={i === layout.order.length - 1 ? colors.textTertiary : colors.textPrimary}
                onPress={() => move(id, 1)}
              />
              <Switch
                accessibilityLabel={t('homeCards.show', { name })}
                accessibilityHint={locked ? t('homeCards.lastVisible') : undefined}
                value={shown}
                disabled={locked}
                onValueChange={(v) => setHidden(id, !v)}
                trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
              />
            </View>
          );
        })}
      </Card>
      {visibleCount <= 1 ? (
        <AppText variant="caption" tone="secondary">
          {t('homeCards.lastVisible')}
        </AppText>
      ) : null}
      <Button label={t('homeCards.reset')} icon="refresh" variant="ghost" disabled={isDefaultLayout(layout)} onPress={reset} />
    </StackScreen>
  );
}
