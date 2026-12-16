import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Chip, TextField } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { FOLDER_NAME_MAX, folderKey } from '../domain/folders';

/** Folder of a routine: pick an existing one, none, or type a new name. */
export function FolderPicker({ value, existing, onChange }: { value: string; existing: string[]; onChange: (folder: string) => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const current = folderKey(value);
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={t('routineFolders.field')}
        value={value}
        onChangeText={onChange}
        placeholder={t('routineFolders.placeholder')}
        maxLength={FOLDER_NAME_MAX}
        returnKeyType="done"
      />
      {existing.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('routineFolders.existing')}>
          <Chip label={t('routineFolders.none')} selected={current === ''} onPress={() => onChange('')} />
          {existing.map((f) => (
            <Chip key={f} label={f} selected={current === folderKey(f)} onPress={() => onChange(f)} />
          ))}
        </View>
      ) : (
        <AppText variant="caption" tone="secondary">
          {t('routineFolders.hint')}
        </AppText>
      )}
    </View>
  );
}
