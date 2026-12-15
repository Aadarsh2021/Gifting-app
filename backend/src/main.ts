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
  console.warn(deploymentGuard.reason);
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

// Route Mounts
app.use('/api/auth', authRouter);
app.use('/api/livekit', livekitRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/social', socialRouter);
app.use('/api/chat', chatRouter);
app.use('/api/profile', profileRouter);
app.use('/api/economy', economyRouter);
app.use('/api/payouts', payoutsRouter);
app.use('/api/kyc', kycRouter);
app.use('/api/account', accountRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/rewards', rewardsRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/host', hostRouter);
app.use('/api/rooms', roomsRouter);
app.use('/api/moments', momentsRouter);

// Socket Handlers & PK Loop
attachSocketHandlers(io);
startPkInterval(io);

// Server Entry Point
const PORT = process.env.PORT || 4000;
server.listen(Number(PORT), '0.0.0.0', () => {
  const redisStatus = getRedisConnectionStatus();
  console.log(`[Indigo Backend] Running on http://0.0.0.0:${PORT} (env=${getDeploymentEnv()})`);
  console.log(
    '[Socket.IO Constraint] Running single-instance without @socket.io/redis-adapter; staging/production MUST use exactly 1 backend replica.',
  );
  console.log(
    `[Redis Status] state=${redisStatus.state} connected=${isRedisConnected} target=${redisStatus.target}`,
  );
  void loadPkSessionsFromDb();
  void ensureGiftsCatalogSeeded();
});
