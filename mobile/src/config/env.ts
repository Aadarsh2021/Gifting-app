export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:4000',
  LIVEKIT_URL: process.env.EXPO_PUBLIC_LIVEKIT_URL || 'ws://10.0.2.2:7880',
  SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
  GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
} as const;
