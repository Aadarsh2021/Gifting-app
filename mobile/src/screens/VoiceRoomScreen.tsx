import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet, Alert } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from '../components/LinearGradient';
import { LiveKitRoom, useLocalParticipant } from '@livekit/react-native';
import { Mic, MicOff, Volume2, Gamepad2, Gift, Send, X, Lock, Swords, Users } from 'lucide-react-native';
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

const LIVEKIT_AUDIO_OPTIONS = { noiseSuppression: true, echoCancellation: true };

function LiveKitMicSync({ muted }: { muted: boolean }) {
  const { localParticipant } = useLocalParticipant();
  useEffect(() => {
    if (localParticipant) {
      void localParticipant.setMicrophoneEnabled(!muted);
    }
  }, [localParticipant, muted]);
  return null;
}

export default function VoiceRoomScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'VoiceRoom'>>();
  const { user, updateBalances } = useAppStore();
  const { enqueueGift } = useGiftStore();
  const { status: pkStatus, redScore, blueScore, secondsLeft, is2xBuff, startLocalPK, syncPK, resetPK } = usePKStore();

  const [micMuted, setMicMuted] = useState(true);
  const [lkToken, setLkToken] = useState<string | null>(null);
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [gameModalVisible, setGameModalVisible] = useState(false);
  const [penaltyWinner, setPenaltyWinner] = useState<PKWinner | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'sys-1', user: 'System', text: 'AI Noise Cancellation & 3-Strike Safety active.', kind: 'system' },
    { id: 'c1', user: 'Aarav [VIP 4]', text: "Let's play Ludo or Greedy next!", kind: 'chat' },
  ]);

  const [seats, setSeats] = useState<SeatInfo[]>(
    Array.from({ length: 12 }, (_, idx) => ({
      seatNo: idx + 1,
      label: idx === 0 ? 'Ananya' : idx < 5 ? ['Kabir', 'Zoya', 'Rohan', 'Aarav'][idx - 1] : idx === 11 ? 'VIP Seat' : 'Open',
      occupied: idx < 5,
      locked: idx === 11,
      muted: idx !== 0,
      speaking: idx === 0 || idx === 1 || idx === 3,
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
        // Offline / demo fallback when local LiveKit server is not running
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

    const onPKUpdate = (payload: { redScore: number; blueScore: number; secondsLeft: number; is2xBuff: boolean }) => {
      syncPK({ status: 'running', ...payload });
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
    setSeats((prev) => prev.map((s) => (s.seatNo === seatNo ? { ...s, locked: !s.locked } : s)));
  };

  const sendChat = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    if (PROFANITY_BLOCKLIST.some((w) => trimmed.toLowerCase().includes(w))) {
      Alert.alert('3-Strike Warning', 'Please keep room chat respectful. Warning 1/3.');
      return;
    }
    const msg = { roomId: route.params.roomId, user: user?.name ?? 'Guest', text: trimmed };
    getSocket().emit('chat:message', msg);
    setMessages((prev) => [...prev.slice(-30), { id: String(Date.now()), user: msg.user, text: msg.text, kind: 'chat' }]);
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
          audio={LIVEKIT_AUDIO_OPTIONS}
          onError={() => setLkToken(null)}
        >
          <LiveKitMicSync muted={micMuted} />
        </LiveKitRoom>
      ) : null}

      {/* Top-Pinned Global Mega Gift Marquee */}
      <LinearGradient
        colors={[COLORS.accentIndigo, '#7C3AED']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.globalMarquee}
      >
        <Text style={styles.globalMarqueeText} numberOfLines={1}>
          Global: Rahul sent Galaxy Yacht to Ananya!
        </Text>
      </LinearGradient>

      {/* Room Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.hostLeft}>
          <View style={styles.hostAvatar}>
            <Text style={styles.hostAvText}>A</Text>
          </View>
          <View>
            <Text style={styles.roomTitle} numberOfLines={1}>{route.params.title}</Text>
            <Text style={styles.roomSub}>ID: {route.params.roomId} • Noise Cancel ON</Text>
          </View>
          <TouchableOpacity style={styles.followPill}>
            <Text style={styles.followText}>+ Follow</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.topRight}>
          <View style={styles.viewerPill}>
            <Users size={11} color={COLORS.textPrimary} />
            <Text style={styles.viewerText}>1.2k</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
            <X size={16} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Tug-of-War PK Bar */}
      {pkStatus === 'running' && (
        <View style={styles.pkBox}>
          <View style={styles.pkTopRow}>
            <Text style={[styles.pkScore, { color: COLORS.accentMagenta }]}>{redScore.toLocaleString()}</Text>
            <View style={styles.pkTimerPill}>
              <Text style={styles.pkTimerText}>
                {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
              </Text>
              {is2xBuff && <Text style={styles.buffTag}>2x BUFF</Text>}
            </View>
            <Text style={[styles.pkScore, { color: COLORS.accentIndigoGlow }]}>{blueScore.toLocaleString()}</Text>
          </View>
          <View style={styles.pkTrack}>
            <View style={[styles.pkRed, { width: `${redPct}%` as `${number}%` }]} />
            <View style={styles.pkDivider} />
          </View>
        </View>
      )}

      {/* 4-Column Circular Mic Seat Grid */}
      <View style={styles.seatGrid}>
        {seats.map((seat) => {
          const isHost = seat.seatNo === 1;
          const ringColor = isHost
            ? COLORS.gold
            : seat.speaking
              ? seat.seatNo % 2 === 0
                ? COLORS.accentIndigoGlow
                : COLORS.accentMagenta
              : COLORS.borderSubtle;

          return (
            <TouchableOpacity
              key={seat.seatNo}
              style={styles.seatItem}
              onLongPress={() => toggleSeatLock(seat.seatNo)}
            >
              <View style={[styles.seatCircle, { borderColor: ringColor }]}>
                {seat.occupied ? (
                  <Text style={styles.seatInitial}>{seat.label.charAt(0)}</Text>
                ) : seat.locked ? (
                  <Lock size={16} color={COLORS.gold} />
                ) : (
                  <Mic size={16} color={COLORS.textSecondary} />
                )}
              </View>
              <View style={[styles.seatBadge, isHost && { backgroundColor: COLORS.gold }]}>
                <Text style={[styles.seatLabel, isHost && { color: COLORS.bgPrimary }]} numberOfLines={1}>
                  {isHost ? 'Host' : seat.label}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Floating Live Chat */}
      <ScrollView style={styles.chatBox}>
        {messages.map((m) => (
          <Text key={m.id} style={styles.chatLine}>
            <Text style={[styles.chatUser, m.kind === 'gift' && { color: COLORS.gold }]}>{m.user}: </Text>
            {m.text}
          </Text>
        ))}
      </ScrollView>

      {/* Chat Input */}
      <View style={styles.chatInputRow}>
        <TextInput
          style={styles.input}
          placeholder="Say hi in room..."
          placeholderTextColor={COLORS.textSecondary}
          value={chatInput}
          onChangeText={setChatInput}
        />
        <TouchableOpacity style={styles.sendChatBtn} onPress={sendChat}>
          <Send size={15} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Bottom Action Dock */}
      <View style={styles.dock}>
        <View style={styles.dockLeft}>
          <TouchableOpacity onPress={() => setMicMuted(!micMuted)} style={[styles.iconCircle, !micMuted && { backgroundColor: COLORS.accentIndigo }]}>
            {micMuted ? <MicOff size={17} color={COLORS.textPrimary} /> : <Mic size={17} color={COLORS.textPrimary} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconCircle} onPress={() => Alert.alert('Audio Output', 'Speakerphone Active')}>
            <Volume2 size={17} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconCircle} onPress={() => setGameModalVisible(true)}>
            <Gamepad2 size={17} color={COLORS.emerald} />
          </TouchableOpacity>
        </View>

        <View style={styles.dockRight}>
          <TouchableOpacity onPress={togglePK} style={styles.pkPill}>
            <Swords size={14} color={COLORS.textPrimary} />
            <Text style={styles.pkPillText}>{pkStatus === 'running' ? 'End PK' : 'PK'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setGiftModalVisible(true)} style={styles.giftCircle}>
            <Gift size={19} color={COLORS.bgPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <GiftAnimationOverlay />
      <GiftTrayModal
        visible={giftModalVisible}
        roomId={route.params.roomId}
        onClose={() => setGiftModalVisible(false)}
        onGiftSent={handleGiftSent}
      />
      <GreedyGameModal visible={gameModalVisible} onClose={() => setGameModalVisible(false)} />
      <PenaltyWheelModal visible={!!penaltyWinner} winner={penaltyWinner} onClose={() => setPenaltyWinner(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 42, paddingHorizontal: SPACING.lg, paddingBottom: 18, gap: 10 },
  globalMarquee: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: RADIUS.full },
  globalMarqueeText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hostLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  hostAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  hostAvText: { color: COLORS.bgPrimary, fontWeight: '800', fontSize: 14 },
  roomTitle: { color: COLORS.textPrimary, fontSize: 14.5, fontWeight: '800', maxWidth: 125 },
  roomSub: { color: COLORS.emerald, fontSize: 10, fontWeight: '600' },
  followPill: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.full },
  followText: { color: COLORS.textPrimary, fontSize: 10.5, fontWeight: '700' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  viewerPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.bgCard, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle },
  viewerText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '700' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  pkBox: { backgroundColor: COLORS.bgCard, padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, gap: 6 },
  pkTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pkScore: { fontSize: 13, fontWeight: '800' },
  pkTimerPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.bgPrimary, paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.full },
  pkTimerText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '800' },
  buffTag: { color: COLORS.gold, fontSize: 10, fontWeight: '800' },
  pkTrack: { height: 8, backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, overflow: 'hidden', flexDirection: 'row' },
  pkRed: { height: '100%', backgroundColor: COLORS.accentMagenta },
  pkDivider: { width: 2, height: '100%', backgroundColor: COLORS.textPrimary },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, paddingVertical: 4 },
  seatItem: { width: '23%', alignItems: 'center', gap: 4 },
  seatCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: COLORS.bgCard, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  seatInitial: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 16 },
  seatBadge: { backgroundColor: COLORS.bgCard, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  seatLabel: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '700' },
  chatBox: { flex: 1, backgroundColor: 'rgba(22, 30, 46, 0.55)', borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: COLORS.borderSubtle },
  chatLine: { color: COLORS.textPrimary, fontSize: 12, marginBottom: 4, lineHeight: 17 },
  chatUser: { color: COLORS.goldSoft, fontWeight: '700' },
  chatInputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: COLORS.bgCard, color: COLORS.textPrimary, paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle, fontSize: 13 },
  sendChatBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dockLeft: { flexDirection: 'row', gap: 10 },
  iconCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  dockRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pkPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.full },
  pkPillText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 12.5 },
  giftCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
});
