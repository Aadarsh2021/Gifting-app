import test from 'node:test';
import assert from 'node:assert/strict';
import { logger } from '../src/lib/logger';

test('logger respects LOG_LEVEL filtering', () => {
  const prevLevel = process.env.LOG_LEVEL;
  const origInfo = console.info;
  const origError = console.error;
  const infoCalls: string[] = [];
  const errorCalls: string[] = [];

  console.info = (msg?: unknown) => infoCalls.push(String(msg ?? ''));
  console.error = (msg?: unknown) => errorCalls.push(String(msg ?? ''));

  try {
    process.env.LOG_LEVEL = 'error';
    logger.info('test', 'should_be_dropped');
    logger.error('test', 'should_appear');

    assert.equal(infoCalls.length, 0);
    assert.equal(errorCalls.length, 1);
    const parsed = JSON.parse(errorCalls[0]) as Record<string, unknown>;
    assert.equal(parsed.level, 'error');
    assert.equal(parsed.component, 'test');
    assert.equal(parsed.event, 'should_appear');
  } finally {
    console.info = origInfo;
    console.error = origError;
    if (prevLevel === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = prevLevel;
  }
});

test('logger throttles repeated noisy events and reports suppressedCount', async () => {
  const prevLevel = process.env.LOG_LEVEL;
  const origWarn = console.warn;
  const warnCalls: string[] = [];
  console.warn = (msg?: unknown) => warnCalls.push(String(msg ?? ''));

  try {
    process.env.LOG_LEVEL = 'warn';
    logger._resetThrottleForTests();

    logger.warn('redis', 'error', { message: 'conn refused' }, { throttleKey: 'redis:err:test', throttleMs: 50 });
    logger.warn('redis', 'error', { message: 'conn refused' }, { throttleKey: 'redis:err:test', throttleMs: 50 });
    logger.warn('redis', 'error', { message: 'conn refused' }, { throttleKey: 'redis:err:test', throttleMs: 50 });

    assert.equal(warnCalls.length, 1);

    await new Promise((r) => setTimeout(r, 70));
    logger.warn('redis', 'error', { message: 'conn refused' }, { throttleKey: 'redis:err:test', throttleMs: 50 });

    assert.equal(warnCalls.length, 2);
    const second = JSON.parse(warnCalls[1]) as Record<string, unknown>;
    assert.equal(second.suppressedCount, 2);
  } finally {
    console.warn = origWarn;
    logger._resetThrottleForTests();
    if (prevLevel === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = prevLevel;
  }
});

test('logger redacts sensitive fields and truncates oversized strings', () => {
  const prevLevel = process.env.LOG_LEVEL;
  const origInfo = console.info;
  const infoCalls: string[] = [];
  console.info = (msg?: unknown) => infoCalls.push(String(msg ?? ''));

  try {
    process.env.LOG_LEVEL = 'info';
    logger.info('auth', 'check', {
      token: 'super-secret-jwt',
      authorization: 'Bearer abc',
      longText: 'x'.repeat(700),
    });

    assert.equal(infoCalls.length, 1);
    const parsed = JSON.parse(infoCalls[0]) as Record<string, unknown>;
    assert.equal(parsed.token, '[REDACTED]');
    assert.equal(parsed.authorization, '[REDACTED]');
    assert.ok(typeof parsed.longText === 'string' && parsed.longText.includes('...[truncated 200 chars]'));
  } finally {
    console.info = origInfo;
    if (prevLevel === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = prevLevel;
  }
});
