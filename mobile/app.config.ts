import type { ConfigContext, ExpoConfig } from 'expo/config';
import { resolveAndValidateMobileEnv, resolveMobileAppEnv } from './src/config/envValidation';

export default ({ config }: ConfigContext): ExpoConfig => {
  const buildProfile = (process.env.EAS_BUILD_PROFILE || '').trim().toLowerCase();
  const appEnv = resolveMobileAppEnv(
    process.env.EXPO_PUBLIC_APP_ENV || buildProfile || 'development',
    buildProfile === 'development',
  );
  const allowCleartext = appEnv === 'development';

  if (
    process.env.EAS_BUILD === 'true' &&
    (appEnv === 'staging' || appEnv === 'production')
  ) {
    resolveAndValidateMobileEnv({
      appEnv,
      isDev: false,
      apiUrl: process.env.EXPO_PUBLIC_API_URL,
      livekitUrl: process.env.EXPO_PUBLIC_LIVEKIT_URL,
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      cloudinaryCloudName: process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME,
      cloudinaryUploadPreset: process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET,
    });
  }

  const plugins = (config.plugins ?? []).map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
      const opts = (plugin[1] ?? {}) as Record<string, any>;
      return [
        'expo-build-properties',
        {
          ...opts,
          android: {
            ...(opts.android ?? {}),
            usesCleartextTraffic: allowCleartext,
          },
        },
      ] as [string, any];
    }
    return plugin;
  });

  return {
    ...config,
    name: config.name ?? 'Indigo',
    slug: config.slug ?? 'lush-voice-party',
    plugins,
  };
};
