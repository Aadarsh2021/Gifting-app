export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000',
  LIVEKIT_URL: process.env.EXPO_PUBLIC_LIVEKIT_URL || 'ws://localhost:7880',
  SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
} as const;
