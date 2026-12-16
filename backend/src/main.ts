import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { Server } from 'socket.io';

import { getDeploymentEnv, validateSingleInstanceDeployment } from './lib/env';
import { logger } from './lib/logger';
import { supabase } from './lib/supabase';
import { generalLimiter, strictLimiter } from './middleware/rateLimit';

// Routers
import authRouter from './routes/auth';
import livekitRouter from './routes/livekit';
import paymentsRouter from './routes/payments';
import socialRouter from './routes/social';
import chatRouter from './routes/chat';
import profileRouter from './routes/profile';
import economyRouter from './routes/economy';
import payoutsRouter from './routes/payouts';
import kycRouter from './routes/kyc';
import accountRouter from './routes/account';
import notificationsRouter from './routes/notifications';
import rewardsRouter from './routes/rewards';
import leaderboardRouter from './routes/leaderboard';
import hostRouter from './routes/host';
import roomsRouter from './routes/rooms';
import momentsRouter from './routes/moments';

// Sockets & Services
import { attachSocketHandlers } from './sockets/index';
import { startPkInterval } from './sockets/pk_interval';
import { ensureGiftsCatalogSeeded } from './services/gifts';
import { validateLiveKitStartupConfig } from './services/livekit';
import { loadPkSessionsFromDb } from './services/pk';
import { getRedisConnectionStatus, isRedisConnected } from './services/redis';

// Startup Environment & Deployment Guards:
// 1. LiveKit must fail closed in staging/production when real credentials or URL are missing.
// 2. Socket.IO runs WITHOUT @socket.io/redis-adapter; staging/production MUST run exactly 1 backend replica.
const deploymentGuard = validateSingleInstanceDeployment();
if (!deploymentGuard.ok && deploymentGuard.reason) {
  logger.warn('startup', 'single_instance_guard', { reason: deploymentGuard.reason });
}
validateLiveKitStartupConfig();

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : '*';

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '100kb' }));

// Rate Limiters
app.use('/api/', generalLimiter);
app.use(
  [
    '/api/payments',
    '/api/payouts',
    '/api/kyc',
    '/api/account',
    '/api/notifications',
    '/api/games',
    '/api/economy',
    '/api/moments',
    '/api/social',
    '/api/chat',
    '/api/profile',
    '/api/rewards',
    '/api/host',
    '/api/rooms',
  ],
  strictLimiter,
);

const server = http.createServer(app);
export const io = new Server(server, { cors: { origin: allowedOrigins } });
app.set('io', io);

// Health Check Endpoint
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    supabase: Boolean(supabase),
    redisConnected: isRedisConnected,
    timestamp: new Date().toISOString(),
  });
});

// Route Mounts (isolated per feature module)
function safeMount(mountPath: string, router: express.Router): void {
  try {
    app.use(mountPath, router);
  } catch (err) {
    logger.error('startup', 'route_mount_failed', { path: mountPath, error: err });
  }
}

safeMount('/api/auth', authRouter);
safeMount('/api/livekit', livekitRouter);
safeMount('/api/payments', paymentsRouter);
safeMount('/api/social', socialRouter);
safeMount('/api/chat', chatRouter);
safeMount('/api/profile', profileRouter);
safeMount('/api/economy', economyRouter);
safeMount('/api/payouts', payoutsRouter);
safeMount('/api/kyc', kycRouter);
safeMount('/api/account', accountRouter);
safeMount('/api/notifications', notificationsRouter);
safeMount('/api/rewards', rewardsRouter);
safeMount('/api/leaderboard', leaderboardRouter);
safeMount('/api/host', hostRouter);
safeMount('/api/rooms', roomsRouter);
safeMount('/api/moments', momentsRouter);

// Global Express Error Boundary — prevents unhandled route errors from crashing the server
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error(
    'http',
    'unhandled_route_error',
    { method: req.method, path: req.originalUrl, error: err },
    { throttleKey: `http_err:${req.method}:${req.path}`, throttleMs: 10_000 },
  );
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

process.on('unhandledRejection', (reason) => {
  logger.error('process', 'unhandled_rejection', { error: reason }, { throttleKey: 'unhandled_rejection', throttleMs: 10_000 });
});

process.on('uncaughtException', (err) => {
  logger.error('process', 'uncaught_exception', { error: err });
});

// Socket Handlers & PK Loop
attachSocketHandlers(io);
startPkInterval(io);

// Server Entry Point
const PORT = process.env.PORT || 4000;
server.listen(Number(PORT), '0.0.0.0', () => {
  const redisStatus = getRedisConnectionStatus();
  logger.info('startup', 'server_listening', {
    port: Number(PORT),
    env: getDeploymentEnv(),
    logLevel: process.env.LOG_LEVEL || 'default',
    redisState: redisStatus.state,
    redisConnected: isRedisConnected,
    redisTarget: redisStatus.target,
    socketIoMode: 'single-instance',
  });
  void loadPkSessionsFromDb();
  void ensureGiftsCatalogSeeded();
});
