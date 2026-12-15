export type MobileAppEnv = 'development' | 'staging' | 'production';

export interface MobileEnvInput {
  appEnv?: string;
  isDev?: boolean;
  developmentHost?: string | null;
  apiUrl?: string;
  livekitUrl?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  googleWebClientId?: string;
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
}

export interface ResolvedMobileEnv {
  APP_ENV: MobileAppEnv;
  API_URL: string;
  LIVEKIT_URL: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  GOOGLE_WEB_CLIENT_ID: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_UPLOAD_PRESET: string;
}

const PLACEHOLDER_HOSTS = new Set([
  'your-project.supabase.co',
  'rtc.yourdomain.com',
  'api.yourdomain.com',
  'example.com',
]);

export function resolveMobileAppEnv(rawAppEnv?: string, isDev = false): MobileAppEnv {
  const normalized = (rawAppEnv || '').trim().toLowerCase();
  if (normalized === 'staging' || normalized === 'preview') return 'staging';
  if (normalized === 'production' || normalized === 'prod') return 'production';
  if (normalized === 'development' || normalized === 'dev') return 'development';
  return isDev ? 'development' : 'production';
}

function assertHttpsOrWssUrl(
  name: string,
  rawValue: string | undefined,
  expectedProtocol: 'https:' | 'wss:',
  appEnv: MobileAppEnv,
): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    throw new Error(`[Indigo Env] ${name} is required in ${appEnv} builds`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`[Indigo Env] ${name} must be a valid URL in ${appEnv} builds`);
  }
  if (parsed.protocol !== expectedProtocol) {
    throw new Error(
      `[Indigo Env] ${name} must use ${expectedProtocol}// in ${appEnv} builds (received ${parsed.protocol}//)`,
    );
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '10.0.2.2' ||
    host === '0.0.0.0' ||
    PLACEHOLDER_HOSTS.has(host)
  ) {
    throw new Error(`[Indigo Env] ${name} cannot point to local or placeholder host (${host}) in ${appEnv}`);
  }
  return trimmed.replace(/\/+$/, '');
}

export function resolveAndValidateMobileEnv(input: MobileEnvInput): ResolvedMobileEnv {
  const appEnv = resolveMobileAppEnv(input.appEnv, Boolean(input.isDev));

  if (appEnv === 'development') {
    const devHost = input.developmentHost?.trim() || null;
    const configuredApiUrl = input.apiUrl?.trim() || 'http://10.0.2.2:4000';
    const configuredLiveKitUrl = input.livekitUrl?.trim() || 'ws://10.0.2.2:7880';

    return {
      APP_ENV: appEnv,
      API_URL: devHost ? `http://${devHost}:4000` : configuredApiUrl,
      LIVEKIT_URL: devHost ? `ws://${devHost}:7880` : configuredLiveKitUrl,
      SUPABASE_URL: (input.supabaseUrl || '').trim(),
      SUPABASE_ANON_KEY: (input.supabaseAnonKey || '').trim(),
      GOOGLE_WEB_CLIENT_ID: (input.googleWebClientId || '').trim(),
      CLOUDINARY_CLOUD_NAME: (input.cloudinaryCloudName || '').trim(),
      CLOUDINARY_UPLOAD_PRESET: (input.cloudinaryUploadPreset || '').trim(),
    };
  }

  const apiUrl = assertHttpsOrWssUrl('EXPO_PUBLIC_API_URL', input.apiUrl, 'https:', appEnv);
  const livekitUrl = assertHttpsOrWssUrl(
    'EXPO_PUBLIC_LIVEKIT_URL',
    input.livekitUrl,
    'wss:',
    appEnv,
  );
  const supabaseUrl = assertHttpsOrWssUrl(
    'EXPO_PUBLIC_SUPABASE_URL',
    input.supabaseUrl,
    'https:',
    appEnv,
  );
  const supabaseAnonKey = (input.supabaseAnonKey || '').trim();
  if (!supabaseAnonKey || /your-anon-key|placeholder/i.test(supabaseAnonKey)) {
    throw new Error(`[Indigo Env] EXPO_PUBLIC_SUPABASE_ANON_KEY is required in ${appEnv} builds`);
  }

  return {
    APP_ENV: appEnv,
    API_URL: apiUrl,
    LIVEKIT_URL: livekitUrl,
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: supabaseAnonKey,
    GOOGLE_WEB_CLIENT_ID: (input.googleWebClientId || '').trim(),
    CLOUDINARY_CLOUD_NAME: (input.cloudinaryCloudName || '').trim(),
    CLOUDINARY_UPLOAD_PRESET: (input.cloudinaryUploadPreset || '').trim(),
  };
}
