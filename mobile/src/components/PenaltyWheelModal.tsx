import React, { useEffect, useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";

const DARES = [
  "Do 20 push-ups",
  "Sing a Bollywood song",
  "Give a 30-second speech in 3 languages",
  "5-minute silence challenge",
  "Compliment the host for 1 minute",
];

export type PKWinner = "red" | "blue" | "draw";

interface Props {
  visible: boolean;
  winner: PKWinner | null;
  onClose: () => void;
}

export default function PenaltyWheelModal({ visible, winner, onClose }: Props) {
  const [dareIndex, setDareIndex] = useState(0);

  useEffect(() => {
    if (!visible) return;
    setDareIndex(0);
    const t = setInterval(() => {
      setDareIndex((i) => (i + 1) % DARES.length);
    }, 500);
    return () => clearInterval(t);
  }, [visible]);

  if (!visible || !winner) {
    return null;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>PK Battle Complete</Text>
          <Text style={styles.winnerText}>
            {winner === "red" ? "Red Wins!" : winner === "blue" ? "Blue Wins!" : "Draw!"}
          </Text>
          <View style={styles.wheel}>
            <Text style={styles.dare}>{DARES[dareIndex]}</Text>
          </View>
          <Text style={styles.loserText}>Fun Penalty for the losing host</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center", padding: SPACING.xl },
  card: { backgroundColor: COLORS.bgCard, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.borderSubtle, padding: SPACING.xl, alignItems: "center", gap: SPACING.md },
  title: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "800" },
  winnerText: { color: COLORS.gold, fontSize: 22, fontWeight: "800" },
  wheel: { width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(245,158,11,0.15)", borderWidth: 2, borderColor: COLORS.gold, alignItems: "center", justifyContent: "center", padding: SPACING.sm },
  dare: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "700", textAlign: "center" },
  loserText: { color: COLORS.textSecondary, fontSize: 12 },
  closeBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 20, paddingVertical: 10, borderRadius: RADIUS.full },
  closeText: { color: COLORS.textPrimary, fontWeight: "700" },
});
