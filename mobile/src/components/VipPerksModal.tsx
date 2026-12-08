import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Car, Users, Zap, X } from "lucide-react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";

interface Props {
  visible: boolean;
  onClose: () => void;
}

const PERKS = [
  { icon: Users, label: "Visitor history" },
  { icon: Car, label: "Entry vehicle preview" },
  { icon: Zap, label: "Early access to new rooms" },
  { icon: Zap, label: "Exclusive VIP gifts" },
];

export default function VipPerksModal({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>30-Day VIP Perks</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.sub}>Your VIP membership is active for 30 days.</Text>
          {PERKS.map((p) => (
            <View key={p.label} style={styles.perkRow}>
              <View style={styles.perkIcon}>
                <p.icon size={18} color={COLORS.accentIndigo} />
              </View>
              <Text style={styles.perkLabel}>{p.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.bgCard, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, borderTopWidth: 1, borderColor: COLORS.borderSubtle },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  title: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  close: { color: COLORS.textSecondary, fontWeight: "600" },
  sub: { color: COLORS.textSecondary, fontSize: 12, marginBottom: 12 },
  perkRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md, paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle },
  perkIcon: { width: 34, height: 34, borderRadius: RADIUS.sm, backgroundColor: "rgba(99,102,241,0.15)", alignItems: "center", justifyContent: "center" },
  perkLabel: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "600" },
});
