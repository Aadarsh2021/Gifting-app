import { ENV } from '../config/env';
import { UserProfile } from '../store/useAppStore';

const REQUEST_TIMEOUT_MS = 2500;

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveKitToken(params: {
  roomId: string;
  userId: string;
  userName: string;
  canPublish: boolean;
}): Promise<string> {
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/livekit/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(`LiveKit token request failed (${res.status})`);
  }

  const data = (await res.json()) as { token: string };
  return data.token;
}

export async function authenticateUnified(params: {
  identifier: string;
  method: 'OTP' | 'Google' | 'Apple';
}): Promise<{ isNewUser: boolean; user: UserProfile }> {
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/auth/continue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(`Auth failed (${res.status})`);
  }

  return (await res.json()) as { isNewUser: boolean; user: UserProfile };
}

export async function updateDisplayName(params: {
  identifier: string;
  name: string;
}): Promise<{ user: UserProfile }> {
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/auth/name`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(`Name update failed (${res.status})`);
  }

  return (await res.json()) as { user: UserProfile };
}
