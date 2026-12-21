import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import {
  HOST_HEARTBEAT_INTERVAL_MS,
  createHostHeartbeatRunner,
  resolveHostHeartbeatEligibility,
} from './hostHeartbeat';

function loadSendHostHeartbeatApiFromBarrel() {
  const originalLoad = (Module as unknown as { _load: (...args: any[]) => any })._load;
  (globalThis as Record<string, unknown>).__DEV__ = false;
  process.env.EXPO_PUBLIC_APP_ENV = 'development';

  (Module as unknown as { _load: (...args: any[]) => any })._load = function patchedLoad(
    request: string,
    parent: unknown,
    isMain: boolean,
  ) {
    if (request === 'expo-constants') {
      return { default: {}, expoConfig: {} };
    }
    if (request === 'react-native') {
      return {
        NativeModules: {},
        TurboModuleRegistry: { get: () => null },
      };
    }
    if (request.endsWith('/supabase') || request === '../supabase') {
      return {
        isSupabaseReady: false,
        supabase: null,
        getSupabaseAccessToken: async () => 'test-jwt-token',
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const barrelPath = path.resolve(__dirname, '../../../services/api.ts');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const apiBarrel = require(barrelPath) as {
      sendHostHeartbeatApi: (roomId: string) => Promise<{ totalLiveMinutes: number; throttled: boolean }>;
    };
    return apiBarrel.sendHostHeartbeatApi;
  } finally {
    (Module as unknown as { _load: (...args: any[]) => any })._load = originalLoad;
  }
}

test('ROOM-001 mobile API: barrel-exported sendHostHeartbeatApi sends POST /api/host/heartbeat with { roomId } and auth header', async () => {
  const sendHostHeartbeatApi = loadSendHostHeartbeatApiFromBarrel();
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; init?: RequestInit }> = [];

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(input), init });
    return new Response(JSON.stringify({ totalLiveMinutes: 5, throttled: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const result = await sendHostHeartbeatApi('  room-active-42  ');
    assert.deepEqual(result, { totalLiveMinutes: 5, throttled: false });
    assert.equal(captured.length, 1);
    assert.match(captured[0].url, /\/api\/host\/heartbeat$/);
    assert.equal(captured[0].init?.method, 'POST');
    assert.equal(
      (captured[0].init?.headers as Record<string, string>)?.Authorization,
      'Bearer test-jwt-token',
    );
    assert.deepEqual(JSON.parse(String(captured[0].init?.body)), { roomId: 'room-active-42' });

    await assert.rejects(() => sendHostHeartbeatApi('   '), /roomId is required/i);
    assert.equal(captured.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ROOM-001 mobile host check: runs only for authenticated host of active room', () => {
  assert.deepEqual(
    resolveHostHeartbeatEligibility({
      roomId: 'room-99',
      isRoomHost: true,
      hostUserId: 'host-uuid-1',
      resolvedHostId: 'host-uuid-1',
      currentUserId: 'host-uuid-1',
    }),
    { shouldRun: true, roomId: 'room-99' },
  );

  // Deep link / cold join: hostId resolved after room:joined
  assert.deepEqual(
    resolveHostHeartbeatEligibility({
      roomId: 'room-99',
      isRoomHost: false,
      hostUserId: undefined,
      resolvedHostId: 'host-uuid-1',
      currentUserId: 'host-uuid-1',
    }),
    { shouldRun: true, roomId: 'room-99' },
  );

  // Non-host listener never runs host heartbeat
  assert.deepEqual(
    resolveHostHeartbeatEligibility({
      roomId: 'room-99',
      isRoomHost: false,
      hostUserId: 'host-uuid-1',
      resolvedHostId: 'host-uuid-1',
      currentUserId: 'listener-uuid-2',
    }),
    { shouldRun: false, roomId: 'room-99' },
  );

  // Name-only initial guess is revoked once room:joined identifies a different host
  assert.deepEqual(
    resolveHostHeartbeatEligibility({
      roomId: 'room-99',
      isRoomHost: true,
      hostUserId: undefined,
      resolvedHostId: 'host-uuid-1',
      currentUserId: 'listener-uuid-2',
    }),
    { shouldRun: false, roomId: 'room-99' },
  );

  // Guest / demo user or missing roomId never sends heartbeat
  assert.deepEqual(
    resolveHostHeartbeatEligibility({
      roomId: 'room-99',
      isRoomHost: true,
      currentUserId: 'demo-user',
    }),
    { shouldRun: false, roomId: 'room-99' },
  );
  assert.deepEqual(
    resolveHostHeartbeatEligibility({
      roomId: '   ',
      isRoomHost: true,
      currentUserId: 'host-uuid-1',
    }),
    { shouldRun: false, roomId: '' },
  );
});

test('ROOM-001 mobile runner: passes active roomId, absorbs transient blips, and warns once on persistent failures', async () => {
  assert.equal(HOST_HEARTBEAT_INTERVAL_MS, 30_000);

  const sentRoomIds: string[] = [];
  const warnings: Array<{ msg: string; details: Record<string, unknown> }> = [];
  let mode: 'ok' | 'network-fail' | 'bad-request' = 'network-fail';

  const runner = createHostHeartbeatRunner({
    roomId: 'room-active-7',
    sendHeartbeat: async (roomId) => {
      sentRoomIds.push(roomId);
      if (mode === 'network-fail') {
        throw new Error('Network request failed');
      }
      if (mode === 'bad-request') {
        const err = new Error('roomId is required') as Error & { status?: number };
        err.status = 400;
        throw err;
      }
      return { totalLiveMinutes: 3, throttled: false };
    },
    onWarn: (msg, details) => warnings.push({ msg, details }),
  });

  // 1st transient network failure: no crash, no noisy warning yet
  assert.equal(await runner.tick(), null);
  assert.equal(warnings.length, 0);
  assert.equal(runner.getConsecutiveFailures(), 1);

  // Recovery clears failure streak without logging noise
  mode = 'ok';
  assert.deepEqual(await runner.tick(), { totalLiveMinutes: 3, throttled: false });
  assert.equal(runner.getConsecutiveFailures(), 0);
  assert.equal(warnings.length, 0);

  // Persistent outage (4 ticks): warns only once at threshold 2, not every 30s
  mode = 'network-fail';
  await runner.tick();
  await runner.tick();
  await runner.tick();
  await runner.tick();
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].details.roomId, 'room-active-7');
  assert.equal(warnings[0].details.consecutiveFailures, 2);

  // Distinct contract error (400) warns once immediately without repeating
  mode = 'bad-request';
  await runner.tick();
  await runner.tick();
  assert.equal(warnings.length, 2);
  assert.equal(warnings[1].details.status, 400);
  assert.deepEqual(sentRoomIds, new Array(8).fill('room-active-7'));
});

test('ROOM-001 mobile runner: ignores in-flight settlement after reset() and guards overlapping ticks', async () => {
  const warnings: Array<{ msg: string; details: Record<string, unknown> }> = [];
  let requestCount = 0;
  let rejectInFlight!: (err: unknown) => void;
  let resolveSecond!: (res: { totalLiveMinutes: number; throttled: boolean }) => void;

  const runner = createHostHeartbeatRunner({
    roomId: 'room-cleanup-1',
    sendHeartbeat: () => {
      requestCount += 1;
      if (requestCount === 1) {
        return new Promise((_, reject) => {
          rejectInFlight = reject;
        });
      }
      return new Promise((resolve) => {
        resolveSecond = resolve;
      });
    },
    onWarn: (msg, details) => warnings.push({ msg, details }),
  });

  // Start tick 1 and overlap tick 2 while in-flight -> single HTTP call
  const firstTick = runner.tick();
  const overlappedTick = runner.tick();
  assert.equal(requestCount, 1);
  assert.equal(await overlappedTick, null);

  // Cleanup / reset runs while tick 1 is still in-flight
  runner.reset();

  // Late 403 rejection from room-ended race must not warn or bump failures
  const err403 = new Error('Active hosted live room required') as Error & { status?: number };
  err403.status = 403;
  rejectInFlight(err403);
  assert.equal(await firstTick, null);
  assert.equal(warnings.length, 0);
  assert.equal(runner.getConsecutiveFailures(), 0);

  // Runner remains usable for a new post-reset tick
  const nextTick = runner.tick();
  assert.equal(requestCount, 2);
  resolveSecond({ totalLiveMinutes: 4, throttled: false });
  assert.deepEqual(await nextTick, { totalLiveMinutes: 4, throttled: false });
});

test('ROOM-001 hook wiring: useVoiceRoomSocket passes active roomId through host heartbeat helper', () => {
  const hookPath = path.resolve(__dirname, '../hooks/useVoiceRoomSocket.ts');
  const source = fs.readFileSync(hookPath, 'utf8');
  assert.doesNotMatch(source, /sendHostHeartbeatApi\(\)/);
  assert.match(source, /resolveHostHeartbeatEligibility\(/);
  assert.match(source, /createHostHeartbeatRunner\(/);
  assert.match(source, /sendHeartbeat:\s*sendHostHeartbeatApi/);
});
