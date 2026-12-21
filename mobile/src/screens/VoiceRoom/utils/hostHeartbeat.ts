export const HOST_HEARTBEAT_INTERVAL_MS = 30_000;

export interface HostHeartbeatResponse {
  totalLiveMinutes: number;
  throttled: boolean;
}

export interface HostHeartbeatEligibilityInput {
  roomId?: string | null;
  isRoomHost: boolean;
  hostUserId?: string | null;
  resolvedHostId?: string | null;
  currentUserId?: string | null;
}

/**
 * Determines whether the current user should run the host live-time heartbeat
 * loop and normalizes the target room ID.
 */
export function resolveHostHeartbeatEligibility(input: HostHeartbeatEligibilityInput): {
  shouldRun: boolean;
  roomId: string;
} {
  const cleanRoomId = typeof input.roomId === 'string' ? input.roomId.trim() : '';
  if (!cleanRoomId) {
    return { shouldRun: false, roomId: '' };
  }

  const isAuthenticatedUser = Boolean(
    input.currentUserId && input.currentUserId !== 'demo-user',
  );
  if (!isAuthenticatedUser) {
    return { shouldRun: false, roomId: cleanRoomId };
  }

  const authoritativeHostId = input.hostUserId || input.resolvedHostId || undefined;
  if (authoritativeHostId) {
    return {
      shouldRun: input.currentUserId === authoritativeHostId,
      roomId: cleanRoomId,
    };
  }

  return {
    shouldRun: input.isRoomHost,
    roomId: cleanRoomId,
  };
}

export interface HostHeartbeatRunnerOptions {
  roomId: string;
  sendHeartbeat: (roomId: string) => Promise<HostHeartbeatResponse>;
  onWarn?: (message: string, details: Record<string, unknown>) => void;
  persistentFailureThreshold?: number;
}

/**
 * Wraps periodic host heartbeat calls so transient failures never crash the
 * room UI while persistent or contract errors emit one deduplicated warning.
 */
export function createHostHeartbeatRunner(options: HostHeartbeatRunnerOptions) {
  const cleanRoomId = options.roomId.trim();
  const threshold = Math.max(1, options.persistentFailureThreshold ?? 2);
  let consecutiveFailures = 0;
  let lastWarnedKey: string | null = null;
  let inFlight = false;
  let runEpoch = 0;

  const tick = async (): Promise<HostHeartbeatResponse | null> => {
    if (!cleanRoomId || inFlight) return null;
    const tickEpoch = runEpoch;
    inFlight = true;
    try {
      const res = await options.sendHeartbeat(cleanRoomId);
      if (tickEpoch !== runEpoch) return null;
      consecutiveFailures = 0;
      lastWarnedKey = null;
      return res;
    } catch (err) {
      if (tickEpoch !== runEpoch) return null;
      consecutiveFailures += 1;
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : undefined;
      const message = err instanceof Error ? err.message : String(err);
      const isContractOrAuthError = status === 400 || status === 401 || status === 403;
      const shouldWarn = isContractOrAuthError || consecutiveFailures >= threshold;
      const warnKey = `${status ?? 'ERR'}:${message}`;

      if (shouldWarn && lastWarnedKey !== warnKey) {
        lastWarnedKey = warnKey;
        options.onWarn?.('[VoiceRoom] Host heartbeat failed', {
          roomId: cleanRoomId,
          status,
          consecutiveFailures,
          message,
        });
      }
      return null;
    } finally {
      if (tickEpoch === runEpoch) {
        inFlight = false;
      }
    }
  };

  const reset = () => {
    runEpoch += 1;
    consecutiveFailures = 0;
    lastWarnedKey = null;
    inFlight = false;
  };

  return {
    tick,
    reset,
    getConsecutiveFailures: () => consecutiveFailures,
  };
}
