const { expo } = require('./app.json');

/**
 * AdMob app IDs come from EAS/build environment, never from the client bundle.
 * Google's test IDs are used only when no real ID is configured.
 */
const androidAppId =
  process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID ||
  process.env.EXPO_PUBLIC_ADMOB_APP_ID ||
  'ca-app-pub-3940256099942544~3347511713';
const iosAppId =
  process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID ||
  'ca-app-pub-3940256099942544~1458002511';

module.exports = {
  ...expo,
  plugins: [
    ...(expo.plugins ?? []),
    [
      'react-native-google-mobile-ads',
      {
        androidAppId,
        iosAppId,
      },
    ],
  ],
};
