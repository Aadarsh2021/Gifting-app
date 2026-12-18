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
  toggleFollow: (targetId, targetUserId) => {
    const currentlyFollowing = get().followingIds.includes(targetId);
    set((state) => ({
      followingIds: currentlyFollowing
        ? state.followingIds.filter((id) => id !== targetId)
        : [...state.followingIds, targetId],
    }));

    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) return;

    const targetArg = isUuid(targetUserId) ? targetUserId : targetId;
    const apiCall = currentlyFollowing
      ? unfollowUserApi(targetArg, targetId)
      : followUserApi(targetArg, targetId);

    void apiCall.catch((err) => {
      console.warn('[toggleFollow] API failed, reverting local state:', err);
      set((state) => ({
        followingIds: currentlyFollowing
          ? [...state.followingIds, targetId]
          : state.followingIds.filter((id) => id !== targetId),
      }));
    });
  },
  blockUser: async (targetName, targetUserId) => {
    const cleanName = targetName.trim();
    if (!cleanName) return;
    set((state) => ({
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
    if (!currentUser || !isUuid(currentUser.id)) return;
    try {
      const targetArg = isUuid(targetUserId) ? targetUserId : cleanName;
      await blockUserApi(targetArg, cleanName);
    } catch (err) {
      console.warn('[blockUser] API failed, reverting:', err);
      set((state) => ({
        blockedUsers: state.blockedUsers.filter((n) => n !== cleanName),
        blockedUserIds: targetUserId
          ? state.blockedUserIds.filter((id) => id !== targetUserId)
          : state.blockedUserIds,
      }));
    }
  },
  unblockUser: async (targetName, targetUserId) => {
    const cleanName = targetName.trim();
    set((state) => ({
      blockedUsers: state.blockedUsers.filter((n) => n !== cleanName),
      blockedUserIds: targetUserId
        ? state.blockedUserIds.filter((id) => id !== targetUserId)
        : state.blockedUserIds,
    }));
    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) return;
    try {
      const targetArg = isUuid(targetUserId) ? targetUserId : cleanName;
      await unblockUserApi(targetArg, cleanName);
    } catch (err) {
      console.warn('[unblockUser] API failed:', err);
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
