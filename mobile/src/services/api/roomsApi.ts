import type { Room } from '../../types';
import { apiJson } from './client';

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

export async function fetchLiveKitTokenDetails(roomId: string): Promise<{
  token: string;
  canPublish: boolean;
  expiresIn: number;
}> {
  const data = await apiJson<{ token: string; canPublish?: boolean; expiresIn?: number }>(
    '/api/livekit/token',
    {
      method: 'POST',
      body: { roomId },
      fallbackError: 'LiveKit token request failed',
    },
  );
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

export function fetchLeaderboardApi(period: 'daily' | 'weekly'): Promise<{
  period: 'daily' | 'weekly';
  topHosts: LeaderboardEntry[];
  topGifters: LeaderboardEntry[];
}> {
  return apiJson(`/api/leaderboard?period=${period}`, {
    auth: false,
    fallbackError: 'Failed to load leaderboard',
  });
}

export function fetchHostStatsApi(): Promise<HostStatsSummary> {
  return apiJson('/api/host/stats', {
    retryOn401: false,
    fallbackError: 'Failed to load host stats',
  });
}

export interface HostHeartbeatResponse {
  totalLiveMinutes: number;
  throttled: boolean;
}

export async function sendHostHeartbeatApi(roomId: string): Promise<HostHeartbeatResponse> {
  const cleanRoomId = typeof roomId === 'string' ? roomId.trim() : '';
  if (!cleanRoomId) {
    throw new Error('roomId is required for host heartbeat');
  }
  return apiJson<HostHeartbeatResponse>('/api/host/heartbeat', {
    method: 'POST',
    body: { roomId: cleanRoomId },
    retryOn401: false,
    fallbackError: 'Host heartbeat failed',
  });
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
  const data = await apiJson<{ room: Room }>('/api/rooms/create', {
    method: 'POST',
    body: params,
    fallbackError: 'Could not create live room',
  });
  return data.room;
}

export async function endRoomApi(roomId: string): Promise<void> {
  await apiJson(`/api/rooms/${encodeURIComponent(roomId)}/end`, {
    method: 'POST',
    fallbackError: 'Could not end live room',
  });
}

export async function endMyLiveRoomsApi(): Promise<void> {
  await apiJson('/api/rooms/end-my-live', {
    method: 'POST',
    retryOn401: false,
    fallbackError: 'Could not end live rooms',
  }).catch(() => undefined);
}
