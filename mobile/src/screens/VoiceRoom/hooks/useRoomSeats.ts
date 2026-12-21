import { useRef, useCallback, useState, useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import { getSocket } from '../../../services/socket';
import { SeatInfo } from '../types';
import { AppDialogConfig } from '../../../components/AppDialog';

const SEAT_SWITCH_TIMEOUT_MS = 5000;

export function useRoomSeats({
  roomId,
  mySeatNo,
  seatSettledSeq = 0,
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
  seatSettledSeq?: number;
  participantId: string;
  user: any;
  seats: SeatInfo[];
  setSelectedSeatNo: (seatNo: number | null) => void;
  setMicQueueVisible: (visible: boolean) => void;
  setDialog: (dialog: AppDialogConfig | null) => void;
  setMessages: any;
}) {
  const seatActionPendingRef = useRef(false);
  const switchingRef = useRef(false);
  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [switchingSeatNo, setSwitchingSeatNo] = useState<number | null>(null);

  const clearSwitchingState = useCallback(() => {
    switchingRef.current = false;
    setSwitchingSeatNo(null);
    if (switchTimeoutRef.current) {
      clearTimeout(switchTimeoutRef.current);
      switchTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearSwitchingState();
  }, [mySeatNo, seatSettledSeq, clearSwitchingState]);

  useEffect(() => {
    return () => {
      if (switchTimeoutRef.current) {
        clearTimeout(switchTimeoutRef.current);
        switchTimeoutRef.current = null;
      }
    };
  }, []);

  const handleSeatPress = useCallback(
    (seat: SeatInfo) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (switchingRef.current) return;
      if (seatActionPendingRef.current) return;
      seatActionPendingRef.current = true;
      setTimeout(() => {
        seatActionPendingRef.current = false;
      }, 400);

      if (seat.seatNo === mySeatNo || seat.locked || seat.userId) {
        setSelectedSeatNo(seat.seatNo);
        return;
      }

      const socket = getSocket();
      if (!socket.connected) {
        setDialog({
          title: 'Connection Lost',
          message: 'Reconnecting to room. Please try again in a moment.',
          tone: 'info',
          confirmLabel: 'OK',
        });
        return;
      }

      if (mySeatNo !== null) {
        switchingRef.current = true;
        setSwitchingSeatNo(seat.seatNo);
        switchTimeoutRef.current = setTimeout(() => {
          if (!switchingRef.current) return;
          clearSwitchingState();
          setDialog({
            title: 'Seat Switch Timed Out',
            message: 'Could not confirm seat switch. Your original seat has been kept.',
            tone: 'info',
            confirmLabel: 'OK',
          });
        }, SEAT_SWITCH_TIMEOUT_MS);

        socket.emit('seat:switch', {
          roomId,
          fromSeatNo: mySeatNo,
          toSeatNo: seat.seatNo,
          user: { id: participantId, name: user?.name ?? 'You', avatar: user?.avatar ?? '' },
        });
        return;
      }

      switchingRef.current = true;
      setSwitchingSeatNo(seat.seatNo);
      switchTimeoutRef.current = setTimeout(() => {
        if (!switchingRef.current) return;
        clearSwitchingState();
        setDialog({
          title: 'Seat Request Timed Out',
          message: 'Could not confirm seat assignment. Please try again.',
          tone: 'info',
          confirmLabel: 'OK',
        });
      }, SEAT_SWITCH_TIMEOUT_MS);

      socket.emit('seat:join', {
        roomId,
        seatNo: seat.seatNo,
        user: { id: participantId, name: user?.name ?? 'You', avatar: user?.avatar ?? '' },
      });
    },
    [roomId, mySeatNo, participantId, user, setSelectedSeatNo, setDialog, clearSwitchingState],
  );

  const ensureConnected = useCallback((): boolean => {
    const socket = getSocket();
    if (!socket.connected) {
      setDialog({
        title: 'Connection Lost',
        message: 'Reconnecting to room. Please try again in a moment.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return false;
    }
    return true;
  }, [setDialog]);

  const toggleSeatLock = useCallback(
    (seatNo: number) => {
      if (seatNo === 1) return;
      const seat = seats.find((s) => s.seatNo === seatNo);
      if (!seat) return;
      if (!ensureConnected()) return;
      getSocket().emit('seat:lock', {
        roomId,
        seatNo,
        locked: !seat.locked,
      });
    },
    [roomId, seats, ensureConnected],
  );

  const toggleSeatMute = useCallback(
    (seatNo: number) => {
      const seat = seats.find((s) => s.seatNo === seatNo);
      if (!seat) return;
      if (!ensureConnected()) return;
      getSocket().emit('seat:mute', {
        roomId,
        seatNo,
        muted: !seat.muted,
      });
    },
    [roomId, seats, ensureConnected],
  );

  const removeFromSeat = useCallback(
    (seatNo: number) => {
      if (seatNo === 1) return;
      if (!ensureConnected()) return;
      getSocket().emit('seat:remove', { roomId, seatNo });
      setSelectedSeatNo(null);
    },
    [roomId, setSelectedSeatNo, ensureConnected],
  );

  const inviteToSeat = useCallback(
    (targetUserId: string, seatNo?: number) => {
      if (!targetUserId) return;
      if (!ensureConnected()) return;
      getSocket().emit('seat:invite', {
        roomId,
        targetUserId,
        ...(seatNo !== undefined ? { seatNo } : {}),
      });
    },
    [roomId, ensureConnected],
  );

  const acceptMicRequest = useCallback(
    (requester: { userId: string; userName: string; avatar: string }) => {
      if (!ensureConnected()) return;
      const openSeat = seats.find((s) => s.seatNo > 1 && !s.userId && !s.locked);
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
    [roomId, seats, setMicQueueVisible, setDialog, ensureConnected],
  );

  const leaveSeat = useCallback(
    (seatNo: number) => {
      if (!ensureConnected()) return;
      getSocket().emit('seat:leave', { roomId, seatNo });
      setSelectedSeatNo(null);
    },
    [roomId, setSelectedSeatNo, ensureConnected],
  );

  const lockAllSeats = useCallback(
    (locked: boolean) => {
      if (!ensureConnected()) return;
      getSocket().emit('seat:lock_all', { roomId, locked });
    },
    [roomId, ensureConnected],
  );

  return {
    handleSeatPress,
    switchingSeatNo,
    toggleSeatLock,
    toggleSeatMute,
    removeFromSeat,
    leaveSeat,
    lockAllSeats,
    inviteToSeat,
    acceptMicRequest,
  };
}
