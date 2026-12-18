import Constants from 'expo-constants';
import { resolveAndValidateMobileEnv } from './envValidation';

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
      hostUri.includes('://') ? hostUri : `http://${hostUri}`,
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

export const ENV = resolveAndValidateMobileEnv({
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
  isDev: __DEV__,
  developmentHost,
  apiUrl: process.env.EXPO_PUBLIC_API_URL,
  livekitUrl: process.env.EXPO_PUBLIC_LIVEKIT_URL,
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  cloudinaryCloudName: process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME,
  cloudinaryUploadPreset: process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET,
});

console.log('[Indigo Network Config]', {
  APP_ENV: ENV.APP_ENV,
  developmentHost,
  API_URL: ENV.API_URL,
  LIVEKIT_URL: ENV.LIVEKIT_URL,
});
