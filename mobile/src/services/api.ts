import { ENV } from '../config/env';
import { getSupabaseAccessToken } from './supabase';
import type { UserProfile } from '../store/useAppStore';

const REQUEST_TIMEOUT_MS = 8000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await getSupabaseAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseError(res: Response, fallback: string): Promise<Error> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    return new Error(data.error || data.message || `${fallback} (${res.status})`);
  } catch {
    return new Error(`${fallback} (${res.status})`);
  }
}

export async function fetchLiveKitToken(params: {
  roomId: string;
  userId: string;
  userName: string;
  canPublish: boolean;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/livekit/token`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw await parseError(res, 'LiveKit token request failed');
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
    throw await parseError(res, 'Auth failed');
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
    throw await parseError(res, 'Name update failed');
  }

  return (await res.json()) as { user: UserProfile };
}

export interface PlayGameResponse {
  game: 'Greedy' | 'Dice' | 'Ludo';
  won: boolean;
  bet: number;
  multiplier?: number;
  payout: number;
  landingIdx?: number;
  rolledFace?: number;
  ludoPos?: number[];
  ludoWinnerIdx?: number;
  ludoActive?: boolean;
  coins: number;
}

export async function playRoomGame(params: {
  game: 'Greedy' | 'Dice' | 'Ludo';
  bet: number;
  pick?: number | 'Even' | 'Odd';
  action?: 'play' | 'entry' | 'roll';
  matchId?: string;
  idempotencyKey: string;
}): Promise<PlayGameResponse> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/games/play`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw await parseError(res, 'Game request failed');
  return (await res.json()) as PlayGameResponse;
}

export interface CreateOrderResponse {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  coins: number;
  inrAmount: number;
  checkoutUrl: string;
  mode?: 'razorpay' | 'unavailable';
}

export async function createRazorpayOrder(packId: string): Promise<CreateOrderResponse> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/payments/create-order`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ packId }),
  });
  if (!res.ok) throw await parseError(res, 'Could not create payment order');
  return (await res.json()) as CreateOrderResponse;
}

export async function verifyRazorpayPayment(params: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ status: string; coinsCredited: number; inrAmount: number; coins: number }> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/payments/verify`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw await parseError(res, 'Payment verification failed');
  return (await res.json()) as {
    status: string;
    coinsCredited: number;
    inrAmount: number;
    coins: number;
  };
}

export async function requestUpiPayout(upiId: string): Promise<{
  status: string;
  payoutId: string;
  points: number;
  inrAmount: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/payouts/request`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ upiId }),
  });
  if (!res.ok) throw await parseError(res, 'Payout request failed');
  return (await res.json()) as {
    status: string;
    payoutId: string;
    points: number;
    inrAmount: number;
  };
}

export async function verifySelfieKycApi(): Promise<{ kycStatus: string }> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/kyc/verify`, {
    method: 'POST',
    headers,
  });
  if (!res.ok) throw await parseError(res, 'KYC verification failed');
  return (await res.json()) as { kycStatus: string };
}

export async function deleteAccountApi(): Promise<{ deleted: boolean }> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/account`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) throw await parseError(res, 'Account deletion failed');
  return (await res.json()) as { deleted: boolean };
}

export async function notifyRoomLiveApi(params: {
  roomId: string;
  title: string;
  hostName: string;
}): Promise<void> {
  const headers = await getAuthHeaders();
  await fetchWithTimeout(`${ENV.API_URL}/api/notifications/room-live`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  }).catch(() => undefined);
}

export async function notifyDmApi(params: {
  receiverId: string;
  text: string;
}): Promise<void> {
  const headers = await getAuthHeaders();
  await fetchWithTimeout(`${ENV.API_URL}/api/notifications/dm`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  }).catch(() => undefined);
}

export async function notifyPkInviteApi(params: {
  targetUserId?: string;
  targetName: string;
  roomId: string;
  roomTitle: string;
}): Promise<void> {
  const headers = await getAuthHeaders();
  await fetchWithTimeout(`${ENV.API_URL}/api/notifications/pk-invite`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  }).catch(() => undefined);
}
