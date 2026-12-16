import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { sanitizeText } from '../middleware/moderation';
import { isUuid, supabase } from '../lib/supabase';
import { LiveKitRoomService } from '../services/livekit';
import { defaultRedisBackend, RedisBackend, setHostIdRedis, setSeatsRedis } from '../services/redis';
import {
  RoomDbClient,
  buildDefaultSeats,
  endHostLiveRooms,
  endRoomAuthoritative,
  isValidRoomId,
  verifyRoomHost,
} from '../services/rooms';

export interface RoomsRouteDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
  redisBackend?: RedisBackend;
  livekitService?: LiveKitRoomService | null;
}

const ALLOWED_CATEGORIES = new Set(['Party', 'Voice', 'Video', 'PK', 'Game', 'Music', 'Chill']);

export function createRoomsRouter(deps: RoomsRouteDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;
  const livekitService = deps.livekitService;

  const handleCreateRoom = async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const body = (req.body || {}) as {
      title?: unknown;
      category?: unknown;
      language?: unknown;
      mode?: unknown;
      videoLayout?: unknown;
      maxSeats?: unknown;
      isFamilyOnly?: unknown;
      coverUrl?: unknown;
    };

    const title = sanitizeText(typeof body.title === 'string' ? body.title : '', 60);
    if (!title) {
      res.status(400).json({ error: 'Room title is required' });
      return;
    }

    const rawCat = typeof body.category === 'string' ? body.category.trim() : 'Party';
    const category = ALLOWED_CATEGORIES.has(rawCat) ? rawCat : 'Party';
    const language = sanitizeText(typeof body.language === 'string' ? body.language : 'Hindi', 30) || 'Hindi';
    const mode = body.mode === 'video' || category === 'Video' || category === 'Game' ? 'video' : 'voice';
    const maxSeatsRaw = Number(body.maxSeats ?? (mode === 'video' ? 6 : 12));
    const maxSeats = Number.isInteger(maxSeatsRaw)
      ? Math.min(30, Math.max(2, maxSeatsRaw))
      : 12;
    const isFamilyOnly = Boolean(body.isFamilyOnly);
    const videoLayout =
      typeof body.videoLayout === 'string' && body.videoLayout.length <= 24
        ? body.videoLayout.trim()
        : null;
    const coverUrl =
      typeof body.coverUrl === 'string' && /^https?:\/\//i.test(body.coverUrl.trim())
        ? body.coverUrl.trim().slice(0, 500)
        : null;

    let hostName = 'Host';
    let hostAvatar: string | null = null;
    if (db && isUuid(authUser.id)) {
      const { data: userRow } = await db
        .from('users')
        .select('name, avatar_url')
        .eq('id', authUser.id)
        .maybeSingle();
      if (userRow?.name) hostName = String(userRow.name).slice(0, 60);
      if (userRow?.avatar_url) hostAvatar = String(userRow.avatar_url);
    }

    await endHostLiveRooms(
      authUser.id,
      req.app.get('io'),
      db,
      redisBackend,
      livekitService,
    ).catch(() => undefined);

    const roomId = `room-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const roomPayload = {
      id: roomId,
      host_id: authUser.id,
      host_name: hostName,
      host_avatar: hostAvatar,
      title,
      category,
      language,
      mode,
      video_layout: videoLayout,
      max_seats: maxSeats,
      is_live: true,
      is_family_only: isFamilyOnly,
      listeners_count: 1,
      cover_url: coverUrl,
    };

    if (db) {
      const { error } = await db.from('rooms').insert(roomPayload);
      if (error) {
        res.status(500).json({ error: error.message || 'Could not create live room' });
        return;
      }
    }

    await setHostIdRedis(roomId, authUser.id, redisBackend);
    await setSeatsRedis(roomId, buildDefaultSeats(maxSeats), redisBackend);

    res.status(201).json({
      room: {
        id: roomId,
        hostId: authUser.id,
        host: hostName,
        hostAvatar: hostAvatar ?? undefined,
        title,
        category,
        lang: language,
        mode,
        videoLayout: videoLayout ?? undefined,
        maxSeats,
        isFamilyOnly,
        listeners: 1,
        coverImage: coverUrl ?? undefined,
      },
    });
  };

  router.post('/', handleCreateRoom);
  router.post('/create', handleCreateRoom);

  router.post('/end-my-live', async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;
    try {
      await endHostLiveRooms(authUser.id, req.app.get('io'), db, redisBackend, livekitService);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to end live rooms' });
    }
  });

  router.post('/:roomId/end', async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;
    const roomId = String(req.params.roomId || '').trim();
    if (!isValidRoomId(roomId)) {
      res.status(400).json({ error: 'Invalid roomId' });
      return;
    }
    const isHost = await verifyRoomHost(roomId, authUser.id, db, redisBackend);
    if (!isHost) {
      res.status(403).json({ error: 'Only the room host can end this room' });
      return;
    }
    try {
      await endRoomAuthoritative(roomId, req.app.get('io'), db, redisBackend, livekitService);
      res.json({ ok: true, roomId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to end room' });
    }
  });

  return router;
}

export default createRoomsRouter();
