export type DeploymentEnv = 'development' | 'test' | 'staging' | 'production';

export function getDeploymentEnv(env: NodeJS.ProcessEnv = process.env): DeploymentEnv {
  const appEnv = (env.APP_ENV || '').trim().toLowerCase();
  const nodeEnv = (env.NODE_ENV || '').trim().toLowerCase();

  if (appEnv === 'staging' || nodeEnv === 'staging') {
    return 'staging';
  }
  if (appEnv === 'production' || nodeEnv === 'production') {
    return 'production';
  }
  if (appEnv === 'test' || nodeEnv === 'test') {
    return 'test';
  }
  return 'development';
}

export function isStrictDeploymentEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  const current = getDeploymentEnv(env);
  return current === 'staging' || current === 'production';
}

export interface DeploymentGuardResult {
  ok: boolean;
  deploymentEnv: DeploymentEnv;
  multiInstanceDetected: boolean;
  reason?: string;
}

export function validateSingleInstanceDeployment(
  env: NodeJS.ProcessEnv = process.env,
  hasRedisAdapter = false,
): DeploymentGuardResult {
  const deploymentEnv = getDeploymentEnv(env);
  if (hasRedisAdapter) {
    return { ok: true, deploymentEnv, multiInstanceDetected: false };
  }

  const replicaVars = [
    ['BACKEND_REPLICAS', env.BACKEND_REPLICAS],
    ['INSTANCE_COUNT', env.INSTANCE_COUNT],
    ['WEB_CONCURRENCY', env.WEB_CONCURRENCY],
    ['PM2_INSTANCES', env.PM2_INSTANCES],
  ] as const;

  let multiReason: string | undefined;
  for (const [name, raw] of replicaVars) {
    if (!raw) continue;
    const n = Number(raw);
    if (Number.isFinite(n) && n > 1) {
      multiReason = `${name}=${n}`;
      break;
    }
  }

  if (!multiReason && env.NODE_APP_INSTANCE !== undefined && env.NODE_APP_INSTANCE !== '') {
    const idx = Number(env.NODE_APP_INSTANCE);
    if (Number.isFinite(idx) && idx > 0) {
      multiReason = `NODE_APP_INSTANCE=${idx}`;
    }
  }

  if (!multiReason && String(env.CLUSTER_MODE || '').toLowerCase() === 'true') {
    multiReason = 'CLUSTER_MODE=true';
  }

  if (multiReason) {
    const message =
      `[Socket.IO] Multi-instance deployment detected (${multiReason}) without @socket.io/redis-adapter. ` +
      `${deploymentEnv} must run with exactly 1 backend replica until Redis adapter support is enabled.`;
    if (deploymentEnv === 'staging' || deploymentEnv === 'production') {
      throw new Error(message);
    }
    return {
      ok: false,
      deploymentEnv,
      multiInstanceDetected: true,
      reason: message,
    };
  }

  return { ok: true, deploymentEnv, multiInstanceDetected: false };
}
