import { Router } from 'express';
import { isStrictDeploymentEnv } from '../lib/env';
import { supabase } from '../lib/supabase';
import { usersByIdentifier, AuthUserRecord } from '../lib/state';

const router = Router();

function isLegacyAuthDisabled(): boolean {
  return isStrictDeploymentEnv() || (Boolean(supabase) && process.env.ALLOW_LEGACY_AUTH !== 'true');
}

router.post('/continue', (req, res) => {
  if (isLegacyAuthDisabled()) {
    res.status(410).json({ error: 'Legacy auth disabled; use Supabase Phone OTP or Google Sign-In' });
    return;
  }
  const { identifier, method = 'OTP' } = req.body as {
    identifier?: string;
    method?: 'OTP' | 'Google' | 'Apple';
  };
  const normalized = (identifier || '').trim().toLowerCase();
  if (!normalized) {
    res.status(400).json({ error: 'identifier is required' });
    return;
  }

  const existing = usersByIdentifier.get(normalized);
  if (existing) {
    res.json({ isNewUser: false, user: existing });
    return;
  }

  const uid = Math.floor(100000 + Math.random() * 899999);
  const created: AuthUserRecord = {
    id: `user-${uid}`,
    uid,
    identifier: normalized,
    name: method === 'OTP' ? `User_${normalized.slice(-4)}` : `${method}_Host`,
    language: 'Hindi',
    coins: 5000,
    points: 0,
    wealthLevel: 1,
    charmLevel: 1,
    vipDaysLeft: 3,
    isVanityId: false,
  };
  usersByIdentifier.set(normalized, created);
  res.json({ isNewUser: true, user: created });
});

router.post('/name', (req, res) => {
  if (isLegacyAuthDisabled()) {
    res.status(410).json({ error: 'Legacy auth disabled; use Supabase profile update' });
    return;
  }
  const { identifier, name } = req.body as { identifier?: string; name?: string };
  const normalized = (identifier || '').trim().toLowerCase();
  const cleanName = (name || '').trim();
  if (!normalized || !cleanName) {
    res.status(400).json({ error: 'identifier and name are required' });
    return;
  }
  const existing = usersByIdentifier.get(normalized);
  if (!existing) {
    res.status(404).json({ error: 'user not found' });
    return;
  }
  existing.name = cleanName;
  res.json({ user: existing });
});

export default router;
