/**
 * Central feature registry for Indigo mobile.
 * Toggling any flag cleanly disables that module without breaking navigation or sibling features.
 */
export const FEATURES = {
  party: true,
  moments: true,
  goLive: true,
  chat: true,
  wallet: true,
  voiceRoom: true,
  pkBattles: true,
  gifts: true,
  calls: true,
} as const;

export type FeatureKey = keyof typeof FEATURES;

export function isFeatureEnabled(key: FeatureKey): boolean {
  return Boolean(FEATURES[key]);
}
