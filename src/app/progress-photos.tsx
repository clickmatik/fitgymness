import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { photoUri } from '@/features/photos/data/photoStorage';
import { cleanPhotoNote, comparePair, PHOTO_NOTE_MAX, PHOTO_POSES, photosByDate, toggleSelection, type PhotoPose, type ProgressPhoto } from '@/features/photos/domain/photos';
import { usePhotoStore } from '@/features/photos/state/photoStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

const THUMB = 96;

/**
 * Private progress photos: kept only in the app on this phone, never uploaded, never analysed.
 * Pick two to see them side by side.
 */
export default function ProgressPhotosScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const photos = usePhotoStore((s) => s.photos);
  const loaded = usePhotoStore((s) => s.loaded);
  const refresh = usePhotoStore((s) => s.refresh);
  const add = usePhotoStore((s) => s.add);
  const remove = usePhotoStore((s) => s.remove);
  const [picked, setPicked] = useState<string | null>(null);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const longDate = (key: string) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${key}T12:00:00`));

  const pick = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return notify(t('photos.permissionTitle'), t('photos.permissionBody'));
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsEditing: false, exif: false };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets[0]) return;
      setPicked(result.assets[0].uri);
      setNote('');
    } catch {
      notify(t('photos.pickFailed'), t('errors.generic'));
    }
  };

  const save = async () => {
    if (!picked) return;
    const clean = cleanPhotoNote(note);
    if (!clean.ok) return notify(t('photos.noteTooLong'), '');
    setBusy(true);
    const res = await add(picked, localDateKey(new Date()), pose, clean.note);
    setBusy(false);
    if (res.ok) setPicked(null);
    else notify(t('photos.saveFailed'), res.reason === 'limit' ? t('photos.limit') : t('errors.database'));
  };

  const onDelete = async (photo: ProgressPhoto) => {
    const ok = await confirmAsync({ title: t('photos.deleteTitle'), message: t('photos.deleteBody'), confirmLabel: t('photos.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    if (await remove(photo.id)) setSelected((s) => s.filter((x) => x !== photo.id));
    else notify(t('photos.saveFailed'), t('errors.database'));
  };

  const chosen = selected.map((id) => photos.find((p) => p.id === id)).filter((p): p is ProgressPhoto => !!p);
  const pair = chosen.length === 2 ? comparePair(chosen[0] as ProgressPhoto, chosen[1] as ProgressPhoto) : null;
  const one = chosen.length === 1 ? (chosen[0] as ProgressPhoto) : null;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="body" tone="secondary">
        {t('photos.intro')}
      </AppText>

      {picked ? (
        <Card style={{ gap: spacing.md }}>
          <Image source={{ uri: picked }} accessibilityLabel={t('photos.previewA11y')} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radii.md }} resizeMode="cover" />
          <AppText variant="caption" tone="secondary">
            {t('photos.poseLabel')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {PHOTO_POSES.map((p) => (
              <Chip key={p} label={t(`photos.pose.${p}`)} selected={pose === p} onPress={() => setPose(p)} />
            ))}
          </View>
          <TextField label={t('photos.note')} value={note} onChangeText={setNote} maxLength={PHOTO_NOTE_MAX} placeholder={t('photos.notePlaceholder')} />
          <Button label={t('photos.save')} icon="lock-closed-outline" loading={busy} onPress={() => void save()} />
          <Button label={t('common.cancel')} variant="ghost" onPress={() => setPicked(null)} />
        </Card>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {Platform.OS !== 'web' ? <Button label={t('photos.takePhoto')} icon="camera-outline" onPress={() => void pick('camera')} /> : null}
          <Button label={t('photos.fromLibrary')} icon="images-outline" variant="secondary" onPress={() => void pick('library')} />
        </View>
      )}

      {pair ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="bodyStrong">{pair.days === 0 ? t('photos.sameDay') : t('photos.compareTitle', { count: pair.days })}</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Big photo={pair.before} />
            <Big photo={pair.after} />
          </View>
          <Button label={t('photos.clearSelection')} variant="ghost" onPress={() => setSelected([])} />
        </Card>
      ) : one ? (
        <Card style={{ gap: spacing.md }}>
          <Big photo={one} />
          <AppText variant="caption" tone="secondary">
            {t('photos.pickAnother')}
          </AppText>
          <Button label={t('photos.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete(one)} />
        </Card>
      ) : null}

      {loaded && photos.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('photos.empty')}
          </AppText>
        </Card>
      ) : null}
      {photosByDate(photos).map((g) => (
        <View key={g.date}>
          <SectionHeader title={longDate(g.date)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {g.photos.map((p) => {
              const uri = photoUri(p.fileName);
              const isSel = selected.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSel }}
                  accessibilityLabel={t('photos.selectA11y', { date: longDate(p.takenOn), pose: t(`photos.pose.${p.pose}`) })}
                  onPress={() => setSelected((s) => toggleSelection(s, p.id))}
                  style={{
                    width: THUMB,
                    height: (THUMB * 4) / 3,
                    borderRadius: radii.sm,
                    overflow: 'hidden',
                    borderWidth: isSel ? 3 : 1,
                    borderColor: isSel ? colors.accent : colors.border,
                    backgroundColor: colors.surfaceElevated,
                  }}
                >
                  {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
                  {isSel ? (
                    <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: colors.accent, borderRadius: radii.pill, padding: 2 }}>
                      <Icon name="checkmark" size={14} color={colors.textOnAccent} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <AppText variant="caption" tone="tertiary">
        {t('photos.privacy')}
      </AppText>
    </StackScreen>
  );
}

/** One photo, large, with its date, pose and note. */
function Big({ photo }: { photo: ProgressPhoto }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const longDate = (key: string) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${key}T12:00:00`));
  const uri = photoUri(photo.fileName);
  return (
    <View style={{ flex: 1, gap: spacing.xs }}>
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityLabel={t('photos.photoA11y', { date: longDate(photo.takenOn), pose: t(`photos.pose.${photo.pose}`) })}
          style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radii.md, backgroundColor: colors.surfaceElevated }}
          resizeMode="cover"
        />
      ) : (
        <View style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radii.md, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="caption" tone="secondary">
            {t('photos.missingFile')}
          </AppText>
        </View>
      )}
      <AppText variant="caption" tone="secondary">
        {`${longDate(photo.takenOn)} · ${t(`photos.pose.${photo.pose}`)}`}
      </AppText>
      {photo.note ? <AppText variant="caption">{photo.note}</AppText> : null}
    </View>
  );
}
