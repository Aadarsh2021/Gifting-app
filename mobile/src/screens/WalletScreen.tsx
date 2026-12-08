import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, StyleSheet, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Crown, Coins, Wallet, Trash2, Sparkles } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';

export default function WalletScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, setUser } = useAppStore();
  const [vipModalVisible, setVipModalVisible] = useState(false);

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(0) : '0';
  const wealthPct = Math.min(100, ((user?.wealthLevel ?? 1) % 10) * 12 + 20);
  const charmPct = Math.min(100, ((user?.charmLevel ?? 1) % 10) * 14 + 15);

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account (DPDP)',
      'Are you sure you want to permanently delete your account and personal data?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setUser(null);
            navigation.replace('Auth');
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>Profile &amp; Wallet</Text>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.name}>
            {user?.name} {user?.isVanityId ? `• VIP ID: ${user.uid}` : `• ID: ${user?.uid}`}
          </Text>
          <TouchableOpacity style={styles.vipBadge} onPress={() => setVipModalVisible(true)}>
            <Crown size={14} color={COLORS.gold} />
            <Text style={styles.vipBadgeText}>{user?.vipDaysLeft ?? 30}d VIP</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>Wealth Lv.{user?.wealthLevel}</Text>
          <View style={styles.xpTrack}>
            <View style={[styles.xpFill, { width: `${wealthPct}%`, backgroundColor: COLORS.gold }]} />
          </View>
        </View>

        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>Charm Lv.{user?.charmLevel}</Text>
          <View style={styles.xpTrack}>
            <View style={[styles.xpFill, { width: `${charmPct}%`, backgroundColor: COLORS.accentMagenta }]} />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.iconLabel}>
          <Coins size={16} color={COLORS.gold} />
          <Text style={styles.label}>Coins Balance</Text>
        </View>
        <Text style={styles.value}>{user?.coins.toLocaleString() ?? 0} Coins</Text>
        <TouchableOpacity
          style={styles.upiBtn}
          onPress={() => Alert.alert('Web UPI Top-Up', 'Redirecting to UPI Checkout (+10% Bonus Coins)!')}
        >
          <Text style={styles.btnText}>+ Recharge via UPI (10% Bonus)</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.iconLabel}>
          <Wallet size={16} color={COLORS.emerald} />
          <Text style={styles.label}>Host Earnings (75% Fair Split)</Text>
        </View>
        <Text style={styles.value}>{user?.points.toLocaleString() ?? 0} Points (~₹{inrValue})</Text>
        <TouchableOpacity
          style={[styles.upiBtn, { backgroundColor: COLORS.emerald }]}
          onPress={() => Alert.alert('Instant UPI Payout', 'Minimum ₹100 • Instant UPI transfer queued!')}
        >
          <Text style={styles.btnText}>Instant UPI Withdraw (Min ₹100)</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteAccount}>
        <Trash2 size={15} color={COLORS.danger} />
        <Text style={styles.deleteText}>Delete Account (DPDP Privacy)</Text>
      </TouchableOpacity>

      <Modal visible={vipModalVisible} transparent animationType="fade" onRequestClose={() => setVipModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.iconLabel}>
              <Sparkles size={18} color={COLORS.gold} />
              <Text style={styles.modalTitle}>30-Day VIP Perks</Text>
            </View>
            <Text style={styles.perkItem}>• Entry Vehicle Preview: Golden Falcon Hovercraft</Text>
            <Text style={styles.perkItem}>• Visitor History: Aarav, Simran &amp; Kabir viewed your profile</Text>
            <Text style={styles.perkItem}>• Exclusive Gold Avatar Frame &amp; Priority Mic Seat</Text>
            <TouchableOpacity style={styles.upiBtn} onPress={() => setVipModalVisible(false)}>
              <Text style={styles.btnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { paddingTop: 52, paddingHorizontal: SPACING.lg, paddingBottom: 32, gap: 14 },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '700' },
  card: { backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: COLORS.gold, fontSize: 16, fontWeight: '800' },
  vipBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(245,158,11,0.16)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  vipBadgeText: { color: COLORS.gold, fontSize: 11.5, fontWeight: '700' },
  xpRow: { gap: 4, marginTop: 4 },
  xpLabel: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '600' },
  xpTrack: { height: 7, backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.full, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: RADIUS.full },
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: COLORS.textSecondary, fontSize: 12 },
  value: { color: COLORS.textPrimary, fontSize: 23, fontWeight: '800' },
  upiBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center', marginTop: 4 },
  btnText: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 13.5 },
  deleteBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.danger },
  deleteText: { color: COLORS.danger, fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: SPACING.xl },
  modalCard: { backgroundColor: COLORS.bgCard, padding: SPACING.xl, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.gold, gap: 10 },
  modalTitle: { color: COLORS.gold, fontSize: 18, fontWeight: '800' },
  perkItem: { color: COLORS.textPrimary, fontSize: 13, lineHeight: 19 },
});
