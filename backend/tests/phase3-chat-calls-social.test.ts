import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import express from 'express';
import { createChatRouter } from '../src/routes/chat';
import { createSocialRouter } from '../src/routes/social';
import {
  activeCalls,
  attachCallHandlers,
  cleanupUserCallsOnDisconnect,
  userActiveCall,
} from '../src/sockets/calls';
import { redis } from '../src/services/redis';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';

after(() => {
  redis.disconnect();
});

function createMockDb(options: {
  blockedPairs?: Array<[string, string]>;
  dmUpdateError?: string | null;
} = {}) {
  const blockedPairs = options.blockedPairs ?? [];
  const deletedFollowFilters: Array<Array<[string, unknown]>> = [];
  const insertedDms: Array<Record<string, unknown>> = [];
  const updatedDms: Array<Record<string, unknown>> = [];

  const db = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
      let payload: Record<string, unknown> = {};

      const chain: any = {
        select() {
          if (op === 'select') op = 'select';
          return chain;
        },
        insert(row: Record<string, unknown>) {
          op = 'insert';
          payload = row;
          if (table === 'dm_messages') insertedDms.push(row);
          return chain;
        },
        update(row: Record<string, unknown>) {
          op = 'update';
          payload = row;
          if (table === 'dm_messages') updatedDms.push(row);
          return chain;
        },
        upsert(row: Record<string, unknown>) {
          op = 'upsert';
          payload = row;
          return Promise.resolve({ data: row, error: null });
        },
        delete() {
          op = 'delete';
          return chain;
        },
        eq(col: string, val: unknown) {
          filters.push([col, val]);
          return chain;
        },
        ilike(col: string, val: unknown) {
          filters.push([col, val]);
          return chain;
        },
        or() {
          return chain;
        },
        limit() {
          return chain;
        },
        async maybeSingle() {
          if (table === 'blocked_users') {
            const blocker = filters.find(([c]) => c === 'blocker_id')?.[1];
            const blocked = filters.find(([c]) => c === 'blocked_id')?.[1];
            const hit = blockedPairs.some(([a, b]) => a === blocker && b === blocked);
            return { data: hit ? { id: 'blk-1' } : null, error: null };
          }
          if (table === 'users') {
            const id = filters.find(([c]) => c === 'id')?.[1] || USER_B;
            return {
              data: { id, name: 'Test User', push_token: 'ExponentPushToken[test-token]' },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        async single() {
          if (table === 'dm_messages' && op === 'insert') {
            return { data: { id: 'dm-1', ...payload }, error: null };
          }
          return { data: { id: 'row-1', ...payload }, error: null };
        },
        then(resolve: (val: { data: unknown; error: { message: string } | null }) => void) {
          if (table === 'follows' && op === 'delete') {
            deletedFollowFilters.push([...filters]);
            return Promise.resolve({ data: null, error: null }).then(resolve);
          }
          if (table === 'dm_messages' && op === 'update') {
            return Promise.resolve({
              data: null,
              error: options.dmUpdateError ? { message: options.dmUpdateError } : null,
            }).then(resolve);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return chain;
    },
  };

  return { db: db as any, deletedFollowFilters, insertedDms, updatedDms };
}

async function callJson(
  app: express.Express,
  path: string,
  body: Record<string, unknown>,
): Promise<{ status: number; json: any }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, json };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function createFakeIo() {
  const emitted: Array<{ room: string; event: string; payload: any }> = [];
  const io = {
    to(room: string) {
      return {
        emit(event: string, payload: any) {
          emitted.push({ room, event, payload });
        },
      };
    },
  };
  return { io: io as any, emitted };
}

function createFakeSocket(userId: string) {
  const ee = new EventEmitter() as any;
  ee.id = `sock-${userId}`;
  ee.rooms = new Set<string>([ee.id, `user:${userId}`]);
  ee.joinedRooms = [] as string[];
  ee.emitted = [] as Array<{ event: string; payload: any }>;
  ee.join = (r: string) => {
    ee.rooms.add(r);
    ee.joinedRooms.push(r);
  };
  const origEmit = ee.emit.bind(ee);
  ee.emit = (event: string, ...args: any[]) => {
    ee.emitted.push({ event, payload: args[0] });
    return origEmit(event, ...args);
  };
  ee.trigger = async (event: string, payload: any) => {
    const listeners = ee.rawListeners(event);
    for (const fn of listeners) {
      await fn(payload);
    }
  };
  return ee;
}

test('1. Chat send-dm enforces bidirectional block check and mark-read emits dm:read without swallowing errors', async () => {
  const { db: blockedDb } = createMockDb({ blockedPairs: [[USER_A, USER_B]] });
  const appBlocked = express();
  appBlocked.use(express.json());
  appBlocked.use(
    '/api/chat',
    createChatRouter({
      requireAuthFn: async () => ({ id: USER_A }),
      supabaseClient: blockedDb,
      sendPushFn: async () => {},
      emitToUserFn: () => {},
    }),
  );

  const blockedRes = await callJson(appBlocked, '/api/chat/send-dm', {
    receiverId: USER_B,
    text: 'hello',
  });
  assert.equal(blockedRes.status, 403);

  const emitted: Array<{ userId: string; event: string; payload: any }> = [];
  const pushes: Array<{ tokens: string[]; title: string }> = [];
  const { db: okDb, updatedDms } = createMockDb();
  const appOk = express();
  appOk.use(express.json());
  appOk.use(
    '/api/chat',
    createChatRouter({
      requireAuthFn: async () => ({ id: USER_A }),
      supabaseClient: okDb,
      sendPushFn: async (tokens, title) => {
        pushes.push({ tokens, title });
      },
      emitToUserFn: (userId, event, payload) => {
        emitted.push({ userId, event, payload });
      },
    }),
  );

  const sendRes = await callJson(appOk, '/api/chat/send-dm', {
    receiverId: USER_B,
    text: 'hey there',
  });
  assert.equal(sendRes.status, 200);
  assert.equal(sendRes.json.ok, true);
  assert.equal(pushes.length, 1);
  assert.equal(emitted.some((e) => e.userId === USER_B && e.event === 'dm:new'), true);

  const readRes = await callJson(appOk, '/api/chat/mark-read', { senderId: USER_B });
  assert.equal(readRes.status, 200);
  assert.equal(updatedDms[0].is_read, true);
  assert.equal(typeof updatedDms[0].read_at, 'string');
  assert.equal(emitted.some((e) => e.userId === USER_B && e.event === 'dm:read'), true);

  const { db: errDb } = createMockDb({ dmUpdateError: 'column is_read does not exist' });
  const appErr = express();
  appErr.use(express.json());
  appErr.use(
    '/api/chat',
    createChatRouter({
      requireAuthFn: async () => ({ id: USER_A }),
      supabaseClient: errDb,
      emitToUserFn: () => {},
    }),
  );
  const failRead = await callJson(appErr, '/api/chat/mark-read', { senderId: USER_B });
  assert.equal(failRead.status, 500);
});

test('2. Social follow rejects blocked pairs and block removes follow edges in both directions', async () => {
  const { db, deletedFollowFilters } = createMockDb({ blockedPairs: [[USER_B, USER_A]] });
  const app = express();
  app.use(express.json());
  app.use(
    '/api/social',
    createSocialRouter({
      requireAuthFn: async () => ({ id: USER_A }),
      supabaseClient: db,
    }),
  );

  const followRes = await callJson(app, '/api/social/follow', { targetUserId: USER_B });
  assert.equal(followRes.status, 403);

  const blockRes = await callJson(app, '/api/social/block', { targetUserId: USER_B });
  assert.equal(blockRes.status, 200);
  assert.equal(deletedFollowFilters.length, 2);
  const hasForward = deletedFollowFilters.some(
    (f) =>
      f.some(([c, v]) => c === 'follower_id' && v === USER_A) &&
      f.some(([c, v]) => c === 'target_user_id' && v === USER_B),
  );
  const hasReverse = deletedFollowFilters.some(
    (f) =>
      f.some(([c, v]) => c === 'follower_id' && v === USER_B) &&
      f.some(([c, v]) => c === 'target_user_id' && v === USER_A),
  );
  assert.equal(hasForward, true);
  assert.equal(hasReverse, true);
});

test('3. Call lifecycle enforces block, busy state, ring timeout (missed), deduplicated end, and disconnect cleanup', async () => {
  activeCalls.clear();
  userActiveCall.clear();

  // Blocked call rejected
  const { db: blockedDb } = createMockDb({ blockedPairs: [[USER_B, USER_A]] });
  const { io: io1 } = createFakeIo();
  const sockA = createFakeSocket(USER_A);
  attachCallHandlers(sockA, io1, USER_A, {
    supabaseClient: blockedDb,
    getPushTokensFn: async () => [],
    sendPushFn: async () => {},
    ringTimeoutMs: 50,
  });
  await sockA.trigger('call:invite', {
    callRoomId: `call-${USER_A}-${USER_B}-1`,
    targetUserId: USER_B,
    callerName: 'Alice',
    mode: 'voice',
  });
  assert.equal(
    sockA.emitted.some((e: any) => e.event === 'call:rejected' && e.payload?.reason === 'blocked'),
    true,
  );

  // Ring timeout emits call:missed + call:ended and cleans up
  const { db: okDb } = createMockDb();
  const pushes: Array<{ title: string }> = [];
  const { io: io2, emitted: emitted2 } = createFakeIo();
  const sockCaller = createFakeSocket(USER_A);
  const sockCallee = createFakeSocket(USER_B);
  const sockThird = createFakeSocket(USER_C);

  const deps = {
    supabaseClient: okDb,
    getPushTokensFn: async () => ['ExponentPushToken[callee]'],
    sendPushFn: async (_t: string[], title: string) => {
      pushes.push({ title });
    },
    ringTimeoutMs: 60,
  };

  attachCallHandlers(sockCaller, io2, USER_A, deps);
  attachCallHandlers(sockCallee, io2, USER_B, deps);
  attachCallHandlers(sockThird, io2, USER_C, deps);

  const missedRoom = `call-${USER_A}-${USER_B}-2`;
  await sockCaller.trigger('call:invite', {
    callRoomId: missedRoom,
    targetUserId: USER_B,
    callerName: 'Alice',
    mode: 'video',
  });
  assert.equal(pushes.length, 1);

  // Third user calling busy callee gets call:busy
  await sockThird.trigger('call:invite', {
    callRoomId: `call-${USER_C}-${USER_B}-3`,
    targetUserId: USER_B,
    callerName: 'Charlie',
    mode: 'voice',
  });
  assert.equal(sockThird.emitted.some((e: any) => e.event === 'call:busy'), true);

  await new Promise((r) => setTimeout(r, 100));
  assert.equal(emitted2.some((e) => e.event === 'call:missed' && e.payload.callRoomId === missedRoom), true);
  assert.equal(activeCalls.has(missedRoom), false);

  // Accepted call -> deduplicated call:end & disconnect cleanup
  const activeRoom = `call-${USER_A}-${USER_B}-4`;
  await sockCaller.trigger('call:invite', {
    callRoomId: activeRoom,
    targetUserId: USER_B,
    callerName: 'Alice',
    mode: 'voice',
  });
  await sockCallee.trigger('call:accept', { callRoomId: activeRoom });
  assert.equal(activeCalls.get(activeRoom)?.state, 'accepted');

  // Disconnect cleans up active call
  const beforeEndCount = emitted2.filter((e) => e.event === 'call:ended' && e.payload.callRoomId === activeRoom).length;
  cleanupUserCallsOnDisconnect(io2, USER_A);
  const afterEndCount = emitted2.filter((e) => e.event === 'call:ended' && e.payload.callRoomId === activeRoom).length;
  assert.equal(afterEndCount - beforeEndCount, 3); // caller room, callee room, callRoomId

  // Duplicate call:end after cleanup is a no-op
  await sockCallee.trigger('call:end', { callRoomId: activeRoom });
  const finalEndCount = emitted2.filter((e) => e.event === 'call:ended' && e.payload.callRoomId === activeRoom).length;
  assert.equal(finalEndCount, afterEndCount);
});
