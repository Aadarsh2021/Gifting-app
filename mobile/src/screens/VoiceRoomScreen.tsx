import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet, Alert } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { usePKStore } from '../store/usePKStore';
import { PROFANITY_BLOCKLIST } from '../data/catalog';
import { ChatMessage, GiftDef, SeatInfo } from '../types';
import GiftTrayModal from '../components/GiftTrayModal';
import { getSocket } from '../services/socket';

export default function VoiceRoomScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'VoiceRoom'>>();
  const { user } = useAppStore();
  const { activeFullGift, comboBanner, marqueeText, enqueueGift, finishActiveGift } = useGiftStore();
  const { status: pkStatus, redScore, blueScore, secondsLeft, startLocalPK, resetPK } = usePKStore();

  const [micMuted, setMicMuted] = useState(true);
  const [giftModalVisible, setGiftModalVisible] = useState(false);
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
    const socket = getSocket();
    socket.connect();
    socket.emit('room:join', { roomId: route.params.roomId });

    return () => {
      socket.disconnect();
      resetPK();
    };
  }, [route.params.roomId, resetPK]);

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
    setMessages((prev) => [
      ...prev.slice(-30),
      { id: String(Date.now()), user: user?.name ?? 'Guest', text: trimmed, kind: 'chat' },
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

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.roomTitle}>{route.params.title}</Text>
          <Text style={styles.roomSub}>ID: {route.params.roomId} • AI Noise Cancel ON • 15 Seats</Text>
        </View>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
          <Text style={styles.closeText}>Leave</Text>
        </TouchableOpacity>
      </View>

      {marqueeText && (
        <View style={styles.marquee}>
          <Text style={styles.marqueeText} numberOfLines={1}>{marqueeText}</Text>
        </View>
      )}

      {pkStatus === 'running' && (
        <View style={styles.pkBox}>
          <Text style={styles.pkText}>
            1v1 PK • {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} • Red {redScore} vs Blue {blueScore}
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

      {comboBanner && <Text style={styles.comboToast}>{comboBanner}</Text>}

      {activeFullGift && (
        <TouchableOpacity style={styles.fullGiftBanner} onPress={finishActiveGift}>
          <Text style={styles.fullGiftText}>
            MEGA GIFT: {activeFullGift.senderName} sent {activeFullGift.name}! (Tap to dismiss)
          </Text>
        </TouchableOpacity>
      )}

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
          <Text style={styles.sendChatText}>Send</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.dock}>
        <TouchableOpacity onPress={() => setMicMuted(!micMuted)} style={styles.dockBtn}>
          <Text style={styles.dockText}>{micMuted ? 'Mic Off' : 'Mic On'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => (pkStatus === 'running' ? resetPK() : startLocalPK())}
          style={styles.dockBtn}
        >
          <Text style={styles.dockText}>{pkStatus === 'running' ? 'End PK' : 'Start PK'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setGiftModalVisible(true)} style={[styles.dockBtn, styles.giftBtn]}>
          <Text style={styles.giftText}>Gift Tray</Text>
        </TouchableOpacity>
      </View>

      <GiftTrayModal
        visible={giftModalVisible}
        roomId={route.params.roomId}
        onClose={() => setGiftModalVisible(false)}
        onGiftSent={handleGiftSent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 48, paddingHorizontal: SPACING.lg, paddingBottom: 20, gap: 10 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roomTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '700' },
  roomSub: { color: COLORS.emerald, fontSize: 11.5, marginTop: 2 },
  closeBtn: { backgroundColor: COLORS.bgCard, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
  closeText: { color: COLORS.danger, fontWeight: '700' },
  marquee: { backgroundColor: 'rgba(245, 158, 11, 0.16)', paddingVertical: 6, paddingHorizontal: 10, borderRadius: RADIUS.sm },
  marqueeText: { color: COLORS.gold, fontSize: 12, fontWeight: '700' },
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
  comboToast: { color: COLORS.gold, fontSize: 12, fontWeight: '700' },
  fullGiftBanner: { backgroundColor: COLORS.accentIndigo, padding: 10, borderRadius: RADIUS.md },
  fullGiftText: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 12.5, textAlign: 'center' },
  chatBox: { flex: 1, backgroundColor: 'rgba(22, 30, 46, 0.5)', borderRadius: RADIUS.md, padding: 10 },
  chatLine: { color: COLORS.textPrimary, fontSize: 12.5, marginBottom: 4 },
  chatUser: { color: COLORS.accentIndigo, fontWeight: '700' },
  chatInputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: COLORS.bgCard, color: COLORS.textPrimary, paddingHorizontal: 12, paddingVertical: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.borderSubtle },
  sendChatBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 16, justifyContent: 'center', borderRadius: RADIUS.sm },
  sendChatText: { color: COLORS.textPrimary, fontWeight: '700' },
  dock: { flexDirection: 'row', gap: 10 },
  dockBtn: { flex: 1, backgroundColor: COLORS.bgCard, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  dockText: { color: COLORS.textPrimary, fontWeight: '600' },
  giftBtn: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  giftText: { color: COLORS.bgPrimary, fontWeight: '800' },
});
