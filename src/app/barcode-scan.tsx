import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, StackScreen, TextField } from '@/components/ui';
import { useFoodSearchStore, type BarcodeLookupStatus } from '@/features/nutrition/state/foodSearchStore';
import { useTheme } from '@/theme/ThemeProvider';

/** Food packaging codes only (no QR: nothing else is ever read). */
const FOOD_BARCODES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];
const OFF_HOME = 'https://world.openfoodfacts.org';

export default function BarcodeScanScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const lookup = useFoodSearchStore((s) => s.lookup);
  const status = useFoodSearchStore((s) => s.lookupStatus);
  const resetLookup = useFoodSearchStore((s) => s.resetLookup);
  const [manual, setManual] = useState('');
  const [paused, setPaused] = useState(false);
  // The camera reports the same code many times per second: handle one at a time.
  const busy = useRef(false);
  const cameraAvailable = Platform.OS !== 'web';

  const openEntry = (withPick: boolean) => {
    if (params.date) {
      router.replace({ pathname: '/diary-entry', params: { date: params.date, meal: params.meal ?? 'breakfast', ...(withPick ? { fromSearch: '1' } : {}) } });
    } else router.back();
  };

  const run = async (raw: string) => {
    if (busy.current) return;
    busy.current = true;
    setPaused(true);
    const product = await lookup(raw, i18n.language);
    busy.current = false;
    if (product) openEntry(true);
  };

  const onScanned = (result: BarcodeScanningResult) => void run(result.data);
  const scanAgain = () => {
    resetLookup();
    setPaused(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen>
        {cameraAvailable ? (
          <CameraArea paused={paused || status.kind === 'loading'} onScanned={onScanned} />
        ) : (
          <AppText variant="body" tone="secondary">
            {t('nutrition.barcodeScan.webNote')}
          </AppText>
        )}

        <View accessibilityLiveRegion="polite" style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <StatusLine status={status} />
          {status.kind === 'error' && (status.error === 'notFound' || status.error === 'noData') ? (
            <Button label={t('nutrition.barcodeScan.addManually')} variant="secondary" icon="create-outline" onPress={() => openEntry(false)} />
          ) : null}
          {cameraAvailable && paused && status.kind !== 'loading' ? (
            <Button label={t('nutrition.barcodeScan.scanAgain')} variant="secondary" icon="scan-outline" onPress={scanAgain} />
          ) : null}
        </View>

        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <TextField
            label={t('nutrition.barcodeScan.manualLabel')}
            placeholder="8410000000000"
            value={manual}
            onChangeText={(v) => setManual(v.replace(/[^\d\s-]/g, ''))}
            keyboardType="number-pad"
            returnKeyType="search"
            onSubmitEditing={() => void run(manual)}
            maxLength={20}
          />
          <Button
            label={t('nutrition.barcodeScan.manualButton')}
            icon="search-outline"
            fullWidth
            disabled={manual.replace(/\D/g, '').length < 8 || status.kind === 'loading'}
            onPress={() => void run(manual)}
          />
          <AppText variant="caption" tone="secondary">
            {t('nutrition.barcodeScan.privacyNote')}
          </AppText>
        </View>

        <Card style={{ marginTop: spacing.xl, gap: spacing.xs }}>
          <AppText variant="caption" tone="secondary">
            {t('nutrition.foodSearch.attribution')}
          </AppText>
          <Button label={t('nutrition.foodSearch.offLink')} variant="ghost" icon="open-outline" onPress={() => void Linking.openURL(OFF_HOME)} />
        </Card>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}

function CameraArea({ paused, onScanned }: { paused: boolean; onScanned: (r: BarcodeScanningResult) => void }) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return <ActivityIndicator color={colors.accentText} />;
  }
  if (!permission.granted) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="bodyStrong">{t('nutrition.barcodeScan.permissionTitle')}</AppText>
        <AppText variant="caption" tone="secondary">
          {permission.canAskAgain ? t('nutrition.barcodeScan.permissionBody') : t('nutrition.barcodeScan.permissionDenied')}
        </AppText>
        {permission.canAskAgain ? (
          <Button label={t('nutrition.barcodeScan.allowCamera')} icon="camera-outline" onPress={() => void requestPermission()} />
        ) : (
          <Button label={t('settings.openSystemSettings')} icon="settings-outline" variant="secondary" onPress={() => void Linking.openSettings()} />
        )}
      </Card>
    );
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        accessible
        accessibilityLabel={t('nutrition.barcodeScan.viewfinder')}
        style={{ height: 280, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.surfaceElevated }}
      >
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: FOOD_BARCODES }}
          onBarcodeScanned={paused ? undefined : onScanned}
        />
      </View>
      <AppText variant="caption" tone="secondary" align="center">
        {t('nutrition.barcodeScan.hint')}
      </AppText>
    </View>
  );
}

function StatusLine({ status }: { status: BarcodeLookupStatus }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  switch (status.kind) {
    case 'loading':
      return (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accentText} />
          <AppText variant="body" tone="secondary">
            {t('nutrition.barcodeScan.loading', { code: status.code })}
          </AppText>
        </View>
      );
    case 'invalid':
      return (
        <AppText variant="body" tone="warning">
          {t('nutrition.barcodeScan.invalid')}
        </AppText>
      );
    case 'throttled':
      return (
        <AppText variant="body" tone="warning">
          {t('nutrition.barcodeScan.throttled', { seconds: status.retryInSeconds })}
        </AppText>
      );
    case 'error':
      return (
        <AppText variant="body" tone="warning">
          {status.error === 'notFound' || status.error === 'noData'
            ? t(`nutrition.barcodeScan.${status.error}`, { code: status.code })
            : t(`nutrition.foodSearch.errors.${status.error}`)}
        </AppText>
      );
    default:
      return null;
  }
}
