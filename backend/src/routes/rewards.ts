import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { isMissingDbObjectError, supabase } from '../lib/supabase';
import { DAILY_TASK_CATALOG } from '../lib/constants';
import { RoomDbClient } from '../services/rooms';

export interface RewardsRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

export function createRewardsRouter(deps: RewardsRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

router.get('/status', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { data: userRow, error } = await db
    .from('users')
    .select('check_in_streak, last_check_in, daily_tasks_state')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const today = todayIsoDate();
  const lastCheckIn = userRow?.last_check_in ? String(userRow.last_check_in).slice(0, 10) : null;
  const checkedInToday = lastCheckIn === today;
  const streak = Number(userRow?.check_in_streak ?? 0);
  const rawState = (userRow?.daily_tasks_state || {}) as Record<string, string>;

  const tasks = DAILY_TASK_CATALOG.map((task) => ({
    ...task,
    claimedToday: rawState[task.id] === today,
  }));

  res.json({
    checkInStreak: streak,
    checkedInToday,
    tasks,
  });
});

router.post('/checkin', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { data, error } = await (db as any).rpc('claim_daily_checkin_atomic', {
    p_user_id: authUser.id,
  });

  if (error) {
    if (isMissingDbObjectError(error)) {
      res.status(503).json({
        error: 'Daily check-in requires database migration v16.',
        code: 'MIGRATION_REQUIRED',
      });
      return;
    }
    const msg = error.message || 'Check-in failed';
    const status = /already checked in/i.test(msg) ? 400 : 500;
    res.status(status).json({ error: msg });
    return;
  }

  const row = (Array.isArray(data) ? data[0] : data) as {
    reward?: number;
    checkInStreak?: number;
    checkedInToday?: boolean;
    coins?: number;
  } | null;

  res.json({
    reward: Number(row?.reward ?? 0),
    checkInStreak: Number(row?.checkInStreak ?? 1),
    checkedInToday: Boolean(row?.checkedInToday ?? true),
    coins: Number(row?.coins ?? 0),
  });
});

router.post('/task', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { taskId } = req.body as { taskId?: string };
  const task = DAILY_TASK_CATALOG.find((item) => item.id === taskId);
  if (!task) {
    res.status(400).json({ error: 'Invalid taskId' });
    return;
  }

  const { data, error } = await (db as any).rpc('claim_daily_task_atomic', {
    p_user_id: authUser.id,
    p_task_id: task.id,
    p_reward: task.reward,
  });

  if (error) {
    if (isMissingDbObjectError(error)) {
      res.status(503).json({
        error: 'Daily task rewards require database migration v16.',
        code: 'MIGRATION_REQUIRED',
      });
      return;
    }
    const msg = error.message || 'Task claim failed';
    const status = /already claimed|complete the task first|invalid/i.test(msg) ? 400 : 500;
    res.status(status).json({ error: msg });
    return;
  }

  const row = (Array.isArray(data) ? data[0] : data) as {
    taskId?: string;
    reward?: number;
    coins?: number;
  } | null;

  res.json({
    taskId: String(row?.taskId || task.id),
    reward: Number(row?.reward ?? task.reward),
    coins: Number(row?.coins ?? 0),
  });
});

  return router;
}

export default createRewardsRouter();
