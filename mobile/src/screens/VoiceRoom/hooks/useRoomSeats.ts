import { useRef, useCallback } from 'react';
import * as Haptics from 'expo-haptics';
import { getSocket } from '../../../services/socket';
import { SeatInfo } from '../types';
import { AppDialogConfig } from '../../../components/AppDialog';

export function useRoomSeats({
  roomId,
  mySeatNo,
  participantId,
  user,
  seats,
  setSelectedSeatNo,
  setMicQueueVisible,
  setDialog,
  setMessages,
}: {
  roomId: string;
  mySeatNo: number | null;
  participantId: string;
  user: any;
  seats: SeatInfo[];
  setSelectedSeatNo: (seatNo: number | null) => void;
  setMicQueueVisible: (visible: boolean) => void;
  setDialog: (dialog: AppDialogConfig | null) => void;
  setMessages: any;
}) {
  const seatActionPendingRef = useRef(false);

  const handleSeatPress = useCallback(
    (seat: SeatInfo) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (seatActionPendingRef.current) return;
      seatActionPendingRef.current = true;
      setTimeout(() => {
        seatActionPendingRef.current = false;
      }, 400);

      if (seat.seatNo === mySeatNo || seat.locked || seat.userId) {
        setSelectedSeatNo(seat.seatNo);
        return;
      }

      if (mySeatNo !== null) {
        setDialog({
          title: 'Already on a Seat',
          message: `Leave Seat #${mySeatNo} before taking another seat.`,
          tone: 'info',
          confirmLabel: 'OK',
        });
        return;
      }

      getSocket().emit('seat:join', {
        roomId,
        seatNo: seat.seatNo,
        user: { id: participantId, name: user?.name ?? 'You', avatar: user?.avatar ?? '' },
      });
    },
    [roomId, mySeatNo, participantId, user, setSelectedSeatNo, setDialog],
  );

  const toggleSeatLock = useCallback(
    (seatNo: number) => {
      const seat = seats.find((s) => s.seatNo === seatNo);
      if (!seat) return;
      getSocket().emit('seat:lock', {
        roomId,
        seatNo,
        locked: !seat.locked,
      });
    },
    [roomId, seats],
  );

  const toggleSeatMute = useCallback(
    (seatNo: number) => {
      const seat = seats.find((s) => s.seatNo === seatNo);
      if (!seat) return;
      getSocket().emit('seat:mute', {
        roomId,
        seatNo,
        muted: !seat.muted,
      });
    },
    [roomId, seats],
  );

  const removeFromSeat = useCallback(
    (seatNo: number) => {
      if (seatNo === 1) return;
      getSocket().emit('seat:remove', { roomId, seatNo });
      setSelectedSeatNo(null);
    },
    [roomId, setSelectedSeatNo],
  );

  const inviteToSeat = useCallback(
    (targetUserId: string, seatNo?: number) => {
      if (!targetUserId) return;
      getSocket().emit('seat:invite', {
        roomId,
        targetUserId,
        ...(seatNo !== undefined ? { seatNo } : {}),
      });
    },
    [roomId],
  );

  const acceptMicRequest = useCallback(
    (requester: { userId: string; userName: string; avatar: string }) => {
      const openSeat = seats.find((s) => !s.userId && !s.locked);
      if (!openSeat) {
        setMicQueueVisible(false);
        setDialog({
          title: 'No open seat',
          message: 'Unlock or clear a seat before accepting someone on mic.',
          tone: 'info',
          confirmLabel: 'OK',
        });
        return;
      }
      getSocket().emit('mic:resolve', {
        roomId,
        targetUserId: requester.userId,
        approve: true,
      });
    },
    [roomId, seats, setMicQueueVisible, setDialog],
  );

  const leaveSeat = useCallback(
    (seatNo: number) => {
      getSocket().emit('seat:leave', { roomId, seatNo });
      setSelectedSeatNo(null);
    },
    [roomId, setSelectedSeatNo],
  );

  const lockAllSeats = useCallback(
    (locked: boolean) => {
      getSocket().emit('seat:lock_all', { roomId, locked });
    },
    [roomId],
  );

  return {
    handleSeatPress,
    toggleSeatLock,
    toggleSeatMute,
    removeFromSeat,
    leaveSeat,
    lockAllSeats,
    inviteToSeat,
    acceptMicRequest,
  };
}
