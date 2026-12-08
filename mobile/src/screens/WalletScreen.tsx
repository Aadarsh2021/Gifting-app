import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  Coins,
  IndianRupee,
  Trash2,
  Crown,
  Heart,
  ShieldCheck,
  Eye,
  Sparkles,
  Users,
  Gift,
} from "lucide-react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";
import { useAppStore } from "../store/useAppStore";
import ProgressBar from "../components/ProgressBar";
import VipPerksModal from "../components/VipPerksModal";

const GIFT_WALL = [
  { id: "gw-1", emoji: "🌹", name: "Rose", count: 148 },
  { id: "gw-2", emoji: "👑", name: "Crown", count: 24 },
  { id: "gw-3", emoji: "🏎️", name: "Sports Car", count: 6 },
  { id: "gw-4", emoji: "🏰", name: "Castle", count: 2 },
];

export default function WalletScreen() {
  const { user } = useAppStore();
  const [vipVisible, setVipVisible] = useState(false);

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(0) : "0";
  const wealthLv = user?.wealthLevel ?? 4;
  const charmLv = user?.charmLevel ?? 3;
  const wealthPct = Math.min(100, wealthLv * 18);
  const charmPct = Math.min(100, charmLv * 22);
  const displayName = user?.name || "Aarav_Host";
  const displayId = user?.isVanityId ? "7777" : String(user?.uid ?? 7777);

  const deleteAccount = () => {
    Alert.alert(
      "Delete Account (DPDP)",
      "This will permanently delete your account and personal data under DPDP rules. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Request Deletion", style: "destructive" },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.profileTop}>
          <LinearGradient
            colors={[COLORS.gold, COLORS.accentMagenta]}
            style={styles.avatarRing}
          >
            <View style={styles.avatarInner}>
              <Text style={styles.avatarText}>
                {displayName.slice(0, 2).toUpperCase()}
              </Text>
            </View>
          </LinearGradient>

          <View style={styles.profileMeta}>
            <View style={styles.nameRow}>
              <Text style={styles.name}>{displayName}</Text>
              <View style={styles.vipPill}>
                <Crown size={11} color="#2A1700" />
                <Text style={styles.vipPillText}>VIP {wealthLv}</Text>
              </View>
            </View>

            <View style={styles.badgeRow}>
              <View style={styles.idChip}>
                <Text style={styles.idChipText}>ID: {displayId}</Text>
              </View>
              <View style={styles.cpBadge}>
                <Heart size={10} color="#FFFFFF" />
                <Text style={styles.cpText}>CP Lv.3</Text>
              </View>
              <Text style={styles.vipDaysText}>
                {user?.vipDaysLeft ?? 30}d VIP left
              </Text>
            </View>
          </View>
        </View>

        {/* Social Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>1.8K</Text>
            <Text style={styles.statLbl}>Followers</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>245</Text>
            <Text style={styles.statLbl}>Following</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>64</Text>
            <Text style={styles.statLbl}>Friends</Text>
          </View>
        </View>
      </View>

      {/* Dual Wealth & Charm XP */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>Wealth &amp; Charm XP</Text>
          <Text style={styles.xpHint}>Level up for Entry Vehicles</Text>
        </View>

        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>Wealth Lv.{wealthLv}</Text>
          <Text style={[styles.xpPct, { color: COLORS.gold }]}>{wealthPct}%</Text>
        </View>
        <ProgressBar value={wealthPct} />

        <View style={[styles.xpRow, { marginTop: 12 }]}>
          <Text style={styles.xpLabel}>Charm Lv.{charmLv}</Text>
          <Text style={[styles.xpPct, { color: COLORS.accentMagenta }]}>
            {charmPct}%
          </Text>
        </View>
        <ProgressBar value={charmPct} />
      </View>

      {/* Quick Action Cards: Visitor History & Nobility Store */}
      <View style={styles.twoColRow}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.miniActionCard}
          onPress={() => setVipVisible(true)}
        >
          <View style={[styles.miniIconBox, { backgroundColor: "rgba(99, 102, 241, 0.16)" }]}>
            <Eye size={16} color={COLORS.accentIndigoGlow} />
          </View>
          <Text style={styles.miniTitle}>Visitor History</Text>
          <Text style={styles.miniSub}>18 recent visitors</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.miniActionCard, { borderColor: "rgba(245, 158, 11, 0.45)" }]}
          onPress={() => setVipVisible(true)}
        >
          <View style={[styles.miniIconBox, { backgroundColor: "rgba(245, 158, 11, 0.16)" }]}>
            <Sparkles size={16} color={COLORS.gold} />
          </View>
          <Text style={styles.miniTitle}>Nobility Store</Text>
          <Text style={[styles.miniSub, { color: COLORS.gold }]}>30-Day VIP Perks</Text>
        </TouchableOpacity>
      </View>

      {/* 4-Column Gift Wall */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <View style={styles.rowGap}>
            <Gift size={15} color={COLORS.accentMagenta} />
            <Text style={styles.cardTitle}>Gift Wall</Text>
          </View>
          <Text style={styles.xpHint}>Total Received: 180</Text>
        </View>
        <View style={styles.giftWallGrid}>
          {GIFT_WALL.map((item) => (
            <View key={item.id} style={styles.giftWallCell}>
              <Text style={styles.giftEmoji}>{item.emoji}</Text>
              <Text style={styles.giftName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.giftCount}>x{item.count}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Family Card */}
      <View style={styles.familyCard}>
        <View style={styles.rowGap}>
          <View style={styles.familyIcon}>
            <Users size={16} color={COLORS.gold} />
          </View>
          <View>
            <Text style={styles.familyTitle}>Family: Royal Royals</Text>
            <Text style={styles.familySub}>Rank #4 Weekly Guild • 42 Members</Text>
          </View>
        </View>
        <View style={styles.familyRankPill}>
          <Text style={styles.familyRankText}>TOP 5</Text>
        </View>
      </View>

      {/* Coins Balance & UPI Recharge */}
      <View style={styles.card}>
        <Text style={styles.label}>Coins Balance</Text>
        <View style={styles.valueRow}>
          <Coins size={20} color={COLORS.gold} />
          <Text style={styles.value}>
            {(user?.coins ?? 5000).toLocaleString()} Coins
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() =>
            Alert.alert(
              "Web UPI Top-Up",
              "Redirecting to UPI Checkout (+10% Bonus Coins)!"
            )
          }
        >
          <LinearGradient
            colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.upiBtn}
          >
            <Text style={styles.btnText}>+ Recharge via UPI (10% Bonus)</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Host Earnings (75% Split) */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.label}>Host Earnings (75% Fair Split)</Text>
          <View style={styles.kycBadge}>
            <ShieldCheck size={11} color={COLORS.emerald} />
            <Text style={styles.kycText}>Face KYC Verified</Text>
          </View>
        </View>
        <View style={styles.valueRow}>
          <IndianRupee size={20} color={COLORS.emerald} />
          <Text style={styles.value}>
            {(user?.points ?? 12500).toLocaleString()} Points (~₹{inrValue})
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.upiBtn, { backgroundColor: COLORS.emerald }]}
          onPress={() =>
            Alert.alert(
              "Instant UPI Payout",
              "Minimum ₹100 • Instant UPI transfer queued!"
            )
          }
        >
          <Text style={styles.btnText}>Instant UPI Withdraw (Min ₹100)</Text>
        </TouchableOpacity>
      </View>

      {/* DPDP Delete Account */}
      <TouchableOpacity style={styles.deleteBtn} onPress={deleteAccount}>
        <Trash2 size={14} color={COLORS.danger} />
        <Text style={styles.deleteText}>Delete Account (DPDP)</Text>
      </TouchableOpacity>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: {
    paddingTop: 52,
    paddingBottom: 36,
    paddingHorizontal: SPACING.lg,
    gap: 12,
  },
  heroCard: {
    backgroundColor: COLORS.bgCard,
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  profileTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInner: {
    width: "100%",
    height: "100%",
    borderRadius: 30,
    backgroundColor: COLORS.bgPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: COLORS.textPrimary, fontSize: 20, fontWeight: "800" },
  profileMeta: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { color: COLORS.textPrimary, fontSize: 19, fontWeight: "800" },
  vipPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  vipPillText: { color: "#2A1700", fontSize: 10, fontWeight: "800" },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  idChip: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  idChipText: { color: COLORS.goldSoft, fontSize: 11, fontWeight: "700" },
  cpBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.accentMagenta,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  cpText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  vipDaysText: { color: COLORS.textSecondary, fontSize: 11 },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(67, 70, 82, 0.5)",
  },
  statBox: { flex: 1, alignItems: "center" },
  statVal: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "800" },
  statLbl: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 24, backgroundColor: COLORS.borderSubtle },
  card: {
    backgroundColor: COLORS.bgCard,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  cardTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  cardTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "700" },
  xpHint: { color: COLORS.textSecondary, fontSize: 11 },
  xpRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  xpLabel: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "600" },
  xpPct: { fontSize: 12, fontWeight: "800" },
  twoColRow: { flexDirection: "row", gap: 10 },
  miniActionCard: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  miniIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  miniTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: "700" },
  miniSub: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 6 },
  giftWallGrid: { flexDirection: "row", gap: 8 },
  giftWallCell: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 10,
    alignItems: "center",
  },
  giftEmoji: { fontSize: 22 },
  giftName: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: "600",
    marginTop: 4,
  },
  giftCount: { color: COLORS.gold, fontSize: 10, fontWeight: "800", marginTop: 2 },
  familyCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.bgCard,
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
  },
  familyIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  familyTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: "700" },
  familySub: { color: COLORS.textSecondary, fontSize: 11, marginTop: 1 },
  familyRankPill: {
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  familyRankText: { color: COLORS.gold, fontSize: 10, fontWeight: "800" },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  valueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
    marginBottom: 12,
  },
  value: { color: COLORS.textPrimary, fontSize: 20, fontWeight: "800" },
  upiBtn: {
    paddingVertical: 13,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  btnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  kycBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  kycText: { color: COLORS.emerald, fontSize: 10, fontWeight: "700" },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "rgba(186, 26, 26, 0.4)",
    backgroundColor: "rgba(186, 26, 26, 0.08)",
  },
  deleteText: { color: COLORS.danger, fontSize: 13, fontWeight: "700" },
});
