import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet, Alert } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { LiveKitRoom } from '@livekit/react-native';
import { Mic, MicOff, Swords, Gamepad2, Gift, Send, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { usePKStore } from '../store/usePKStore';
import { PROFANITY_BLOCKLIST } from '../data/catalog';
import { ChatMessage, GiftDef, SeatInfo } from '../types';
import GiftTrayModal from '../components/GiftTrayModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';
import GreedyGameModal from '../components/GreedyGameModal';
import PenaltyWheelModal, { PKWinner } from '../components/PenaltyWheelModal';
import { getSocket } from '../services/socket';
import { fetchLiveKitToken } from '../services/api';
import { ENV } from '../config/env';

export default function VoiceRoomScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'VoiceRoom'>>();
  const { user, updateBalances } = useAppStore();
  const { enqueueGift } = useGiftStore();
  const { status: pkStatus, redScore, blueScore, secondsLeft, is2xBuff, startLocalPK, syncPK, resetPK } = usePKStore();

  const [micMuted, setMicMuted] = useState(true);
  const [lkToken, setLkToken] = useState<string | undefined>(undefined);
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [gameModalVisible, setGameModalVisible] = useState(false);
  const [penaltyWinner, setPenaltyWinner] = useState<PKWinner | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'sys-1', user: 'System', text: 'Welcome! AI Noise Cancellation & 3-Strike Safety active.', kind: 'system' },
  ]);
  const [seats, setSeats] = useState<SeatInfo[]>(
    Array.from({ length: 15 }, (_, idx) => ({
      seatNo: idx + 1,
      label: idx === 0 ? 'Host' : idx < 4 ? `Guest ${idx}` : 'Open',
      occupied: idx < 4,
      locked: false,
      muted: idx !== 0,
      speaking: idx === 0,
    })),
  );

  useEffect(() => {
    let active = true;
    fetchLiveKitToken({
      roomId: route.params.roomId,
      userId: user?.id ?? 'guest',
      userName: user?.name ?? 'Guest',
      canPublish: true,
    })
      .then((token) => {
        if (active) setLkToken(token);
      })
      .catch(() => {
        // Offline/local UI fallback when LiveKit server is not running
      });

    const socket = getSocket();
    socket.connect();
    socket.emit('room:join', { roomId: route.params.roomId });

    const onChat = (payload: { user: string; text: string }) => {
      setMessages((prev) => [
        ...prev.slice(-30),
        { id: `sock-${Date.now()}`, user: payload.user, text: payload.text, kind: 'chat' },
      ]);
    };

    const onGiftReceived = (payload: {
      giftId: number;
      giftName?: string;
      senderId: string;
      senderName?: string;
      coins: number;
      multiplier?: number;
      ledger?: { host_points?: number; lucky_bonus?: number };
    }) => {
      if (payload.senderId === user?.id) return;
      const hostPoints = payload.ledger?.host_points ?? Math.floor((payload.coins * 75) / 100);
      const luckyBonus = payload.ledger?.lucky_bonus ?? 0;
      enqueueGift({
        id: `rx-${Date.now()}`,
        giftId: payload.giftId,
        name: payload.giftName ?? 'Gift',
        coinsSpent: payload.coins,
        hostPoints,
        luckyBonus,
        multiplier: payload.multiplier ?? 1,
        senderName: payload.senderName ?? 'Guest',
        roomId: route.params.roomId,
      });
      updateBalances(0, hostPoints);
    };

    const onPKUpdate = (payload: {
      redScore: number;
      blueScore: number;
      secondsLeft: number;
      is2xBuff: boolean;
    }) => {
      syncPK({
        status: 'running',
        redScore: payload.redScore,
        blueScore: payload.blueScore,
        secondsLeft: payload.secondsLeft,
        is2xBuff: payload.is2xBuff,
      });
    };

    const onPKEnded = (payload: { winner: PKWinner }) => {
      syncPK({ status: 'finished', winner: payload.winner });
      setPenaltyWinner(payload.winner);
    };

    socket.on('chat:message', onChat);
    socket.on('gift:received', onGiftReceived);
    socket.on('pk:update', onPKUpdate);
    socket.on('pk:ended', onPKEnded);

    return () => {
      active = false;
      socket.off('chat:message', onChat);
      socket.off('gift:received', onGiftReceived);
      socket.off('pk:update', onPKUpdate);
      socket.off('pk:ended', onPKEnded);
      socket.disconnect();
      resetPK();
    };
  }, [route.params.roomId, user?.id, user?.name, enqueueGift, syncPK, resetPK, updateBalances]);

  const toggleSeatLock = (seatNo: number) => {
    setSeats((prev) =>
      prev.map((s) => (s.seatNo === seatNo ? { ...s, locked: !s.locked } : s)),
    );
  };

  const sendChat = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    const hasProfanity = PROFANITY_BLOCKLIST.some((w) => trimmed.toLowerCase().includes(w));
    if (hasProfanity) {
      Alert.alert('3-Strike Warning', 'Please keep room chat respectful. Warning 1/3.');
      return;
    }
    const msg = { roomId: route.params.roomId, user: user?.name ?? 'Guest', text: trimmed };
    getSocket().emit('chat:message', msg);
    setMessages((prev) => [
      ...prev.slice(-30),
      { id: String(Date.now()), user: msg.user, text: msg.text, kind: 'chat' },
    ]);
    setChatInput('');
  };

  const handleGiftSent = (gift: GiftDef, combo: number, luckyBonus: number, multiplier: number) => {
    const totalCost = gift.coinCost * combo;
    const hostPoints = Math.floor((totalCost * 75) / 100);
    enqueueGift({
      id: String(Date.now()),
      giftId: gift.id,
      name: `${gift.name} x${combo}`,
      coinsSpent: totalCost,
      hostPoints,
      luckyBonus,
      multiplier,
      senderName: user?.name ?? 'Guest',
      roomId: route.params.roomId,
    });
    if (pkStatus === 'running') {
      getSocket().emit('pk:score', { roomId: route.params.roomId, side: 'red', delta: totalCost });
    }
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: `gift-${Date.now()}`,
        user: user?.name ?? 'Guest',
        text: `sent ${gift.name} x${combo}${multiplier > 1 ? ` (${multiplier}x Lucky +${luckyBonus}!)` : ''}`,
        kind: 'gift',
      },
    ]);
  };

  const togglePK = () => {
    if (pkStatus === 'running') {
      resetPK();
    } else {
      startLocalPK();
      getSocket().emit('pk:start', { roomId: route.params.roomId });
    }
  };

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);

  return (
    <View style={styles.container}>
      {lkToken ? (
        <LiveKitRoom
          serverUrl={ENV.LIVEKIT_URL}
          token={lkToken}
          connect
          audio={!micMuted ? { noiseSuppression: true, echoCancellation: true } : false}
        >
          <View />
        </LiveKitRoom>
      ) : null}

      <View style={styles.topBar}>
        <View>
          <Text style={styles.roomTitle}>{route.params.title}</Text>
          <Text style={styles.roomSub}>ID: {route.params.roomId} • AI Noise Cancel ON • 15 Seats</Text>
        </View>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
          <X size={18} color={COLORS.danger} />
        </TouchableOpacity>
      </View>

      {pkStatus === 'running' && (
        <View style={styles.pkBox}>
          <Text style={styles.pkText}>
            1v1 PK • {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
            {is2xBuff ? ' (2x BUFF!)' : ''} • Red {redScore} vs Blue {blueScore}
          </Text>
          <View style={styles.pkTrack}>
            <View style={[styles.pkRed, { width: `${redPct}%` }]} />
          </View>
        </View>
      )}

      <View style={styles.seatGrid}>
        {seats.map((seat) => (
          <TouchableOpacity
            key={seat.seatNo}
            style={styles.seatItem}
            onLongPress={() => toggleSeatLock(seat.seatNo)}
          >
            <View style={[styles.seatCircle, seat.speaking && styles.seatSpeaking, seat.locked && styles.seatLocked]}>
              <Text style={styles.seatNum}>{seat.locked ? 'L' : seat.seatNo}</Text>
            </View>
            <Text style={styles.seatLabel} numberOfLines={1}>{seat.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={styles.chatBox}>
        {messages.map((m) => (
          <Text key={m.id} style={styles.chatLine}>
            <Text style={styles.chatUser}>{m.user}: </Text>
            {m.text}
          </Text>
        ))}
      </ScrollView>

      <View style={styles.chatInputRow}>
        <TextInput
          style={styles.input}
          placeholder="Say hi in room..."
          placeholderTextColor={COLORS.textSecondary}
          value={chatInput}
          onChangeText={setChatInput}
        />
        <TouchableOpacity style={styles.sendChatBtn} onPress={sendChat}>
          <Send size={16} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.dock}>
        <TouchableOpacity onPress={() => setMicMuted(!micMuted)} style={styles.dockBtn}>
          {micMuted ? <MicOff size={16} color={COLORS.textSecondary} /> : <Mic size={16} color={COLORS.emerald} />}
          <Text style={styles.dockText}>{micMuted ? 'Muted' : 'Live'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={togglePK} style={styles.dockBtn}>
          <Swords size={16} color={COLORS.accentMagenta} />
          <Text style={styles.dockText}>{pkStatus === 'running' ? 'End PK' : 'PK'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setGameModalVisible(true)} style={styles.dockBtn}>
          <Gamepad2 size={16} color={COLORS.accentIndigo} />
          <Text style={styles.dockText}>Games</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setGiftModalVisible(true)} style={[styles.dockBtn, styles.giftBtn]}>
          <Gift size={16} color={COLORS.bgPrimary} />
          <Text style={styles.giftText}>Gift</Text>
        </TouchableOpacity>
      </View>

      <GiftAnimationOverlay />

      <GiftTrayModal
        visible={giftModalVisible}
        roomId={route.params.roomId}
        onClose={() => setGiftModalVisible(false)}
        onGiftSent={handleGiftSent}
      />

      <GreedyGameModal visible={gameModalVisible} onClose={() => setGameModalVisible(false)} />

      <PenaltyWheelModal
        visible={!!penaltyWinner}
        winner={penaltyWinner}
        onClose={() => setPenaltyWinner(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 48, paddingHorizontal: SPACING.lg, paddingBottom: 20, gap: 10 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roomTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '700' },
  roomSub: { color: COLORS.emerald, fontSize: 11.5, marginTop: 2 },
  closeBtn: { backgroundColor: COLORS.bgCard, padding: 8, borderRadius: RADIUS.full },
  pkBox: { backgroundColor: COLORS.bgCard, padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.accentMagenta },
  pkText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700', marginBottom: 6, textAlign: 'center' },
  pkTrack: { height: 8, backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, overflow: 'hidden' },
  pkRed: { height: '100%', backgroundColor: COLORS.accentMagenta },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  seatItem: { width: '19%', alignItems: 'center' },
  seatCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.bgCard, borderWidth: 2, borderColor: COLORS.borderSubtle, alignItems: 'center', justifyContent: 'center' },
  seatSpeaking: { borderColor: COLORS.accentIndigo },
  seatLocked: { borderColor: COLORS.danger },
  seatNum: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 12 },
  seatLabel: { color: COLORS.textSecondary, fontSize: 10, marginTop: 3 },
  chatBox: { flex: 1, backgroundColor: 'rgba(22, 30, 46, 0.5)', borderRadius: RADIUS.md, padding: 10 },
  chatLine: { color: COLORS.textPrimary, fontSize: 12.5, marginBottom: 4 },
  chatUser: { color: COLORS.accentIndigo, fontWeight: '700' },
  chatInputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: COLORS.bgCard, color: COLORS.textPrimary, paddingHorizontal: 12, paddingVertical: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.borderSubtle },
  sendChatBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 14, justifyContent: 'center', borderRadius: RADIUS.sm },
  dock: { flexDirection: 'row', gap: 8 },
  dockBtn: { flex: 1, flexDirection: 'row', gap: 5, backgroundColor: COLORS.bgCard, paddingVertical: 12, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  dockText: { color: COLORS.textPrimary, fontWeight: '600', fontSize: 12 },
  giftBtn: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  giftText: { color: COLORS.bgPrimary, fontWeight: '800', fontSize: 12.5 },
});
