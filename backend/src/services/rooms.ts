import { Server } from 'socket.io';
import { isUuid, supabase } from '../lib/supabase';
import { RoomSeat, roomHostIds, roomSeats } from '../lib/state';
import { deleteRoomRedis } from './redis';

export function getOrCreateRoomSeats(roomId: string, seatCount = 12): RoomSeat[] {
  if (!roomSeats.has(roomId)) {
    const initialSeats: RoomSeat[] = Array.from({ length: seatCount }, (_, i) => ({
      seatNo: i + 1,
      userId: '',
      userName: 'Open',
      avatar: '',
      locked: i === seatCount - 1,
      muted: true,
      speaking: false,
      coinsEarned: 0,
    }));
    roomSeats.set(roomId, initialSeats);
  }
  return roomSeats.get(roomId)!;
}

export async function hydrateSeatsFromSupabase(roomId: string, seatCount = 12): Promise<RoomSeat[]> {
  const seats = getOrCreateRoomSeats(roomId, seatCount);
  if (!supabase) return seats;
  try {
    const { data } = await supabase
      .from('room_seats')
      .select('seat_no, user_id, user_name, avatar_url, is_locked, is_muted')
      .eq('room_id', roomId);
    if (data && data.length > 0) {
      for (const row of data) {
        const seat = seats.find((s) => s.seatNo === Number(row.seat_no));
        if (!seat) continue;
        seat.userId = row.user_id ? String(row.user_id) : '';
        seat.userName = row.user_name ? String(row.user_name) : seat.userId ? 'Speaker' : 'Open';
        seat.avatar = row.avatar_url ? String(row.avatar_url) : '';
        seat.locked = Boolean(row.is_locked);
        seat.muted = Boolean(row.is_muted);
        seat.speaking = Boolean(seat.userId && !seat.muted);
      }
    }
  } catch {
    // Keep memory state if DB read fails
  }
  return seats;
}

export async function persistSeatToSupabase(roomId: string, seat: RoomSeat) {
  if (!supabase) return;
  try {
    await supabase.from('room_seats').upsert({
      room_id: roomId,
      seat_no: seat.seatNo,
      user_id: isUuid(seat.userId) ? seat.userId : null,
      user_name: seat.userId ? seat.userName : null,
      avatar_url: seat.avatar || null,
      is_locked: seat.locked,
      is_muted: seat.muted,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Demo room IDs not in public.rooms will fail FK cleanly; ignore
  }
}

export function mutateRoomSeat(
  roomId: string,
  action: 'take' | 'leave' | 'lock' | 'unlock' | 'mute' | 'unmute',
  seatNo: number,
  user?: { id?: string; name?: string; avatar?: string },
): RoomSeat[] | null {
  const seats = roomSeats.get(roomId);
  if (!seats) return null;
  const seat = seats.find((s) => s.seatNo === seatNo);
  if (!seat) return null;

  if (action === 'take' && user?.id) {
    if (seat.locked) return null;
    if (seat.userId && seat.userId !== user.id) {
      return null;
    }
    // Leave any previous seat occupied by this user in the same room
    for (const other of seats) {
      if (other.seatNo !== seatNo && other.userId === user.id) {
        other.userId = '';
        other.userName = 'Open';
        other.avatar = '';
        other.muted = true;
        other.speaking = false;
        void persistSeatToSupabase(roomId, other);
      }
    }
    seat.userId = user.id;
    seat.userName = user.name || 'Speaker';
    seat.avatar = user.avatar || '';
    seat.muted = false;
    seat.speaking = true;
  } else if (action === 'leave') {
    seat.userId = '';
    seat.userName = 'Open';
    seat.avatar = '';
    seat.muted = true;
    seat.speaking = false;
  } else if (action === 'lock') {
    seat.locked = true;
  } else if (action === 'unlock') {
    seat.locked = false;
  } else if (action === 'mute') {
    seat.muted = true;
    seat.speaking = false;
  } else if (action === 'unmute') {
    seat.muted = false;
    seat.speaking = Boolean(seat.userId);
  }

  void persistSeatToSupabase(roomId, seat);
  return seats;
}

export function isRoomHostOrUnowned(roomId: string, userId: string): boolean {
  const hostId = roomHostIds.get(roomId);
  return !hostId || hostId === userId;
}

export async function endHostLiveRooms(hostUserId: string, io?: Server): Promise<void> {
  if (!hostUserId) return;
  const endedRoomIds = new Set<string>();

  for (const [roomId, hId] of roomHostIds.entries()) {
    if (hId === hostUserId) {
      endedRoomIds.add(roomId);
    }
  }

  if (supabase) {
    try {
      const { data: liveRooms } = await supabase
        .from('rooms')
        .select('id')
        .eq('host_id', hostUserId)
        .eq('is_live', true);
      for (const row of liveRooms || []) {
        if (row?.id) endedRoomIds.add(String(row.id));
      }
      await supabase
        .from('rooms')
        .update({ is_live: false })
        .eq('host_id', hostUserId)
        .eq('is_live', true);
    } catch {
      // Ignore transient Supabase cleanup errors
    }
  }

  for (const roomId of endedRoomIds) {
    void deleteRoomRedis(roomId);
    if (supabase) {
      void supabase
        .from('room_seats')
        .update({ user_id: null, user_name: null, avatar_url: null, is_muted: true })
        .eq('room_id', roomId)
        .then(() => undefined, () => undefined);
    }
    if (io) {
      io.to(roomId).emit('room:ended', { roomId });
    }
  }
}
