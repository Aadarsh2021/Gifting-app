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

export function resolveMobileAppEnv(rawAppEnv?: string, isDev?: boolean): MobileAppEnv;
export function resolveAndValidateMobileEnv(input: MobileEnvInput): ResolvedMobileEnv;
