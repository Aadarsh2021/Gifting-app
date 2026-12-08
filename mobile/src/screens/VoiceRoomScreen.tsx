import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet, Alert } from "react-native";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { Mic, MicOff, Swords, Gamepad2, Gift, Send } from "lucide-react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAppStore } from "../store/useAppStore";
import { useGiftStore } from "../store/useGiftStore";
import { usePKStore } from "../store/usePKStore";
import { PROFANITY_BLOCKLIST, GIFTS_CATALOG } from "../data/catalog";
import { ChatMessage, GiftEvent, SeatInfo } from "../types";
import GiftTrayModal from "../components/GiftTrayModal";
import GiftAnimationOverlay from "../components/GiftAnimationOverlay";
import GreedyGameModal from "../components/GreedyGameModal";
import PenaltyWheelModal from "../components/PenaltyWheelModal";
import { getSocket } from "../services/socket";
import { fetchLiveKitToken } from "../services/api";
import { ENV } from "../config/env";
import { LiveKitRoom, useLocalParticipant, useSpeakingParticipants } from "@livekit/react-native";

export default function VoiceRoomScreen() {
  const route = useRoute<RouteProp<RootStackParamList, "VoiceRoom">>();
  const { user } = useAppStore();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const t = await fetchLiveKitToken({
          roomId: route.params.roomId,
          userId: user?.id ?? "unknown",
          userName: user?.name ?? "Guest",
          canPublish: true,
        });
        if (!cancelled) setToken(t);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [route.params.roomId, user?.id, user?.name]);

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!token) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Connecting to LiveKit room...</Text>
      </View>
    );
  }

  const serverUrl = ENV.LIVEKIT_URL.replace("ws://", "wss://");

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      audio={{ noiseSuppression: true, echoCancellation: true }}
      connect
    >
      <RoomScreenContent roomId={route.params.roomId} title={route.params.title} />
    </LiveKitRoom>
  );
}

function RoomScreenContent({ roomId, title }: { roomId: string; title: string }) {
  const navigation = useNavigation();
  const { user, updateBalances } = useAppStore();
  const { enqueueGift } = useGiftStore();
  const { status: pkStatus, redScore, blueScore, secondsLeft, is2xBuff, winner: pkWinner, syncPK, resetPK } = usePKStore();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const speakingParticipants = useSpeakingParticipants();

  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [gameModalVisible, setGameModalVisible] = useState(false);
  const [penaltyVisible, setPenaltyVisible] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "sys-1", user: "System", text: "Welcome! AI Noise Cancellation & 3-Strike Safety active.", kind: "system" },
  ]);
  const [seats, setSeats] = useState<SeatInfo[]>(
    Array.from({ length: 15 }, (_, idx) => ({
      seatNo: idx + 1,
      label: idx === 0 ? "Host" : idx < 4 ? "Guest " + idx : "Open",
      occupied: idx < 4,
      locked: false,
      muted: idx !== 0,
      speaking: idx === 0,
    }))
  );

  useEffect(() => {
    if (speakingParticipants.length > 0) {
      setSeats((prev) =>
        prev.map((s, i) => ({ ...s, speaking: s.occupied && i < speakingParticipants.length }))
      );
    }
  }, [speakingParticipants]);

  useEffect(() => {
    const socket = getSocket();
    socket.connect();
    socket.emit("room:join", { roomId });
    const onChat = (payload: { user: string; text: string }) => {
      setMessages((prev) => [
        ...prev.slice(-30),
        { id: String(Date.now()) + "-" + Math.random(), user: payload.user, text: payload.text, kind: "chat" },
      ]);
    };
    const onGiftReceived = (payload: unknown) => {
      const p = payload as Record<string, unknown>;
      const ledger = p.ledger as Record<string, unknown> | undefined;
      const coins = Number(p.coins ?? 0);
      const luckyBonus = Number(p.luckyBonus ?? ledger?.lucky_bonus ?? 0);
      const hostPoints = Number(ledger?.host_points ?? Math.floor((coins * 75) / 100));
      const giftDef = GIFTS_CATALOG.find((g) => g.id === p.giftId);
      const event: GiftEvent = {
        id: String(p.idempotencyKey ?? Date.now()),
        giftId: Number(p.giftId ?? 0),
        name: typeof p.giftName === "string" ? p.giftName : giftDef ? giftDef.name : "Gift",
        coinsSpent: coins,
        hostPoints: hostPoints,
        luckyBonus: luckyBonus,
        multiplier: typeof p.multiplier === "number" ? p.multiplier : giftDef && giftDef.isLucky ? (luckyBonus > 0 ? 2 : 1) : 1,
        senderName: typeof p.senderName === "string" ? p.senderName : user?.name ?? "Guest",
        roomId: String(p.roomId ?? roomId),
      };
      updateBalances(-coins + luckyBonus, hostPoints);
      enqueueGift(event);
      setMessages((prev) => [
        ...prev.slice(-30),
        { id: event.id, user: "System", text: "sent " + event.name, kind: "system" },
      ]);
    };
    const onPkUpdate = (state: unknown) => {
      const s = state as Record<string, unknown>;
      syncPK({
        status: "running",
        redScore: Number(s.redScore ?? 0),
        blueScore: Number(s.blueScore ?? 0),
        secondsLeft: Number(s.secondsLeft ?? 180),
        is2xBuff: Boolean(s.is2xBuff),
      });
    };
    const onPkEnded = (state: unknown) => {
      const s = state as Record<string, unknown>;
      setPenaltyVisible(true);
      syncPK({
        status: "finished",
        winner: (s.winner as "red" | "blue" | "draw") ?? "draw",
      });
    };
    socket.on("chat:message", onChat);
    socket.on("gift:received", onGiftReceived);
    socket.on("pk:update", onPkUpdate);
    socket.on("pk:ended", onPkEnded);
    return () => {
      socket.disconnect();
      socket.off("chat:message", onChat);
      socket.off("gift:received", onGiftReceived);
      socket.off("pk:update", onPkUpdate);
      socket.off("pk:ended", onPkEnded);
      resetPK();
    };
  }, [roomId, user?.name, updateBalances, enqueueGift, syncPK, resetPK]);

  const toggleSeatLock = (seatNo: number) => {
    setSeats((prev) => prev.map((s) => (s.seatNo === seatNo ? { ...s, locked: !s.locked } : s)));
  };

  const toggleSeatMute = (seatNo: number) => {
    setSeats((prev) => prev.map((s) => (s.seatNo === seatNo ? { ...s, muted: !s.muted } : s)));
  };

  const sendChat = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    const hasProfanity = PROFANITY_BLOCKLIST.some((w) => trimmed.toLowerCase().includes(w));
    if (hasProfanity) {
      Alert.alert("3-Strike Warning", "Please keep room chat respectful. Warning 1/3.");
      return;
    }
    const socket = getSocket();
    socket.emit("chat:message", { roomId: roomId, user: user?.name ?? "Guest", text: trimmed });
    setChatInput("");
  };

  const startPK = () => {
    const socket = getSocket();
    socket.emit("pk:start", { roomId: roomId });
  };

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.roomTitle}>{title}</Text>
          <Text style={styles.roomSub}>ID: {roomId} • AI Noise Cancel ON • 15 Seats</Text>
        </View>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
          <Text style={styles.closeText}>Leave</Text>
        </TouchableOpacity>
      </View>

      {pkStatus === "running" && (
        <View style={styles.pkBox}>
          <Text style={styles.pkText}>
            1v1 PK • {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} • Red {redScore} vs Blue {blueScore}
          </Text>
          <View style={styles.pkTrack}>
            <View style={[styles.pkRed, { width: `${redPct}%` }]} />
          </View>
          {is2xBuff ? <Text style={styles.pkBuffText}>2x Buff Active (last 30 seconds)</Text> : null}
        </View>
      )}

      <View style={styles.seatGrid}>
        {seats.map((seat) => (
          <TouchableOpacity
            key={seat.seatNo}
            style={styles.seatItem}
            onPress={() => toggleSeatMute(seat.seatNo)}
            onLongPress={() => toggleSeatLock(seat.seatNo)}
          >
            <View style={[styles.seatCircle, seat.speaking && styles.seatSpeaking, seat.locked && styles.seatLocked]}>
              <Text style={styles.seatNum}>{seat.locked ? "L" : seat.seatNo}</Text>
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
          <Send size={15} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.dock}>
        <TouchableOpacity
          onPress={() => {
            if (localParticipant) {
              void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
            }
          }}
          style={styles.dockBtn}
        >
          {!isMicrophoneEnabled ? <MicOff size={15} color={COLORS.textSecondary} /> : <Mic size={15} color={COLORS.emerald} />}<Text style={styles.dockText}>{!isMicrophoneEnabled ? "Mic Off" : "Mic On"}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            if (pkStatus === "running") {
              Alert.alert("PK Running", "The PK battle is in progress.");
            } else {
              startPK();
            }
          }}
          style={styles.dockBtn}
        >
          <Swords size={15} color={COLORS.accentMagenta} /><Text style={styles.dockText}>{pkStatus === "running" ? "End PK" : "PK"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setGameModalVisible(true)} style={[styles.dockBtn, styles.gameBtn]}>
          <Gamepad2 size={15} color={COLORS.emerald} /><Text style={styles.gameText}>Games</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setGiftModalVisible(true)} style={[styles.dockBtn, styles.giftBtn]}>
          <Gift size={15} color={COLORS.bgPrimary} /><Text style={styles.giftText}>Gift</Text>
        </TouchableOpacity>
      </View>

      <GiftTrayModal
        visible={giftModalVisible}
        roomId={roomId}
        onClose={() => setGiftModalVisible(false)}
      />
      <GreedyGameModal visible={gameModalVisible} onClose={() => setGameModalVisible(false)} />
      <GiftAnimationOverlay />
      <PenaltyWheelModal visible={penaltyVisible} winner={pkWinner} onClose={() => setPenaltyVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 48, paddingHorizontal: SPACING.lg, paddingBottom: 20, gap: 10 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  roomTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: "700" },
  roomSub: { color: COLORS.emerald, fontSize: 11.5, marginTop: 2 },
  closeBtn: { backgroundColor: COLORS.bgCard, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
  closeText: { color: COLORS.danger, fontWeight: "700" },
  errorText: { color: COLORS.textPrimary, fontSize: 14, textAlign: "center", marginTop: 40 },
  pkBox: { backgroundColor: COLORS.bgCard, padding: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.accentMagenta },
  pkText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "700", marginBottom: 6, textAlign: "center" },
  pkTrack: { height: 8, backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, overflow: "hidden" },
  pkRed: { height: "100%", backgroundColor: COLORS.accentMagenta },
  pkBuffText: { color: COLORS.gold, fontSize: 11, fontWeight: "700", marginTop: 6, textAlign: "center" },
  seatGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  seatItem: { width: "19%", alignItems: "center" },
  seatCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.bgCard, borderWidth: 2, borderColor: COLORS.borderSubtle, alignItems: "center", justifyContent: "center" },
  seatSpeaking: { borderColor: COLORS.accentIndigo },
  seatLocked: { borderColor: COLORS.danger },
  seatNum: { color: COLORS.textPrimary, fontWeight: "700", fontSize: 12 },
  seatLabel: { color: COLORS.textSecondary, fontSize: 10, marginTop: 3 },
  chatBox: { flex: 1, backgroundColor: "rgba(22,30,46,0.5)", borderRadius: RADIUS.md, padding: 10 },
  chatLine: { color: COLORS.textPrimary, fontSize: 12.5, marginBottom: 4 },
  chatUser: { color: COLORS.accentIndigo, fontWeight: "700" },
  chatInputRow: { flexDirection: "row", gap: 8 },
  input: { flex: 1, backgroundColor: COLORS.bgCard, color: COLORS.textPrimary, paddingHorizontal: 12, paddingVertical: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.borderSubtle },
  sendChatBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 16, justifyContent: "center", borderRadius: RADIUS.sm },
  sendChatText: { color: COLORS.textPrimary, fontWeight: "700" },
  dock: { flexDirection: "row", gap: 10 },
  dockBtn: { flex: 1, backgroundColor: COLORS.bgCard, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: "center", borderWidth: 1, borderColor: COLORS.borderSubtle },
  dockText: { color: COLORS.textPrimary, fontWeight: "600" },
  gameBtn: { backgroundColor: "rgba(16,185,129,0.2)", borderColor: COLORS.emerald },
  gameText: { color: COLORS.emerald, fontWeight: "700" },
  giftBtn: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  giftText: { color: COLORS.bgPrimary, fontWeight: "800" },
});


