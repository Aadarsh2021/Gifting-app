import Redis from 'ioredis';
import { isStrictDeploymentEnv } from '../lib/env';
import { logger } from '../lib/logger';
import {
  CheckoutOrderMeta,
  MicRequestItem,
  RoomListener,
  RoomSeat,
  SeatInvite,
  checkoutOrders,
  micRequestsByRoom,
  roomHostIds,
  roomListeners,
  roomSeats,
  roomThemesByRoom,
  seatInvites,
} from '../lib/state';

export const MAX_REDIS_RETRY_DELAY_MS = 30_000;
export const BASE_REDIS_RETRY_DELAY_MS = 500;

export function computeRedisRetryDelay(times: number): number {
  const attempt = Math.max(1, Math.floor(times));
  const exponent = Math.min(attempt - 1, 10);
  return Math.min(BASE_REDIS_RETRY_DELAY_MS * Math.pow(2, exponent), MAX_REDIS_RETRY_DELAY_MS);
}

export function sanitizeRedisTarget(rawUrl?: string): string {
  if (!rawUrl || !rawUrl.trim()) return 'unconfigured';
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname || 'unknown-host';
    const port = parsed.port || (parsed.protocol === 'rediss:' ? '6380' : '6379');
    return `${host}:${port}`;
  } catch {
    return 'invalid-redis-url';
  }
}

export type RedisConnectionState =
  | 'idle'
  | 'connecting'
  | 'ready'
  | 'reconnecting'
  | 'closed'
  | 'ended'
  | 'error';

export interface RedisConnectionStatus {
  connected: boolean;
  reconnecting: boolean;
  state: RedisConnectionState;
  target: string;
  lastError?: string;
}

export interface RedisEventEmitterLike {
  on(event: string, listener: (...args: any[]) => void): unknown;
}

export class RedisUnavailableError extends Error {
  constructor(message = 'Redis operation failed') {
    super(message);
    this.name = 'RedisUnavailableError';
  }
}

function toRedisUnavailableError(err: unknown, fallbackMessage: string): RedisUnavailableError {
  if (err instanceof RedisUnavailableError) return err;
  const msg = err instanceof Error ? err.message : fallbackMessage;
  return new RedisUnavailableError(msg || fallbackMessage);
}

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const redisTarget = sanitizeRedisTarget(redisUrl);

export const redis = new Redis(redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  keepAlive: 30_000,
  retryStrategy: computeRedisRetryDelay,
});

export let isRedisConnected = false;
export let isRedisReconnecting = false;
export let redisConnectionState: RedisConnectionState = 'idle';
let lastRedisError: string | undefined;

export function getRedisConnectionStatus(): RedisConnectionStatus {
  return {
    connected: isRedisConnected,
    reconnecting: isRedisReconnecting,
    state: redisConnectionState,
    target: redisTarget,
    lastError: lastRedisError,
  };
}

export function attachRedisLifecycleListeners(
  client: RedisEventEmitterLike,
  targetLabel: string,
  onStatusUpdate?: (status: RedisConnectionStatus) => void,
): RedisConnectionStatus {
  const status: RedisConnectionStatus = {
    connected: false,
    reconnecting: false,
    state: 'idle',
    target: targetLabel,
  };

  const notify = () => {
    onStatusUpdate?.({ ...status });
  };

  client.on('connect', () => {
    status.connected = false;
    status.state = 'connecting';
    logger.debug('redis', 'connect', { target: targetLabel });
    notify();
  });

  client.on('ready', () => {
    status.connected = true;
    status.reconnecting = false;
    status.state = 'ready';
    status.lastError = undefined;
    logger.info('redis', 'ready', { target: targetLabel });
    notify();
  });

  client.on('reconnecting', (delayMs?: number) => {
    status.connected = false;
    status.reconnecting = true;
    status.state = 'reconnecting';
    logger.warn(
      'redis',
      'reconnecting',
      { target: targetLabel, delayMs: typeof delayMs === 'number' ? delayMs : undefined },
      { throttleKey: 'redis:reconnecting', throttleMs: 30_000 },
    );
    notify();
  });

  client.on('close', () => {
    status.connected = false;
    status.state = 'closed';
    logger.warn('redis', 'close', { target: targetLabel }, { throttleKey: 'redis:close', throttleMs: 30_000 });
    notify();
  });

  client.on('end', () => {
    status.connected = false;
    status.reconnecting = false;
    status.state = 'ended';
    logger.warn('redis', 'end', { target: targetLabel }, { throttleKey: 'redis:end', throttleMs: 30_000 });
    notify();
  });

  client.on('error', (err: unknown) => {
    status.connected = false;
    status.state = 'error';
    const message = err instanceof Error ? err.message : 'Unknown Redis error';
    status.lastError = message;
    logger.warn('redis', 'error', { target: targetLabel, message }, { throttleKey: 'redis:error', throttleMs: 30_000 });
    notify();
  });

  return status;
}

attachRedisLifecycleListeners(redis, redisTarget, (next) => {
  isRedisConnected = next.connected;
  isRedisReconnecting = next.reconnecting;
  redisConnectionState = next.state;
  lastRedisError = next.lastError;
});

let redisConnectPromise: Promise<void> | null = null;

/**
 * Initiates the shared Redis connection. Safe to call multiple times.
 * Kept explicit so importing this module in unit tests never opens sockets
 * or starts infinite reconnect timers.
 */
export function connectRedis(): Promise<void> {
  if (
    redis.status === 'ready' ||
    redis.status === 'connecting' ||
    redis.status === 'connect' ||
    redis.status === 'reconnecting'
  ) {
    return redisConnectPromise ?? Promise.resolve();
  }
  if (!redisConnectPromise) {
    redisConnectPromise = redis
      .connect()
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Initial Redis connection failed';
        isRedisConnected = false;
        lastRedisError = message;
        logger.warn(
          'redis',
          'initial_connect_failed',
          { target: redisTarget, message },
          { throttleKey: 'redis:init_err', throttleMs: 30_000 },
        );
      })
      .finally(() => {
        redisConnectPromise = null;
      });
  }
  return redisConnectPromise;
}

/**
 * Closes the shared Redis client cleanly. Safe to call more than once.
 */
export function disconnectRedis(): void {
  if (redis.status === 'end' || redis.status === 'close' || redis.status === 'wait') {
    return;
  }
  redis.disconnect();
}

export interface RedisBackend {
  isConnected(): boolean;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  setNxPx(key: string, value: string, ttlMs: number): Promise<boolean>;
  renewIfEquals(key: string, value: string, ttlMs: number): Promise<boolean>;
  delIfEquals(key: string, value: string): Promise<void>;
  del(...keys: string[]): Promise<void>;
  scanKeys?(pattern: string): Promise<string[]>;
}

const RENEW_LOCK_LUA =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) else return 0 end';

const RELEASE_LOCK_LUA =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

function assertDefaultRedisReady(): void {
  if (!isRedisConnected) {
    throw new RedisUnavailableError('Redis client is not ready');
  }
}

export const defaultRedisBackend: RedisBackend = {
  isConnected: () => isRedisConnected,
  async get(key: string) {
    assertDefaultRedisReady();
    try {
      return await redis.get(key);
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis GET failed');
    }
  },
  async set(key: string, value: string, ttlSeconds: number) {
    assertDefaultRedisReady();
    try {
      await redis.set(key, value, 'EX', ttlSeconds);
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis SET failed');
    }
  },
  async setNxPx(key: string, value: string, ttlMs: number) {
    assertDefaultRedisReady();
    try {
      const res = await redis.set(key, value, 'PX', ttlMs, 'NX');
      return res === 'OK';
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis lock acquisition failed');
    }
  },
  async renewIfEquals(key: string, value: string, ttlMs: number) {
    assertDefaultRedisReady();
    try {
      const res = await redis.eval(RENEW_LOCK_LUA, 1, key, value, String(ttlMs));
      return Number(res) === 1;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis lock renewal failed');
    }
  },
  async delIfEquals(key: string, value: string) {
    assertDefaultRedisReady();
    try {
      await redis.eval(RELEASE_LOCK_LUA, 1, key, value);
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis lock release failed');
    }
  },
  async del(...keys: string[]) {
    assertDefaultRedisReady();
    if (keys.length === 0) return;
    try {
      await redis.del(...keys);
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis DEL failed');
    }
  },
  async scanKeys(pattern: string) {
    assertDefaultRedisReady();
    try {
      const keys: string[] = [];
      let cursor = '0';
      do {
        const [nextCursor, batch] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        for (const k of batch) keys.push(k);
      } while (cursor !== '0');
      return keys;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Redis SCAN failed');
    }
  },
};

export async function getSeatsRedis(
  roomId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<RoomSeat[] | null> {
  if (backend.isConnected()) {
    const data = await backend.get(`seats:${roomId}`);
    if (data) {
      const parsed = JSON.parse(data) as RoomSeat[];
      roomSeats.set(roomId, parsed);
      return parsed;
    }
  }
  return roomSeats.get(roomId) || null;
}

export async function setSeatsRedis(
  roomId: string,
  seats: RoomSeat[],
  backend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  if (backend.isConnected()) {
    await backend.set(`seats:${roomId}`, JSON.stringify(seats), 86400);
  }
  roomSeats.set(roomId, seats);
}

export async function getHostIdRedis(
  roomId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<string | null> {
  if (backend.isConnected()) {
    const data = await backend.get(`host:${roomId}`);
    if (data) {
      roomHostIds.set(roomId, data);
      return data;
    }
  }
  return roomHostIds.get(roomId) || null;
}

export async function setHostIdRedis(
  roomId: string,
  hostId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  if (backend.isConnected()) {
    await backend.set(`host:${roomId}`, hostId, 86400);
  }
  roomHostIds.set(roomId, hostId);
}

export async function getListenersRedis(
  roomId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<RoomListener[] | null> {
  if (backend.isConnected()) {
    const data = await backend.get(`listeners:${roomId}`);
    if (data) {
      const parsed = JSON.parse(data) as RoomListener[];
      roomListeners.set(roomId, parsed);
      return parsed;
    }
  }
  return roomListeners.get(roomId) || null;
}

export async function setListenersRedis(
  roomId: string,
  listeners: RoomListener[],
  backend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  if (backend.isConnected()) {
    await backend.set(`listeners:${roomId}`, JSON.stringify(listeners), 86400);
  }
  roomListeners.set(roomId, listeners);
}

export async function getSeatInviteRedis(
  roomId: string,
  targetUserId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<SeatInvite | null> {
  const memKey = `${roomId}:${targetUserId}`;
  if (backend.isConnected()) {
    const data = await backend.get(`seat_invite:${memKey}`);
    if (data) {
      const parsed = JSON.parse(data) as SeatInvite;
      seatInvites.set(memKey, parsed);
      return parsed;
    }
    return null;
  }
  return seatInvites.get(memKey) || null;
}

export async function setSeatInviteRedis(
  invite: SeatInvite,
  ttlSeconds = 45,
  backend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  const memKey = `${invite.roomId}:${invite.targetUserId}`;
  if (backend.isConnected()) {
    await backend.set(`seat_invite:${memKey}`, JSON.stringify(invite), ttlSeconds);
  }
  seatInvites.set(memKey, invite);
}

export async function deleteSeatInviteRedis(
  roomId: string,
  targetUserId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  const memKey = `${roomId}:${targetUserId}`;
  seatInvites.delete(memKey);
  if (backend.isConnected()) {
    await backend.del(`seat_invite:${memKey}`);
  }
}

export async function getThemeRedis(
  roomId: string,
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<string> {
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for room theme read');
    }
    try {
      const data = await backend.get(`theme:${roomId}`);
      return data || 'midnight';
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to read room theme from Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      const data = await backend.get(`theme:${roomId}`);
      if (data) {
        roomThemesByRoom.set(roomId, data);
        return data;
      }
    } catch (err) {
      logger.warn('redis', 'op_fallback', { op: 'getThemeRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:fallback:getTheme', throttleMs: 30_000 });
    }
  }
  return roomThemesByRoom.get(roomId) || 'midnight';
}

export async function setThemeRedis(
  roomId: string,
  themeId: string,
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<void> {
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for room theme write');
    }
    try {
      await backend.set(`theme:${roomId}`, themeId, 86400);
      roomThemesByRoom.set(roomId, themeId);
      return;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to persist room theme in Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      await backend.set(`theme:${roomId}`, themeId, 86400);
    } catch (err) {
      logger.warn('redis', 'op_fallback', { op: 'setThemeRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:fallback:setTheme', throttleMs: 30_000 });
    }
  }
  roomThemesByRoom.set(roomId, themeId);
}

export async function getMicQRedis(
  roomId: string,
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<MicRequestItem[]> {
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for mic queue read');
    }
    try {
      const data = await backend.get(`micq:${roomId}`);
      return data ? (JSON.parse(data) as MicRequestItem[]) : [];
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to read mic queue from Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      const data = await backend.get(`micq:${roomId}`);
      if (data) {
        const parsed = JSON.parse(data) as MicRequestItem[];
        micRequestsByRoom.set(roomId, parsed);
        return parsed;
      }
    } catch (err) {
      logger.warn('redis', 'op_fallback', { op: 'getMicQRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:fallback:getMicQ', throttleMs: 30_000 });
    }
  }
  return micRequestsByRoom.get(roomId) || [];
}

export async function setMicQRedis(
  roomId: string,
  queue: MicRequestItem[],
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<void> {
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for mic queue write');
    }
    try {
      await backend.set(`micq:${roomId}`, JSON.stringify(queue), 86400);
      micRequestsByRoom.set(roomId, queue);
      return;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to persist mic queue in Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      await backend.set(`micq:${roomId}`, JSON.stringify(queue), 86400);
    } catch (err) {
      logger.warn('redis', 'op_fallback', { op: 'setMicQRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:fallback:setMicQ', throttleMs: 30_000 });
    }
  }
  micRequestsByRoom.set(roomId, queue);
}

export async function getCheckoutOrderRedis(
  orderId: string,
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<CheckoutOrderMeta | null> {
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for checkout order read');
    }
    try {
      const data = await backend.get(`checkout:${orderId}`);
      return data ? (JSON.parse(data) as CheckoutOrderMeta) : null;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to read checkout order from Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      const data = await backend.get(`checkout:${orderId}`);
      if (data) return JSON.parse(data) as CheckoutOrderMeta;
    } catch (err) {
      logger.warn('redis', 'op_fallback', { op: 'getCheckoutOrderRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:fallback:getCheckout', throttleMs: 30_000 });
    }
  }
  return checkoutOrders.get(orderId) || null;
}

export async function setCheckoutOrderRedis(
  orderId: string,
  order: CheckoutOrderMeta,
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<void> {
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for checkout order write');
    }
    try {
      await backend.set(`checkout:${orderId}`, JSON.stringify(order), 3600);
      return;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to persist checkout order in Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      await backend.set(`checkout:${orderId}`, JSON.stringify(order), 3600);
    } catch (err) {
      logger.warn('redis', 'op_fallback', { op: 'setCheckoutOrderRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:fallback:setCheckout', throttleMs: 30_000 });
    }
  }
  checkoutOrders.set(orderId, order);
}

export async function deleteCheckoutOrderRedis(
  orderId: string,
  backend: RedisBackend = defaultRedisBackend,
  strict = isStrictDeploymentEnv(),
): Promise<void> {
  checkoutOrders.delete(orderId);
  if (strict) {
    if (!backend.isConnected()) {
      throw new RedisUnavailableError('Redis unavailable for checkout order delete');
    }
    try {
      await backend.del(`checkout:${orderId}`);
      return;
    } catch (err) {
      throw toRedisUnavailableError(err, 'Failed to delete checkout order from Redis');
    }
  }

  if (backend.isConnected()) {
    try {
      await backend.del(`checkout:${orderId}`);
    } catch (err) {
      logger.warn('redis', 'op_error', { op: 'deleteCheckoutOrderRedis', message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:err:delCheckout', throttleMs: 30_000 });
    }
  }
}

export async function deleteRoomRedis(
  roomId: string,
  backend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  roomSeats.delete(roomId);
  roomHostIds.delete(roomId);
  roomListeners.delete(roomId);
  roomThemesByRoom.delete(roomId);
  micRequestsByRoom.delete(roomId);
  for (const key of Array.from(seatInvites.keys())) {
    if (key.startsWith(`${roomId}:`)) {
      seatInvites.delete(key);
    }
  }
  if (backend.isConnected()) {
    try {
      await backend.del(
        `seats:${roomId}`,
        `theme:${roomId}`,
        `micq:${roomId}`,
        `host:${roomId}`,
        `listeners:${roomId}`,
      );
    } catch (err) {
      logger.warn('redis', 'op_error', { op: 'deleteRoomRedis', roomId, message: err instanceof Error ? err.message : 'Redis error' }, { throttleKey: 'redis:err:delRoom', throttleMs: 30_000 });
    }
  }
}
