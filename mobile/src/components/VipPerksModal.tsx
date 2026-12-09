import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Crown, Eye, Hash, ShieldCheck, Sparkles, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

interface Props {
  visible: boolean;
  onClose: () => void;
  initialTab?: 'vip' | 'vanity' | 'visitors';
}

const VIP_TIERS = [
  { tier: 1, title: 'VIP 1 • Baron', cost: 499, perks: '30d VIP Badge + Chat Frame' },
  { tier: 2, title: 'VIP 2 • Viscount', cost: 999, perks: '+10% XP Boost + Visitor Log' },
  { tier: 3, title: 'VIP 3 • Earl', cost: 1999, perks: 'Priority Mic Seat + Neon Frame' },
  { tier: 4, title: 'SVIP 4 • Duke', cost: 3499, perks: 'Sports Car Entry + Anti-Kick' },
  { tier: 5, title: 'SVIP 5 • Prince', cost: 5999, perks: 'Golden Jet Gift + Custom Bubble' },
  { tier: 6, title: 'SVIP 6 • King', cost: 9999, perks: 'Royal Entry + 25% XP Boost' },
  { tier: 7, title: 'SVIP 7 • Emperor', cost: 14999, perks: 'All Perks + Global Entrance Alert' },
];

const VANITY_IDS = [
  { uid: 7777, tag: 'Lucky Jackpot', cost: 999 },
  { uid: 1001, tag: 'Founder Binary', cost: 1499 },
  { uid: 8888, tag: 'Infinity Wealth', cost: 2499 },
  { uid: 9999, tag: 'Supreme VIP', cost: 3499 },
  { uid: 107, tag: 'Ultra 3-Digit', cost: 4999 },
];

export default function VipPerksModal({ visible, onClose, initialTab = 'vip' }: Props) {
  const insets = useSafeAreaInsets();
  const { user, visitors, buyVipTier, claimVanityId } = useAppStore();
  const [tab, setTab] = useState<'vip' | 'vanity' | 'visitors'>(initialTab);
  const currentTier = user?.vipTier ?? 4;

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [visible, initialTab]);

  const handleBuyTier = (tier: number, cost: number, title: string) => {
    const ok = buyVipTier(tier, cost, 30);
    if (!ok) {
      Alert.alert('Insufficient Coins', `You need ${cost.toLocaleString()} Coins for ${title}.`);
      return;
    }
    Alert.alert('30-Day VIP Activated!', `${title} is active for +30 days!`);
  };

  const handleClaimVanity = (uid: number, cost: number) => {
    if (user?.uid === uid) {
      Alert.alert('Already Equipped', `ID #${uid} is already your active Vanity ID.`);
      return;
    }
    const ok = claimVanityId(uid, cost);
    if (!ok) {
      Alert.alert('Insufficient Coins', `Need ${cost.toLocaleString()} Coins for Vanity ID #${uid}.`);
      return;
    }
    Alert.alert('Vanity ID Equipped!', `Your permanent Indigo ID is now #${uid}!`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Crown size={18} color={COLORS.gold} />
              <Text style={styles.title}>Nobility, Vanity &amp; Visitors</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close Nobility modal"
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <LinearGradient
            colors={['rgba(245,158,11,0.22)', 'rgba(99,102,241,0.18)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.banner}
          >
            <Text style={styles.bannerTitle}>
              Active: SVIP {currentTier} ({user?.vipDaysLeft ?? 30}d) • ID #{user?.uid ?? 7777}
            </Text>
            <Text style={styles.bannerSub}>
              Full 30-Day VIP (not 1-day!) • Balance: {(user?.coins ?? 0).toLocaleString()} Coins
            </Text>
          </LinearGradient>

          <View style={styles.tabRow}>
            {([
              { id: 'vip', label: '7-Tier VIP', icon: Crown },
              { id: 'vanity', label: 'Vanity IDs', icon: Hash },
              { id: 'visitors', label: `Visitors (${visitors.length})`, icon: Eye },
            ] as const).map((t) => {
              const active = tab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <t.icon size={12} color={active ? '#FFFFFF' : COLORS.textSecondary} />
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            {tab === 'vip' ? (
              VIP_TIERS.map((v) => {
                const isActive = currentTier === v.tier;
                return (
                  <View key={v.tier} style={styles.rowCard}>
                    <View style={styles.iconBox}>
                      <Sparkles size={16} color={COLORS.gold} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{v.title}</Text>
                      <Text style={styles.rowSub}>{v.perks}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleBuyTier(v.tier, v.cost, v.title)}
                      style={[styles.buyBtn, isActive && styles.buyBtnActive]}
                    >
                      <Text style={[styles.buyBtnText, isActive && { color: COLORS.bgPrimary }]}>
                        {isActive ? 'Extend 30d' : `${v.cost.toLocaleString()}c`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            ) : tab === 'vanity' ? (
              VANITY_IDS.map((item) => {
                const equipped = user?.uid === item.uid;
                return (
                  <View key={item.uid} style={styles.rowCard}>
                    <View style={styles.iconBox}>
                      <Hash size={16} color={COLORS.accentMagenta} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>ID #{item.uid}</Text>
                      <Text style={styles.rowSub}>{item.tag} • Lifetime short badge</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleClaimVanity(item.uid, item.cost)}
                      style={[styles.buyBtn, equipped && styles.buyBtnActive]}
                    >
                      <Text style={[styles.buyBtnText, equipped && { color: COLORS.bgPrimary }]}>
                        {equipped ? 'Equipped' : `${item.cost.toLocaleString()}c`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            ) : (
              visitors.map((vis) => (
                <View key={vis.name} style={styles.rowCard}>
                  <View style={styles.iconBox}>
                    <ShieldCheck size={16} color={COLORS.emerald} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{vis.name}</Text>
                    <Text style={styles.rowSub}>Visited via {vis.source}</Text>
                  </View>
                  <Text style={styles.visTime}>{vis.time}</Text>
                </View>
              ))
            )}
          </ScrollView>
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
    maxHeight: '84%',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 10,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: COLORS.textPrimary, fontSize: 16.5, fontWeight: '800' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  banner: { borderRadius: RADIUS.md, padding: 11, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', gap: 2 },
  bannerTitle: { color: COLORS.gold, fontSize: 13.5, fontWeight: '800' },
  bannerSub: { color: COLORS.textSecondary, fontSize: 11 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  tabBtnActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  tabText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  tabTextActive: { color: '#FFFFFF' },
  scroll: { maxHeight: 330 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  iconBox: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.14)', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  rowSub: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  buyBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  buyBtnActive: { backgroundColor: COLORS.gold },
  buyBtnText: { color: COLORS.gold, fontSize: 11.5, fontWeight: '800' },
  visTime: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
});
