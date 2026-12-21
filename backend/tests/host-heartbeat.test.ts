import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createHostRouter } from '../src/routes/host';
import {
  STALE_HOST_HEARTBEAT_THRESHOLD_MS,
  sweepStaleHostRooms,
} from '../src/services/rooms';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const ACTIVE_ROOM_ID = 'room-live-heartbeat-1';

async function withHostServer(
  deps: { authUserId?: string; rpcImpl: (fn: string, params: Record<string, unknown>) => Promise<any> },
  fn: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  const db: any = {
    rpc: deps.rpcImpl,
    from() {
      throw new Error('Unexpected table query during /heartbeat test');
    },
  };
  app.use(
    '/api/host',
    createHostRouter({
      requireAuthFn: async () => ({ id: deps.authUserId ?? HOST_ID }),
      supabaseClient: db,
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('ROOM-001 backend: POST /api/host/heartbeat rejects missing or blank roomId with 400', async () => {
  let rpcCount = 0;
  await withHostServer(
    {
      async rpcImpl() {
        rpcCount += 1;
        return { data: null, error: null };
      },
    },
    async (baseUrl) => {
      for (const body of [{}, { roomId: '' }, { roomId: '   ' }, { roomId: 123 }]) {
        const res = await fetch(`${baseUrl}/api/host/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        assert.equal(res.status, 400);
        const json = (await res.json()) as { error?: string };
        assert.equal(json.error, 'roomId is required for host heartbeat');
      }

      const emptyBodyRes = await fetch(`${baseUrl}/api/host/heartbeat`, { method: 'POST' });
      assert.equal(emptyBodyRes.status, 400);
    },
  );
  assert.equal(rpcCount, 0);
});

test('ROOM-001 backend: POST /api/host/heartbeat forwards authenticated userId and roomId and preserves cooldown/idempotency', async () => {
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
  let lastHeartbeatAt: number | null = null;
  let hostLiveSeconds = 90;

  await withHostServer(
    {
      authUserId: HOST_ID,
      async rpcImpl(fn, params) {
        rpcCalls.push({ fn, params });
        assert.equal(fn, 'record_host_heartbeat_atomic');
        assert.equal(params.p_user_id, HOST_ID);
        assert.equal(params.p_room_id, ACTIVE_ROOM_ID);
        assert.equal(params.p_cooldown_seconds, 25);
        assert.equal(params.p_increment_seconds, 30);

        if (lastHeartbeatAt !== null) {
          return {
            data: { throttled: true, host_live_seconds: hostLiveSeconds },
            error: null,
          };
        }
        lastHeartbeatAt = Date.now();
        hostLiveSeconds += 30;
        return {
          data: { throttled: false, host_live_seconds: hostLiveSeconds },
          error: null,
        };
      },
    },
    async (baseUrl) => {
      const first = await fetch(`${baseUrl}/api/host/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: `  ${ACTIVE_ROOM_ID}  ` }),
      });
      assert.equal(first.status, 200);
      assert.deepEqual(await first.json(), { totalLiveMinutes: 2, throttled: false });

      const secondWithinCooldown = await fetch(`${baseUrl}/api/host/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ACTIVE_ROOM_ID }),
      });
      assert.equal(secondWithinCooldown.status, 200);
      assert.deepEqual(await secondWithinCooldown.json(), { totalLiveMinutes: 2, throttled: true });
    },
  );
  assert.equal(rpcCalls.length, 2);
});

test('ROOM-001 backend: non-host heartbeat fails 403 and v16 cooldown SQL remains intact', async () => {
  await withHostServer(
    {
      authUserId: OTHER_USER_ID,
      async rpcImpl() {
        return {
          data: null,
          error: { message: 'Active hosted live room required for heartbeat' },
        };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/host/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ACTIVE_ROOM_ID }),
      });
      assert.equal(res.status, 403);
      const json = (await res.json()) as { error?: string };
      assert.match(json.error || '', /active hosted live room/i);
    },
  );

  const sqlPath = path.resolve(
    __dirname,
    '../../infra/supabase/migrations/supabase_v16_security_and_ledger.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.record_host_heartbeat_atomic\(/i);
  assert.match(sql, /AND host_id = p_user_id\s+AND is_live = true/i);
  assert.match(sql, /make_interval\(secs => GREATEST\(COALESCE\(p_cooldown_seconds, 25\), 5\)\)/i);
});

function createSweepMockDb(options: {
  rooms: Array<{ id: string; host_id: string; created_at: string; is_live: boolean }>;
  users: Array<{ id: string; last_host_heartbeat_at: string | null }>;
}) {
  const endedRoomIds: string[] = [];
  const clearedSeatRoomIds: string[] = [];
  const deletedPkRoomIds: string[] = [];

  const db: any = {
    from(table: string) {
      if (table === 'rooms') {
        return {
          select() {
            return {
              eq: async (col: string, val: unknown) => {
                assert.equal(col, 'is_live');
                assert.equal(val, true);
                return { data: options.rooms.filter((r) => r.is_live), error: null };
              },
            };
          },
          update(patch: Record<string, unknown>) {
            return {
              eq: async (col: string, val: unknown) => {
                if (col === 'id' && patch.is_live === false) {
                  endedRoomIds.push(String(val));
                  const target = options.rooms.find((r) => r.id === val);
                  if (target) target.is_live = false;
                }
                return { data: null, error: null };
              },
            };
          },
        };
      }
      if (table === 'users') {
        return {
          select() {
            return {
              in: async (col: string, vals: string[]) => {
                assert.equal(col, 'id');
                return {
                  data: options.users.filter((u) => vals.includes(u.id)),
                  error: null,
                };
              },
            };
          },
        };
      }
      if (table === 'room_seats') {
        return {
          update() {
            return {
              eq: async (_col: string, val: unknown) => {
                clearedSeatRoomIds.push(String(val));
                return { data: null, error: null };
              },
            };
          },
        };
      }
      if (table === 'pk_sessions') {
        return {
          delete() {
            return {
              eq: async (_col: string, val: unknown) => {
                deletedPkRoomIds.push(String(val));
                return { data: null, error: null };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { db, endedRoomIds, clearedSeatRoomIds, deletedPkRoomIds };
}

function createFakeIo(activeUserSocketRooms: Record<string, number> = {}) {
  const emitted: Array<{ room: string; event: string; payload: unknown }> = [];
  const io: any = {
    sockets: {
      adapter: {
        rooms: {
          get(key: string) {
            if (!key.startsWith('user:')) return undefined;
            const userId = key.slice('user:'.length);
            const size = activeUserSocketRooms[userId] ?? 0;
            return size > 0 ? { size } : undefined;
          },
        },
      },
    },
    to(room: string) {
      return {
        emit(event: string, payload: unknown) {
          emitted.push({ room, event, payload });
        },
      };
    },
  };
  return { io, emitted };
}

const inactiveRedis: any = {
  isConnected: () => false,
  get: async () => null,
  set: async () => {},
  del: async () => {},
  scanKeys: async () => [],
};

test('Host heartbeat: valid host returns lastHeartbeatAt and stale sweep ends inactive room safely', async () => {
  const heartbeatIso = new Date('2026-12-21T08:00:00.000Z').toISOString();
  await withHostServer(
    {
      authUserId: HOST_ID,
      async rpcImpl() {
        return {
          data: {
            throttled: false,
            host_live_seconds: 120,
            last_host_heartbeat_at: heartbeatIso,
          },
          error: null,
        };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/host/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ACTIVE_ROOM_ID }),
      });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), {
        totalLiveMinutes: 2,
        throttled: false,
        lastHeartbeatAt: heartbeatIso,
      });
    },
  );

  const staleNowMs = Date.parse(heartbeatIso) + STALE_HOST_HEARTBEAT_THRESHOLD_MS + 5_000;
  const { db, endedRoomIds, clearedSeatRoomIds, deletedPkRoomIds } = createSweepMockDb({
    rooms: [
      {
        id: ACTIVE_ROOM_ID,
        host_id: HOST_ID,
        created_at: new Date('2026-12-21T07:50:00.000Z').toISOString(),
        is_live: true,
      },
    ],
    users: [{ id: HOST_ID, last_host_heartbeat_at: heartbeatIso }],
  });
  const { io, emitted } = createFakeIo({});

  const result = await sweepStaleHostRooms({
    db,
    io,
    redisBackend: inactiveRedis,
    livekitService: null,
    nowMs: staleNowMs,
  });

  assert.equal(result.checked, 1);
  assert.deepEqual(result.endedRoomIds, [ACTIVE_ROOM_ID]);
  assert.deepEqual(endedRoomIds, [ACTIVE_ROOM_ID]);
  assert.deepEqual(clearedSeatRoomIds, [ACTIVE_ROOM_ID]);
  assert.deepEqual(deletedPkRoomIds, [ACTIVE_ROOM_ID]);
  assert.deepEqual(emitted, [
    { room: ACTIVE_ROOM_ID, event: 'room:ended', payload: { roomId: ACTIVE_ROOM_ID } },
  ]);
});

test('Host heartbeat: transient outage with active socket or within grace period keeps room live', async () => {
  const baseMs = Date.parse('2026-12-21T08:00:00.000Z');
  const staleHeartbeatIso = new Date(baseMs - STALE_HOST_HEARTBEAT_THRESHOLD_MS - 30_000).toISOString();
  const recentHeartbeatIso = new Date(baseMs - 45_000).toISOString();
  const justCreatedIso = new Date(baseMs - 30_000).toISOString();

  const { db, endedRoomIds } = createSweepMockDb({
    rooms: [
      {
        id: 'room-active-socket',
        host_id: HOST_ID,
        created_at: new Date(baseMs - 600_000).toISOString(),
        is_live: true,
      },
      {
        id: 'room-in-grace',
        host_id: OTHER_USER_ID,
        created_at: new Date(baseMs - 600_000).toISOString(),
        is_live: true,
      },
      {
        id: 'room-brand-new',
        host_id: '33333333-3333-4333-8333-333333333333',
        created_at: justCreatedIso,
        is_live: true,
      },
    ],
    users: [
      { id: HOST_ID, last_host_heartbeat_at: staleHeartbeatIso },
      { id: OTHER_USER_ID, last_host_heartbeat_at: recentHeartbeatIso },
      { id: '33333333-3333-4333-8333-333333333333', last_host_heartbeat_at: null },
    ],
  });
  const { io, emitted } = createFakeIo({ [HOST_ID]: 1 });

  const result = await sweepStaleHostRooms({
    db,
    io,
    redisBackend: inactiveRedis,
    livekitService: null,
    nowMs: baseMs,
  });

  assert.equal(result.checked, 3);
  assert.equal(result.skippedActiveSocket, 1);
  assert.equal(result.skippedWithinGrace, 2);
  assert.deepEqual(result.endedRoomIds, []);
  assert.deepEqual(endedRoomIds, []);
  assert.deepEqual(emitted, []);
});

test('Host heartbeat: reconnect within grace window keeps room alive on subsequent sweep', async () => {
  const startMs = Date.parse('2026-12-21T08:00:00.000Z');
  const users = [{ id: HOST_ID, last_host_heartbeat_at: new Date(startMs).toISOString() }];
  const rooms = [
    {
      id: 'room-reconnect-1',
      host_id: HOST_ID,
      created_at: new Date(startMs - 10_000).toISOString(),
      is_live: true,
    },
  ];
  const { db, endedRoomIds } = createSweepMockDb({ rooms, users });
  const { io } = createFakeIo({});

  // Host drops briefly for 60s (still within 120s grace period).
  const duringBlip = await sweepStaleHostRooms({
    db,
    io,
    redisBackend: inactiveRedis,
    livekitService: null,
    nowMs: startMs + 60_000,
  });
  assert.deepEqual(duringBlip.endedRoomIds, []);

  // Host reconnects at +70s and refreshes last_host_heartbeat_at.
  users[0].last_host_heartbeat_at = new Date(startMs + 70_000).toISOString();

  // Sweep at +150s (would have been stale from original T=0, but fresh after reconnect).
  const afterReconnect = await sweepStaleHostRooms({
    db,
    io,
    redisBackend: inactiveRedis,
    livekitService: null,
    nowMs: startMs + 150_000,
  });
  assert.deepEqual(afterReconnect.endedRoomIds, []);
  assert.equal(afterReconnect.skippedWithinGrace, 1);
  assert.deepEqual(endedRoomIds, []);
  assert.equal(rooms[0].is_live, true);
});

test('Host heartbeat: v18 migration SQL defines host_heartbeat_atomic with service_role-only grants', () => {
  const sqlPath = path.resolve(
    __dirname,
    '../../infra/supabase/migrations/supabase_v18_host_heartbeat.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS last_host_heartbeat_at TIMESTAMPTZ/i);
  assert.match(sql, /NEW\.last_host_heartbeat_at IS DISTINCT FROM OLD\.last_host_heartbeat_at/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.record_host_heartbeat_atomic\(/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.host_heartbeat_atomic\(/i);
  assert.match(sql, /SECURITY DEFINER/i);
  assert.match(sql, /SET search_path = public, pg_temp/i);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.host_heartbeat_atomic\(UUID, TEXT, INT, INT\) FROM PUBLIC, anon, authenticated;/i,
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.host_heartbeat_atomic\(UUID, TEXT, INT, INT\) TO service_role;/i,
  );
});
