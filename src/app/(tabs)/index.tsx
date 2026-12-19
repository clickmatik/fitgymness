import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, FadeIn, FeatureRow, ListGroup, TabScreen } from '@/components/ui';
import { messageOfTheDay, SLOGAN } from '@/content/phrases';
import { LastWorkoutCard, HabitsTodayCard, TodayCard, NutritionTodayCard, QuickLogCard, SleepCard, VictoryCard, WaterTodayCard, WeekCard, WorkoutCard } from '@/features/home/components/HomeCards';
import { visibleCards, type HomeCardId } from '@/features/home/domain/homeCards';
import { useHomeLayoutStore } from '@/features/home/state/homeLayoutStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';

function greetingKey(hour: number) {
  if (hour < 13) return 'home.greetingMorning' as const;
  if (hour < 20) return 'home.greetingAfternoon' as const;
  return 'home.greetingEvening' as const;
}

const CARDS: Record<HomeCardId, () => ReactElement> = {
  today: TodayCard,
  workout: WorkoutCard,
  nutrition: NutritionTodayCard,
  water: WaterTodayCard,
  habits: HabitsTodayCard,
  sleep: SleepCard,
  quickLog: QuickLogCard,
  week: WeekCard,
  victory: VictoryCard,
  lastWorkout: LastWorkoutCard,
};

/** Home: today at a glance. Every card shows real data or a clear empty state; order and visibility are the user's. */
export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const name = useSettingsStore((s) => s.displayName);
  const layout = useHomeLayoutStore((s) => s.layout);

  const greeting = `${t(greetingKey(new Date().getHours()))}, ${name.trim() || t('home.greetingFallbackName')}`;

  return (
    <TabScreen title={greeting} eyebrow={SLOGAN}>
      <AppText variant="body" tone="secondary" style={{ marginTop: -spacing.sm, marginBottom: spacing.xl }}>
        {messageOfTheDay(i18n.language)}
      </AppText>
      <View style={{ gap: spacing.lg }}>
        {visibleCards(layout).map((id, i) => {
          const Card = CARDS[id];
          return (
            <FadeIn key={id} delay={Math.min(i, 5) * 60}>
              <Card />
            </FadeIn>
          );
        })}
      </View>
      <ListGroup style={{ marginTop: spacing.xl }}>
        <FeatureRow icon="options-outline" title={t('home.customize')} description={t('home.customizeDesc')} onPress={() => router.push('/home-cards')} />
      </ListGroup>
    </TabScreen>
  );
}
