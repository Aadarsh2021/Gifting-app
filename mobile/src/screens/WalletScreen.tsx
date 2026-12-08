import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { Coins, IndianRupee, Trash2, Crown } from "lucide-react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";
import { useAppStore } from "../store/useAppStore";
import ProgressBar from "../components/ProgressBar";
import VipPerksModal from "../components/VipPerksModal";

export default function WalletScreen() {
  const { user } = useAppStore();
  const [vipVisible, setVipVisible] = useState(false);
  const inrValue = user ? ((user.points / 10000) * 80).toFixed(0) : "0";
  const wealthPct = user ? Math.min(100, user.wealthLevel * 10) : 0;
  const charmPct = user ? Math.min(100, user.charmLevel * 10) : 0;

  const deleteAccount = () => {
    Alert.alert("Delete Account", "This will permanently delete your account and data. This action cannot be undone.");
  };

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Profile &amp; Wallet</Text>

      <View style={styles.card}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{user?.name}</Text>
          {user?.isVanityId ? (
            <View style={styles.vipBadge}>
              <Crown size={12} color={COLORS.gold} />
              <Text style={styles.vipText}>VIP ID: {user.uid}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.sub}>
          Wealth Lv.{user?.wealthLevel} | Charm Lv.{user?.charmLevel} | VIP: {user?.vipDaysLeft} Days Left
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Coins Balance</Text>
        <View style={styles.valueRow}>
          <Coins size={18} color={COLORS.gold} />
          <Text style={styles.value}>{user?.coins.toLocaleString()} Coins</Text>
        </View>
        <TouchableOpacity
          style={styles.upiBtn}
          onPress={() => Alert.alert("Web UPI Top-Up", "Redirecting to UPI Checkout (+10% Bonus Coins)!")}
        >
          <Text style={styles.btnText}>+ Recharge via UPI (10% Bonus)</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Host Earnings (75% Fair Split)</Text>
        <View style={styles.valueRow}>
          <IndianRupee size={18} color={COLORS.emerald} />
          <Text style={styles.value}>{user?.points.toLocaleString()} Points (~?{inrValue})</Text>
        </View>
        <TouchableOpacity
          style={[styles.upiBtn, { backgroundColor: COLORS.emerald }]}
          onPress={() => Alert.alert("Instant UPI Payout", "Minimum ?100 • Instant UPI transfer queued!")}
        >
          <Text style={styles.btnText}>Instant UPI Withdraw (Min ?100)</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Wealth &amp; Charm XP</Text>
        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>Wealth Lv.{user?.wealthLevel}</Text>
          <Text style={styles.xpPct}>{wealthPct}%</Text>
        </View>
        <ProgressBar value={wealthPct} />
        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>Charm Lv.{user?.charmLevel}</Text>
          <Text style={styles.xpPct}>{charmPct}%</Text>
        </View>
        <ProgressBar value={charmPct} />
      </View>

      <View style={styles.card}>
        <TouchableOpacity style={styles.vipBtn} onPress={() => setVipVisible(true)}>
          <Text style={styles.vipBtnText}>30-Day VIP Perks</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteBtn} onPress={deleteAccount}>
          <Trash2 size={14} color={COLORS.danger} />
          <Text style={styles.deleteText}>Delete Account (DPDP)</Text>
        </TouchableOpacity>
      </View>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 52, paddingHorizontal: SPACING.lg, gap: 14 },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "700" },
  card: { backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle },
  nameRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { color: COLORS.gold, fontSize: 17, fontWeight: "800" },
  vipBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  vipText: { color: COLORS.gold, fontSize: 12, fontWeight: "700" },
  sub: { color: COLORS.textSecondary, fontSize: 12.5, marginTop: 4 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  valueRow: { flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 6 },
  value: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "800" },
  upiBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: "center", marginTop: 6 },
  btnText: { color: COLORS.textPrimary, fontWeight: "700", fontSize: 13.5 },
  xpRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: SPACING.sm },
  xpLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  xpPct: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "700" },
  vipBtn: { backgroundColor: "rgba(245,158,11,0.15)", paddingVertical: 13, borderRadius: RADIUS.md, alignItems: "center", borderWidth: 1, borderColor: COLORS.gold },
  vipBtnText: { color: COLORS.gold, fontWeight: "700", fontSize: 14 },
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: SPACING.md, paddingVertical: 10 },
  deleteText: { color: COLORS.danger, fontWeight: "700", fontSize: 13 },
});
