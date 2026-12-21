import { Server, Socket } from 'socket.io';
import { isUuid, supabase } from '../../lib/supabase';
import { deletingUserIds, roomListeners } from '../../lib/state';
import { LiveKitRoomService } from '../../services/livekit';
import { RedisBackend, defaultRedisBackend } from '../../services/redis';
import { RoomDbClient, isValidRoomId } from '../../services/rooms';

export interface RoomHandlerDeps {
  supabaseClient?: RoomDbClient;
  redisBackend?: RedisBackend;
  livekitService?: LiveKitRoomService | null;
  livekitRetryDelaysMs?: number[];
}

export interface RoomSocketContext {
  socket: Socket;
  io: Server;
  authedUserId: string;
  deps: RoomHandlerDeps;
  db: RoomDbClient;
  redisBackend: RedisBackend;
  livekitService: LiveKitRoomService | null | undefined;
  livekitRetryDelaysMs?: number[];
  chatBucket: { count: number; resetAt: number };
  reactionBucket: { count: number; resetAt: number };
  checkBucket: (bucket: { count: number; resetAt: number }, max: number) => boolean;
  resolveUserProfile: (userId: string, roomId?: string) => Promise<{ name: string; avatar: string }>;
  requireRoomMembership: (roomId: unknown, errorEvent?: string) => roomId is string;
}

export function hasOtherActiveSocketInRoom(
  io: Server,
  roomId: string,
  userId: string,
  excludeSocketId: string,
): boolean {
  const roomSocketIds = io.sockets?.adapter?.rooms?.get(roomId);
  const socketsMap = io.sockets?.sockets;
  if (!roomSocketIds || !socketsMap) return false;
  for (const sid of roomSocketIds) {
    if (sid === excludeSocketId) continue;
    const other = socketsMap.get(sid);
    if (other && String(other.data?.userId || '') === userId) {
      return true;
    }
  }
  return false;
}

export function createRoomSocketContext(
  socket: Socket,
  io: Server,
  authedUserId: string,
  deps: RoomHandlerDeps = {},
): RoomSocketContext {
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;
  const livekitService = deps.livekitService;
  const livekitRetryDelaysMs = deps.livekitRetryDelaysMs;

  const chatBucket = { count: 0, resetAt: Date.now() + 10_000 };
  const reactionBucket = { count: 0, resetAt: Date.now() + 10_000 };

  const checkBucket = (bucket: { count: number; resetAt: number }, max: number) => {
    const now = Date.now();
    if (now > bucket.resetAt) {
      bucket.count = 0;
      bucket.resetAt = now + 10_000;
    }
    bucket.count += 1;
    return bucket.count <= max;
  };

  const resolveUserProfile = async (
    userId: string,
    roomId?: string,
  ): Promise<{ name: string; avatar: string }> => {
    if (roomId) {
      const cachedListener = (roomListeners.get(roomId) || []).find((l) => l.userId === userId);
      if (cachedListener) return { name: cachedListener.userName, avatar: cachedListener.avatar };
    }
    if (db && isUuid(userId)) {
      try {
        const { data } = await db
          .from('users')
          .select('name, avatar_url')
          .eq('id', userId)
          .maybeSingle();
        if (data) {
          return {
            name: String(data.name || 'Speaker').slice(0, 60),
            avatar: data.avatar_url ? String(data.avatar_url) : '',
          };
        }
      } catch {
        // Fallback below
      }
    }
    return { name: 'Guest', avatar: '' };
  };

  const requireRoomMembership = (roomId: unknown, errorEvent = 'seat:error'): roomId is string => {
    if (!isValidRoomId(roomId)) {
      socket.emit(errorEvent, { code: 'INVALID_ROOM_ID', message: 'Invalid room ID' });
      return false;
    }
    if (!authedUserId) {
      socket.emit(errorEvent, { code: 'UNAUTHORIZED', message: 'Authentication required' });
      return false;
    }
    if (deletingUserIds.has(authedUserId)) {
      socket.emit(errorEvent, {
        roomId,
        code: 'ACCOUNT_DELETING',
        message: 'Account deletion in progress',
      });
      return false;
    }
    if (!socket.rooms.has(roomId)) {
      socket.emit(errorEvent, {
        roomId,
        code: 'NOT_IN_ROOM',
        message: 'Join the room before performing this action',
      });
      return false;
    }
    return true;
  };

  return {
    socket,
    io,
    authedUserId,
    deps,
    db,
    redisBackend,
    livekitService,
    livekitRetryDelaysMs,
    chatBucket,
    reactionBucket,
    checkBucket,
    resolveUserProfile,
    requireRoomMembership,
  };
}
