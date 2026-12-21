import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { isUuid, supabase } from '../lib/supabase';
import {
  LiveKitConfig,
  getLiveKitConfig,
  getLiveKitTokenTtlSeconds,
  mintLiveKitToken,
} from '../services/livekit';
import { defaultRedisBackend, RedisBackend } from '../services/redis';
import {
  RoomDbClient,
  isPairBlocked,
  isUserSeatedInRoom,
  isValidRoomId,
  verifyLiveRoomAccess,
} from '../services/rooms';

const CALL_ROOM_REGEX =
  /^call-([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-(\d+)$/i;

export interface LiveKitRouteDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
  getLiveKitConfigFn?: () => LiveKitConfig | null;
  mintTokenFn?: typeof mintLiveKitToken;
  redisBackend?: RedisBackend;
}

export function createLiveKitRouter(deps: LiveKitRouteDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const getConfig = deps.getLiveKitConfigFn ?? getLiveKitConfig;
  const mintToken = deps.mintTokenFn ?? mintLiveKitToken;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;

  router.post('/token', async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const rawRoomId = (req.body as { roomId?: unknown } | undefined)?.roomId;
    const roomId = typeof rawRoomId === 'string' ? rawRoomId.trim() : '';
    if (!isValidRoomId(roomId)) {
      res.status(400).json({ error: 'Valid roomId is required' });
      return;
    }

    const cfg = getConfig();
    if (!cfg || !cfg.apiKey || !cfg.apiSecret) {
      res.status(503).json({ error: 'LiveKit credentials are not configured' });
      return;
    }

    let canPublish = false;

    if (roomId.startsWith('call-')) {
      const match = CALL_ROOM_REGEX.exec(roomId);
      if (!match) {
        res.status(403).json({ error: 'Invalid call room identifier' });
        return;
      }
      const [, userA, userB] = match;
      if (authUser.id !== userA && authUser.id !== userB) {
        res.status(403).json({ error: 'Not authorized to join this call room' });
        return;
      }
      if (await isPairBlocked(userA, userB, db)) {
        res.status(403).json({ error: 'Call blocked between participants' });
        return;
      }
      canPublish = true;
    } else {
      const access = await verifyLiveRoomAccess(roomId, authUser.id, db, redisBackend);
      if (!access.ok) {
        res.status(access.status).json({ error: access.message, code: access.code });
        return;
      }

      const isHost = access.room.host_id === authUser.id;
      const isSeated = isHost
        ? true
        : await isUserSeatedInRoom(roomId, authUser.id, db, redisBackend);
      canPublish = isHost || isSeated;
    }

    let verifiedName = 'Guest';
    if (db && isUuid(authUser.id)) {
      try {
        const { data: userRow } = await db
          .from('users')
          .select('name')
          .eq('id', authUser.id)
          .maybeSingle();
        if (userRow?.name) {
          verifiedName = String(userRow.name).slice(0, 60);
        }
      } catch {
        // Keep safe default display name
      }
    }

    try {
      const ttlSeconds = getLiveKitTokenTtlSeconds();
      const token = await mintToken({
        identity: authUser.id,
        name: verifiedName,
        room: roomId,
        canPublish,
        canPublishData: canPublish,
        canSubscribe: true,
        ttlSeconds,
        config: cfg,
      });
      res.json({ token, canPublish, expiresIn: ttlSeconds });
    } catch {
      res.status(503).json({
        error: 'LiveKit token generation failed',
      });
    }
  });

  return router;
}

export default createLiveKitRouter();
