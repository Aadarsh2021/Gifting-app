import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

/**
 * Wraps an async Express route handler so rejected promises are forwarded
 * to the global Express error boundary instead of causing unhandled rejections.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404 handler for unmatched API routes.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

/**
 * Global Express error boundary.
 * Operational `AppError` instances return their configured status code and message;
 * unexpected errors are logged and return a sanitized 500 response.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('http', 'operational_server_error', {
        method: req.method,
        path: req.originalUrl,
        code: err.code,
        statusCode: err.statusCode,
        error: err,
      });
    }
    if (!res.headersSent) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
    }
    return;
  }

  logger.error(
    'http',
    'unhandled_route_error',
    { method: req.method, path: req.originalUrl, error: err },
    { throttleKey: `http_err:${req.method}:${req.path}`, throttleMs: 10_000 },
  );

  if (!res.headersSent) {
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
}
