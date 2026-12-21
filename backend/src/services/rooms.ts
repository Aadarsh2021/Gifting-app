/**
 * Barrel re-export for modularized room service submodules.
 * Keeps all existing `services/rooms` imports working without breaking callers or tests.
 */
export * from './rooms/types';
export * from './rooms/roomLock';
export * from './rooms/roomAccess';
export * from './rooms/roomSeats';
export * from './rooms/roomCleanup';
export * from './rooms/hostHeartbeatMonitor';
