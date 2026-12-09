import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Coins, X, Zap } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

export const RECHARGE_PACKS = [
  { id: 'p1', inr: 49, coins: 500, bonus: '' },
  { id: 'p2', inr: 199, coins: 2200, bonus: '+10% Bonus' },
  { id: 'p3', inr: 499, coins: 5800, bonus: '+15% Bonus' },
  { id: 'p4', inr: 999, coins: 12000, bonus: '+20% Best' },
];

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function CoinRechargeModal({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { user, updateBalances, addTransaction } = useAppStore();

  const handleBuy = (inr: number, coins: number) => {
    updateBalances(coins, 0);
    addTransaction({
      title: `UPI Top-Up (₹${inr})`,
      amount: `+${coins.toLocaleString()} Coins`,
      kind: 'credit',
    });
    onClose();
    Alert.alert('Coins Credited!', `₹${inr} UPI Top-Up complete. +${coins.toLocaleString()} Coins added!`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Zap size={17} color={COLORS.emerald} />
              <Text style={styles.title}>UPI Top-Up (+Bonus Coins)</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close recharge modal"
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.balRow}>
            <Text style={styles.balLabel}>Current Balance:</Text>
            <View style={styles.balValRow}>
              <Coins size={14} color={COLORS.gold} />
              <Text style={styles.balVal}>{(user?.coins ?? 0).toLocaleString()}</Text>
            </View>
          </View>

          <View style={styles.packGrid}>
            {RECHARGE_PACKS.map((p) => (
              <TouchableOpacity
                key={p.id}
                activeOpacity={0.85}
                style={styles.packCard}
                onPress={() => handleBuy(p.inr, p.coins)}
              >
                {p.bonus ? (
                  <View style={styles.bonusPill}>
                    <Text style={styles.bonusText}>{p.bonus}</Text>
                  </View>
                ) : null}
                <Coins size={22} color={COLORS.gold} />
                <Text style={styles.packCoins}>{p.coins.toLocaleString()}</Text>
                <View style={styles.pricePill}>
                  <Text style={styles.packPrice}>Pay ₹{p.inr}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.note}>Instant UPI • Zero App Store Cut • +10–20% Extra Coins</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    gap: 12,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  balRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.bgPrimary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.md },
  balLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  balValRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  balVal: { color: COLORS.gold, fontSize: 14, fontWeight: '800' },
  packGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  packCard: {
    width: '48%',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  bonusPill: { position: 'absolute', top: 6, right: 6, backgroundColor: COLORS.emerald, paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.full },
  bonusText: { color: COLORS.bgPrimary, fontSize: 10, fontWeight: '800' },
  packCoins: { color: COLORS.gold, fontSize: 18, fontWeight: '800' },
  pricePill: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 14, paddingVertical: 5, borderRadius: RADIUS.full, marginTop: 2 },
  packPrice: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  note: { color: COLORS.textSecondary, fontSize: 11, textAlign: 'center' },
});
