import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { type IconName } from './Icon';
import { IconBadge } from './IconBadge';

/** Friendly empty state: icon, short title, one line of guidance and an optional real action. */
export function EmptyState({ icon, title, body, action, compact }: { icon: IconName; title?: string; body: string; action?: ReactNode; compact?: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: compact ? 'flex-start' : 'center', gap: spacing.md, paddingVertical: compact ? 0 : spacing.lg }}>
      <View style={{ flexDirection: compact ? 'row' : 'column', alignItems: 'center', gap: spacing.md }}>
        <IconBadge icon={icon} tone="accent" size={compact ? 40 : 52} />
        <View style={{ gap: 2, flex: compact ? 1 : undefined, alignItems: compact ? 'flex-start' : 'center' }}>
          {title ? (
            <AppText variant="heading" align={compact ? 'left' : 'center'}>
              {title}
            </AppText>
          ) : null}
          <AppText variant="body" tone="secondary" align={compact ? 'left' : 'center'}>
            {body}
          </AppText>
        </View>
      </View>
      {action ? <View style={{ alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}
