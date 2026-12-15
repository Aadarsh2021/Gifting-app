import { ENV } from '../config/env';
import { getSupabaseAccessToken, supabase } from './supabase';
import type { UserProfile } from '../store/useAppStore';
import type { Room } from '../types';

const REQUEST_TIMEOUT_MS = 15000;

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

async function fetchWithAuthRetry(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  let res = await fetchWithTimeout(url, options, timeoutMs);
  if (res.status === 401) {
    console.log('[API] Token expired. Refreshing session...');
    if (supabase) {
      await supabase.auth.refreshSession();
      const newHeaders = await getAuthHeaders();
      res = await fetchWithTimeout(
        url,
        { ...options, headers: { ...options.headers, ...newHeaders } },
        timeoutMs
      );
    }
  }
  return res;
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

export async function fetchLiveKitTokenDetails(roomId: string): Promise<{
  token: string;
  canPublish: boolean;
  expiresIn: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/livekit/token`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ roomId }),
  });

  if (!res.ok) {
    throw await parseError(res, 'LiveKit token request failed');
  }

  const data = (await res.json()) as {
    token: string;
    canPublish?: boolean;
    expiresIn?: number;
  };
  return {
    token: data.token,
    canPublish: Boolean(data.canPublish),
    expiresIn: typeof data.expiresIn === 'number' ? data.expiresIn : 900,
  };
}

export async function fetchLiveKitToken(params: {
  roomId: string;
  userId?: string;
  userName?: string;
  canPublish?: boolean;
}): Promise<string> {
  const data = await fetchLiveKitTokenDetails(params.roomId);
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

// ═══════════════════════════════════════════════════
// GAMES DISABLED — v1 launch scope
// Re-enable with backend game endpoints in v2
// ═══════════════════════════════════════════════════
// export async function playRoomGame(params: {
//   game: 'Greedy' | 'Dice' | 'Ludo';
//   bet: number;
//   pick?: number | 'Even' | 'Odd';
//   action?: 'play' | 'entry' | 'roll';
//   matchId?: string;
//   idempotencyKey: string;
// }): Promise<PlayGameResponse> {
//   const headers = await getAuthHeaders();
//   const res = await fetchWithTimeout(`${ENV.API_URL}/api/games/play`, {
//     method: 'POST',
//     headers,
//     body: JSON.stringify(params),
//   });
//   if (!res.ok) throw await parseError(res, 'Game request failed');
//   return (await res.json()) as PlayGameResponse;
// }

export interface GameProviderCatalog {
  provider: string;
  configured: boolean;
  mode: 'webview';
  currency: 'COINS';
  games: { code: string; name: string; format: string }[];
  note?: string;
}

export interface GameProviderLaunch {
  provider: string;
  sessionId: string;
  gameCode: string;
  mode: 'real' | 'demo';
  launchUrl: string;
  signature: string;
  expiresInSec: number;
}

// export async function getGameProviderCatalog(): Promise<GameProviderCatalog> {
//   const res = await fetchWithTimeout(`${ENV.API_URL}/api/games/provider/catalog`, {
//     method: 'GET',
//     headers: { 'Content-Type': 'application/json' },
//   });
//   if (!res.ok) throw await parseError(res, 'Game provider catalog failed');
//   return (await res.json()) as GameProviderCatalog;
// }
//
// export async function launchGameProviderSession(params: {
//   roomId?: string;
//   gameCode: string;
//   mode?: 'real' | 'demo';
//   userName?: string;
//   returnUrl?: string;
// }): Promise<GameProviderLaunch> {
//   const headers = await getAuthHeaders();
//   const res = await fetchWithTimeout(`${ENV.API_URL}/api/games/provider/launch`, {
//     method: 'POST',
//     headers,
//     body: JSON.stringify(params),
//   });
//   if (!res.ok) throw await parseError(res, 'Game provider launch failed');
//   return (await res.json()) as GameProviderLaunch;
// }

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
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/payments/create-order`, {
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
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/payments/verify`, {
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
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/payouts/request`, {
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

export interface DailyTaskItem {
  id: 'join_room' | 'send_gift' | 'post_moment';
  title: string;
  reward: number;
  target: number;
  claimedToday: boolean;
}

export async function fetchRewardsStatusApi(): Promise<{
  checkInStreak: number;
  checkedInToday: boolean;
  tasks: DailyTaskItem[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/rewards/status`, { headers });
  if (!res.ok) throw await parseError(res, 'Failed to fetch rewards status');
  return (await res.json()) as {
    checkInStreak: number;
    checkedInToday: boolean;
    tasks: DailyTaskItem[];
  };
}

export async function claimDailyCheckInApi(): Promise<{
  reward: number;
  checkInStreak: number;
  checkedInToday: boolean;
  coins: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/rewards/checkin`, {
    method: 'POST',
    headers,
  });
  if (!res.ok) throw await parseError(res, 'Check-in failed');
  return (await res.json()) as {
    reward: number;
    checkInStreak: number;
    checkedInToday: boolean;
    coins: number;
  };
}

export async function claimDailyTaskApi(taskId: string): Promise<{
  taskId: string;
  reward: number;
  coins: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/rewards/task`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ taskId }),
  });
  if (!res.ok) throw await parseError(res, 'Task reward claim failed');
  return (await res.json()) as { taskId: string; reward: number; coins: number };
}

export interface LeaderboardEntry {
  id: string;
  uid: number;
  name: string;
  avatar: string;
  wealthXp: number;
  charmXp: number;
  isVip: boolean;
  score: number;
}

export async function fetchLeaderboardApi(period: 'daily' | 'weekly'): Promise<{
  period: 'daily' | 'weekly';
  topHosts: LeaderboardEntry[];
  topGifters: LeaderboardEntry[];
}> {
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/leaderboard?period=${period}`, {});
  if (!res.ok) throw await parseError(res, 'Failed to load leaderboard');
  return (await res.json()) as {
    period: 'daily' | 'weekly';
    topHosts: LeaderboardEntry[];
    topGifters: LeaderboardEntry[];
  };
}

export interface HostStatsSummary {
  points: number;
  estimatedInr: number;
  charmXp: number;
  totalLiveMinutes: number;
  todayDiamonds: number;
  totalDiamonds: number;
  totalGiftsCount: number;
  activeRoomsCount: number;
  totalRoomsHosted: number;
}

export async function fetchHostStatsApi(): Promise<HostStatsSummary> {
  const headers = await getAuthHeaders();
  const res = await fetchWithTimeout(`${ENV.API_URL}/api/host/stats`, { headers });
  if (!res.ok) throw await parseError(res, 'Failed to load host stats');
  return (await res.json()) as HostStatsSummary;
}

export async function sendHostHeartbeatApi(): Promise<void> {
  const headers = await getAuthHeaders();
  await fetchWithTimeout(`${ENV.API_URL}/api/host/heartbeat`, {
    method: 'POST',
    headers,
  }).catch(() => undefined);
}

export async function createRoomApi(params: {
  title: string;
  category: string;
  language: string;
  mode?: 'voice' | 'video';
  videoLayout?: string;
  maxSeats: number;
  isFamilyOnly: boolean;
  coverUrl?: string;
}): Promise<Room> {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/rooms/create`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw await parseError(res, 'Could not create live room');
  const data = (await res.json()) as { room: Room };
  return data.room;
}

export async function endRoomApi(roomId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(
    `${ENV.API_URL}/api/rooms/${encodeURIComponent(roomId)}/end`,
    {
      method: 'POST',
      headers,
    },
  );
  if (!res.ok) throw await parseError(res, 'Could not end live room');
}

export async function endMyLiveRoomsApi(): Promise<void> {
  const headers = await getAuthHeaders();
  await fetchWithTimeout(`${ENV.API_URL}/api/rooms/end-my-live`, {
    method: 'POST',
    headers,
  }).catch(() => undefined);
}

export async function buyVipTierApi(tier: number, days: number) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/economy/vip/purchase`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tier, days }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to purchase VIP');
  return await res.json();
}

export async function claimVanityIdApi(vanityUid: number) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/economy/vanity/claim`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ vanityUid }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to claim Vanity ID');
  return await res.json();
}

export async function equipWardrobeItemApi(
  itemType: 'frame' | 'ride' | 'chat_bubble' | 'mic_wave',
  itemKey: string,
  isUnlock: boolean,
) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/economy/wardrobe/equip`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ itemType, itemKey, isUnlock }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to equip wardrobe item');
  return (await res.json()) as { status: string; coins: number; equipped: string; itemType: string };
}

export async function createCpBondApi(partnerId: string, partnerName: string, ringName: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/economy/cp/create`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ partnerId, partnerName, ringName }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to create CP bond');
  return (await res.json()) as { status: string; coins: number; cp: { partnerId: string; ringName: string; level: number } };
}

export async function redeemReferralApi(code: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/economy/referral/redeem`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to redeem referral code');
  return (await res.json()) as { status: string; coins: number; bonus: number };
}

export interface CreateMomentParams {
  content?: string;
  mediaUrl?: string;
  audioUrl?: string;
  authorName?: string;
  authorAvatar?: string;
}

export async function createMomentApi(params: CreateMomentParams): Promise<{
  ok: boolean;
  moment: {
    id: string;
    user_id: string;
    author_name?: string;
    author_avatar?: string;
    content: string;
    media_url?: string;
    audio_url?: string;
    likes_count: number;
    created_at: string;
  };
}> {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/moments/create`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw await parseError(res, 'Could not create moment');
  return (await res.json()) as {
    ok: boolean;
    moment: {
      id: string;
      user_id: string;
      author_name?: string;
      author_avatar?: string;
      content: string;
      media_url?: string;
      audio_url?: string;
      likes_count: number;
      created_at: string;
    };
  };
}

export async function followUserApi(targetUserId: string, targetName?: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/social/follow`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetUserId, targetName }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to follow user');
  return (await res.json()) as { ok: boolean };
}

export async function unfollowUserApi(targetUserId: string, targetName?: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/social/unfollow`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetUserId, targetName }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to unfollow user');
  return (await res.json()) as { ok: boolean };
}

export async function blockUserApi(targetUserId: string, targetName?: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/social/block`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetUserId, targetName }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to block user');
  return (await res.json()) as { ok: boolean };
}

export async function unblockUserApi(targetUserId: string, targetName?: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/social/unblock`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetUserId, targetName }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to unblock user');
  return (await res.json()) as { ok: boolean };
}

export async function reportContentApi(params: {
  targetUserId?: string;
  targetName?: string;
  roomId?: string;
  reason: string;
  details?: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/social/report`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw await parseError(res, 'Failed to submit report');
  return (await res.json()) as { ok: boolean; reportId: string };
}

export async function sendDmApi(receiverId: string, text: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/chat/send-dm`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ receiverId, text }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to send message');
  return (await res.json()) as { ok: boolean; message: any };
}

export async function markDmReadApi(senderId: string) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/chat/mark-read`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ senderId }),
  });
  if (!res.ok) throw await parseError(res, 'Failed to mark messages read');
  return (await res.json()) as { ok: boolean };
}

export async function updateProfileApi(patch: {
  name?: string;
  language?: string;
  city?: string;
  avatar?: string;
  gender?: 'Male' | 'Female' | 'Other';
}) {
  const headers = await getAuthHeaders();
  const res = await fetchWithAuthRetry(`${ENV.API_URL}/api/profile/update`, {
    method: 'POST',
    headers,
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw await parseError(res, 'Failed to update profile');
  return (await res.json()) as { ok: boolean; user: any };
}
