import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crown, Eye, Hash, ShieldCheck, Sparkles, X } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { AppDialogCard, AppDialogConfig } from './AppDialog';

interface Props {
  visible: boolean;
  onClose: () => void;
  initialTab?: 'vip' | 'vanity' | 'visitors';
}

const VIP_TIERS = [
  { tier: 1, title: 'VIP 1', cost: 499, perks: 'Badge + Chat frame (30 days)' },
  { tier: 2, title: 'VIP 2', cost: 999, perks: '+10% XP boost + Visitor log' },
  { tier: 3, title: 'VIP 3', cost: 1999, perks: 'Priority mic + Profile frame' },
  { tier: 4, title: 'VIP 4', cost: 3499, perks: 'Sports car entry + Room shield' },
  { tier: 5, title: 'VIP 5', cost: 5999, perks: 'Custom chat bubble + Gift aura' },
  { tier: 6, title: 'VIP 6', cost: 9999, perks: 'Velvet carriage entry + 25% XP' },
  { tier: 7, title: 'VIP 7', cost: 14999, perks: 'All perks + Global entrance alert' },
];

const VANITY_IDS = [
  { uid: 7777, tag: 'Repeating 7s', cost: 999 },
  { uid: 1001, tag: 'Mirror binary', cost: 1499 },
  { uid: 8888, tag: 'Repeating 8s', cost: 2499 },
  { uid: 9999, tag: 'Repeating 9s', cost: 3499 },
  { uid: 107, tag: 'Short 3-digit', cost: 4999 },
];

export default function VipPerksModal({ visible, onClose, initialTab = 'vip' }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, visitors, buyVipTier, claimVanityId } = useAppStore();
  const [tab, setTab] = useState<'vip' | 'vanity' | 'visitors'>(initialTab);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const currentTier = user?.vipTier ?? 4;

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const horizontalPad = isCompact ? 16 : 20;

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
      setDialog(null);
    }
  }, [visible, initialTab]);

  const handleBuyTier = async (tier: number, cost: number, title: string) => {
    const ok = await buyVipTier(tier, 30);
    if (!ok) {
      const errMsg = useAppStore.getState().lastEconomyError;
      const isNetwork = errMsg?.toLowerCase().includes('network');
      setDialog({
        title: isNetwork ? 'Connection Error' : 'Insufficient Coins',
        message: isNetwork
          ? 'Could not reach the server. Check your internet and try again.'
          : (errMsg || `Need ${cost.toLocaleString()} coins for ${title}.`),
        tone: 'danger',
        confirmLabel: 'OK',
      });
      useAppStore.getState().setLastEconomyError(null);
      return;
    }
    setDialog({
      title: 'VIP Activated',
      message: `${title} is active for 30 days.`,
      tone: 'success',
      confirmLabel: 'Nice',
    });
  };

  const handleClaimVanity = async (uid: number, cost: number) => {
    if (user?.uid === uid) {
      setDialog({
        title: 'Already Active',
        message: `ID #${uid} is already your current ID.`,
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }
    const ok = await claimVanityId(uid);
    if (!ok) {
      const errMsg = useAppStore.getState().lastEconomyError;
      const isNetwork = errMsg?.toLowerCase().includes('network');
      setDialog({
        title: isNetwork ? 'Connection Error' : 'Insufficient Coins',
        message: isNetwork
          ? 'Could not reach the server. Check your internet and try again.'
          : (errMsg || `Need ${cost.toLocaleString()} coins for ID #${uid}.`),
        tone: 'danger',
        confirmLabel: 'OK',
      });
      useAppStore.getState().setLastEconomyError(null);
      return;
    }
    setDialog({
      title: 'ID Updated',
      message: `Your Indigo ID is now #${uid}.`,
      tone: 'success',
      confirmLabel: 'Done',
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              maxWidth: isTablet ? 560 : 500,
              height: Math.min(Math.round(height * 0.84), 600),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Crown size={17} color="#F5D08A" />
              <Text style={styles.title}>VIP &amp; Vanity ID</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close VIP modal"
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.banner}>
            <Text style={styles.bannerTitle} numberOfLines={1}>
              VIP {currentTier} · {user?.vipDaysLeft ?? 30}d left · ID #{user?.uid ?? 7777}
            </Text>
            <Text style={styles.bannerSub}>
              Balance: {(user?.coins ?? 0).toLocaleString()} coins
            </Text>
          </View>

          <View style={styles.tabBar}>
            {([
              { id: 'vip', label: 'VIP Tiers', icon: Crown },
              { id: 'vanity', label: 'Vanity IDs', icon: Hash },
              { id: 'visitors', label: `Visitors (${visitors.length})`, icon: Eye },
            ] as const).map((t) => {
              const active = tab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  style={styles.tabBtn}
                >
                  <View style={styles.tabLabelRow}>
                    <t.icon size={12} color={active ? '#F5D08A' : '#64748B'} />
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t.label}
                    </Text>
                  </View>
                  <View style={[styles.tabUnderline, !active && { opacity: 0 }]} />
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
                      <Sparkles size={15} color="#F5D08A" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle}>{v.title}</Text>
                      <Text style={styles.rowSub} numberOfLines={2}>
                        {v.perks}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleBuyTier(v.tier, v.cost, v.title)}
                      style={[styles.buyBtn, isActive && styles.buyBtnActive]}
                    >
                      <Text style={[styles.buyBtnText, isActive && { color: '#05060A' }]}>
                        {isActive ? 'Extend' : `🪙 ${v.cost.toLocaleString()}`}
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
                      <Hash size={15} color="#F5D08A" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle}>ID #{item.uid}</Text>
                      <Text style={styles.rowSub}>{item.tag} · Permanent</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleClaimVanity(item.uid, item.cost)}
                      style={[styles.buyBtn, equipped && styles.buyBtnActive]}
                    >
                      <Text style={[styles.buyBtnText, equipped && { color: '#05060A' }]}>
                        {equipped ? 'Active' : `🪙 ${item.cost.toLocaleString()}`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            ) : (
              visitors.map((vis) => (
                <View key={vis.name} style={styles.rowCard}>
                  <View style={styles.iconBox}>
                    <ShieldCheck size={15} color="#34D399" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowTitle}>{vis.name}</Text>
                    <Text style={styles.rowSub}>Visited via {vis.source}</Text>
                  </View>
                  <Text style={styles.visTime}>{vis.time}</Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
        {dialog ? <AppDialogCard {...dialog} onClose={() => setDialog(null)} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 11,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#F8FAFC', fontSize: 17, fontWeight: '700' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    backgroundColor: '#171A26',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 2,
  },
  bannerTitle: { color: '#F5D08A', fontSize: 13.5, fontWeight: '700' },
  bannerSub: { color: '#94A3B8', fontSize: 11.5 },
  tabBar: {
    flexDirection: 'row',
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  tabBtn: { paddingTop: 4, alignItems: 'center' },
  tabLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tabText: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#F8FAFC', fontWeight: '700' },
  tabUnderline: {
    marginTop: 7,
    height: 2.5,
    width: 22,
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  scroll: { flex: 1 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  rowSub: { color: '#64748B', fontSize: 11.5, marginTop: 2 },
  buyBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
  },
  buyBtnActive: { backgroundColor: '#F5D08A' },
  buyBtnText: { color: '#F5D08A', fontSize: 12, fontWeight: '700' },
  visTime: { color: '#64748B', fontSize: 11.5, fontWeight: '600' },
});
