import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createCallsUiSlice } from './slices/createCallsUiSlice';
import { createEconomySlice } from './slices/createEconomySlice';
import { createProfileAuthSlice } from './slices/createProfileAuthSlice';
import { createRoomsSlice } from './slices/createRoomsSlice';
import { createSocialSlice } from './slices/createSocialSlice';
import type { AppState } from './slices/types';

export * from './slices/types';

/**
 * Unified persisted Zustand store composed from domain-specific slices.
 */
export const useAppStore = create<AppState>()(
  persist(
    (...args) => ({
      ...createCallsUiSlice(...args),
      ...createRoomsSlice(...args),
      ...createSocialSlice(...args),
      ...createEconomySlice(...args),
      ...createProfileAuthSlice(...args),
    }),
    {
      name: 'app-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        user: state.user,
        appTheme: state.appTheme,
        activeLanguage: state.activeLanguage,
        soundEnabled: state.soundEnabled,
        hapticsEnabled: state.hapticsEnabled,
        notificationsEnabled: state.notificationsEnabled,
        dmNotificationsEnabled: state.dmNotificationsEnabled,
        followingIds: state.followingIds,
        blockedUsers: state.blockedUsers,
        blockedUserIds: state.blockedUserIds,
        cpPartner: state.cpPartner,
        familyName: state.familyName,
        checkInStreak: state.checkInStreak,
        checkedInToday: state.checkedInToday,
        redeemedReferral: state.redeemedReferral,
        equippedFrame: state.equippedFrame,
        ownedFrames: state.ownedFrames,
        equippedRide: state.equippedRide,
        ownedRides: state.ownedRides,
        equippedChatBubble: state.equippedChatBubble,
        ownedChatBubbles: state.ownedChatBubbles,
        equippedMicWave: state.equippedMicWave,
        ownedMicWaves: state.ownedMicWaves,
        bio: state.bio,
        vibeTags: state.vibeTags,
        profilePhotos: state.profilePhotos,
      }),
    },
  ),
);
