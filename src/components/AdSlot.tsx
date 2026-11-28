import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import mobileAds, {
  BannerAd,
  BannerAdSize,
  type RequestOptions,
} from 'react-native-google-mobile-ads';
import { useServer } from '@/context/ServerContext';
import { radius, spacing, useAppTheme } from '@/theme';

/**
 * Real native AdMob banner slot. Nothing renders until the website supplies
 * an enabled ads config and a concrete ad unit ID. No WebView or ad scripts.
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

  useEffect(() => {
    if (!enabled) return;
    try {
      void Promise.resolve(mobileAds().initialize()).catch(() => undefined);
    } catch {
      // Native ads are unavailable in Expo Go or before a native rebuild.
    }
  }, [enabled]);

  if (!enabled) return null;

  const size = height >= 100 ? BannerAdSize.LARGE_BANNER : BannerAdSize.BANNER;
  const requestOptions: RequestOptions = {
    requestNonPersonalizedAdsOnly: true,
  };

  return (
    <View
      style={[styles.slot, { minHeight: height }, style]}
      accessibilityLabel={`${label} ad space`}
    >
      <BannerAd
        unitId={adUnitId}
        size={size}
        requestOptions={requestOptions}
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
