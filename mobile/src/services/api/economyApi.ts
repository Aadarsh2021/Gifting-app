import { apiJson } from './client';

export interface PlayGameResponse {
  game: 'Greedy' | 'Dice' | 'Ludo';
  won: boolean;
  bet: number;
  multiplier?: number;
  payout: number;
  landingIdx?: number;
  rolledFace?: number;
  ludoPos?: number[];
  ludoWinnerIdx?: number;
  ludoActive?: boolean;
  coins: number;
}

export interface GameProviderCatalog {
  provider: string;
  configured: boolean;
  mode: 'webview';
  currency: 'COINS';
  games: { code: string; name: string; format: string }[];
  note?: string;
}

export interface GameProviderLaunch {
  provider: string;
  sessionId: string;
  gameCode: string;
  mode: 'real' | 'demo';
  launchUrl: string;
  signature: string;
  expiresInSec: number;
}

export interface CreateOrderResponse {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  coins: number;
  inrAmount: number;
  checkoutUrl: string;
  mode?: 'razorpay' | 'unavailable';
}

export interface DailyTaskItem {
  id: 'join_room' | 'send_gift' | 'post_moment';
  title: string;
  reward: number;
  target: number;
  claimedToday: boolean;
}

export function createRazorpayOrder(packId: string): Promise<CreateOrderResponse> {
  return apiJson('/api/payments/create-order', {
    method: 'POST',
    body: { packId },
    fallbackError: 'Could not create payment order',
  });
}

export function verifyRazorpayPayment(params: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ status: string; coinsCredited: number; inrAmount: number; coins: number }> {
  return apiJson('/api/payments/verify', {
    method: 'POST',
    body: params,
    fallbackError: 'Payment verification failed',
  });
}

export function requestUpiPayout(upiId: string): Promise<{
  status: string;
  payoutId: string;
  points: number;
  inrAmount: number;
}> {
  return apiJson('/api/payouts/request', {
    method: 'POST',
    body: { upiId },
    fallbackError: 'Payout request failed',
  });
}

export function fetchRewardsStatusApi(): Promise<{
  checkInStreak: number;
  checkedInToday: boolean;
  tasks: DailyTaskItem[];
}> {
  return apiJson('/api/rewards/status', {
    retryOn401: false,
    fallbackError: 'Failed to fetch rewards status',
  });
}

export function claimDailyCheckInApi(): Promise<{
  reward: number;
  checkInStreak: number;
  checkedInToday: boolean;
  coins: number;
}> {
  return apiJson('/api/rewards/checkin', {
    method: 'POST',
    retryOn401: false,
    fallbackError: 'Check-in failed',
  });
}

export function claimDailyTaskApi(taskId: string): Promise<{
  taskId: string;
  reward: number;
  coins: number;
}> {
  return apiJson('/api/rewards/task', {
    method: 'POST',
    retryOn401: false,
    body: { taskId },
    fallbackError: 'Task reward claim failed',
  });
}

export function buyVipTierApi(
  tier: number,
  days: number,
  idempotencyKey?: string,
): Promise<{ status: string; coins: number; vip_tier: number }> {
  return apiJson('/api/economy/vip/purchase', {
    method: 'POST',
    body: { tier, days, idempotencyKey },
    fallbackError: 'Failed to purchase VIP',
  });
}

export function claimVanityIdApi(
  vanityUid: number,
  idempotencyKey?: string,
): Promise<{ status: string; coins: number }> {
  return apiJson('/api/economy/vanity/claim', {
    method: 'POST',
    body: { vanityUid, idempotencyKey },
    fallbackError: 'Failed to claim Vanity ID',
  });
}

export function equipWardrobeItemApi(
  itemType: 'frame' | 'ride' | 'chat_bubble' | 'mic_wave',
  itemKey: string,
  isUnlock: boolean,
): Promise<{ status: string; coins: number; equipped: string; itemType: string }> {
  return apiJson('/api/economy/wardrobe/equip', {
    method: 'POST',
    body: { itemType, itemKey, isUnlock },
    fallbackError: 'Failed to equip wardrobe item',
  });
}

export function createCpBondApi(
  partnerId: string,
  partnerName: string,
  ringName: string,
  idempotencyKey?: string,
): Promise<{ status: string; coins: number; cp: { partnerId: string; ringName: string; level: number } }> {
  return apiJson('/api/economy/cp/create', {
    method: 'POST',
    body: { partnerId, partnerName, ringName, idempotencyKey },
    fallbackError: 'Failed to create CP bond',
  });
}

export function redeemReferralApi(
  code: string,
): Promise<{ status: string; coins: number; bonus: number }> {
  return apiJson('/api/economy/referral/redeem', {
    method: 'POST',
    body: { code },
    fallbackError: 'Failed to redeem referral code',
  });
}

export interface ServerCoinPack {
  id: string;
  inr: number;
  coins: number;
  baseCoins: number;
  bonusCoins: number;
  bonusLabel: string;
  popular: boolean;
}

export interface ServerWalletTx {
  id: string;
  title: string;
  amount: string;
  kind: 'credit' | 'debit' | 'payout';
  status: 'paid' | 'pending' | 'failed';
  createdAt: string;
  orderId?: string;
}

export interface ServerGiftItem {
  id: number;
  name: string;
  coinCost: number;
  isLucky: boolean;
  maxMultiplier: number;
  category: 'Luxury' | 'Effects' | 'Festival';
  ownedQuantity?: number;
}

export interface GiftBackpackItem {
  giftId: number;
  name: string;
  coinCost: number;
  isLucky: boolean;
  maxMultiplier: number;
  category: 'Luxury' | 'Effects' | 'Festival';
  quantity: number;
  updatedAt: string | null;
}

export function fetchCoinPacksApi(): Promise<{
  packs: ServerCoinPack[];
  firstRechargeEligible: boolean;
  currentCoins: number;
  gatewayConfigured: boolean;
}> {
  return apiJson('/api/payments/packs', {
    fallbackError: 'Failed to load recharge packages',
  });
}

export function fetchWalletTransactionsApi(): Promise<{
  coins: number;
  points: number;
  transactions: ServerWalletTx[];
}> {
  return apiJson('/api/payments/transactions', {
    fallbackError: 'Failed to load transaction history',
  });
}

export function fetchOrderStatusApi(orderId: string): Promise<{
  orderId: string;
  status: string;
  coins: number;
  inrAmount: number;
  userCoins: number;
}> {
  return apiJson(`/api/payments/order/${encodeURIComponent(orderId)}/status`, {
    fallbackError: 'Failed to check order status',
  });
}

export function fetchGiftsCatalogApi(): Promise<{
  gifts: ServerGiftItem[];
  categories: string[];
  coins: number;
  backpack?: Record<number, number>;
  bagAvailable?: boolean;
  migrationRequired?: boolean;
}> {
  return apiJson('/api/economy/gifts', {
    fallbackError: 'Failed to load gifts catalog',
  });
}

export function fetchGiftBackpackApi(): Promise<{
  coins: number;
  items: GiftBackpackItem[];
}> {
  return apiJson('/api/economy/gifts/bag', {
    fallbackError: 'Failed to load gift backpack',
  });
}

export function purchaseStoreGiftApi(params: {
  giftId: number;
  quantity: number;
  idempotencyKey: string;
}): Promise<{
  status: string;
  coins: number;
  giftId: number;
  giftName: string;
  quantity: number;
  totalCost: number;
  inventoryQuantity?: number;
}> {
  return apiJson('/api/economy/gifts/purchase', {
    method: 'POST',
    body: params,
    fallbackError: 'Failed to complete gift purchase',
  });
}
