import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Radio, Swords, Gamepad2, Mic, Shield, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { AppLanguage } from '../types';

export interface GoLivePayload {
  roomId: string;
  title: string;
  category: 'Party' | 'PK' | 'Game';
  language: AppLanguage;
  seatCount: number;
  isFamilyOnly?: boolean;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreate: (payload: GoLivePayload) => void;
}

const CATEGORIES = [
  { key: 'Party', label: 'Voice Party', icon: Radio },
  { key: 'PK', label: '1v1 / 4-Way PK', icon: Swords },
  { key: 'Game', label: 'Ludo & Greedy', icon: Gamepad2 },
] as const;

const SEAT_COUNTS = [8, 12, 15, 30];

export default function GoLiveModal({ visible, onClose, onCreate }: Props) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('Midnight Music & Chill');
  const [category, setCategory] = useState<'Party' | 'PK' | 'Game'>('Party');
  const [language, setLanguage] = useState<AppLanguage>('Hindi');
  const [seatCount, setSeatCount] = useState<number>(12);
  const [isFamilyOnly, setIsFamilyOnly] = useState(false);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>Create Live Room</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close create room modal"
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            <View style={styles.form}>
              <Text style={styles.label}>Room Title</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="My Party Room"
                placeholderTextColor={COLORS.textSecondary}
                maxLength={40}
              />

              <Text style={styles.label}>Room Mode</Text>
              <View style={styles.modeRow}>
                {CATEGORIES.map((c) => {
                  const active = category === c.key;
                  return (
                    <TouchableOpacity
                      key={c.key}
                      onPress={() => setCategory(c.key)}
                      style={[styles.modeCard, active && styles.modeActive]}
                    >
                      <c.icon size={16} color={active ? '#FFFFFF' : COLORS.textSecondary} />
                      <Text style={[styles.modeText, active && styles.modeTextActive]}>{c.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Language</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.langRow}>
                {INDIAN_LANGUAGES.map((lang) => {
                  const active = language === lang;
                  return (
                    <TouchableOpacity
                      key={lang}
                      onPress={() => setLanguage(lang)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{lang}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>Mic Seats</Text>
              <View style={styles.seatRow}>
                {SEAT_COUNTS.map((count) => {
                  const active = seatCount === count;
                  return (
                    <TouchableOpacity
                      key={count}
                      onPress={() => setSeatCount(count)}
                      style={[styles.seatBtn, active && styles.seatActive]}
                    >
                      <Mic size={13} color={active ? COLORS.bgPrimary : COLORS.textSecondary} />
                      <Text style={[styles.seatText, active && styles.seatTextActive]}>{count} Mics</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={() => setIsFamilyOnly((f) => !f)}
                style={[styles.familyToggle, isFamilyOnly && styles.familyToggleActive]}
              >
                <Shield size={14} color={isFamilyOnly ? COLORS.gold : COLORS.textSecondary} />
                <Text style={[styles.familyToggleText, isFamilyOnly && { color: COLORS.gold }]}>
                  Family-Only Voice Room {isFamilyOnly ? '• ON' : '• OFF'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              const roomId = `room-${Math.floor(1000 + Math.random() * 9000)}`;
              onCreate({
                roomId,
                title: title.trim() || 'Indigo Voice Party',
                category,
                language,
                seatCount,
                isFamilyOnly,
              });
              onClose();
            }}
          >
            <LinearGradient
              colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.createBtn}
            >
              <Text style={styles.createText}>Go Live Now</Text>
            </LinearGradient>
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
    maxHeight: '85%',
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
  title: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0 },
  form: { gap: 10 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.bgPrimary,
    color: COLORS.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    fontSize: 14,
    fontWeight: '600',
  },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  modeActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  modeText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  modeTextActive: { color: '#FFFFFF' },
  langRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  chipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  seatRow: { flexDirection: 'row', gap: 8 },
  seatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  seatActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  seatText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  seatTextActive: { color: COLORS.bgPrimary, fontWeight: '800' },
  familyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginTop: 2,
  },
  familyToggleActive: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.12)' },
  familyToggleText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  createBtn: { paddingVertical: 14, borderRadius: RADIUS.full, alignItems: 'center' },
  createText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
