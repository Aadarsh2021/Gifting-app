import { AppLanguage, Room } from '../../types';
import { createRoomApi, endMyLiveRoomsApi, endRoomApi, notifyRoomLiveApi } from '../../services/api';
import { isUuid, supabase } from '../../services/supabase';
import { AppSliceCreator, RoomsSlice } from './types';

const VALID_LANGUAGES: readonly AppLanguage[] = [
  'Hindi',
  'Telugu',
  'Tamil',
  'Punjabi',
  'Marathi',
  'Bengali',
  'Gujarati',
  'Kannada',
];

function mapSupabaseRoom(row: Record<string, unknown>): Room {
  const categoryRaw = String(row.category || 'Party');
  const category: Room['category'] =
    categoryRaw === 'Video' || categoryRaw === 'PK' || categoryRaw === 'Game'
      ? categoryRaw
      : 'Party';
  const layoutRaw = row.video_layout ? String(row.video_layout) : undefined;
  const videoLayout =
    layoutRaw === 'solo' || layoutRaw === 'grid' || layoutRaw === 'panel'
      ? layoutRaw
      : undefined;
  const hostAvatar = row.host_avatar ? String(row.host_avatar) : undefined;
  const langRaw = String(row.language || 'Hindi');
  const lang: AppLanguage = VALID_LANGUAGES.includes(langRaw as AppLanguage)
    ? (langRaw as AppLanguage)
    : 'Hindi';

  return {
    id: String(row.id),
    hostId: row.host_id ? String(row.host_id) : undefined,
    title: String(row.title || 'Indigo Live Room'),
    lang,
    host: String(row.host_name || 'Host'),
    listeners: Number(row.listeners_count ?? 1),
    category,
    videoLayout,
    maxSeats: Number(row.max_seats ?? 12),
    isFamilyOnly: Boolean(row.is_family_only),
    coverImage: row.cover_url ? String(row.cover_url) : undefined,
    hostAvatar,
    speakerAvatars: hostAvatar ? [hostAvatar] : undefined,
  };
}

export const createRoomsSlice: AppSliceCreator<RoomsSlice> = (set, get) => ({
  rooms: [],
  isRoomsLoading: true,
  roomsError: null,
  addRoom: (room) =>
    set((state) => ({
      rooms: [room, ...state.rooms.filter((r) => r.id !== room.id)],
    })),
  fetchRooms: async () => {
    if (!supabase) {
      set({
        isRoomsLoading: false,
        roomsError: 'Live rooms service is not configured.',
      });
      return;
    }
    set({ isRoomsLoading: true, roomsError: null });
    try {
      const { data, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('is_live', true)
        .order('listeners_count', { ascending: false })
        .limit(40);
      if (error || !data) {
        set({ roomsError: error?.message || 'Unable to load live rooms.' });
        return;
      }
      const remoteRooms = data.map((row) => mapSupabaseRoom(row as Record<string, unknown>));
      set({ rooms: remoteRooms, roomsError: null });
    } catch (err) {
      set({
        roomsError: err instanceof Error ? err.message : 'Unable to load live rooms.',
      });
    } finally {
      set({ isRoomsLoading: false });
    }
  },
  createRoom: async (room) => {
    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) {
      throw new Error('Please sign in again before starting a live room.');
    }
    const created = await createRoomApi({
      title: room.title,
      category: room.category,
      language: room.lang,
      mode: room.category === 'Video' || room.category === 'Game' ? 'video' : 'voice',
      videoLayout: room.videoLayout,
      maxSeats: room.seatCount ?? room.maxSeats ?? 12,
      isFamilyOnly: Boolean(room.isFamilyOnly),
      coverUrl: room.coverImage,
    });
    const hostAvatar = created.hostAvatar || room.hostAvatar || currentUser.avatar;
    const normalized: Room = {
      ...created,
      hostAvatar,
      speakerAvatars: hostAvatar ? [hostAvatar] : room.speakerAvatars,
      coverImage: created.coverImage || room.coverImage,
      videoLayout: created.videoLayout || room.videoLayout,
    };
    get().addRoom(normalized);
    void notifyRoomLiveApi({
      roomId: normalized.id,
      title: normalized.title,
      hostName: normalized.host,
    });
    return normalized;
  },
  updateRoom: async (roomId, patch) => {
    const currentUser = get().user;
    set((state) => ({
      rooms: state.rooms.map((r) =>
        r.id === roomId
          ? {
              ...r,
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.category !== undefined ? { category: patch.category } : {}),
            }
          : r,
      ),
    }));
    if (supabase && currentUser && isUuid(currentUser.id)) {
      const dbPatch: Record<string, unknown> = {};
      if (patch.title !== undefined) dbPatch.title = patch.title;
      if (patch.category !== undefined) {
        dbPatch.category = patch.category;
        dbPatch.mode = patch.category === 'Video' || patch.category === 'Game' ? 'video' : 'voice';
      }
      if (Object.keys(dbPatch).length > 0) {
        await supabase.from('rooms').update(dbPatch).eq('id', roomId).eq('host_id', currentUser.id);
      }
    }
  },
  endRoom: async (roomId) => {
    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) {
      throw new Error('Authentication required to end a live room.');
    }
    await endRoomApi(roomId);
    set((state) => ({
      rooms: state.rooms.filter((r) => r.id !== roomId),
    }));
  },
  endMyLiveRooms: async () => {
    const currentUser = get().user;
    if (!currentUser) return;
    set((state) => ({
      rooms: state.rooms.filter((r) => r.hostId !== currentUser.id),
    }));
    if (supabase && isUuid(currentUser.id)) {
      await supabase
        .from('rooms')
        .update({ is_live: false })
        .eq('host_id', currentUser.id)
        .eq('is_live', true);
    }
    await endMyLiveRoomsApi().catch(() => undefined);
  },
});
