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
      userId: idx === 0 ? 'host' : '',
      userName: idx === 0 ? hostName : 'Open',
      avatar: idx === 0 ? 'https://i.pravatar.cc/120?u=indigo-aarav' : '',
      locked: idx === totalSeats - 1,
      muted: idx !== 0,
      speaking: idx === 0,
      coinsEarned: idx === 0 ? 4800 : 0,
    })),
  );

  const [mySeatNo, setMySeatNo] = useState<number | null>(null);
  const mySeatNoRef = useRef<number | null>(null);
  const hasJoinedRef = useRef(false);

  const [liveListeners, setLiveListeners] = useState<number>(1);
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
    {
      id: 'c1',
      user: 'Aarav',
      vipBadge: 'VIP 4',
      text: "Let's play or start a 1v1 Video PK!",
      kind: 'chat',
    },
  ]);

  const spawnReaction = useCallback((emoji: string) => {
    const id = `p-${Date.now()}-${Math.random()}`;
    const offsetX = Math.floor(Math.random() * 52);
    setParticles((prev) => [...prev.slice(-14), { id, emoji, offsetX }]);
    const currentSeat = mySeatNoRef.current;
    if (currentSeat) {
      getSocket().emit('seat:reaction', {
        roomId,
        seatNo: currentSeat,
        emoji,
      });
    }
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
      seats?: SeatInfo[];
      listeners?: number;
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
      if (typeof payload.listeners === 'number' && payload.listeners > 0) {
        setLiveListeners(payload.listeners);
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
      }
      if (!payload.seats || payload.seats.length === 0) return;
      hasJoinedRef.current = true;
      applySeats(payload.seats);
      if (!autoJoined) {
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
      coins: number;
      multiplier?: number;
      senderNewBalance?: number | null;
      ledger?: { host_points?: number; lucky_bonus?: number };
    }) => {
      const luckyBonus = payload.ledger?.lucky_bonus ?? 0;
      if (payload.senderId === user?.id) {
        if (typeof payload.senderNewBalance === 'number') {
          useAppStore.getState().setCoins(payload.senderNewBalance);
        }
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
        return;
      }
      if (payload.senderId === participantId) {
        if (luckyBonus > 0) {
          updateBalances(luckyBonus, 0);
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
        return;
      }
      const hostPoints = payload.ledger?.host_points ?? Math.floor((payload.coins * 75) / 100);
      const recipientLabel = payload.allSeats
        ? 'All Seats'
        : payload.receiverId || hostName;
      const baseGiftName =
        (payload.giftName ?? 'Gift').replace(/\s+x\d+$/i, '').trim() || 'Gift';
      enqueueGift({
        id: `rx-${Date.now()}`,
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
      setSeats((prev) =>
        prev.map((s) => {
          if (!s.userId) return s;
          const matchesRecipient =
            payload.allSeats ||
            s.userName === recipientLabel ||
            (s.seatNo === 1 && recipientLabel === hostName);
          return matchesRecipient
            ? { ...s, coinsEarned: (s.coinsEarned ?? 0) + payload.coins }
            : s;
        }),
      );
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
      if (
        !payload.allSeats &&
        payload.receiverId &&
        (payload.receiverId === user?.id ||
          (payload.receiverId === user?.name && payload.senderId !== user?.id))
      ) {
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

    const onRoomListeners = (payload: { roomId: string; count: number }) => {
      if (payload.roomId === roomId && typeof payload.count === 'number') {
        setLiveListeners(Math.max(1, payload.count));
      }
    };

    const onPKEnded = (payload: { winner: PKWinner }) => {
      syncPK({ status: 'finished', winner: payload.winner });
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

    socket.on('connect', handleSocketReconnect);
    socket.on('room:joined', onRoomJoined);
    socket.on('room:listeners', onRoomListeners);
    socket.on('seat:update', onSeatUpdate);
    socket.on('chat:message', onChat);
    socket.on('gift:received', onGiftReceived);
    socket.on('gift:error', onGiftError);
    socket.on('pk:update', onPKUpdate);
    socket.on('pk:ended', onPKEnded);
    socket.on('pk:invite', onPKInvite);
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
      if (mySeatNoRef.current !== null) {
        socket.emit('seat:leave', {
          roomId,
          seatNo: mySeatNoRef.current,
        });
      }
      socket.emit('room:leave', { roomId });
      socket.off('connect', handleSocketReconnect);
      socket.off('room:joined', onRoomJoined);
      socket.off('room:listeners', onRoomListeners);
      socket.off('seat:update', onSeatUpdate);
      socket.off('chat:message', onChat);
      socket.off('gift:received', onGiftReceived);
      socket.off('gift:error', onGiftError);
      socket.off('pk:update', onPKUpdate);
      socket.off('pk:ended', onPKEnded);
      socket.off('pk:invite', onPKInvite);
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
    liveListeners,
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
