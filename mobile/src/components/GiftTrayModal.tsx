import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Coins, Sparkles, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { GIFTS_CATALOG } from '../data/catalog';
import { GiftDef, GiftTab } from '../types';
import { useAppStore } from '../store/useAppStore';
import { getSocket } from '../services/socket';

const TABS: GiftTab[] = ['Popular', 'Lucky 2x-50x', 'Luxury', 'VIP'];
const COMBOS = [1, 10, 66];

interface Props {
  visible: boolean;
  roomId: string;
  onClose: () => void;
  onGiftSent?: (gift: GiftDef, combo: number, luckyBonus: number, multiplier: number) => void;
}

export default function GiftTrayModal({ visible, roomId, onClose, onGiftSent }: Props) {
  const { user, updateBalances } = useAppStore();
  const [activeTab, setActiveTab] = useState<GiftTab>('Popular');
  const [combo, setCombo] = useState<number>(10);
  const [selectedGift, setSelectedGift] = useState<GiftDef>(GIFTS_CATALOG[0]);
  const [allSeats, setAllSeats] = useState(false);

  const gifts = GIFTS_CATALOG.filter((g) => g.tab === activeTab);

  const handleSend = () => {
    const totalCost = selectedGift.coinCost * combo * (allSeats ? 2 : 1);
    if (!user || user.coins < totalCost) {
      Alert.alert('Insufficient Coins', 'Tap + Recharge (UPI 10% Bonus) to add Coins!');
      return;
    }

    const multiplier =
      selectedGift.isLucky && Math.random() > 0.65
        ? Math.floor(2 + Math.random() * (selectedGift.maxMultiplier - 1))
        : 1;
    const luckyBonus = multiplier > 1 ? Math.floor(totalCost * 0.25 * multiplier) : 0;
    const hostPoints = Math.floor((totalCost * 75) / 100);

    getSocket().emit('gift:send', {
      idempotencyKey: `${user.id}-${Date.now()}`,
      senderId: user.id,
      senderName: user.name,
      receiverId: allSeats ? 'all-seats' : 'room-host',
      roomId,
      giftId: selectedGift.id,
      giftName: `${selectedGift.name} x${combo}`,
      coins: totalCost,
      luckyBonus,
      multiplier,
    });

    updateBalances(-totalCost + luckyBonus, hostPoints);
    onGiftSent?.(selectedGift, combo, luckyBonus, multiplier);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Receiver Header */}
          <View style={styles.receiverRow}>
            <View style={styles.receiverLeft}>
              <Text style={styles.toLabel}>To:</Text>
              <View style={styles.hostPill}>
                <View style={styles.miniAv}><Text style={styles.miniAvText}>A</Text></View>
                <Text style={styles.hostPillText}>Host</Text>
              </View>
              <TouchableOpacity
                onPress={() => setAllSeats(!allSeats)}
                style={[styles.allSeatsPill, allSeats && styles.allSeatsActive]}
              >
                <Text style={[styles.allSeatsText, allSeats && { color: COLORS.bgPrimary }]}>All Mic Seats</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Category Tabs */}
          <View style={styles.tabRow}>
            {TABS.map((t) => {
              const active = activeTab === t;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => {
                    setActiveTab(t);
                    const first = GIFTS_CATALOG.find((g) => g.tab === t);
                    if (first) setSelectedGift(first);
                  }}
                  style={[styles.tab, active && styles.tabActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{t}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 4-Column Gift Grid */}
          <View style={styles.giftGrid}>
            {gifts.map((g) => {
              const selected = selectedGift.id === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => setSelectedGift(g)}
                  style={[styles.giftCard, selected && styles.giftSelected]}
                >
                  {g.isLucky && (
                    <View style={styles.luckyBadge}>
                      <Text style={styles.luckyBadgeText}>LUCKY</Text>
                    </View>
                  )}
                  <View style={styles.giftIconCircle}>
                    <Sparkles size={18} color={selected ? COLORS.gold : COLORS.accentIndigoGlow} />
                  </View>
                  <Text style={styles.giftName} numberOfLines={1}>{g.name}</Text>
                  <Text style={styles.giftCost}>{g.coinCost.toLocaleString()}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Multiplier + Send Row */}
          <View style={styles.sendRow}>
            <View style={styles.comboRow}>
              {COMBOS.map((c) => {
                const active = combo === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setCombo(c)}
                    style={[styles.comboPill, active && styles.comboActive]}
                  >
                    <Text style={[styles.comboText, active && { color: COLORS.bgPrimary }]}>
                      {c === 10 ? '10x Combo' : `${c}x`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity onPress={handleSend} activeOpacity={0.9}>
              <LinearGradient
                colors={[COLORS.accentMagenta, COLORS.accentIndigo]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.sendBtn}
              >
                <Text style={styles.sendText}>Send</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Bottom Balance & Emerald UPI Recharge */}
          <View style={styles.bottomBar}>
            <View style={styles.balLeft}>
              <Coins size={15} color={COLORS.gold} />
              <Text style={styles.balText}>{user?.coins.toLocaleString() ?? 0}</Text>
            </View>
            <TouchableOpacity
              style={styles.rechargeBtn}
              onPress={() => Alert.alert('UPI Recharge', 'Opening UPI Top-Up (+10% Bonus Coins)!')}
            >
              <Text style={styles.rechargeText}>+ Recharge (UPI 10% Bonus)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.bgCard, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, borderTopWidth: 1, borderColor: COLORS.borderSubtle, gap: 12 },
  receiverRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  receiverLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  hostPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.bgPrimary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle },
  miniAv: { width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  miniAvText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '800' },
  hostPillText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  allSeatsPill: { borderWidth: 1, borderColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  allSeatsActive: { backgroundColor: COLORS.gold },
  allSeatsText: { color: COLORS.gold, fontSize: 11, fontWeight: '700' },
  closeBtn: { padding: 6, backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.full },
  tabRow: { flexDirection: 'row', gap: 12, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle, paddingBottom: 8 },
  tab: { paddingVertical: 4 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: COLORS.textPrimary },
  tabText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '600' },
  tabTextActive: { color: COLORS.textPrimary, fontWeight: '800' },
  giftGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  giftCard: { width: '23%', backgroundColor: COLORS.bgPrimary, paddingVertical: 10, paddingHorizontal: 6, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: 'center', gap: 4 },
  giftSelected: { borderColor: COLORS.gold, backgroundColor: 'rgba(245, 158, 11, 0.14)' },
  luckyBadge: { position: 'absolute', top: 4, right: 4, backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4 },
  luckyBadgeText: { color: COLORS.textPrimary, fontSize: 8, fontWeight: '800' },
  giftIconCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center' },
  giftName: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '700' },
  giftCost: { color: COLORS.gold, fontSize: 11, fontWeight: '700' },
  sendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  comboRow: { flexDirection: 'row', gap: 6 },
  comboPill: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  comboActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  comboText: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 11.5 },
  sendBtn: { paddingHorizontal: 26, paddingVertical: 10, borderRadius: RADIUS.full },
  sendText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 13.5 },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 },
  balLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balText: { color: COLORS.goldSoft, fontSize: 14, fontWeight: '800' },
  rechargeBtn: { backgroundColor: COLORS.emerald, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
  rechargeText: { color: COLORS.bgPrimary, fontSize: 11.5, fontWeight: '800' },
});
