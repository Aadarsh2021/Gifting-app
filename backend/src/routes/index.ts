import { Router } from 'express';
import { logger } from '../lib/logger';
import { strictLimiter } from '../middleware/rateLimit';

import authRouter from './auth';
import livekitRouter from './livekit';
import paymentsRouter from './payments';
import socialRouter from './social';
import chatRouter from './chat';
import profileRouter from './profile';
import economyRouter from './economy';
import payoutsRouter from './payouts';
import kycRouter from './kyc';
import accountRouter from './account';
import notificationsRouter from './notifications';
import rewardsRouter from './rewards';
import leaderboardRouter from './leaderboard';
import hostRouter from './host';
import roomsRouter from './rooms';
import momentsRouter from './moments';

interface RouteMount {
  path: string;
  router: Router;
  strict?: boolean;
}

const API_ROUTES: RouteMount[] = [
  { path: '/auth', router: authRouter, strict: true },
  { path: '/livekit', router: livekitRouter, strict: true },
  { path: '/payments', router: paymentsRouter, strict: true },
  { path: '/social', router: socialRouter, strict: true },
  { path: '/chat', router: chatRouter, strict: true },
  { path: '/profile', router: profileRouter, strict: true },
  { path: '/economy', router: economyRouter, strict: true },
  { path: '/payouts', router: payoutsRouter, strict: true },
  { path: '/kyc', router: kycRouter, strict: true },
  { path: '/account', router: accountRouter, strict: true },
  { path: '/notifications', router: notificationsRouter, strict: true },
  { path: '/rewards', router: rewardsRouter, strict: true },
  { path: '/leaderboard', router: leaderboardRouter },
  { path: '/host', router: hostRouter, strict: true },
  { path: '/rooms', router: roomsRouter, strict: true },
  { path: '/moments', router: momentsRouter, strict: true },
];

/**
 * Builds the unified API router mounted under both `/api/v1` and `/api`.
 */
export function createApiRouter(): Router {
  const api = Router();

  for (const mount of API_ROUTES) {
    try {
      if (mount.strict) {
        api.use(mount.path, strictLimiter, mount.router);
      } else {
        api.use(mount.path, mount.router);
      }
    } catch (err) {
      logger.error('startup', 'route_mount_failed', { path: mount.path, error: err });
    }
  }

  return api;
}
