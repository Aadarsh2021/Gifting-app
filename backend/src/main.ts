import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { Server } from 'socket.io';

import { config, validateSecurityStartupConfig } from './config/env';
import { getDeploymentEnv, validateSingleInstanceDeployment } from './lib/env';
import { logger } from './lib/logger';
import { supabase } from './lib/supabase';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimit';
import { createApiRouter } from './routes';

import { attachSocketHandlers } from './sockets/index';
import { startPkInterval } from './sockets/pk_interval';
import { startHostHeartbeatSweep } from './services/rooms';
import { ensureGiftsCatalogSeeded } from './services/gifts';
import { validateLiveKitStartupConfig } from './services/livekit';
import { loadPkSessionsFromDb } from './services/pk';
import { connectRedis, getRedisConnectionStatus, isRedisConnected } from './services/redis';

// Startup Environment & Deployment Guards:
// 1. Disallow dev-only auth/KYC bypasses in staging/production.
// 2. LiveKit must fail closed in staging/production when real credentials or URL are missing.
// 3. Socket.IO runs WITHOUT @socket.io/redis-adapter; staging/production MUST run exactly 1 backend replica.
validateSecurityStartupConfig();
const deploymentGuard = validateSingleInstanceDeployment();
if (!deploymentGuard.ok && deploymentGuard.reason) {
  logger.warn('startup', 'single_instance_guard', { reason: deploymentGuard.reason });
}
validateLiveKitStartupConfig();

const app = express();
app.set('trust proxy', config.trustProxyHops);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.corsOrigins }));
app.use(
  express.json({
    limit: '100kb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  }),
);

// Global rate limiting for all API routes
app.use('/api', generalLimiter);

const server = http.createServer(app);
export const io = new Server(server, { cors: { origin: config.corsOrigins } });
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

// Versioned & backwards-compatible API mounts
const apiRouter = createApiRouter();
app.use('/api/v1', apiRouter);
app.use('/api', apiRouter);
app.use('/api', notFoundHandler);

// Global Express Error Boundary
app.use(errorHandler);

process.on('unhandledRejection', (reason) => {
  logger.error('process', 'unhandled_rejection', { error: reason }, { throttleKey: 'unhandled_rejection', throttleMs: 10_000 });
});

process.on('uncaughtException', (err) => {
  logger.error('process', 'uncaught_exception', { error: err });
  server.close(() => {
    process.exit(1);
  });
  setTimeout(() => process.exit(1), 5_000).unref();
});

// Socket Handlers & PK Loop
attachSocketHandlers(io);
startPkInterval(io);
startHostHeartbeatSweep(io);

// Server Entry Point
server.listen(config.port, '0.0.0.0', () => {
  const redisStatus = getRedisConnectionStatus();
  logger.info('startup', 'server_listening', {
    port: config.port,
    env: getDeploymentEnv(),
    logLevel: config.logLevel,
    redisState: redisStatus.state,
    redisConnected: isRedisConnected,
    redisTarget: redisStatus.target,
    socketIoMode: 'single-instance',
  });
  void connectRedis();
  void loadPkSessionsFromDb();
  void ensureGiftsCatalogSeeded();
});
