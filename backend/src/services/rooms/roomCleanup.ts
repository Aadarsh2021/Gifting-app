import { Server } from 'socket.io';
import { isUuid, supabase } from '../../lib/supabase';
import {
  RoomListener,
  RoomSeat,
  deletingUserIds,
  micRequestsByRoom,
  pendingHostDisconnectTimers,
  pkSessions,
  roomHostIds,
  roomListeners,
  roomSeats,
  seatInvites,
} from '../../lib/state';
import {
  LiveKitRoomService,
  deleteLiveKitRoom,
  removeLiveKitParticipant,
} from '../livekit';
import {
  RedisBackend,
  defaultRedisBackend,
  deleteRoomRedis,
  deleteSeatInviteRedis,
  getMicQRedis,
  setMicQRedis,
} from '../redis';
import { removeRoomListener } from './roomAccess';
import { mutateRoomSeatLocked } from './roomSeats';
import { RoomDbClient, assertDurableDbConfigured, reconciliationPending } from './types';

export async function endRoomAuthoritative(
  roomId: string,
  io?: Server,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
  livekitService?: LiveKitRoomService | null,
): Promise<void> {
  if (!roomId) return;

  if (db) {
    const { error: roomError } = await db.from('rooms').update({ is_live: false }).eq('id', roomId);
    if (roomError) {
      throw new Error(roomError.message || `Failed to end room ${roomId} in database`);
    }

    const { error: seatError } = await db
      .from('room_seats')
      .update({ user_id: null, user_name: null, avatar_url: null, is_muted: true })
      .eq('room_id', roomId);
    if (seatError) {
      throw new Error(seatError.message || `Failed to clear seats for room ${roomId}`);
    }

    const { error: pkError } = await db.from('pk_sessions').delete().eq('room_id', roomId);
    if (pkError) {
      throw new Error(pkError.message || `Failed to clear PK session for room ${roomId}`);
    }
  }

  pkSessions.delete(roomId);
  reconciliationPending.delete(roomId);
  await deleteRoomRedis(roomId, redisBackend);
  await deleteLiveKitRoom(roomId, livekitService);

  if (io) {
    io.to(roomId).emit('room:ended', { roomId });
  }
}

export async function endHostLiveRooms(
  hostUserId: string,
  io?: Server,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
  livekitService?: LiveKitRoomService | null,
): Promise<string[]> {
  if (!hostUserId) return [];
  const endedRoomIds = new Set<string>();

  for (const [roomId, hId] of roomHostIds.entries()) {
    if (hId === hostUserId) {
      endedRoomIds.add(roomId);
    }
  }

  if (redisBackend.isConnected() && redisBackend.scanKeys) {
    const hostKeys = await redisBackend.scanKeys('host:*');
    for (const key of hostKeys) {
      const val = await redisBackend.get(key);
      if (val === hostUserId) {
        endedRoomIds.add(key.slice('host:'.length));
      }
    }
  }

  if (db) {
    const { data: liveRooms, error } = await db
      .from('rooms')
      .select('id')
      .eq('host_id', hostUserId)
      .eq('is_live', true);
    if (error) {
      throw new Error(error.message || 'Failed to query host live rooms');
    }
    for (const row of liveRooms || []) {
      if (row?.id) endedRoomIds.add(String(row.id));
    }
  }

  for (const roomId of endedRoomIds) {
    await endRoomAuthoritative(roomId, io, db, redisBackend, livekitService);
  }
  return Array.from(endedRoomIds);
}

export function disconnectUserSockets(io: Server | undefined, userId: string): Set<string> {
  const activeRooms = new Set<string>();
  if (!io || !userId) return activeRooms;

  const matchedSockets = new Set<any>();
  const userRoomSocketIds = io.sockets?.adapter?.rooms?.get(`user:${userId}`);
  const socketsMap = io.sockets?.sockets;

  if (userRoomSocketIds && socketsMap) {
    for (const sid of userRoomSocketIds) {
      const sock = socketsMap.get(sid);
      if (sock) matchedSockets.add(sock);
    }
  }

  if (socketsMap) {
    for (const sock of socketsMap.values()) {
      if (String(sock?.data?.userId || '') === userId) {
        matchedSockets.add(sock);
      }
    }
  }

  for (const sock of matchedSockets) {
    if (sock?.rooms) {
      for (const roomId of sock.rooms) {
        if (roomId && roomId !== sock.id && !String(roomId).startsWith('user:')) {
          activeRooms.add(String(roomId));
        }
      }
    }
    if (typeof sock?.disconnect === 'function') {
      sock.disconnect(true);
    }
  }

  if (typeof (io as any).in === 'function') {
    try {
      (io as any).in(`user:${userId}`)?.disconnectSockets?.(true);
    } catch {
      // Best-effort adapter-wide disconnect
    }
  }

  return activeRooms;
}

export async function cleanupUserRoomsAndSeatsOnDelete(
  userId: string,
  io?: Server,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
  livekitService?: LiveKitRoomService | null,
): Promise<void> {
  if (!userId) return;
  assertDurableDbConfigured(db);

  const ownsDeletionGuard = !deletingUserIds.has(userId);
  if (ownsDeletionGuard) {
    deletingUserIds.add(userId);
  }
  const hostTimer = pendingHostDisconnectTimers.get(userId);
  if (hostTimer) {
    clearTimeout(hostTimer);
    pendingHostDisconnectTimers.delete(userId);
  }

  const activeSocketRooms = disconnectUserSockets(io, userId);

  try {
    const endedIds = new Set(await endHostLiveRooms(userId, io, db, redisBackend, livekitService));

    const seatedRooms = new Map<string, Set<number>>();
    const addSeatTarget = (roomId: string, seatNo: number) => {
      if (!roomId || endedIds.has(roomId)) return;
      if (!seatedRooms.has(roomId)) seatedRooms.set(roomId, new Set());
      seatedRooms.get(roomId)!.add(seatNo);
    };

    if (db && isUuid(userId)) {
      const { data: dbUserSeats, error } = await db
        .from('room_seats')
        .select('room_id, seat_no')
        .eq('user_id', userId);
      if (error) {
        throw new Error(error.message || 'Failed to query user room seats during account deletion');
      }
      for (const row of dbUserSeats || []) {
        if (row?.room_id && row?.seat_no) {
          addSeatTarget(String(row.room_id), Number(row.seat_no));
        }
      }
    }

    if (redisBackend.isConnected() && redisBackend.scanKeys) {
      const seatKeys = await redisBackend.scanKeys('seats:*');
      for (const key of seatKeys) {
        const roomId = key.slice('seats:'.length);
        if (endedIds.has(roomId)) continue;
        const raw = await redisBackend.get(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as RoomSeat[];
          for (const s of parsed) {
            if (s.userId === userId) addSeatTarget(roomId, s.seatNo);
          }
        } catch {
          // Ignore malformed cache entry
        }
      }
    }

    for (const [roomId, seats] of roomSeats.entries()) {
      if (endedIds.has(roomId)) continue;
      for (const seat of seats) {
        if (seat.userId === userId) addSeatTarget(roomId, seat.seatNo);
      }
    }

    for (const [roomId, seatNos] of seatedRooms.entries()) {
      for (const seatNo of seatNos) {
        const res = await mutateRoomSeatLocked(roomId, 'leave', seatNo, undefined, {
          db,
          redisBackend,
        });
        if (!res.ok) {
          throw new Error(res.message || `Failed to vacate seat ${seatNo} in room ${roomId}`);
        }
        if (res.changed && io) {
          io.to(roomId).emit('seat:update', res.seats);
        }
      }
    }

    const listenerRoomIds = new Set<string>();
    for (const [roomId, list] of roomListeners.entries()) {
      if (!endedIds.has(roomId) && list.some((l) => l.userId === userId)) {
        listenerRoomIds.add(roomId);
      }
    }
    if (redisBackend.isConnected() && redisBackend.scanKeys) {
      const listenerKeys = await redisBackend.scanKeys('listeners:*');
      for (const key of listenerKeys) {
        const roomId = key.slice('listeners:'.length);
        if (endedIds.has(roomId)) continue;
        const raw = await redisBackend.get(key);
        if (!raw) continue;
        try {
          const list = JSON.parse(raw) as RoomListener[];
          if (list.some((l) => l.userId === userId)) listenerRoomIds.add(roomId);
        } catch {
          // Ignore malformed cache entry
        }
      }
    }
    for (const roomId of listenerRoomIds) {
      const nextListeners = await removeRoomListener(roomId, userId, redisBackend);
      const socketCount = io?.sockets?.adapter?.rooms?.get(roomId)?.size ?? 0;
      const count = Math.max(nextListeners.length, socketCount);
      if (io) {
        io.to(roomId).emit('room:listeners', { roomId, count, listenersList: nextListeners });
      }
      if (db) {
        const { error } = await db
          .from('rooms')
          .update({ listeners_count: count })
          .eq('id', roomId);
        if (error) {
          throw new Error(error.message || `Failed to update listener count for room ${roomId}`);
        }
      }
    }

    const micRoomIds = new Set<string>();
    for (const [roomId, queue] of micRequestsByRoom.entries()) {
      if (!endedIds.has(roomId) && queue.some((item) => item.userId === userId)) {
        micRoomIds.add(roomId);
      }
    }
    if (redisBackend.isConnected() && redisBackend.scanKeys) {
      const micKeys = await redisBackend.scanKeys('micq:*');
      for (const key of micKeys) {
        const roomId = key.slice('micq:'.length);
        if (endedIds.has(roomId)) continue;
        const raw = await redisBackend.get(key);
        if (!raw) continue;
        try {
          const queue = JSON.parse(raw) as Array<{ userId: string }>;
          if (queue.some((item) => item.userId === userId)) micRoomIds.add(roomId);
        } catch {
          // Ignore malformed cache entry
        }
      }
    }
    for (const roomId of micRoomIds) {
      const current = await getMicQRedis(roomId, redisBackend).catch(
        () => micRequestsByRoom.get(roomId) || [],
      );
      const nextMicQ = current.filter((item) => item.userId !== userId);
      try {
        await setMicQRedis(roomId, nextMicQ, redisBackend);
      } catch {
        micRequestsByRoom.set(roomId, nextMicQ);
      }
      if (io) {
        io.to(roomId).emit('mic:queue', nextMicQ);
      }
    }

    const inviteRooms = new Set<string>(seatedRooms.keys());
    for (const roomId of listenerRoomIds) inviteRooms.add(roomId);
    for (const key of Array.from(seatInvites.keys())) {
      if (key.endsWith(`:${userId}`)) {
        const roomId = key.slice(0, key.length - `:${userId}`.length);
        if (roomId) inviteRooms.add(roomId);
        seatInvites.delete(key);
      }
    }
    if (redisBackend.isConnected() && redisBackend.scanKeys) {
      const inviteKeys = await redisBackend.scanKeys(`seat_invite:*:${userId}`);
      for (const key of inviteKeys) {
        const suffix = key.slice('seat_invite:'.length);
        const roomId = suffix.slice(0, suffix.length - `:${userId}`.length);
        if (roomId) inviteRooms.add(roomId);
      }
    }
    for (const roomId of inviteRooms) {
      await deleteSeatInviteRedis(roomId, userId, redisBackend);
    }

    const livekitCleanupRooms = new Set<string>();
    for (const roomId of seatedRooms.keys()) livekitCleanupRooms.add(roomId);
    for (const roomId of listenerRoomIds) livekitCleanupRooms.add(roomId);
    for (const roomId of micRoomIds) livekitCleanupRooms.add(roomId);
    for (const roomId of activeSocketRooms) {
      if (!endedIds.has(roomId)) livekitCleanupRooms.add(roomId);
    }
    for (const roomId of livekitCleanupRooms) {
      await removeLiveKitParticipant(roomId, userId, {
        service: livekitService,
        strictlyBeforeNextSecond: true,
      });
    }
  } finally {
    if (ownsDeletionGuard) {
      deletingUserIds.delete(userId);
    }
  }
}
