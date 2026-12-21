import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { createMomentsRouter } from '../src/routes/moments';
import { redis } from '../src/services/redis';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const MOMENT_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

after(() => {
  redis.disconnect();
});

function createMockMomentsDb(options: { momentOwner?: string; giftError?: string | null } = {}) {
  const insertedMoments: Array<Record<string, unknown>> = [];
  const insertedComments: Array<Record<string, unknown>> = [];
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const deletedFilters: Array<Array<[string, unknown]>> = [];

  const db = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let payload: Record<string, unknown> = {};

      const chain: any = {
        select() {
          return chain;
        },
        insert(row: Record<string, unknown>) {
          op = 'insert';
          payload = row;
          if (table === 'moments') insertedMoments.push(row);
          if (table === 'moment_comments') insertedComments.push(row);
          return chain;
        },
        update(row: Record<string, unknown>) {
          op = 'update';
          payload = row;
          return chain;
        },
        delete() {
          op = 'delete';
          return chain;
        },
        eq(col: string, val: unknown) {
          filters.push([col, val]);
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        async maybeSingle() {
          if (table === 'users') {
            return { data: { name: 'Verified Author', avatar_url: 'https://cdn.example.com/a.jpg' }, error: null };
          }
          if (table === 'moments') {
            return {
              data: {
                id: MOMENT_1,
                user_id: options.momentOwner ?? USER_B,
                comments_count: 2,
                gifts_count: 3,
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        async single() {
          return { data: { id: MOMENT_1, ...payload }, error: null };
        },
        then(resolve: (val: { data: unknown; error: null }) => void) {
          if (table === 'moments' && op === 'delete') {
            deletedFilters.push([...filters]);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return chain;
    },
    async rpc(fn: string, args: Record<string, unknown>) {
      rpcCalls.push({ fn, args });
      if (fn === 'toggle_moment_like') {
        return { data: [{ liked: true, likes_count: 5 }], error: null };
      }
      if (fn === 'send_gift_atomic') {
        if (options.giftError) {
          return { data: null, error: { message: options.giftError } };
        }
        return { data: [{ sender_coins: 90 }], error: null };
      }
      return { data: null, error: null };
    },
  };

  return { db: db as any, insertedMoments, insertedComments, rpcCalls, deletedFilters };
}

async function reqJson(
  app: express.Express,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: Record<string, unknown>,
): Promise<{ status: number; json: any }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('1. Moments create rejects voice:// URLs, derives author from DB, and starts likes_count at 0', async () => {
  const { db, insertedMoments } = createMockMomentsDb();
  const app = express();
  app.use(express.json());
  app.use('/api/moments', createMomentsRouter({ requireAuthFn: async () => ({ id: USER_A }), supabaseClient: db }));

  const badAudio = await reqJson(app, 'POST', '/api/moments/create', {
    content: 'hi',
    audioUrl: 'voice://clip-15s',
  });
  assert.equal(badAudio.status, 400);

  const okRes = await reqJson(app, 'POST', '/api/moments/create', {
    content: 'Real moment',
    mediaUrl: 'https://cdn.example.com/photo.jpg',
    authorName: 'Forged Name',
  });
  assert.equal(okRes.status, 200);
  assert.equal(insertedMoments[0].author_name, 'Verified Author');
  assert.equal(insertedMoments[0].likes_count, 0);
});

test('2. Moments like, comment, gift, and owner-scoped delete work authoritatively', async () => {
  const { db, rpcCalls, insertedComments, deletedFilters } = createMockMomentsDb({ momentOwner: USER_B });
  const app = express();
  app.use(express.json());
  app.use('/api/moments', createMomentsRouter({ requireAuthFn: async () => ({ id: USER_A }), supabaseClient: db }));

  const likeRes = await reqJson(app, 'POST', `/api/moments/${MOMENT_1}/like`, {});
  assert.equal(likeRes.status, 200);
  assert.equal(likeRes.json.liked, true);
  assert.equal(likeRes.json.likesCount, 5);
  assert.equal(rpcCalls.some((r) => r.fn === 'toggle_moment_like'), true);

  const commentRes = await reqJson(app, 'POST', `/api/moments/${MOMENT_1}/comment`, { text: 'Nice voice!' });
  assert.equal(commentRes.status, 200);
  assert.equal(commentRes.json.commentsCount, 3);
  assert.equal(insertedComments[0].text, 'Nice voice!');

  const giftRes = await reqJson(app, 'POST', `/api/moments/${MOMENT_1}/gift`, {});
  assert.equal(giftRes.status, 200);
  assert.equal(giftRes.json.giftsCount, 4);
  assert.equal(giftRes.json.senderCoins, 90);

  const delRes = await reqJson(app, 'DELETE', `/api/moments/${MOMENT_1}`);
  assert.equal(delRes.status, 200);
  assert.equal(
    deletedFilters[0].some(([c, v]) => c === 'user_id' && v === USER_A),
    true,
  );
});

test('3. Moments gift rejects self-gifting', async () => {
  const { db } = createMockMomentsDb({ momentOwner: USER_A });
  const app = express();
  app.use(express.json());
  app.use('/api/moments', createMomentsRouter({ requireAuthFn: async () => ({ id: USER_A }), supabaseClient: db }));

  const res = await reqJson(app, 'POST', `/api/moments/${MOMENT_1}/gift`, {});
  assert.equal(res.status, 400);
});
