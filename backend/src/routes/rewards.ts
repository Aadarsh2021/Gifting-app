import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { DAILY_TASK_CATALOG } from '../lib/constants';

const router = Router();

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

router.get('/status', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow, error } = await supabase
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
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow, error } = await supabase
    .from('users')
    .select('coins, check_in_streak, last_check_in')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !userRow) {
    res.status(404).json({ error: error?.message || 'User not found' });
    return;
  }

  const today = todayIsoDate();
  const lastCheckIn = userRow.last_check_in ? String(userRow.last_check_in).slice(0, 10) : null;
  if (lastCheckIn === today) {
    res.status(400).json({ error: 'Already checked in today' });
    return;
  }

  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const prevStreak = lastCheckIn === yesterday ? Number(userRow.check_in_streak ?? 0) : 0;
  const nextStreak = prevStreak >= 7 ? 1 : prevStreak + 1;
  const reward = nextStreak === 7 ? 500 : 50 * nextStreak;
  const newCoins = Number(userRow.coins ?? 0) + reward;

  const { error: updateError } = await supabase
    .from('users')
    .update({
      coins: newCoins,
      check_in_streak: nextStreak,
      last_check_in: today,
    })
    .eq('id', authUser.id);

  if (updateError) {
    res.status(500).json({ error: updateError.message });
    return;
  }

  res.json({
    reward,
    checkInStreak: nextStreak,
    checkedInToday: true,
    coins: newCoins,
  });
});

router.post('/task', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { taskId } = req.body as { taskId?: string };
  const task = DAILY_TASK_CATALOG.find((item) => item.id === taskId);
  if (!task) {
    res.status(400).json({ error: 'Invalid taskId' });
    return;
  }

  const { data: userRow, error } = await supabase
    .from('users')
    .select('coins, daily_tasks_state')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !userRow) {
    res.status(404).json({ error: error?.message || 'User not found' });
    return;
  }

  const today = todayIsoDate();
  const state = { ...((userRow.daily_tasks_state || {}) as Record<string, string>) };
  if (state[task.id] === today) {
    res.status(400).json({ error: 'Task reward already claimed today' });
    return;
  }

  state[task.id] = today;
  const newCoins = Number(userRow.coins ?? 0) + task.reward;

  const { error: updateError } = await supabase
    .from('users')
    .update({
      coins: newCoins,
      daily_tasks_state: state,
    })
    .eq('id', authUser.id);

  if (updateError) {
    res.status(500).json({ error: updateError.message });
    return;
  }

  res.json({
    taskId: task.id,
    reward: task.reward,
    coins: newCoins,
  });
});

export default router;
