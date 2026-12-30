const baseConfig = require('./app.json');

/**
 * Flavor-aware Expo config so EAS Update runtimeVersion and channel
 * ALWAYS match the compiled Android Gradle productFlavor:
 *   - ASTRA_FLAVOR=play (default):  runtimeVersion="1.0.1-play",   channel="play-production"
 *   - ASTRA_FLAVOR=direct:          runtimeVersion="1.0.1-direct", channel="direct-preview"
 */
module.exports = () => {
  const rawFlavor = String(process.env.ASTRA_FLAVOR || 'play').toLowerCase();
  const isDirect = rawFlavor === 'direct';
  const appVersion = baseConfig.expo.version || '1.0.1';
  const runtimeVersion = isDirect ? `${appVersion}-direct` : `${appVersion}-play`;
  const otaChannel = isDirect ? 'direct-preview' : 'play-production';

  return {
    ...baseConfig.expo,
    runtimeVersion,
    updates: {
      ...baseConfig.expo.updates,
      enabled: true,
      checkAutomatically: 'ON_ERROR_RECOVERY',
      fallbackToCacheTimeout: 0,
      requestHeaders: {
        'expo-channel-name': otaChannel,
      },
    },
    extra: {
      ...(baseConfig.expo.extra || {}),
      flavor: isDirect ? 'direct' : 'play',
      otaChannel,
      resolvedRuntimeVersion: runtimeVersion,
    },
  };
};
