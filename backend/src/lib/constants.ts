export interface CoinPackConfig {
  inr: number;
  coins: number;
  baseCoins: number;
  bonusCoins: number;
  bonusLabel: string;
  popular?: boolean;
}

export const COIN_PACKS: Record<string, CoinPackConfig> = {
  p1: { inr: 49, coins: 500, baseCoins: 500, bonusCoins: 0, bonusLabel: '' },
  p2: { inr: 199, coins: 2200, baseCoins: 2000, bonusCoins: 200, bonusLabel: '+10% Bonus' },
  p3: { inr: 499, coins: 5800, baseCoins: 5000, bonusCoins: 800, bonusLabel: '+15% Bonus', popular: true },
  p4: { inr: 999, coins: 12000, baseCoins: 10000, bonusCoins: 2000, bonusLabel: '+20% Bonus' },
};

export const VIP_TIERS: Record<number, { cost: number; days: number }> = {
  1: { cost: 499, days: 30 },
  2: { cost: 999, days: 30 },
  3: { cost: 1999, days: 30 },
  4: { cost: 3499, days: 30 },
  5: { cost: 5999, days: 30 },
  6: { cost: 9999, days: 30 },
  7: { cost: 14999, days: 30 },
};

export const VANITY_ID_PRICES: Record<number, number> = {
  7777: 999,
  1001: 1499,
  8888: 2499,
  9999: 3499,
  107: 4999,
};
export const VANITY_PRICE = 999;

export const WARDROBE_ITEMS: Record<string, Record<string, number>> = {
  frame: {
    gold: 0,
    neon: 0,
    royal: 499,
    emerald: 799,
  },
  ride: {
    'Neon Sports Car': 0,
    'Royal Carriage': 899,
    'Cyber Superbike': 1299,
    'Golden Jet': 2499,
  },
  chat_bubble: {
    default: 0,
    gold: 299,
    neon: 499,
    rose: 699,
  },
  mic_wave: {
    aurora: 0,
    solar: 399,
    neon: 599,
    crimson: 899,
  },
};

export const CP_RING_PRICES: Record<string, number> = {
  'Silver Promise': 199,
  'Velvet Diamond': 999,
  'Eternal Crown': 2999,
};
export const CP_PRICE = 199;

export const REFERRAL_BONUS = 250;

export type GiftStoreCategory = 'Luxury' | 'Effects' | 'Festival';

export const GIFT_CATALOG: Record<
  number,
  { name: string; coinCost: number; isLucky: boolean; maxMultiplier: number; category: GiftStoreCategory }
> = {
  1: { name: 'Rose', coinCost: 10, isLucky: false, maxMultiplier: 1, category: 'Festival' },
  2: { name: 'Chai Cup', coinCost: 25, isLucky: false, maxMultiplier: 1, category: 'Festival' },
  3: { name: 'Heart Mic', coinCost: 99, isLucky: false, maxMultiplier: 1, category: 'Effects' },
  4: { name: 'Lucky Crown', coinCost: 100, isLucky: true, maxMultiplier: 50, category: 'Effects' },
  5: { name: 'Lucky Diya', coinCost: 250, isLucky: true, maxMultiplier: 25, category: 'Festival' },
  6: { name: 'Sports Car', coinCost: 2000, isLucky: false, maxMultiplier: 1, category: 'Luxury' },
  7: { name: 'Royal Castle', coinCost: 10000, isLucky: false, maxMultiplier: 1, category: 'Luxury' },
  8: { name: 'Golden Jet', coinCost: 25000, isLucky: false, maxMultiplier: 1, category: 'Luxury' },
};

export const DAILY_TASK_CATALOG = [
  { id: 'join_room', title: 'Join a Live Party Room', reward: 30, target: 1 },
  { id: 'send_gift', title: 'Send Any Virtual Gift', reward: 50, target: 1 },
  { id: 'post_moment', title: 'Share a Moment or Voice Note', reward: 40, target: 1 },
] as const;

export const VALID_LANGUAGES = [
  'Hindi',
  'English',
  'Punjabi',
  'Bhojpuri',
  'Tamil',
  'Telugu',
  'Bengali',
  'Marathi',
  'Gujarati',
  'Kannada',
  'Malayalam',
  'Urdu',
  'Haryanvi',
  'Rajasthani',
] as const;
