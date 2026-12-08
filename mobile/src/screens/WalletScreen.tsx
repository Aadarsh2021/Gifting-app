import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from "react-native";
import { LinearGradient } from "../components/LinearGradient";
import {
  Settings,
  Coins,
  Shield,
  ShieldCheck,
  ChevronRight,
  Zap,
  Crown,
  Trash2,
} from "lucide-react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";
import { useAppStore } from "../store/useAppStore";
import VipPerksModal from "../components/VipPerksModal";

export default function WalletScreen() {
  const { user } = useAppStore();
  const [vipVisible, setVipVisible] = useState(false);
  const [upiId, setUpiId] = useState("aarav.mehta@okicici");

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(2) : "0.00";
  const wealthLv = user?.wealthLevel ?? 18;
  const charmLv = user?.charmLevel ?? 14;
  const wealthPct = Math.min(100, Math.max(74, wealthLv * 4));
  const charmPct = Math.min(100, Math.max(62, charmLv * 4));
  const displayName = user?.name || "Aarav Mehta";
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
      {/* Top Header */}
      <View style={styles.topHeader}>
        <Text style={styles.headerTitle}>Profile &amp; Wallet</Text>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => setVipVisible(true)}
        >
          <Settings size={18} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* User Profile Block with Gold VIP Frame & Vanity VIP ID */}
      <View style={styles.profileSection}>
        <View style={styles.avatarWrap}>
          <LinearGradient
            colors={[COLORS.gold, COLORS.goldSoft, COLORS.gold]}
            style={styles.avatarRing}
          >
            <View style={styles.avatarInner}>
              <Text style={styles.avatarText}>
                {displayName.slice(0, 2).toUpperCase()}
              </Text>
            </View>
          </LinearGradient>
          <View style={styles.vipOverlapBadge}>
            <Text style={styles.vipOverlapText}>VIP 4</Text>
          </View>
        </View>

        <View style={styles.profileMeta}>
          <Text style={styles.profileName}>{displayName}</Text>
          <View style={styles.profileSubRow}>
            <View style={styles.idPill}>
              <Text style={styles.idPillText}>ID: {displayId}</Text>
            </View>
            <Text style={styles.locationText}>Mumbai, IN</Text>
          </View>
        </View>
      </View>

      {/* 2-Column Wealth & Charm Level Progress Bars */}
      <View style={styles.xpGridCard}>
        <View style={styles.xpCol}>
          <View style={styles.xpHeaderRow}>
            <Text style={[styles.xpLabel, { color: COLORS.gold }]}>
              Wealth Lv.{wealthLv}
            </Text>
            <Text style={styles.xpPct}>{wealthPct}%</Text>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${wealthPct}%`, backgroundColor: COLORS.gold },
              ]}
            />
          </View>
        </View>

        <View style={styles.xpCol}>
          <View style={styles.xpHeaderRow}>
            <Text style={[styles.xpLabel, { color: COLORS.accentMagenta }]}>
              Charm Lv.{charmLv}
            </Text>
            <Text style={styles.xpPct}>{charmPct}%</Text>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${charmPct}%`, backgroundColor: COLORS.accentMagenta },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Family Guild Card */}
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.familyCard}
        onPress={() => setVipVisible(true)}
      >
        <View style={styles.familyLeft}>
          <LinearGradient
            colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
            style={styles.familyBadge}
          >
            <Shield size={20} color="#FFFFFF" />
          </LinearGradient>
          <View>
            <Text style={styles.familyTitle}>Family: Royal Royals</Text>
            <Text style={styles.familySub}>Rank #3 • 42 Members</Text>
          </View>
        </View>
        <ChevronRight size={20} color={COLORS.textSecondary} />
      </TouchableOpacity>

      {/* Coins Balance Card */}
      <View style={styles.coinsCard}>
        <View>
          <Text style={styles.coinsLabel}>Coins Balance</Text>
          <View style={styles.coinsRow}>
            <Coins size={22} color={COLORS.gold} />
            <Text style={styles.coinsValue}>
              {(user?.coins ?? 14850).toLocaleString()}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.rechargeBtn}
          onPress={() =>
            Alert.alert(
              "Web UPI Top-Up",
              "Redirecting to UPI Checkout (+10% Bonus Coins)!"
            )
          }
        >
          <Text style={styles.rechargeText}>+ Recharge</Text>
        </TouchableOpacity>
      </View>

      {/* Host Earnings (75% Split) Card with Instant UPI Withdraw CTA */}
      <View style={styles.earningsCard}>
        <View style={styles.earningsHeader}>
          <Text style={styles.earningsTitle}>Host Earnings (75% Split)</Text>
          <View style={styles.kycBadge}>
            <ShieldCheck size={13} color={COLORS.emerald} />
            <Text style={styles.kycText}>Face KYC Verified</Text>
          </View>
        </View>

        <View style={styles.amountRow}>
          <Text style={styles.amountValue}>₹{inrValue}</Text>
          <Text style={styles.rateNote}>10,000 pts = ₹80</Text>
        </View>

        <View style={styles.upiInputBox}>
          <Text style={styles.upiPrefix}>UPI:</Text>
          <TextInput
            value={upiId}
            onChangeText={setUpiId}
            placeholder="yourname@okicici"
            placeholderTextColor={COLORS.textSecondary}
            autoCapitalize="none"
            style={styles.upiInput}
          />
        </View>

        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.withdrawBtn}
          onPress={() =>
            Alert.alert(
              "Instant UPI Payout",
              `Minimum ₹100 • Transfer queued to ${upiId || "your UPI ID"}!`
            )
          }
        >
          <Zap size={17} color={COLORS.bgPrimary} />
          <Text style={styles.withdrawText}>
            Instant UPI Withdraw (Min ₹100)
          </Text>
        </TouchableOpacity>

        <View style={styles.payoutFooter}>
          <Text style={styles.payoutNote}>Last Payout: ₹1,200 (IMPS 18s)</Text>
          <Text style={styles.payoutSettled}>Settled</Text>
        </View>
      </View>

      {/* VIP Perks & DPDP Account Actions */}
      <View style={styles.footerActions}>
        <TouchableOpacity
          style={styles.vipPerksBtn}
          onPress={() => setVipVisible(true)}
        >
          <Crown size={15} color={COLORS.gold} />
          <Text style={styles.vipPerksText}>
            30-Day VIP Perks ({user?.vipDaysLeft ?? 30}d Left)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteBtn} onPress={deleteAccount}>
          <Trash2 size={14} color={COLORS.danger} />
          <Text style={styles.deleteText}>Delete Account (DPDP)</Text>
        </TouchableOpacity>
      </View>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: {
    paddingTop: 48,
    paddingBottom: 36,
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "700",
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  profileSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingTop: 4,
  },
  avatarWrap: {
    width: 78,
    height: 78,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRing: {
    width: 74,
    height: 74,
    borderRadius: 37,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInner: {
    width: "100%",
    height: "100%",
    borderRadius: 34,
    backgroundColor: COLORS.bgCard,
    borderWidth: 2,
    borderColor: COLORS.bgPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "800" },
  vipOverlapBadge: {
    position: "absolute",
    bottom: -2,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  vipOverlapText: { color: "#2A1700", fontSize: 10, fontWeight: "800" },
  profileMeta: { flex: 1, gap: 6 },
  profileName: { color: COLORS.textPrimary, fontSize: 20, fontWeight: "700" },
  profileSubRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  idPill: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  idPillText: { color: "#2A1700", fontSize: 11, fontWeight: "800" },
  locationText: { color: COLORS.textSecondary, fontSize: 12 },
  xpGridCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    padding: SPACING.lg,
  },
  xpCol: { flex: 1, gap: 6 },
  xpHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  xpLabel: { fontSize: 11, fontWeight: "700" },
  xpPct: { color: COLORS.textSecondary, fontSize: 11, fontWeight: "600" },
  track: {
    height: 8,
    borderRadius: RADIUS.full,
    backgroundColor: "#2C303B",
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: RADIUS.full },
  familyCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "rgba(99, 102, 241, 0.35)",
    padding: SPACING.lg,
  },
  familyLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  familyBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  familyTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  familySub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  coinsCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.3)",
    padding: SPACING.lg,
  },
  coinsLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  coinsRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  coinsValue: { color: COLORS.gold, fontSize: 24, fontWeight: "800" },
  rechargeBtn: {
    backgroundColor: COLORS.accentIndigo,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  rechargeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  earningsCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.35)",
    padding: SPACING.lg,
    gap: 12,
  },
  earningsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  earningsTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  kycBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  kycText: { color: COLORS.emerald, fontSize: 11, fontWeight: "700" },
  amountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  amountValue: { color: COLORS.textPrimary, fontSize: 28, fontWeight: "800" },
  rateNote: { color: COLORS.textSecondary, fontSize: 12 },
  upiInputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  upiPrefix: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  upiInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    padding: 0,
  },
  withdrawBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.emerald,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  withdrawText: { color: COLORS.bgPrimary, fontSize: 14, fontWeight: "800" },
  payoutFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  payoutNote: { color: COLORS.textSecondary, fontSize: 12 },
  payoutSettled: { color: COLORS.emerald, fontSize: 12, fontWeight: "700" },
  footerActions: { flexDirection: "row", gap: 10 },
  vipPerksBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  vipPerksText: { color: COLORS.gold, fontSize: 12, fontWeight: "700" },
  deleteBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(186, 26, 26, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(186, 26, 26, 0.4)",
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  deleteText: { color: COLORS.danger, fontSize: 12, fontWeight: "700" },
});
