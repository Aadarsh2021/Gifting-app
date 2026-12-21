import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('CoinRechargeModal has no fake local balance credit fallback and guards duplicate callbacks', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../components/CoinRechargeModal.tsx'),
    'utf8',
  );
  assert.doesNotMatch(source, /updateBalances\(/);
  assert.doesNotMatch(source, /Demo fallback/);
  assert.match(source, /handledCallbackUrlsRef/);
  assert.match(source, /res\.status === 'duplicate'/);
  assert.match(source, /createRazorpayOrder\(/);
  assert.match(source, /verifyRazorpayPayment\(/);
});

test('WalletRechargeScreen uses live backend APIs and guards duplicate payment callbacks', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, './WalletRechargeScreen.tsx'),
    'utf8',
  );
  assert.match(source, /fetchCoinPacksApi\(/);
  assert.match(source, /fetchWalletTransactionsApi\(/);
  assert.match(source, /fetchOrderStatusApi\(/);
  assert.match(source, /createRazorpayOrder\(/);
  assert.match(source, /verifyRazorpayPayment\(/);
  assert.match(source, /res\.status === 'duplicate'/);
  assert.match(source, /Already Credited/);
});
