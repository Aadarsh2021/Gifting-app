import Constants from 'expo-constants';

function getDevelopmentHost(): string | null {
  if (!__DEV__) return null;

  const constants = Constants as typeof Constants & {
    expoConfig?: { hostUri?: string } | null;
    manifest2?: {
      extra?: { expoClient?: { hostUri?: string } };
    } | null;
    manifest?: { debuggerHost?: string } | null;
  };

  const hostUri =
    constants.expoConfig?.hostUri ||
    constants.manifest2?.extra?.expoClient?.hostUri ||
    constants.manifest?.debuggerHost;

  if (!hostUri) return null;

  try {
    const hostname = new URL(
      hostUri.includes('://') ? hostUri : `http://${hostUri}`
    ).hostname;

    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0'
    ) {
      return null;
    }

    return hostname;
  } catch {
    return null;
  }
}

const developmentHost = getDevelopmentHost();

const configuredApiUrl =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:4000';

const configuredLiveKitUrl =
  process.env.EXPO_PUBLIC_LIVEKIT_URL || 'ws://10.0.2.2:7880';

console.log('[Indigo Network Config]', {
  developmentHost,
  API_URL: developmentHost
    ? `http://${developmentHost}:4000`
    : configuredApiUrl,
  LIVEKIT_URL: developmentHost
    ? `ws://${developmentHost}:7880`
    : configuredLiveKitUrl,
});

export const ENV = {
  API_URL: developmentHost
    ? `http://${developmentHost}:4000`
    : configuredApiUrl,

  LIVEKIT_URL: developmentHost
    ? `ws://${developmentHost}:7880`
    : configuredLiveKitUrl,

  SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
  GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  CLOUDINARY_CLOUD_NAME: process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || '',
  CLOUDINARY_UPLOAD_PRESET: process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || '',
} as const;
