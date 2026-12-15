import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { deletingUserIds } from '../lib/state';
import { supabase } from '../lib/supabase';
import { LiveKitRoomService } from '../services/livekit';
import { RedisBackend, defaultRedisBackend } from '../services/redis';
import { RoomDbClient, cleanupUserRoomsAndSeatsOnDelete } from '../services/rooms';

export interface AccountRouteDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
  redisBackend?: RedisBackend;
  livekitService?: LiveKitRoomService | null;
}

export async function handleDeleteAccount(
  req: Request,
  res: Response,
  deps: AccountRouteDeps = {},
) {
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;

  const livekitService = deps.livekitService;

  const authUser = await authFn(req, res);
  if (!authUser) return;
  if (!db) {
    res.status(503).json({ error: 'Database client unavailable' });
    return;
  }

  if (deletingUserIds.has(authUser.id)) {
    res.status(409).json({ error: 'Account deletion already in progress' });
    return;
  }

  deletingUserIds.add(authUser.id);
  try {
    const io = req.app.get('io');
    await cleanupUserRoomsAndSeatsOnDelete(authUser.id, io, db, redisBackend, livekitService);

    const { error } = await db.auth.admin.deleteUser(authUser.id);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Account deletion failed' });
  } finally {
    deletingUserIds.delete(authUser.id);
  }
}

export function createAccountRouter(deps: AccountRouteDeps = {}) {
  const router = Router();

  router.delete('/', (req, res) => {
    void handleDeleteAccount(req, res, deps);
  });

  router.post('/delete', (req, res) => {
    void handleDeleteAccount(req, res, deps);
  });

  return router;
}

export default createAccountRouter();
