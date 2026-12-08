import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { GIFTS_CATALOG } from '../data/catalog';
import { GiftDef, GiftTab } from '../types';
import { useAppStore } from '../store/useAppStore';
import { getSocket } from '../services/socket';

const TABS: GiftTab[] = ['Popular', 'Lucky 2x-50x', 'Luxury', 'VIP'];
const COMBOS = [1, 10, 99];

interface Props {
  visible: boolean;
  roomId: string;
  onClose: () => void;
  onGiftSent?: (gift: GiftDef, combo: number, luckyBonus: number, multiplier: number) => void;
}

export default function GiftTrayModal({ visible, roomId, onClose, onGiftSent }: Props) {
  const { user, updateBalances } = useAppStore();
  const [activeTab, setActiveTab] = useState<GiftTab>('Popular');
  const [combo, setCombo] = useState<number>(1);
  const [selectedGift, setSelectedGift] = useState<GiftDef>(GIFTS_CATALOG[0]);

  const gifts = GIFTS_CATALOG.filter((g) => g.tab === activeTab);

  const handleSend = () => {
    const totalCost = selectedGift.coinCost * combo;
    if (!user || user.coins < totalCost) {
      Alert.alert('Insufficient Coins', 'Recharge via UPI to get +10% Bonus Coins!');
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
      receiverId: 'room-host',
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
          <View style={styles.headerRow}>
            <Text style={styles.title}>Send Virtual Gift</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </TouchableOpacity>
          </View>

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

          <View style={styles.giftGrid}>
            {gifts.map((g) => {
              const selected = selectedGift.id === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => setSelectedGift(g)}
                  style={[styles.giftCard, selected && styles.giftSelected]}
                >
                  <Text style={styles.giftName}>{g.name}</Text>
                  <Text style={styles.giftCost}>{g.coinCost} Coins</Text>
                  {g.isLucky && <Text style={styles.luckyTag}>Up to {g.maxMultiplier}x</Text>}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.footer}>
            <View style={styles.comboRow}>
              {COMBOS.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setCombo(c)}
                  style={[styles.comboPill, combo === c && styles.comboActive]}
                >
                  <Text style={styles.comboText}>{c}x</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
              <Text style={styles.sendText}>Send ({selectedGift.coinCost * combo})</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.balanceNote}>
            Balance: {user?.coins.toLocaleString() ?? 0} Coins • Web UPI +10% Bonus
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.bgCard, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, borderTopWidth: 1, borderColor: COLORS.borderSubtle },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '700' },
  close: { color: COLORS.textSecondary, fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  tab: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary },
  tabActive: { backgroundColor: COLORS.accentIndigo },
  tabText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '600' },
  tabTextActive: { color: COLORS.textPrimary },
  giftGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  giftCard: { width: '48%', backgroundColor: COLORS.bgPrimary, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle },
  giftSelected: { borderColor: COLORS.gold, backgroundColor: 'rgba(245, 158, 11, 0.12)' },
  giftName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  giftCost: { color: COLORS.gold, fontSize: 12, marginTop: 4, fontWeight: '600' },
  luckyTag: { color: COLORS.accentMagenta, fontSize: 10.5, fontWeight: '700', marginTop: 2 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  comboRow: { flexDirection: 'row', gap: 6 },
  comboPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.sm, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  comboActive: { borderColor: COLORS.accentIndigo, backgroundColor: COLORS.accentIndigo },
  comboText: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 12 },
  sendBtn: { flex: 1, backgroundColor: COLORS.gold, paddingVertical: 11, borderRadius: RADIUS.sm, alignItems: 'center' },
  sendText: { color: COLORS.bgPrimary, fontWeight: '800', fontSize: 14 },
  balanceNote: { color: COLORS.textSecondary, fontSize: 11.5, marginTop: 10, textAlign: 'center' },
});
