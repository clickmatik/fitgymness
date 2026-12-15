import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, SegmentedControl } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { isScreenedOut, type Screening } from '../domain/calculator';

type Answer = 'yes' | 'no';
const QUESTIONS: { key: keyof Screening; label: string }[] = [
  { key: 'pregnantOrBreastfeeding', label: 'nutrition.calc.qPregnant' },
  { key: 'eatingDisorderHistory', label: 'nutrition.calc.qEatingDisorder' },
  { key: 'medicalCondition', label: 'nutrition.calc.qMedical' },
];

/** Answers live only in this component's state; only the outcome is reported. */
export function ScreeningCard({ onDone }: { onDone: (screenedOut: boolean) => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [answers, setAnswers] = useState<Partial<Record<keyof Screening, Answer>>>({});
  const complete = QUESTIONS.every((q) => answers[q.key] != null);
  return (
    <Card style={{ gap: spacing.lg }}>
      <AppText variant="heading" accessibilityRole="header">
        {t('nutrition.calc.screeningTitle')}
      </AppText>
      <AppText variant="body" tone="secondary">
        {t('nutrition.calc.screeningBody')}
      </AppText>
      {QUESTIONS.map((q) => (
        <View key={q.key} style={{ gap: spacing.sm }}>
          <AppText variant="bodyStrong">{t(q.label)}</AppText>
          <SegmentedControl<Answer | 'unset'>
            accessibilityLabel={t(q.label)}
            value={answers[q.key] ?? 'unset'}
            onChange={(v) => v !== 'unset' && setAnswers((a) => ({ ...a, [q.key]: v }))}
            segments={[
              { value: 'no', label: t('nutrition.calc.no') },
              { value: 'yes', label: t('nutrition.calc.yes') },
            ]}
          />
        </View>
      ))}
      <Button
        label={t('nutrition.calc.continue')}
        disabled={!complete}
        onPress={() =>
          onDone(
            isScreenedOut({
              pregnantOrBreastfeeding: answers.pregnantOrBreastfeeding === 'yes',
              eatingDisorderHistory: answers.eatingDisorderHistory === 'yes',
              medicalCondition: answers.medicalCondition === 'yes',
            }),
          )
        }
      />
    </Card>
  );
}
