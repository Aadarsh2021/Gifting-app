import crypto from 'node:crypto';
import { RedisBackend, RedisUnavailableError, defaultRedisBackend } from '../redis';
import type { RoomLockContext, RoomLockOptions } from './types';

const inProcessRoomLocks = new Map<string, Promise<void>>();

/**
 * Acquires a per-room in-process mutex + lease-renewed Redis distributed lock.
 */
export async function withRoomLock<T>(
  roomId: string,
  fn: (ctx: RoomLockContext) => Promise<T>,
  redisBackend: RedisBackend = defaultRedisBackend,
  lockOpts: RoomLockOptions = {},
): Promise<T> {
  const prev = inProcessRoomLocks.get(roomId) ?? Promise.resolve();
  let releaseInProcess!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseInProcess = resolve;
  });
  const chained = prev.then(() => gate);
  inProcessRoomLocks.set(roomId, chained);

  await prev;

  let lockToken: string | null = null;
  let acquired = false;
  let released = false;
  let committed = false;
  let lostError: Error | null = null;
  let renewTimer: ReturnType<typeof setInterval> | null = null;
  let inFlightRenew: Promise<void> | null = null;
  const abortController = new AbortController();
  const lockKey = `lock:room:${roomId}`;

  try {
    if (!redisBackend.isConnected()) {
      if (!lockOpts.allowInProcessOnly) {
        throw new RedisUnavailableError('Distributed room lock unavailable: Redis is disconnected');
      }
      const inProcCtx: RoomLockContext = {
        lockToken: null,
        signal: abortController.signal,
        isHeld: () => !released && !lostError,
        assertHeld: () => {
          if (lostError) throw lostError;
        },
        markCommitted: () => {
          committed = true;
        },
      };
      return await fn(inProcCtx);
    }

    const leaseMs = Math.max(100, lockOpts.leaseMs ?? 3000);
    const renewIntervalMs = Math.max(
      20,
      Math.min(Math.floor(leaseMs / 2), lockOpts.renewIntervalMs ?? Math.floor(leaseMs / 3)),
    );
    const acquireTimeoutMs = Math.max(50, lockOpts.acquireTimeoutMs ?? 2000);
    const retryDelayMs = Math.max(5, lockOpts.retryDelayMs ?? 25);

    const activeToken = crypto.randomUUID();
    lockToken = activeToken;
    const deadline = Date.now() + acquireTimeoutMs;

    while (true) {
      if (!redisBackend.isConnected()) {
        throw new RedisUnavailableError('Redis disconnected during room lock acquisition');
      }
      try {
        acquired = await redisBackend.setNxPx(lockKey, activeToken, leaseMs);
      } catch (err) {
        throw err instanceof RedisUnavailableError
          ? err
          : new RedisUnavailableError(err instanceof Error ? err.message : 'Room lock acquisition failed');
      }
      if (acquired) break;
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await new Promise((r) => setTimeout(r, Math.min(retryDelayMs, remaining)));
    }

    if (!acquired) {
      throw new RedisUnavailableError('Room is busy; lock acquisition timeout');
    }

    const triggerLockLoss = (err: Error) => {
      if (!lostError) {
        lostError = err;
        abortController.abort(err);
      }
      if (renewTimer) {
        clearInterval(renewTimer);
        renewTimer = null;
      }
    };

    renewTimer = setInterval(() => {
      if (released || lostError || inFlightRenew) return;
      inFlightRenew = (async () => {
        try {
          if (!redisBackend.isConnected()) {
            triggerLockLoss(new RedisUnavailableError('Redis disconnected during lock lease renewal'));
            return;
          }
          const renewed = await redisBackend.renewIfEquals(lockKey, activeToken, leaseMs);
          if (!renewed) {
            triggerLockLoss(new RedisUnavailableError('Room lock ownership lost before completion'));
          }
        } catch (err) {
          triggerLockLoss(
            err instanceof RedisUnavailableError
              ? err
              : new RedisUnavailableError(err instanceof Error ? err.message : 'Room lock lease renewal failed'),
          );
        } finally {
          inFlightRenew = null;
        }
      })();
    }, renewIntervalMs);
    renewTimer.unref?.();

    const ctx: RoomLockContext = {
      lockToken: activeToken,
      signal: abortController.signal,
      isHeld: () => !released && !lostError,
      assertHeld: () => {
        if (lostError) throw lostError;
      },
      markCommitted: () => {
        committed = true;
      },
    };

    const result = await fn(ctx);
    if (inFlightRenew) {
      await Promise.resolve(inFlightRenew).catch(() => undefined);
    }
    if (lostError && !committed) {
      throw lostError;
    }
    return result;
  } finally {
    released = true;
    if (renewTimer) {
      clearInterval(renewTimer);
      renewTimer = null;
    }
    if (inFlightRenew) {
      await Promise.resolve(inFlightRenew).catch(() => undefined);
    }
    if (acquired && lockToken && redisBackend.isConnected()) {
      try {
        await redisBackend.delIfEquals(lockKey, lockToken);
      } catch {
        // Lock lease expires at leaseMs if cleanup fails during disconnect
      }
    }
    releaseInProcess();
    if (inProcessRoomLocks.get(roomId) === chained) {
      inProcessRoomLocks.delete(roomId);
    }
  }
}
