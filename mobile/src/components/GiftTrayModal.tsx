import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Coins, X, Heart, Coffee, Mic, Crown, Sparkles, Car, Shield, Zap, type LucideIcon } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { GIFTS_CATALOG } from '../data/catalog';
import { GiftDef, GiftTab } from '../types';
import { useAppStore } from '../store/useAppStore';
import { getSocket } from '../services/socket';
import CoinRechargeModal from './CoinRechargeModal';

const TABS: GiftTab[] = ['Popular', 'Lucky 2x-50x', 'Luxury', 'VIP'];
const COMBOS = [1, 10, 66, 99];

const GIFT_ARTWORK: Record<number, { icon: LucideIcon; bg: string; color: string }> = {
  1: { icon: Heart, bg: 'rgba(236, 72, 153, 0.18)', color: '#EC4899' },
  2: { icon: Coffee, bg: 'rgba(245, 158, 11, 0.18)', color: '#F59E0B' },
  3: { icon: Mic, bg: 'rgba(99, 102, 241, 0.2)', color: '#818CF8' },
  4: { icon: Crown, bg: 'rgba(245, 158, 11, 0.22)', color: '#FBBF24' },
  5: { icon: Sparkles, bg: 'rgba(236, 72, 153, 0.22)', color: '#F472B6' },
  6: { icon: Car, bg: 'rgba(16, 185, 129, 0.2)', color: '#34D399' },
  7: { icon: Shield, bg: 'rgba(139, 92, 246, 0.22)', color: '#A78BFA' },
  8: { icon: Zap, bg: 'rgba(245, 158, 11, 0.26)', color: '#FDE047' },
};

interface Props {
  visible: boolean;
  roomId: string;
  targetRecipient?: string;
  onClose: () => void;
  onGiftSent?: (
    gift: GiftDef,
    combo: number,
    luckyBonus: number,
    multiplier: number,
    recipient: string,
    actualCost: number,
  ) => void;
}

export default function GiftTrayModal({ visible, roomId, targetRecipient, onClose, onGiftSent }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, updateBalances, addTransaction } = useAppStore();
  const [activeTab, setActiveTab] = useState<GiftTab>('Popular');
  const [combo, setCombo] = useState<number>(10);
  const [selectedGift, setSelectedGift] = useState<GiftDef>(GIFTS_CATALOG[0]);
  const [allSeats, setAllSeats] = useState(false);
  const [rechargeOpen, setRechargeOpen] = useState(false);

  const recipientName = allSeats ? 'All Seats' : targetRecipient || 'Host';
  const gifts = GIFTS_CATALOG.filter((g) => g.tab === activeTab);
  const totalCost = selectedGift.coinCost * combo * (allSeats ? 2 : 1);
  const isCompact = width < 360;

  const handleSend = () => {
    if (!user || user.coins < totalCost) {
      Alert.alert(
        'Insufficient Coins',
        `You need ${totalCost.toLocaleString()} Coins. Top up with +10% UPI Bonus!`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Recharge Now', onPress: () => setRechargeOpen(true) },
        ],
      );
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
      receiverId: allSeats ? 'all-seats' : recipientName,
      roomId,
      giftId: selectedGift.id,
      combo,
      allSeats,
      giftName: `${selectedGift.name} x${combo}`,
      coins: totalCost,
      luckyBonus,
      multiplier,
    });

    updateBalances(-totalCost + luckyBonus, hostPoints);
    addTransaction({
      title: `Gift: ${selectedGift.name} x${combo} → ${recipientName}`,
      amount: `-${totalCost.toLocaleString()} Coins${luckyBonus > 0 ? ` (+${luckyBonus} Lucky)` : ''}`,
      kind: 'debit',
    });
    onGiftSent?.(selectedGift, combo, luckyBonus, multiplier, recipientName, totalCost);
    onClose();
  };

  return (
    <>
      <Modal
        visible={visible && !rechargeOpen}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
          <View style={styles.handle} />
          {/* Receiver Header */}
          <View style={styles.receiverRow}>
            <View style={styles.receiverLeft}>
              <Text style={styles.toLabel}>To:</Text>
              <View style={styles.hostPill}>
                <View style={styles.miniAv}>
                  <Text style={styles.miniAvText}>{(targetRecipient || 'H').charAt(0).toUpperCase()}</Text>
                </View>
                <Text style={styles.hostPillText}>{targetRecipient || 'Host'}</Text>
              </View>
              <TouchableOpacity
                onPress={() => setAllSeats(!allSeats)}
                style={[styles.allSeatsPill, allSeats && styles.allSeatsActive]}
              >
                <Text style={[styles.allSeatsText, allSeats && { color: COLORS.bgPrimary }]}>
                  All Seats (2x)
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close gift tray"
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Category Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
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
          </ScrollView>

          {/* Gift Grid */}
          <View style={styles.giftGrid}>
            {gifts.map((g) => {
              const selected = selectedGift.id === g.id;
              const art = GIFT_ARTWORK[g.id] ?? { icon: Sparkles, bg: 'rgba(99,102,241,0.2)', color: COLORS.accentIndigoGlow };
              const IconComp = art.icon;
              return (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => setSelectedGift(g)}
                  style={[
                    styles.giftCard,
                    { width: isCompact ? '31%' : '23.2%' },
                    selected && styles.giftSelected,
                  ]}
                >
                  {g.isLucky && (
                    <View style={styles.luckyBadge}>
                      <Text style={styles.luckyBadgeText}>LUCKY</Text>
                    </View>
                  )}
                  <View style={[styles.giftIconCircle, { backgroundColor: art.bg }]}>
                    <IconComp size={20} color={art.color} />
                  </View>
                  <Text style={styles.giftName} numberOfLines={1}>{g.name}</Text>
                  <View style={styles.costRow}>
                    <Coins size={10} color={COLORS.gold} />
                    <Text style={styles.giftCost}>{g.coinCost.toLocaleString()}</Text>
                  </View>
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
                      {c}x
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
                <Text style={styles.sendText}>Send • {totalCost.toLocaleString()}</Text>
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
              onPress={() => setRechargeOpen(true)}
            >
              <Text style={styles.rechargeText}>+ Recharge (UPI 10% Bonus)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      </Modal>

      <CoinRechargeModal visible={rechargeOpen} onClose={() => setRechargeOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 12,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'center' },
  receiverRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  receiverLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 },
  toLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  hostPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.bgPrimary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle },
  miniAv: { width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  miniAvText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '800' },
  hostPillText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  allSeatsPill: { borderWidth: 1, borderColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  allSeatsActive: { backgroundColor: COLORS.gold },
  allSeatsText: { color: COLORS.gold, fontSize: 11, fontWeight: '700' },
  closeBtn: { padding: 7, backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.full },
  tabRow: { gap: 16, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle, paddingBottom: 8 },
  tab: { paddingVertical: 4 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: COLORS.gold },
  tabText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: COLORS.textPrimary, fontWeight: '800' },
  giftGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  giftCard: {
    backgroundColor: COLORS.bgPrimary,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    gap: 5,
  },
  giftSelected: { borderColor: COLORS.gold, backgroundColor: 'rgba(245, 158, 11, 0.14)' },
  luckyBadge: { position: 'absolute', top: 4, right: 4, backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  luckyBadgeText: { color: COLORS.textPrimary, fontSize: 9.5, fontWeight: '800' },
  giftIconCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  giftName: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '700' },
  costRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  giftCost: { color: COLORS.gold, fontSize: 11, fontWeight: '800' },
  sendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  comboRow: { flexDirection: 'row', gap: 6 },
  comboPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  comboActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  comboText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 12 },
  sendBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: RADIUS.full },
  sendText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 },
  balLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balText: { color: COLORS.goldSoft, fontSize: 14, fontWeight: '800' },
  rechargeBtn: { backgroundColor: COLORS.emerald, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
  rechargeText: { color: COLORS.bgPrimary, fontSize: 11.5, fontWeight: '800' },
});
