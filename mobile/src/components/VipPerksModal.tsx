import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Car, Users, Zap, Crown, ShieldCheck, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const PERKS = [
  { icon: Crown, label: 'Golden VIP Frame & Badge', desc: 'Stand out in every room & chat bubble' },
  { icon: Car, label: 'Luxury Entry Vehicle', desc: 'Royal entrance effect when joining rooms' },
  { icon: Users, label: 'Room Visitor History', desc: 'See who checked out your profile' },
  { icon: ShieldCheck, label: 'Priority Seat & Anti-Kick', desc: 'Reserved VIP mic seats & higher gift XP' },
  { icon: Zap, label: 'Exclusive VIP Gifts', desc: 'Unlock Golden Jet & Royal Castle effects' },
];

export default function VipPerksModal({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Crown size={18} color={COLORS.gold} />
              <Text style={styles.title}>Indigo 30-Day VIP</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <LinearGradient
            colors={['rgba(245,158,11,0.22)', 'rgba(99,102,241,0.18)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.banner}
          >
            <Text style={styles.bannerTitle}>VIP Tier 4 Active</Text>
            <Text style={styles.bannerSub}>+25% Wealth XP boost &amp; exclusive luxury perks unlocked</Text>
          </LinearGradient>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            {PERKS.map((p) => (
              <View key={p.label} style={styles.perkRow}>
                <View style={styles.perkIcon}>
                  <p.icon size={17} color={COLORS.gold} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.perkLabel}>{p.label}</Text>
                  <Text style={styles.perkDesc}>{p.desc}</Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity onPress={onClose} style={styles.ctaBtn}>
            <Text style={styles.ctaText}>Got It</Text>
          </TouchableOpacity>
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
    maxHeight: '82%',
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
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  banner: { borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', gap: 2 },
  bannerTitle: { color: COLORS.gold, fontSize: 14, fontWeight: '800' },
  bannerSub: { color: COLORS.textSecondary, fontSize: 11.5 },
  scroll: { flexGrow: 0 },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  perkIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.14)', alignItems: 'center', justifyContent: 'center' },
  perkLabel: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  perkDesc: { color: COLORS.textSecondary, fontSize: 11.5, marginTop: 2 },
  ctaBtn: { backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
