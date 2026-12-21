import { NativeModules, TurboModuleRegistry } from 'react-native';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ENV } from '../config/env';

const memoryStorage = new Map<string, string>();

const hasNativeAsyncStorage = Boolean(
  (TurboModuleRegistry && TurboModuleRegistry.get('RNCAsyncStorage')) ||
    NativeModules.RNCAsyncStorage ||
    NativeModules.PlatformLocalStorage,
);

const asyncStorageModule = hasNativeAsyncStorage
  ? (require('@react-native-async-storage/async-storage').default as {
      getItem: (key: string) => Promise<string | null>;
      setItem: (key: string, value: string) => Promise<void>;
      removeItem: (key: string) => Promise<void>;
    })
  : null;

const safeStorage = {
  getItem: async (key: string) => {
    if (asyncStorageModule) {
      try {
        return await asyncStorageModule.getItem(key);
      } catch {
        // Fallback to in-memory map
      }
    }
    return memoryStorage.get(key) ?? null;
  },
  setItem: async (key: string, value: string) => {
    memoryStorage.set(key, value);
    if (asyncStorageModule) {
      try {
        await asyncStorageModule.setItem(key, value);
      } catch {
        // Ignore storage write failure in fallback mode
      }
    }
  },
  removeItem: async (key: string) => {
    memoryStorage.delete(key);
    if (asyncStorageModule) {
      try {
        await asyncStorageModule.removeItem(key);
      } catch {
        // Ignore storage remove failure in fallback mode
      }
    }
  },
};

export const isSupabaseReady = Boolean(ENV.SUPABASE_URL && ENV.SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseReady
  ? createClient(ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY, {
      auth: {
        storage: safeStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_REGEX.test(value));
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export const hasNativeGoogleSignin = Boolean(
  (TurboModuleRegistry && TurboModuleRegistry.get('RNGoogleSignin')) ||
    NativeModules.RNGoogleSignin,
);

let googleConfigured = false;

export async function signInWithGoogleNative() {
  if (!supabase) throw new Error('Supabase is not configured');
  if (!hasNativeGoogleSignin || !ENV.GOOGLE_WEB_CLIENT_ID) {
    throw new Error('NATIVE_GOOGLE_UNAVAILABLE');
  }

  const { GoogleSignin } = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: ENV.GOOGLE_WEB_CLIENT_ID,
      offlineAccess: false,
    });
    googleConfigured = true;
  }

  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  await GoogleSignin.signOut().catch(() => {});
  const response = await GoogleSignin.signIn();
  const idToken = response?.data?.idToken;
  if (!idToken) {
    throw new Error('Google sign-in cancelled or no ID token returned');
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  });
  if (error) throw error;
  return data;
}

export async function sendSupabasePhoneOtp(phoneE164: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.auth.signInWithOtp({ phone: phoneE164 });
  if (error) throw error;
}

export async function signInWithEmail(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpWithEmail(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function sendPasswordResetEmail(email: string, redirectTo: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

export async function updateUserPassword(newPassword: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

export async function signOutSupabase() {
  if (!supabase) return;
  await supabase.auth.signOut().catch(() => {});
}

export async function verifySupabasePhoneOtp(phoneE164: string, token: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.auth.verifyOtp({
    phone: phoneE164,
    token,
    type: 'sms',
  });
  if (error) throw error;
  return data;
}

export async function getGoogleOAuthUrl(redirectTo: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error || !data?.url) throw error ?? new Error('Could not start Google sign-in');
  return data.url;
}

export async function completeOAuthFromUrl(url: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const hashPart = url.split('#')[1] ?? '';
  const queryPart = url.split('?')[1]?.split('#')[0] ?? '';
  const params = new URLSearchParams(hashPart || queryPart);

  const oauthError = params.get('error_description') || params.get('error');
  if (oauthError) {
    throw new Error(oauthError);
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const code = params.get('code');

  if (accessToken && refreshToken) {
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return data;
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return data;
  }

  throw new Error('Missing auth tokens in Google callback URL');
}

export async function sendCallBroadcast(
  targetUserId: string,
  event: 'call:incoming' | 'call:accepted' | 'call:rejected' | 'call:ended' | 'call:video-request' | 'call:video-response',
  payload: Record<string, unknown>,
) {
  if (!supabase || !isUuid(targetUserId)) return;
  try {
    const channel = supabase.channel(`user-call-${targetUserId}`);
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        void supabase?.removeChannel(channel);
        resolve();
      }, 3000);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timeout);
          void channel
            .send({ type: 'broadcast', event, payload })
            .finally(() => {
              setTimeout(() => {
                void supabase?.removeChannel(channel);
                resolve();
              }, 250);
            });
        }
      });
    });
  } catch {
    // Socket.io remains primary fallback
  }
}
