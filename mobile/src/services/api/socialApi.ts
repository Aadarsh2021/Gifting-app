import { apiJson } from './client';

export interface CreateMomentParams {
  content?: string;
  mediaUrl?: string;
  audioUrl?: string;
  authorName?: string;
  authorAvatar?: string;
}

export async function notifyRoomLiveApi(params: {
  roomId: string;
  title: string;
  hostName: string;
}): Promise<void> {
  await apiJson('/api/notifications/room-live', {
    method: 'POST',
    retryOn401: false,
    body: params,
    fallbackError: 'Notification failed',
  }).catch(() => undefined);
}

export async function notifyDmApi(params: {
  receiverId: string;
  text: string;
}): Promise<void> {
  await apiJson('/api/notifications/dm', {
    method: 'POST',
    retryOn401: false,
    body: params,
    fallbackError: 'Notification failed',
  }).catch(() => undefined);
}

export async function notifyPkInviteApi(params: {
  targetUserId?: string;
  targetName: string;
  roomId: string;
  roomTitle: string;
}): Promise<void> {
  await apiJson('/api/notifications/pk-invite', {
    method: 'POST',
    retryOn401: false,
    body: params,
    fallbackError: 'Notification failed',
  }).catch(() => undefined);
}

export function createMomentApi(params: CreateMomentParams): Promise<{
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
  return apiJson('/api/moments/create', {
    method: 'POST',
    body: params,
    fallbackError: 'Could not create moment',
  });
}

export function toggleMomentLikeApi(
  momentId: string,
): Promise<{ ok: boolean; liked: boolean; likesCount: number }> {
  return apiJson(`/api/moments/${momentId}/like`, {
    method: 'POST',
    body: {},
    fallbackError: 'Could not update like',
  });
}

export function getMomentCommentsApi(momentId: string): Promise<{
  ok: boolean;
  comments: Array<{
    id: string;
    moment_id: string;
    user_id: string;
    author_name: string;
    author_avatar?: string | null;
    text: string;
    created_at: string;
  }>;
}> {
  return apiJson(`/api/moments/${momentId}/comments`, {
    fallbackError: 'Could not load comments',
  });
}

export function commentMomentApi(
  momentId: string,
  text: string,
): Promise<{
  ok: boolean;
  comment: { id: string; author_name: string; text: string; created_at: string };
  commentsCount: number;
}> {
  return apiJson(`/api/moments/${momentId}/comment`, {
    method: 'POST',
    body: { text },
    fallbackError: 'Could not post comment',
  });
}

export function giftMomentApi(
  momentId: string,
  idempotencyKey?: string,
): Promise<{ ok: boolean; giftsCount: number; senderCoins?: number }> {
  return apiJson(`/api/moments/${momentId}/gift`, {
    method: 'POST',
    body: { idempotencyKey },
    fallbackError: 'Could not send gift',
  });
}

export function deleteMomentApi(momentId: string): Promise<{ ok: boolean }> {
  return apiJson(`/api/moments/${momentId}`, {
    method: 'DELETE',
    fallbackError: 'Could not delete moment',
  });
}

export function followUserApi(targetUserId: string, targetName?: string): Promise<{ ok: boolean }> {
  return apiJson('/api/social/follow', {
    method: 'POST',
    body: { targetUserId, targetName },
    fallbackError: 'Failed to follow user',
  });
}

export function unfollowUserApi(targetUserId: string, targetName?: string): Promise<{ ok: boolean }> {
  return apiJson('/api/social/unfollow', {
    method: 'POST',
    body: { targetUserId, targetName },
    fallbackError: 'Failed to unfollow user',
  });
}

export function blockUserApi(targetUserId: string, targetName?: string): Promise<{ ok: boolean }> {
  return apiJson('/api/social/block', {
    method: 'POST',
    body: { targetUserId, targetName },
    fallbackError: 'Failed to block user',
  });
}

export function unblockUserApi(targetUserId: string, targetName?: string): Promise<{ ok: boolean }> {
  return apiJson('/api/social/unblock', {
    method: 'POST',
    body: { targetUserId, targetName },
    fallbackError: 'Failed to unblock user',
  });
}

export function reportContentApi(params: {
  targetUserId?: string;
  targetName?: string;
  roomId?: string;
  reason: string;
  details?: string;
}): Promise<{ ok: boolean; reportId: string }> {
  return apiJson('/api/social/report', {
    method: 'POST',
    body: params,
    fallbackError: 'Failed to submit report',
  });
}

export function sendDmApi(receiverId: string, text: string): Promise<{ ok: boolean; message: any }> {
  return apiJson('/api/chat/send-dm', {
    method: 'POST',
    body: { receiverId, text },
    fallbackError: 'Failed to send message',
  });
}

export function markDmReadApi(senderId: string): Promise<{ ok: boolean }> {
  return apiJson('/api/chat/mark-read', {
    method: 'POST',
    body: { senderId },
    fallbackError: 'Failed to mark messages read',
  });
}

export interface PublicSearchUser {
  id: string;
  uid: number;
  name: string;
  avatar: string;
  city: string;
  isVip: boolean;
}

export interface PublicUserProfileResponse {
  profile: {
    userId: string;
    uid?: number;
    name: string;
    avatar?: string;
    city?: string;
    language?: string;
    gender?: string;
    wealthLevel: number;
    charmLevel: number;
    vipLevel: number;
    isVerified: boolean;
    followersCount: number;
    followingCount: number;
    giftsCoinsTotal: number;
    photos: string[];
    giftWall: { emoji: string; name: string; count: string }[];
  };
}

export function searchPublicUsersApi(query: string): Promise<{ users: PublicSearchUser[] }> {
  return apiJson(`/api/profile/search?q=${encodeURIComponent(query)}`, {
    fallbackError: 'Failed to search users',
  });
}

export function fetchPublicUserProfileApi(userId: string): Promise<PublicUserProfileResponse> {
  return apiJson(`/api/profile/${encodeURIComponent(userId)}/public`, {
    fallbackError: 'Failed to load user profile',
  });
}
