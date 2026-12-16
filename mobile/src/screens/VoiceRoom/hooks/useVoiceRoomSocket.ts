import { useEffect, useRef, useState, useCallback } from 'react';
import { connectSocketWithAuth, getSocket } from '../../../services/socket';
import { sendHostHeartbeatApi } from '../../../services/api';
import { useAppStore } from '../../../store/useAppStore';
import { useGiftStore } from '../../../store/useGiftStore';
import { usePKStore } from '../../../store/usePKStore';
import { ChatMessage } from '../../../types';
import { SeatInfo, FloatingParticle } from '../types';
import { ROOM_WALLPAPERS } from '../constants';
import { PKWinner } from '../../../components/PenaltyWheelModal';
import { AppDialogConfig } from '../../../components/AppDialog';

export function useVoiceRoomSocket({
  roomId,
  totalSeats,
  hostName,
  hostUserId,
  isRoomHost,
  participantId,
  user,
  equippedRide,
  initialNotice,
  setMicMuted,
  setDialog,
  setPenaltyWinner,
  navigation,
}: {
  roomId: string;
  totalSeats: number;
  hostName: string;
  hostUserId?: string;
  isRoomHost: boolean;
  participantId: string;
  user: any;
  equippedRide?: string;
  initialNotice?: string;
  setMicMuted: (muted: boolean) => void;
  setDialog: (dialog: AppDialogConfig | null) => void;
  setPenaltyWinner: (winner: PKWinner | null) => void;
  navigation: any;
}) {
  const { updateBalances } = useAppStore();
  const { enqueueGift, triggerEntrance } = useGiftStore();
  const { syncPK, resetPK } = usePKStore();

  const [seats, setSeats] = useState<SeatInfo[]>(() =>
    Array.from({ length: totalSeats }, (_, idx) => ({
      seatNo: idx + 1,
      userId: '',
      userName: 'Open',
      avatar: '',
      locked: idx === totalSeats - 1,
      muted: true,
      speaking: false,
      coinsEarned: 0,
    })),
  );

  const [mySeatNo, setMySeatNo] = useState<number | null>(null);
  const mySeatNoRef = useRef<number | null>(null);
  const seatsRef = useRef<SeatInfo[]>(seats);
  const hasJoinedRef = useRef(false);

  const [roomJoined, setRoomJoined] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [resolvedHostId, setResolvedHostId] = useState<string | undefined>(hostUserId);
  const [roomNotice, setRoomNotice] = useState<string>(() => initialNotice?.trim() || '');
  const [liveListeners, setLiveListeners] = useState<number>(1);
  const [listenersList, setListenersList] = useState<
    { userId: string; userName: string; avatar: string; joinedAt?: number }[]
  >([]);
  const [wallpaperIdx, setWallpaperIdx] = useState(0);
  const [vipEntryBanner, setVipEntryBanner] = useState<string | null>(null);
  const [micQueue, setMicQueue] = useState<
    { userId: string; userName: string; avatar: string; requestedAt: number }[]
  >([]);
  const [seatReactions, setSeatReactions] = useState<Record<number, string>>({});
  const [particles, setParticles] = useState<FloatingParticle[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'sys-1',
      user: 'Room',
      text: 'Tap any open seat to hop on the mic.',
      kind: 'system',
    },
  ]);

  const spawnReaction = useCallback((emoji: string) => {
    const id = `p-${Date.now()}-${Math.random()}`;
    const offsetX = Math.floor(Math.random() * 52);
    setParticles((prev) => [...prev.slice(-14), { id, emoji, offsetX }]);
    const currentSeat = mySeatNoRef.current;
    if (currentSeat) {
      setSeatReactions((prev) => ({ ...prev, [currentSeat]: emoji }));
      setTimeout(() => {
        setSeatReactions((prev) => {
          if (prev[currentSeat] !== emoji) return prev;
          const next = { ...prev };
          delete next[currentSeat];
          return next;
        });
      }, 2500);
    }
    getSocket().emit('seat:reaction', {
      roomId,
      seatNo: currentSeat ?? undefined,
      emoji,
    });
  }, [roomId]);

  const sendChat = useCallback(
    (overrideText?: string) => {
      const text = (overrideText ?? '').trim();
      if (!text || !user) return;
      const clientMsgId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newMsg: ChatMessage = {
        id: clientMsgId,
        user: user.name,
        userId: user.id,
        vipBadge: user.vipTier ? `VIP ${user.vipTier}` : undefined,
        text,
        kind: 'chat',
      };
      setMessages((prev) => [...prev.slice(-30), newMsg]);
      getSocket().emit('chat:message', {
        clientMsgId,
        roomId,
        user: user.name,
        userId: user.id,
        text,
      });
    },
    [roomId, user],
  );

  useEffect(() => {
    let active = true;
    let autoJoined = false;
    hasJoinedRef.current = false;
    setRoomJoined(false);
    setRoomError(null);
    setListenersList([]);

    const socket = getSocket();
    const handleSocketReconnect = () => {
      if (hasJoinedRef.current) {
        socket.emit('room:join', { roomId, seatCount: totalSeats });
        void useAppStore.getState().hydrateFromSupabase();
      }
    };

    void connectSocketWithAuth().then((authedSocket) => {
      if (active) {
        authedSocket.emit('room:join', { roomId, seatCount: totalSeats });
      }
    });

    const applySeats = (seatList: SeatInfo[]) => {
      seatsRef.current = seatList;
      setSeats(seatList);
      const me = seatList.find((s) => s.userId === participantId);
      if (!me) {
        mySeatNoRef.current = null;
        setMySeatNo(null);
        setMicMuted(true);
      } else {
        mySeatNoRef.current = me.seatNo;
        setMySeatNo(me.seatNo);
        setMicMuted(me.muted);
      }
    };

    const onRoomJoined = (payload: {
      roomId: string;
      hostId?: string;
      seats?: SeatInfo[];
      listeners?: number;
      listenersList?: { userId: string; userName: string; avatar: string; joinedAt?: number }[];
      themeId?: string;
      micQueue?: { userId: string; userName: string; avatar: string; requestedAt: number }[];
      pk?: {
        mode?: 'voice' | 'video' | 'fourway';
        opponentName?: string;
        redScore: number;
        blueScore: number;
        fourWayScores?: number[];
        secondsLeft: number;
        is2xBuff: boolean;
      } | null;
    }) => {
      if (payload.roomId && payload.roomId !== roomId) return;
      hasJoinedRef.current = true;
      setRoomJoined(true);
      setRoomError(null);
      if (payload.hostId) {
        setResolvedHostId(payload.hostId);
      }
      if (typeof payload.listeners === 'number' && payload.listeners > 0) {
        setLiveListeners(payload.listeners);
      }
      if (Array.isArray(payload.listenersList)) {
        setListenersList(payload.listenersList);
      }
      if (payload.themeId) {
        const idx = ROOM_WALLPAPERS.findIndex((wp) => wp.name === payload.themeId);
        if (idx >= 0) setWallpaperIdx(idx);
      }
      if (Array.isArray(payload.micQueue)) {
        setMicQueue(payload.micQueue);
      }
      if (user?.vipTier && user.vipTier > 0) {
        const rideText = equippedRide || 'Royal Entrance';
        setVipEntryBanner(`👑 VIP ${user.name} arrived (${rideText})`);
        setTimeout(() => setVipEntryBanner(null), 4000);
        triggerEntrance({
          userName: user.name,
          rideName: rideText,
          vipTier: user.vipTier,
        });
      }
      if (payload.pk) {
        const currentFourWay = usePKStore.getState().fourWaySquads;
        const nextFourWay = Array.isArray(payload.pk.fourWayScores)
          ? currentFourWay.map((sq, idx) => ({
              ...sq,
              name: payload.seats?.[idx]?.userId ? payload.seats[idx].userName : sq.name,
              avatar: payload.seats?.[idx]?.avatar || sq.avatar,
              score: payload.pk?.fourWayScores?.[idx] ?? sq.score,
            }))
          : currentFourWay;
        syncPK({
          status: 'running',
          mode: payload.pk.mode ?? 'voice',
          opponentName: payload.pk.opponentName,
          redScore: payload.pk.redScore,
          blueScore: payload.pk.blueScore,
          fourWaySquads: nextFourWay,
          secondsLeft: payload.pk.secondsLeft,
          is2xBuff: payload.pk.is2xBuff,
        });
      } else {
        resetPK();
      }
      if (!payload.seats || payload.seats.length === 0) return;
      applySeats(payload.seats);
      if (isRoomHost && !autoJoined) {
        autoJoined = true;
        const alreadySeated = payload.seats.some((s) => s.userId === participantId);
        const seat1 = payload.seats[0];
        if (!alreadySeated && seat1 && !seat1.userId && !seat1.locked) {
          socket.emit('seat:join', {
            roomId,
            seatNo: 1,
            user: {
              id: participantId,
              name: user?.name ?? 'Guest',
              avatar: user?.avatar ?? '',
            },
          });
        }
      }
    };

    const onSeatUpdate = (payload: SeatInfo[]) => {
      applySeats(payload);
    };

    const onChat = (payload: { clientMsgId?: string; user: string; userId?: string; text: string }) => {
      setMessages((prev) => {
        if (payload.clientMsgId && prev.some((m) => m.id === payload.clientMsgId)) {
          return prev;
        }
        return [
          ...prev.slice(-30),
          {
            id: payload.clientMsgId || `sock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            user: payload.user,
            userId: payload.userId,
            text: payload.text,
            kind: 'chat',
          },
        ];
      });
    };

    const onGiftReceived = (payload: {
      giftId: number;
      giftName?: string;
      combo?: number;
      senderId: string;
      senderName?: string;
      receiverId?: string;
      allSeats?: boolean;
      recipientIds?: string[];
      perRecipientCoins?: number;
      coins: number;
      multiplier?: number;
      senderNewBalance?: number | null;
      ledger?: { host_points?: number; lucky_bonus?: number };
    }) => {
      const luckyBonus = payload.ledger?.lucky_bonus ?? 0;
      const hostPoints = payload.ledger?.host_points ?? Math.floor((payload.coins * 75) / 100);
      const baseGiftName =
        (payload.giftName ?? 'Gift').replace(/\s+x\d+$/i, '').trim() || 'Gift';
      const isSelfSender = payload.senderId === user?.id || payload.senderId === participantId;

      const matchedSeat = !payload.allSeats
        ? seatsRef.current.find((s) => s.userId && s.userId === payload.receiverId)
        : undefined;
      const recipientLabel = payload.allSeats
        ? 'All Seats'
        : matchedSeat?.userName ||
          (payload.receiverId && payload.receiverId === hostUserId ? hostName : payload.receiverId) ||
          hostName;

      if (isSelfSender) {
        if (typeof payload.senderNewBalance === 'number') {
          useAppStore.getState().setCoins(payload.senderNewBalance);
        }
        useAppStore.getState().addTransaction({
          title: `Gift: ${baseGiftName} x${payload.combo ?? 1} -> ${recipientLabel}`,
          amount: `-${payload.coins.toLocaleString()} Coins`,
          kind: 'debit',
        });
        if (luckyBonus > 0) {
          useAppStore.getState().addTransaction({
            title: 'Lucky Gift Bonus',
            amount: `+${luckyBonus.toLocaleString()} Coins`,
            kind: 'credit',
          });
          setMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `rx-lucky-${Date.now()}`,
              user: 'Lucky Bonus',
              text: `You won ${payload.multiplier ?? 2}x Lucky (+${luckyBonus.toLocaleString()} Coins)!`,
              kind: 'system',
            },
          ]);
        }
      }

      enqueueGift({
        id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        giftId: payload.giftId,
        name: baseGiftName,
        comboCount: payload.combo ?? 1,
        coinsSpent: payload.coins,
        hostPoints,
        luckyBonus,
        multiplier: payload.multiplier ?? 1,
        senderName: payload.senderName ?? 'Guest',
        recipientName: recipientLabel,
        roomId,
      });

      const perSeatCoins = payload.perRecipientCoins ?? payload.coins;
      setSeats((prev) => {
        const next = prev.map((s) => {
          if (!s.userId) return s;
          if (payload.allSeats) {
            const targeted = Array.isArray(payload.recipientIds)
              ? payload.recipientIds.includes(s.userId)
              : s.userId !== payload.senderId;
            return targeted
              ? { ...s, coinsEarned: (s.coinsEarned ?? 0) + perSeatCoins }
              : s;
          }
          const matchesRecipient = s.userId === payload.receiverId;
          return matchesRecipient
            ? { ...s, coinsEarned: (s.coinsEarned ?? 0) + payload.coins }
            : s;
        });
        seatsRef.current = next;
        return next;
      });

      setMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `rx-gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user: payload.senderName ?? 'Guest',
          userId: payload.senderId,
          text: `sent ${payload.giftName ?? 'Gift'} to ${recipientLabel}`,
          kind: 'gift',
        },
      ]);

      const isRecipient =
        (!payload.allSeats &&
          Boolean(payload.receiverId) &&
          payload.senderId !== user?.id &&
          payload.receiverId === user?.id) ||
        (Boolean(payload.allSeats) &&
          Array.isArray(payload.recipientIds) &&
          Boolean(user?.id) &&
          payload.recipientIds.includes(user.id));
      if (isRecipient) {
        updateBalances(0, hostPoints);
      }
    };

    const onPKUpdate = (payload: {
      mode?: 'voice' | 'video' | 'fourway';
      opponentName?: string;
      redScore: number;
      blueScore: number;
      fourWayScores?: number[];
      secondsLeft: number;
      is2xBuff: boolean;
    }) => {
      const currentFourWay = usePKStore.getState().fourWaySquads;
      const nextFourWay = Array.isArray(payload.fourWayScores)
        ? currentFourWay.map((sq, idx) => ({
            ...sq,
            score: payload.fourWayScores?.[idx] ?? sq.score,
          }))
        : currentFourWay;
      syncPK({
        status: 'running',
        mode: payload.mode,
        opponentName: payload.opponentName,
        redScore: payload.redScore,
        blueScore: payload.blueScore,
        fourWaySquads: nextFourWay,
        secondsLeft: payload.secondsLeft,
        is2xBuff: payload.is2xBuff,
      });
    };

    const onRoomListeners = (payload: {
      roomId: string;
      count: number;
      listenersList?: { userId: string; userName: string; avatar: string; joinedAt?: number }[];
    }) => {
      if (payload.roomId === roomId) {
        if (typeof payload.count === 'number') {
          setLiveListeners(Math.max(1, payload.count));
        }
        if (Array.isArray(payload.listenersList)) {
          setListenersList(payload.listenersList);
        }
      }
    };

    const onPKEnded = (payload: {
      winner: PKWinner;
      redScore?: number;
      blueScore?: number;
      fourWayScores?: number[];
    }) => {
      const currentFourWay = usePKStore.getState().fourWaySquads;
      const nextFourWay = Array.isArray(payload.fourWayScores)
        ? currentFourWay.map((sq, idx) => ({
            ...sq,
            score: payload.fourWayScores?.[idx] ?? sq.score,
          }))
        : currentFourWay;
      syncPK({
        status: 'finished',
        secondsLeft: 0,
        winner: payload.winner,
        ...(typeof payload.redScore === 'number' ? { redScore: payload.redScore } : {}),
        ...(typeof payload.blueScore === 'number' ? { blueScore: payload.blueScore } : {}),
        fourWaySquads: nextFourWay,
      });
      setPenaltyWinner(payload.winner);
    };

    const onPKInvite = (payload: { fromName?: string }) => {
      if (payload?.fromName) {
        setMessages((prev) => [
          ...prev.slice(-30),
          {
            id: `pk-inv-${Date.now()}`,
            user: 'PK Arena',
            text: `${payload.fromName} started a PK Battle challenge!`,
            kind: 'system',
          },
        ]);
      }
    };

    const onPKError = (payload: { message?: string }) => {
      if (payload?.message) {
        setDialog({
          title: 'PK Notice',
          message: payload.message,
          tone: 'info',
          confirmLabel: 'OK',
        });
      }
    };

    const onGiftError = (payload: { message?: string }) => {
      void useAppStore.getState().hydrateFromSupabase();
      if (payload?.message) {
        setDialog({
          title: 'Gift not sent',
          message: payload.message,
          tone: 'danger',
          confirmLabel: 'OK',
        });
      }
    };

    const onThemeUpdated = (payload: { roomId?: string; themeId?: string }) => {
      if (!payload?.themeId) return;
      const idx = ROOM_WALLPAPERS.findIndex((wp) => wp.name === payload.themeId);
      if (idx >= 0) setWallpaperIdx(idx);
    };

    const onSeatReaction = (payload: {
      seatNo?: number | null;
      emoji?: string;
      senderId?: string;
      userId?: string;
    }) => {
      if (!payload?.emoji) return;
      const fromId = payload.senderId || payload.userId;
      if (fromId && (fromId === participantId || fromId === user?.id)) return;

      const id = `rx-p-${Date.now()}-${Math.random()}`;
      const offsetX = Math.floor(Math.random() * 52);
      setParticles((prev) => [...prev.slice(-14), { id, emoji: payload.emoji!, offsetX }]);

      if (payload.seatNo && Number(payload.seatNo) > 0) {
        const sNo = Number(payload.seatNo);
        setSeatReactions((prev) => ({ ...prev, [sNo]: payload.emoji! }));
        setTimeout(() => {
          setSeatReactions((prev) => {
            const next = { ...prev };
            delete next[sNo];
            return next;
          });
        }, 2500);
      }
    };

    const onMicQueue = (
      list: { userId: string; userName: string; avatar: string; requestedAt: number }[],
    ) => {
      if (Array.isArray(list)) setMicQueue(list);
    };

    const onMicResolved = (payload: { approved?: boolean; seatNo?: number }) => {
      if (payload?.approved && payload?.seatNo) {
        setDialog({
          title: 'Mic Approved',
          message: `Host invited you onto Seat #${payload.seatNo}!`,
          tone: 'success',
          confirmLabel: 'Nice',
        });
      }
    };

    const onRoomEnded = (payload: { roomId?: string }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      if (!active || isRoomHost) return;
      setDialog({
        title: 'Live Ended',
        message: 'Host closed this live room.',
        tone: 'info',
        confirmLabel: 'Exit',
        onConfirm: () => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate('Explore' as never);
        },
      });
    };

    const onGiftAck = (payload: {
      idempotencyKey?: string;
      status?: 'ok' | 'duplicate';
      senderNewBalance?: number | null;
    }) => {
      if (typeof payload?.senderNewBalance === 'number') {
        useAppStore.getState().setCoins(payload.senderNewBalance);
      }
    };

    const onRoomError = (payload: { roomId?: string; code?: string; message?: string }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      if (!active) return;
      const msg = payload?.message || 'Unable to join this room.';
      setRoomError(msg);
      setRoomJoined(false);
      setDialog({
        title: 'Room Unavailable',
        message: msg,
        tone: 'danger',
        confirmLabel: 'Exit',
        onConfirm: () => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate('Explore' as never);
        },
      });
    };

    const onSeatError = (payload: { roomId?: string; message?: string }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      if (payload?.message) {
        setDialog({
          title: 'Seat Action Failed',
          message: payload.message,
          tone: 'info',
          confirmLabel: 'OK',
        });
      }
    };

    const onChatError = (payload: { error?: string }) => {
      if (payload?.error) {
        setMessages((prev) => [
          ...prev.slice(-30),
          {
            id: `chat-err-${Date.now()}`,
            user: 'Room',
            text: payload.error!,
            kind: 'system',
          },
        ]);
      }
    };

    const onSeatInvited = (payload: {
      roomId?: string;
      seatNo?: number;
      hostName?: string;
      expiresAt?: number;
    }) => {
      if (!active || !payload?.seatNo) return;
      if (payload.roomId && payload.roomId !== roomId) return;
      if (payload.expiresAt && Date.now() > payload.expiresAt) return;
      const seatNo = payload.seatNo;
      setDialog({
        title: 'Mic Seat Invitation',
        message: `${payload.hostName || 'Host'} invited you to Seat #${seatNo}.`,
        tone: 'gold',
        confirmLabel: 'Accept',
        cancelLabel: 'Decline',
        onConfirm: () => {
          socket.emit('seat:accept', { roomId, seatNo });
        },
        onCancel: () => {
          socket.emit('seat:reject', { roomId, seatNo });
        },
      });
    };

    const onSeatInviteSent = (payload: { roomId?: string; seatNo?: number }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      setMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `inv-sent-${Date.now()}`,
          user: 'Room',
          text: `Sent invitation for Seat #${payload.seatNo ?? ''}.`,
          kind: 'system',
        },
      ]);
    };

    const onSeatRejected = (payload: { roomId?: string; seatNo?: number }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      setMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `inv-rej-${Date.now()}`,
          user: 'Room',
          text: `Seat #${payload.seatNo ?? ''} invitation was declined.`,
          kind: 'system',
        },
      ]);
    };

    const onRoomUserJoined = (payload: {
      roomId?: string;
      userId?: string;
      userName?: string;
    }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      if (!payload?.userName || payload.userId === participantId || payload.userId === user?.id) return;
      setMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `join-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user: 'Room',
          text: `${payload.userName} joined the room`,
          kind: 'system',
        },
      ]);
    };

    const onRoomNoticeUpdated = (payload: { roomId?: string; notice?: string }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      setRoomNotice(typeof payload?.notice === 'string' ? payload.notice : '');
    };

    const onSeatRemoved = (payload: { roomId?: string; seatNo?: number }) => {
      if (payload?.roomId && payload.roomId !== roomId) return;
      setDialog({
        title: 'Removed from Seat',
        message: 'The host removed you from the mic seat.',
        tone: 'info',
        confirmLabel: 'OK',
      });
    };

    socket.on('connect', handleSocketReconnect);
    socket.on('room:joined', onRoomJoined);
    socket.on('room:user_joined', onRoomUserJoined);
    socket.on('room:notice_updated', onRoomNoticeUpdated);
    socket.on('room:error', onRoomError);
    socket.on('room:listeners', onRoomListeners);
    socket.on('seat:update', onSeatUpdate);
    socket.on('seat:error', onSeatError);
    socket.on('seat:invited', onSeatInvited);
    socket.on('seat:invite_sent', onSeatInviteSent);
    socket.on('seat:rejected', onSeatRejected);
    socket.on('seat:removed', onSeatRemoved);
    socket.on('chat:message', onChat);
    socket.on('chat:error', onChatError);
    socket.on('gift:received', onGiftReceived);
    socket.on('gift:ack', onGiftAck);
    socket.on('gift:error', onGiftError);
    socket.on('pk:update', onPKUpdate);
    socket.on('pk:ended', onPKEnded);
    socket.on('pk:invite', onPKInvite);
    socket.on('pk:error', onPKError);
    socket.on('room:theme_updated', onThemeUpdated);
    socket.on('seat:reaction', onSeatReaction);
    socket.on('mic:queue', onMicQueue);
    socket.on('mic:resolved', onMicResolved);
    socket.on('room:ended', onRoomEnded);

    const heartbeatTimer = isRoomHost
      ? setInterval(() => {
          void sendHostHeartbeatApi();
        }, 30000)
      : null;

    return () => {
      active = false;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (hasJoinedRef.current && mySeatNoRef.current !== null) {
        socket.emit('seat:leave', {
          roomId,
          seatNo: mySeatNoRef.current,
        });
      }
      if (hasJoinedRef.current) {
        socket.emit('room:leave', { roomId });
      }
      socket.off('connect', handleSocketReconnect);
      socket.off('room:joined', onRoomJoined);
      socket.off('room:user_joined', onRoomUserJoined);
      socket.off('room:notice_updated', onRoomNoticeUpdated);
      socket.off('room:error', onRoomError);
      socket.off('room:listeners', onRoomListeners);
      socket.off('seat:update', onSeatUpdate);
      socket.off('seat:error', onSeatError);
      socket.off('seat:invited', onSeatInvited);
      socket.off('seat:invite_sent', onSeatInviteSent);
      socket.off('seat:rejected', onSeatRejected);
      socket.off('seat:removed', onSeatRemoved);
      socket.off('chat:message', onChat);
      socket.off('chat:error', onChatError);
      socket.off('gift:received', onGiftReceived);
      socket.off('gift:ack', onGiftAck);
      socket.off('gift:error', onGiftError);
      socket.off('pk:update', onPKUpdate);
      socket.off('pk:ended', onPKEnded);
      socket.off('pk:invite', onPKInvite);
      socket.off('pk:error', onPKError);
      socket.off('room:theme_updated', onThemeUpdated);
      socket.off('seat:reaction', onSeatReaction);
      socket.off('mic:queue', onMicQueue);
      socket.off('mic:resolved', onMicResolved);
      socket.off('room:ended', onRoomEnded);
      resetPK();
    };
  }, [
    roomId,
    participantId,
    totalSeats,
    hostName,
    isRoomHost,
    user?.id,
    user?.name,
    user?.avatar,
    user?.vipTier,
    equippedRide,
    enqueueGift,
    syncPK,
    resetPK,
    updateBalances,
    setMicMuted,
    setDialog,
    setPenaltyWinner,
    triggerEntrance,
    navigation,
  ]);

  return {
    seats,
    setSeats,
    messages,
    setMessages,
    sendChat,
    mySeatNo,
    mySeatNoRef,
    roomJoined,
    roomError,
    resolvedHostId,
    roomNotice,
    setRoomNotice,
    liveListeners,
    listenersList,
    wallpaperIdx,
    setWallpaperIdx,
    vipEntryBanner,
    micQueue,
    setMicQueue,
    seatReactions,
    particles,
    setParticles,
    spawnReaction,
  };
}
