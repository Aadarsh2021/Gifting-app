import { Router } from 'express';
import { config } from '../config/env';
import { isStrictDeploymentEnv } from '../lib/env';
import { requireAuth } from '../middleware/auth';
import { isMissingDbObjectError, supabase } from '../lib/supabase';
import { RoomDbClient } from '../services/rooms';

export interface KycRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

function isValidKycAssetUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createKycRouter(deps: KycRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

router.get('/status', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { data, error } = await db
    .from('users')
    .select('kyc_status, kyc_submitted_at, kyc_selfie_url, kyc_id_url')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    if (isMissingDbObjectError(error)) {
      const { data: fallbackRow, error: fallbackErr } = await db
        .from('users')
        .select('kyc_status')
        .eq('id', authUser.id)
        .maybeSingle();
      if (!fallbackErr) {
        res.json({
          kycStatus: String(fallbackRow?.kyc_status || 'pending'),
          submittedAt: null,
          hasSelfie: false,
          hasIdDoc: false,
          kycSchemaReady: false,
        });
        return;
      }
    }
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({
    kycStatus: String(data?.kyc_status || 'pending'),
    submittedAt: data?.kyc_submitted_at || null,
    hasSelfie: Boolean(data?.kyc_selfie_url),
    hasIdDoc: Boolean(data?.kyc_id_url),
    kycSchemaReady: true,
  });
});

router.post('/verify', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { selfieUrl, idDocUrl, notes } = req.body as {
    selfieUrl?: unknown;
    idDocUrl?: unknown;
    notes?: unknown;
  };

  const strict = isStrictDeploymentEnv();
  const hasSelfie = selfieUrl !== undefined && selfieUrl !== null && String(selfieUrl).trim() !== '';
  const hasIdDoc = idDocUrl !== undefined && idDocUrl !== null && String(idDocUrl).trim() !== '';

  if (hasSelfie && !isValidKycAssetUrl(selfieUrl)) {
    res.status(400).json({ error: 'selfieUrl must be a valid HTTPS URL' });
    return;
  }
  if (hasIdDoc && !isValidKycAssetUrl(idDocUrl)) {
    res.status(400).json({ error: 'idDocUrl must be a valid HTTPS URL' });
    return;
  }

  if (strict && !hasSelfie) {
    res.status(400).json({ error: 'Live selfie upload URL is required for KYC review' });
    return;
  }

  const canAutoVerifyDev = !strict && (config.allowDevKyc || process.env.ALLOW_DEV_KYC === 'true');
  const targetStatus = canAutoVerifyDev ? 'verified' : 'pending_review';

  const patch: Record<string, unknown> = {
    kyc_status: targetStatus,
    kyc_submitted_at: new Date().toISOString(),
  };
  if (hasSelfie) patch.kyc_selfie_url = String(selfieUrl).trim();
  if (hasIdDoc) patch.kyc_id_url = String(idDocUrl).trim();
  if (typeof notes === 'string' && notes.trim()) {
    patch.kyc_notes = notes.trim().slice(0, 300);
  }

  const { error } = await db
    .from('users')
    .update(patch)
    .eq('id', authUser.id);

  if (error) {
    if (isMissingDbObjectError(error)) {
      res.status(503).json({
        error: 'KYC document verification is unavailable until database migration v16 is applied.',
        code: 'MIGRATION_REQUIRED',
      });
      return;
    }
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ kycStatus: targetStatus });
});

  return router;
}

export default createKycRouter();
