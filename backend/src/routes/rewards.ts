import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { isMissingDbObjectError, supabase } from '../lib/supabase';
import { DAILY_TASK_CATALOG } from '../lib/constants';
import { RoomDbClient } from '../services/rooms';

export interface RewardsRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

const utcIsoDate = (now = new Date(), offsetDays = 0) => {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays));
  return d.toISOString().slice(0, 10);
};

const utcStartOfDayIso = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();

export function computeCheckInStatus(
  rawStreak: unknown,
  lastCheckInRaw: unknown,
  now = new Date(),
): {
  checkInStreak: number;
  checkedInToday: boolean;
  nextCheckInDay: number;
  nextCheckInReward: number;
  date: string;
} {
  const today = utcIsoDate(now, 0);
  const yesterday = utcIsoDate(now, -1);
  const lastCheckIn = lastCheckInRaw ? String(lastCheckInRaw).slice(0, 10) : null;
  const checkedInToday = lastCheckIn === today;
  const streakNumber = Number(rawStreak ?? 0);
  const validPrevStreak =
    checkedInToday || lastCheckIn === yesterday
      ? Number.isFinite(streakNumber) && streakNumber > 0
        ? Math.floor(streakNumber)
        : 0
      : 0;
  const nextCheckInDay = validPrevStreak >= 7 ? 1 : validPrevStreak + 1;
  const nextCheckInReward = nextCheckInDay === 7 ? 500 : 50 * nextCheckInDay;

  return {
    checkInStreak: validPrevStreak,
    checkedInToday,
    nextCheckInDay,
    nextCheckInReward,
    date: today,
  };
}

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

  const now = new Date();
  const checkIn = computeCheckInStatus(userRow?.check_in_streak, userRow?.last_check_in, now);
  const today = checkIn.date;
  const todayStartIso = utcStartOfDayIso(now);
  const rawState = (userRow?.daily_tasks_state || {}) as Record<string, string>;

  const completedMap: Record<string, boolean> = {
    join_room: false,
    send_gift: false,
    post_moment: false,
  };

  try {
    const [activityRes, roomRes, seatRes, giftRes, momentRes] = await Promise.allSettled([
      db
        .from('user_daily_activity')
        .select('joined_room_at, sent_gift_at, posted_moment_at')
        .eq('user_id', authUser.id)
        .eq('activity_date', today)
        .maybeSingle(),
      db
        .from('rooms')
        .select('id')
        .eq('host_id', authUser.id)
        .gte('created_at', todayStartIso)
        .limit(1)
        .maybeSingle(),
      db
        .from('room_seats')
        .select('room_id')
        .eq('user_id', authUser.id)
        .gte('updated_at', todayStartIso)
        .limit(1)
        .maybeSingle(),
      db
        .from('gift_transactions')
        .select('id')
        .eq('sender_id', authUser.id)
        .gte('created_at', todayStartIso)
        .limit(1)
        .maybeSingle(),
      db
        .from('moments')
        .select('id')
        .eq('user_id', authUser.id)
        .gte('created_at', todayStartIso)
        .limit(1)
        .maybeSingle(),
    ]);

    const activityRow =
      activityRes.status === 'fulfilled' && !activityRes.value.error ? activityRes.value.data : null;
    completedMap.join_room = Boolean(
      activityRow?.joined_room_at ||
        (roomRes.status === 'fulfilled' && !roomRes.value.error && roomRes.value.data?.id) ||
        (seatRes.status === 'fulfilled' && !seatRes.value.error && seatRes.value.data?.room_id),
    );
    completedMap.send_gift = Boolean(
      activityRow?.sent_gift_at ||
        (giftRes.status === 'fulfilled' && !giftRes.value.error && giftRes.value.data?.id),
    );
    completedMap.post_moment = Boolean(
      activityRow?.posted_moment_at ||
        (momentRes.status === 'fulfilled' && !momentRes.value.error && momentRes.value.data?.id),
    );
  } catch {
    // Keep claimedToday authoritative if optional progress lookups fail.
  }

  const tasks = DAILY_TASK_CATALOG.map((task) => {
    const claimedToday = rawState[task.id] === today;
    const completedToday = claimedToday || Boolean(completedMap[task.id]);
    return {
      ...task,
      claimedToday,
      completedToday,
      progress: completedToday ? task.target : 0,
    };
  });

  res.json({
    checkInStreak: checkIn.checkInStreak,
    checkedInToday: checkIn.checkedInToday,
    nextCheckInDay: checkIn.nextCheckInDay,
    nextCheckInReward: checkIn.nextCheckInReward,
    date: today,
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
