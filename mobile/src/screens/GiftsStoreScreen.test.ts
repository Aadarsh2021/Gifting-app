import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';

function loadEconomyApiFromBarrel() {
  const originalLoad = (Module as unknown as { _load: (...args: any[]) => any })._load;
  (globalThis as Record<string, unknown>).__DEV__ = false;
  process.env.EXPO_PUBLIC_APP_ENV = 'development';

  (Module as unknown as { _load: (...args: any[]) => any })._load = function patchedLoad(
    request: string,
    parent: unknown,
    isMain: boolean,
  ) {
    if (request === 'expo-constants') return { default: {}, expoConfig: {} };
    if (request === 'react-native') {
      return { NativeModules: {}, TurboModuleRegistry: { get: () => null } };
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
    const barrelPath = path.resolve(__dirname, '../services/api.ts');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(barrelPath) as {
      fetchGiftsCatalogApi: () => Promise<any>;
      fetchGiftBackpackApi: () => Promise<any>;
      purchaseStoreGiftApi: (params: {
        giftId: number;
        quantity: number;
        idempotencyKey: string;
      }) => Promise<any>;
    };
  } finally {
    (Module as unknown as { _load: (...args: any[]) => any })._load = originalLoad;
  }
}

test('Gift Store mobile API calls real catalog, bag, and purchase endpoints with auth header', async () => {
  const api = loadEconomyApiFromBarrel();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; auth?: string; body?: any }> = [];

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      url,
      method: init?.method || 'GET',
      auth: headers.Authorization,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(
      JSON.stringify({ status: 'ok', coins: 900, gifts: [], items: [], inventoryQuantity: 3 }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    await api.fetchGiftsCatalogApi();
    await api.fetchGiftBackpackApi();
    await api.purchaseStoreGiftApi({
      giftId: 1,
      quantity: 3,
      idempotencyKey: 'gstore_mobile_001',
    });

    assert.equal(calls.length, 3);
    assert.match(calls[0].url, /\/api\/economy\/gifts$/);
    assert.equal(calls[0].auth, 'Bearer test-jwt-token');
    assert.match(calls[1].url, /\/api\/economy\/gifts\/bag$/);
    assert.match(calls[2].url, /\/api\/economy\/gifts\/purchase$/);
    assert.equal(calls[2].method, 'POST');
    assert.deepEqual(calls[2].body, {
      giftId: 1,
      quantity: 3,
      idempotencyKey: 'gstore_mobile_001',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Gift Store UI and GiftTrayModal are wired to live inventory APIs and guard duplicate transactions', () => {
  const storeSource = fs.readFileSync(
    path.resolve(__dirname, './GiftsStoreScreen.tsx'),
    'utf8',
  );
  assert.match(storeSource, /fetchGiftsCatalogApi\(/);
  assert.match(storeSource, /purchaseStoreGiftApi\(/);
  assert.match(storeSource, /setCoins\(res\.coins\)/);
  assert.match(storeSource, /res\.status !== 'duplicate'/);
  assert.match(storeSource, /In Bag: ×\{gift\.ownedQuantity\}/);
  assert.match(storeSource, /Buy for Bag \(/);

  const traySource = fs.readFileSync(
    path.resolve(__dirname, '../components/GiftTrayModal.tsx'),
    'utf8',
  );
  assert.match(traySource, /fetchGiftBackpackApi\(/);
  assert.match(traySource, /useBackpack,/);
  assert.match(traySource, /selectedBagQty < requiredBagUnits/);
});
