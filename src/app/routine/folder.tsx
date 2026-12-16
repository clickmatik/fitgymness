import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Icon, StackScreen, TextField } from '@/components/ui';
import { FOLDER_NAME_MAX, folderKey, folderNames, normalizeFolderName } from '@/features/routines/domain/folders';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Rename a routine folder, or take its routines out of it (routines are never deleted here). */
export default function RoutineFolderScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const { name: param } = useLocalSearchParams<{ name?: string }>();
  const original = normalizeFolderName(param ?? '');
  const routines = useRoutineStore((s) => s.routines);
  const renameFolder = useRoutineStore((s) => s.renameFolder);
  const loaded = useRoutineStore((s) => s.loaded);
  const refresh = useRoutineStore((s) => s.refresh);
  useEffect(() => {
    if (!loaded) void refresh();
  }, [loaded, refresh]);
  const [name, setName] = useState(original);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = routines.filter((r) => folderKey(r.folder) === folderKey(original)).length;

  const onSave = async () => {
    const target = normalizeFolderName(name);
    if (!target) return setError(t('routineFolders.errors.required'));
    if (target === original) return router.back();
    // Merging into another existing folder is allowed, but say so.
    const other = folderNames(routines, i18n.language).find((f) => folderKey(f) === folderKey(target) && folderKey(f) !== folderKey(original));
    if (other) {
      const ok = await confirmAsync({
        title: t('routineFolders.mergeTitle'),
        message: t('routineFolders.mergeBody', { from: original, to: other }),
        confirmLabel: t('routineFolders.mergeConfirm'),
        cancelLabel: t('common.cancel'),
      });
      if (!ok) return;
    }
    setBusy(true);
    const done = await renameFolder(original, other ?? target);
    setBusy(false);
    if (!done) return notify(t('routineFolders.saveFailed'), t('errors.database'));
    router.back();
  };

  const onUngroup = async () => {
    const ok = await confirmAsync({
      title: t('routineFolders.ungroupTitle'),
      message: t('routineFolders.ungroupBody', { name: original, count }),
      confirmLabel: t('routineFolders.ungroupConfirm'),
      cancelLabel: t('common.cancel'),
    });
    if (!ok) return;
    setBusy(true);
    const done = await renameFolder(original, '');
    setBusy(false);
    if (!done) return notify(t('routineFolders.saveFailed'), t('errors.database'));
    router.back();
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <Stack.Screen
        options={{
          title: t('routineFolders.title'),
          headerRight: () => <Button label={t('common.save')} loading={busy} disabled={!original} onPress={() => void onSave()} />,
        }}
      />
      {!loaded ? null : !original || count === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('routineFolders.notFound')}
        </AppText>
      ) : (
        <>
          <TextField
            label={t('routineFolders.name')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError(null);
            }}
            maxLength={FOLDER_NAME_MAX}
            error={error}
            returnKeyType="done"
            onSubmitEditing={() => void onSave()}
          />
          <AppText variant="caption" tone="secondary">
            {t('routineFolders.count', { count })}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
            <Icon name="information-circle-outline" size={14} color={colors.textSecondary} />
            <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
              {t('routineFolders.ungroupNote')}
            </AppText>
          </View>
          <Button label={t('routineFolders.ungroup')} icon="folder-open-outline" variant="secondary" disabled={busy} onPress={() => void onUngroup()} />
        </>
      )}
    </StackScreen>
  );
}
