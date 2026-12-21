import { AccessToken, RemoveParticipantOptions, RoomServiceClient, UpdateParticipantOptions } from 'livekit-server-sdk';
import { getDeploymentEnv, isStrictDeploymentEnv } from '../lib/env';
import { logger } from '../lib/logger';

export interface LiveKitConfig {
  apiKey: string;
  apiSecret: string;
}

export interface LiveKitRoomService {
  updateParticipant(
    room: string,
    identity: string,
    options: UpdateParticipantOptions,
  ): Promise<unknown>;
  removeParticipant(
    room: string,
    identity: string,
    options?: RemoveParticipantOptions,
  ): Promise<unknown>;
  deleteRoom(room: string): Promise<unknown>;
}

const INSECURE_DEV_KEYS = new Set(['devkey', 'secret', 'changeme', 'test', 'dev']);

export const DEFAULT_LIVEKIT_TOKEN_TTL_SECONDS = 300; // 5 minutes (reduced from 900s)

export function getLiveKitTokenTtlSeconds(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.LIVEKIT_TOKEN_TTL_SECONDS ?? DEFAULT_LIVEKIT_TOKEN_TTL_SECONDS);
  if (!Number.isFinite(raw)) return DEFAULT_LIVEKIT_TOKEN_TTL_SECONDS;
  return Math.min(900, Math.max(60, Math.floor(raw)));
}

export function normalizeLiveKitHttpUrl(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  let normalized = trimmed;
  if (normalized.startsWith('wss://')) {
    normalized = `https://${normalized.slice('wss://'.length)}`;
  } else if (normalized.startsWith('ws://')) {
    normalized = `http://${normalized.slice('ws://'.length)}`;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getLiveKitConfig(env: NodeJS.ProcessEnv = process.env): LiveKitConfig | null {
  const strict = isStrictDeploymentEnv(env);
  const rawKey = env.LIVEKIT_API_KEY?.trim() || '';
  const rawSecret = env.LIVEKIT_API_SECRET?.trim() || '';

  if (strict) {
    if (!rawKey || !rawSecret) {
      return null;
    }
    if (INSECURE_DEV_KEYS.has(rawKey.toLowerCase()) || INSECURE_DEV_KEYS.has(rawSecret.toLowerCase())) {
      return null;
    }
    return { apiKey: rawKey, apiSecret: rawSecret };
  }

  // Local development / test: explicit env credentials take precedence
  if (rawKey && rawSecret) {
    return { apiKey: rawKey, apiSecret: rawSecret };
  }

  // Default devkey/secret only when explicitly permitted in local non-staging/non-prod env
  if (String(env.LIVEKIT_ALLOW_DEV_DEFAULTS || '').toLowerCase() === 'true') {
    return { apiKey: 'devkey', apiSecret: 'secret' };
  }

  return null;
}

export function validateLiveKitStartupConfig(env: NodeJS.ProcessEnv = process.env): {
  ok: boolean;
  strict: boolean;
  httpUrl: string | null;
} {
  const deploymentEnv = getDeploymentEnv(env);
  const strict = isStrictDeploymentEnv(env);
  const cfg = getLiveKitConfig(env);
  const httpUrl = normalizeLiveKitHttpUrl(env.LIVEKIT_URL);

  if (strict && (!cfg || !httpUrl)) {
    const missing: string[] = [];
    if (!cfg) missing.push('LIVEKIT_API_KEY/LIVEKIT_API_SECRET (non-default)');
    if (!httpUrl) missing.push('LIVEKIT_URL');
    throw new Error(
      `[LiveKit] Missing or insecure configuration in ${deploymentEnv}: ${missing.join(', ')}`,
    );
  }

  if (!cfg || !httpUrl) {
    logger.warn('livekit', 'startup_unconfigured', {
      deploymentEnv,
      hasCredentials: Boolean(cfg),
      hasValidUrl: Boolean(httpUrl),
    });
    return { ok: false, strict, httpUrl };
  }

  return { ok: true, strict, httpUrl };
}

export function createLiveKitRoomService(
  env: NodeJS.ProcessEnv = process.env,
  configOverride?: LiveKitConfig | null,
): LiveKitRoomService | null {
  const cfg = configOverride !== undefined ? configOverride : getLiveKitConfig(env);
  const httpUrl = normalizeLiveKitHttpUrl(env.LIVEKIT_URL);
  if (!cfg || !httpUrl) {
    return null;
  }
  return new RoomServiceClient(httpUrl, cfg.apiKey, cfg.apiSecret);
}

function isLiveKitNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { status?: number; code?: string; message?: string };
  if (anyErr.status === 404) return true;
  if (typeof anyErr.code === 'string' && /not_found/i.test(anyErr.code)) return true;
  if (typeof anyErr.message === 'string' && /not found|does not exist/i.test(anyErr.message)) {
    return true;
  }
  return false;
}

/**
 * Immediately revokes publish capabilities for an active LiveKit participant
 * (used when stepping down from a speaker seat via seat:leave or seat:remove)
 * while preserving canSubscribe so listeners still hear room audio.
 */
export async function revokeLiveKitParticipantPublish(
  roomId: string,
  identity: string,
  service?: LiveKitRoomService | null,
): Promise<boolean> {
  if (!roomId || !identity) return false;
  const client = service !== undefined ? service : createLiveKitRoomService();
  if (!client) return false;

  try {
    await client.updateParticipant(roomId, identity, {
      permission: {
        canPublish: false,
        canPublishData: false,
        canSubscribe: true,
      },
    });
    return true;
  } catch (err) {
    if (isLiveKitNotFoundError(err)) {
      return true;
    }
    logger.warn(
      'livekit',
      'revoke_publish_failed',
      { roomId, identity, message: err instanceof Error ? err.message : 'LiveKit updateParticipant failed' },
      { throttleKey: `lk_revoke:${roomId}:${identity}`, throttleMs: 15_000 },
    );
    return false;
  }
}

export function isLiveKitServiceConfigured(service?: LiveKitRoomService | null): boolean {
  const client = service !== undefined ? service : createLiveKitRoomService();
  return Boolean(client);
}

/**
 * Restores publish capabilities for an active LiveKit participant if a displacement
 * cleanup raced with a legitimate seat re-join on another seat.
 */
export async function restoreLiveKitParticipantPublish(
  roomId: string,
  identity: string,
  service?: LiveKitRoomService | null,
): Promise<boolean> {
  if (!roomId || !identity) return false;
  const client = service !== undefined ? service : createLiveKitRoomService();
  if (!client) return false;

  try {
    await client.updateParticipant(roomId, identity, {
      permission: {
        canPublish: true,
        canPublishData: true,
        canSubscribe: true,
      },
    });
    return true;
  } catch (err) {
    logger.warn(
      'livekit',
      'restore_publish_failed',
      { roomId, identity, message: err instanceof Error ? err.message : 'LiveKit updateParticipant failed' },
      { throttleKey: `lk_restore:${roomId}:${identity}`, throttleMs: 15_000 },
    );
    return false;
  }
}

/**
 * Disconnects a participant from the LiveKit SFU room and passes revokeTokenTs
 * (invalidate tokens whose nbf < revokeTokenTs on LiveKit SFUs supporting revoke_token_ts).
 *
 * Residual window note:
 * - On SFUs that ignore revokeTokenTs, or if a token was minted in the same second as
 *   revokeTokenTs (when strictlyBeforeNextSecond=false), the previously issued JWT remains
 *   valid for up to DEFAULT_LIVEKIT_TOKEN_TTL_SECONDS (300s).
 */
export async function removeLiveKitParticipant(
  roomId: string,
  identity: string,
  opts?: {
    service?: LiveKitRoomService | null;
    revokeTokenTs?: bigint;
    strictlyBeforeNextSecond?: boolean;
  },
): Promise<boolean> {
  if (!roomId || !identity) return false;
  const client = opts?.service !== undefined ? opts.service : createLiveKitRoomService();
  if (!client) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  const revokeTokenTs =
    opts?.revokeTokenTs ?? BigInt(opts?.strictlyBeforeNextSecond ? nowSec + 1 : nowSec);

  try {
    await client.removeParticipant(roomId, identity, { revokeTokenTs });
    return true;
  } catch (err) {
    if (isLiveKitNotFoundError(err)) {
      return true;
    }
    logger.warn(
      'livekit',
      'remove_participant_failed',
      { roomId, identity, message: err instanceof Error ? err.message : 'LiveKit removeParticipant failed' },
      { throttleKey: `lk_remove:${roomId}:${identity}`, throttleMs: 15_000 },
    );
    return false;
  }
}

/**
 * Deletes an active LiveKit room on room:end / account-deletion host room closure,
 * disconnecting all SFU participants immediately.
 */
export async function deleteLiveKitRoom(
  roomId: string,
  service?: LiveKitRoomService | null,
): Promise<boolean> {
  if (!roomId) return false;
  const client = service !== undefined ? service : createLiveKitRoomService();
  if (!client) return false;

  try {
    await client.deleteRoom(roomId);
    return true;
  } catch (err) {
    if (isLiveKitNotFoundError(err)) {
      return true;
    }
    logger.warn(
      'livekit',
      'delete_room_failed',
      { roomId, message: err instanceof Error ? err.message : 'LiveKit deleteRoom failed' },
      { throttleKey: `lk_del:${roomId}`, throttleMs: 15_000 },
    );
    return false;
  }
}

export interface MintLiveKitTokenParams {
  identity: string;
  name?: string;
  room: string;
  canPublish: boolean;
  canPublishData?: boolean;
  canSubscribe?: boolean;
  ttlSeconds?: number;
  config?: LiveKitConfig | null;
}

export async function mintLiveKitToken(params: MintLiveKitTokenParams): Promise<string> {
  const cfg = params.config !== undefined ? params.config : getLiveKitConfig();
  if (!cfg || !cfg.apiKey || !cfg.apiSecret) {
    throw new Error('LiveKit credentials are not configured');
  }

  const ttlSeconds = params.ttlSeconds ?? getLiveKitTokenTtlSeconds();
  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: params.identity,
    name: params.name || params.identity,
    ttl: ttlSeconds,
  });

  at.addGrant({
    roomJoin: true,
    room: params.room,
    canPublish: params.canPublish,
    canPublishData: params.canPublishData ?? params.canPublish,
    canSubscribe: params.canSubscribe ?? true,
  });

  return await at.toJwt();
}
