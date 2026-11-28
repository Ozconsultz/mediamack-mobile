import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useServer } from '@/context/ServerContext';
import { radius, spacing, useAppTheme } from '@/theme';

type AdsModule = typeof import('react-native-google-mobile-ads');

/**
 * Native AdMob slot. The module is loaded only after the website supplies an
 * enabled ads config with a real unit ID, so a missing/native-incompatible ads
 * module can never crash the app at startup while ads are disabled.
 */
export function AdSlot({
  label = 'Sponsored',
  height = 76,
  style,
}: {
  label?: string;
  height?: number;
  style?: object;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const { capabilities } = useServer();
  const ads = capabilities.config?.ads as
    | { enabled?: boolean; bannerId?: string; nativeId?: string }
    | undefined;
  const adUnitId = String(ads?.bannerId ?? ads?.nativeId ?? '').trim();
  const enabled = Boolean(ads?.enabled && adUnitId);
  const [adsModule, setAdsModule] = useState<AdsModule | null>(null);

  useEffect(() => {
    if (!enabled) return;
    try {
      // Static require keeps Metro happy while still deferring native module
      // evaluation until the feature is actually enabled by the server.
      const loaded = require('react-native-google-mobile-ads') as AdsModule;
      setAdsModule(loaded);
      void Promise.resolve(loaded.default().initialize()).catch(() => undefined);
    } catch {
      setAdsModule(null);
    }
  }, [enabled]);

  if (!enabled || !adsModule) return null;

  const { BannerAd, BannerAdSize } = adsModule;
  const size = height >= 100 ? BannerAdSize.LARGE_BANNER : BannerAdSize.BANNER;

  return (
    <View
      style={[styles.slot, { minHeight: height }, style]}
      accessibilityLabel={`${label} ad space`}
    >
      <BannerAd
        unitId={adUnitId}
        size={size}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdFailedToLoad={() => undefined}
      />
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    slot: {
      justifyContent: 'center',
      backgroundColor: theme.surface,
      borderRadius: radius.md,
      marginVertical: spacing.md,
      overflow: 'hidden',
    },
  });
}
