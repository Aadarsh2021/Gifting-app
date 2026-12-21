import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createHostRouter } from '../src/routes/host';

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
