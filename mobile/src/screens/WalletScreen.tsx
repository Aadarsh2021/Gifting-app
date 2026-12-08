import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

export default function WalletScreen() {
  const { user } = useAppStore();
  const inrValue = user ? ((user.points / 10000) * 80).toFixed(0) : '0';

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Profile &amp; Wallet</Text>

      <View style={styles.card}>
        <Text style={styles.name}>{user?.name}  {user?.isVanityId ? `• VIP ID: ${user.uid}` : ''}</Text>
        <Text style={styles.sub}>Wealth Lv.{user?.wealthLevel}  |  Charm Lv.{user?.charmLevel}  |  VIP: {user?.vipDaysLeft} Days Left</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Coins Balance</Text>
        <Text style={styles.value}>{user?.coins.toLocaleString()} Coins</Text>
        <TouchableOpacity
          style={styles.upiBtn}
          onPress={() => Alert.alert('Web UPI Top-Up', 'Redirecting to UPI Checkout (+10% Bonus Coins)!')}
        >
          <Text style={styles.btnText}>+ Recharge via UPI (10% Bonus)</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Host Earnings (75% Fair Split)</Text>
        <Text style={styles.value}>{user?.points.toLocaleString()} Points (~₹{inrValue})</Text>
        <TouchableOpacity
          style={[styles.upiBtn, { backgroundColor: COLORS.emerald }]}
          onPress={() => Alert.alert('Instant UPI Payout', 'Minimum ₹100 • Instant UPI transfer queued!')}
        >
          <Text style={styles.btnText}>Instant UPI Withdraw (Min ₹100)</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 52, paddingHorizontal: SPACING.lg, gap: 14 },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '700' },
  card: { backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle },
  name: { color: COLORS.gold, fontSize: 17, fontWeight: '800' },
  sub: { color: COLORS.textSecondary, fontSize: 12.5, marginTop: 4 },
  label: { color: COLORS.textSecondary, fontSize: 12 },
  value: { color: COLORS.textPrimary, fontSize: 24, fontWeight: '800', marginVertical: 6 },
  upiBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center', marginTop: 6 },
  btnText: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 13.5 },
});
