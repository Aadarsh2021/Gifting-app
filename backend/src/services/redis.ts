import Redis from 'ioredis';
import { CheckoutOrderMeta, MicRequestItem, RoomSeat, checkoutOrders, micRequestsByRoom, roomSeats, roomThemesByRoom } from '../lib/state';

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
export const redis = new Redis(redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  retryStrategy: () => null,
});

export let isRedisConnected = false;
redis.on('connect', () => {
  isRedisConnected = true;
  console.log('[Redis] Connected to Redis instance');
});
redis.on('error', (err) => {
  isRedisConnected = false;
  console.warn('[Redis] Connection warning (using in-memory fallback):', err.message);
});
void redis.connect().catch(() => undefined);

export async function getSeatsRedis(roomId: string): Promise<RoomSeat[] | null> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`seats:${roomId}`);
      if (data) return JSON.parse(data) as RoomSeat[];
    } catch {}
  }
  return roomSeats.get(roomId) || null;
}

export async function setSeatsRedis(roomId: string, seats: RoomSeat[]): Promise<void> {
  roomSeats.set(roomId, seats);
  if (isRedisConnected) {
    try {
      await redis.set(`seats:${roomId}`, JSON.stringify(seats), 'EX', 86400);
    } catch {}
  }
}

export async function getThemeRedis(roomId: string): Promise<string> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`theme:${roomId}`);
      if (data) return data;
    } catch {}
  }
  return roomThemesByRoom.get(roomId) || 'Obsidian';
}

export async function setThemeRedis(roomId: string, themeId: string): Promise<void> {
  roomThemesByRoom.set(roomId, themeId);
  if (isRedisConnected) {
    try {
      await redis.set(`theme:${roomId}`, themeId, 'EX', 86400);
    } catch {}
  }
}

export async function getMicQRedis(roomId: string): Promise<MicRequestItem[]> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`micq:${roomId}`);
      if (data) return JSON.parse(data) as MicRequestItem[];
    } catch {}
  }
  return micRequestsByRoom.get(roomId) || [];
}

export async function setMicQRedis(roomId: string, queue: MicRequestItem[]): Promise<void> {
  micRequestsByRoom.set(roomId, queue);
  if (isRedisConnected) {
    try {
      await redis.set(`micq:${roomId}`, JSON.stringify(queue), 'EX', 86400);
    } catch {}
  }
}

export async function getCheckoutOrderRedis(orderId: string): Promise<CheckoutOrderMeta | null> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`checkout:${orderId}`);
      if (data) return JSON.parse(data) as CheckoutOrderMeta;
    } catch {}
  }
  return checkoutOrders.get(orderId) || null;
}

export async function setCheckoutOrderRedis(orderId: string, order: CheckoutOrderMeta): Promise<void> {
  checkoutOrders.set(orderId, order);
  if (isRedisConnected) {
    try {
      await redis.set(`checkout:${orderId}`, JSON.stringify(order), 'EX', 3600);
    } catch {}
  }
}

export async function deleteRoomRedis(roomId: string): Promise<void> {
  roomSeats.delete(roomId);
  roomThemesByRoom.delete(roomId);
  micRequestsByRoom.delete(roomId);
  if (isRedisConnected) {
    try {
      await redis.del(`seats:${roomId}`, `theme:${roomId}`, `micq:${roomId}`);
    } catch {}
  }
}
