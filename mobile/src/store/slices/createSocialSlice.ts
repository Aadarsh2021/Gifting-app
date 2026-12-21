import {
  blockUserApi,
  followUserApi,
  reportContentApi,
  unblockUserApi,
  unfollowUserApi,
} from '../../services/api';
import { isUuid } from '../../services/supabase';
import { AppSliceCreator, SocialSlice } from './types';

export const createSocialSlice: AppSliceCreator<SocialSlice> = (set, get) => ({
  followingIds: [],
  blockedUsers: [],
  blockedUserIds: [],
  visitors: [],
  bio: 'Active Indigo voice host & party squad member.',
  vibeTags: ['Voice Host', 'PK Ready', 'Chill Squad'],
  profilePhotos: [],
  lastSocialError: null,
  setLastSocialError: (err) => set({ lastSocialError: err }),
  toggleFollow: async (targetId, targetUserId) => {
    const currentlyFollowing = get().followingIds.includes(targetId);
    set((state) => ({
      lastSocialError: null,
      followingIds: currentlyFollowing
        ? state.followingIds.filter((id) => id !== targetId)
        : [...state.followingIds, targetId],
    }));

    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) return true;

    const targetArg = isUuid(targetUserId) ? targetUserId : targetId;
    try {
      if (currentlyFollowing) {
        await unfollowUserApi(targetArg, targetId);
      } else {
        await followUserApi(targetArg, targetId);
      }
      return true;
    } catch (err) {
      console.warn('[toggleFollow] API failed, reverting local state:', err);
      set((state) => ({
        lastSocialError: err instanceof Error ? err.message : 'Follow action failed',
        followingIds: currentlyFollowing
          ? [...state.followingIds, targetId]
          : state.followingIds.filter((id) => id !== targetId),
      }));
      return false;
    }
  },
  blockUser: async (targetName, targetUserId) => {
    const cleanName = targetName.trim();
    if (!cleanName) return false;
    const prevBlockedUsers = get().blockedUsers;
    const prevBlockedUserIds = get().blockedUserIds;
    const prevFollowingIds = get().followingIds;
    set((state) => ({
      lastSocialError: null,
      blockedUsers: state.blockedUsers.includes(cleanName)
        ? state.blockedUsers
        : [...state.blockedUsers, cleanName],
      blockedUserIds:
        targetUserId && isUuid(targetUserId) && !state.blockedUserIds.includes(targetUserId)
          ? [...state.blockedUserIds, targetUserId]
          : state.blockedUserIds,
      followingIds: state.followingIds.filter((f) => f !== cleanName),
    }));

    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) return true;
    try {
      const targetArg = isUuid(targetUserId) ? targetUserId : cleanName;
      await blockUserApi(targetArg, cleanName);
      return true;
    } catch (err) {
      console.warn('[blockUser] API failed, reverting:', err);
      set({
        lastSocialError: err instanceof Error ? err.message : 'Failed to block user',
        blockedUsers: prevBlockedUsers,
        blockedUserIds: prevBlockedUserIds,
        followingIds: prevFollowingIds,
      });
      return false;
    }
  },
  unblockUser: async (targetName, targetUserId) => {
    const cleanName = targetName.trim();
    const prevBlockedUsers = get().blockedUsers;
    const prevBlockedUserIds = get().blockedUserIds;
    set((state) => ({
      lastSocialError: null,
      blockedUsers: state.blockedUsers.filter((n) => n !== cleanName),
      blockedUserIds: targetUserId
        ? state.blockedUserIds.filter((id) => id !== targetUserId)
        : state.blockedUserIds,
    }));
    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) return true;
    try {
      const targetArg = isUuid(targetUserId) ? targetUserId : cleanName;
      await unblockUserApi(targetArg, cleanName);
      return true;
    } catch (err) {
      console.warn('[unblockUser] API failed, reverting:', err);
      set({
        lastSocialError: err instanceof Error ? err.message : 'Failed to unblock user',
        blockedUsers: prevBlockedUsers,
        blockedUserIds: prevBlockedUserIds,
      });
      return false;
    }
  },
  reportContent: async ({ targetName, targetUserId, roomId, reason, details }) => {
    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) {
      return { ok: true };
    }
    try {
      const res = await reportContentApi({
        targetUserId: isUuid(targetUserId) ? targetUserId : undefined,
        targetName,
        roomId,
        reason,
        details: details?.trim() || undefined,
      });
      return { ok: res.ok };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Report failed' };
    }
  },
  updateBioAndVibes: (bio, vibeTags) =>
    set({
      bio: bio.trim() || 'Active Indigo voice host & party squad member.',
      vibeTags: vibeTags.length > 0 ? vibeTags.slice(0, 5) : ['Voice Host'],
    }),
  addProfilePhoto: (uri) =>
    set((state) => ({
      profilePhotos: [uri, ...state.profilePhotos.slice(0, 8)],
    })),
});
