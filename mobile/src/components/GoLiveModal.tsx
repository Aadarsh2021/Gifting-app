import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Radio, Swords, Gamepad2, Mic, Shield, Video, X, ImageIcon } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { AppLanguage, RoomCategory, VideoLayoutMode } from '../types';
import { useAppStore } from '../store/useAppStore';
import { pickAndUploadImage } from '../services/mediaUpload';

export interface GoLivePayload {
  roomId: string;
  title: string;
  category: RoomCategory;
  videoLayout?: VideoLayoutMode;
  language: AppLanguage;
  seatCount: number;
  isFamilyOnly?: boolean;
  coverImage?: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreate: (payload: GoLivePayload) => void;
}

const CATEGORIES = [
  { key: 'Video', label: 'Video Live', icon: Video },
  { key: 'Party', label: 'Voice Party', icon: Radio },
  { key: 'PK', label: 'PK Arena', icon: Swords },
  { key: 'Game', label: 'Game Room', icon: Gamepad2 },
] as const;

const SEAT_COUNTS = [8, 12, 15, 30];
const VIDEO_LAYOUTS = [
  { key: 'solo', label: 'Solo Cam', seats: 4 },
  { key: 'grid', label: '4-Cam Grid', seats: 4 },
] as const;

export default function GoLiveModal({ visible, onClose, onCreate }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAppStore();
  const isCompact = width < 360;
  const isTablet = width >= 600;
  const [title, setTitle] = useState('Midnight Music & Chill');
  const [category, setCategory] = useState<RoomCategory>('Party');
  const [videoLayout, setVideoLayout] = useState<VideoLayoutMode>('grid');
  const [language, setLanguage] = useState<AppLanguage>('Hindi');
  const [seatCount, setSeatCount] = useState<number>(12);
  const [isFamilyOnly, setIsFamilyOnly] = useState(false);
  const [coverImage, setCoverImage] = useState<string | undefined>(undefined);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleCreate = async () => {
    if (loading) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter a room title.');
      return;
    }
    setErrorMsg('');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLoading(true);
    try {
      const roomId = `room-${Math.floor(1000 + Math.random() * 9000)}`;
      await onCreate({
        roomId,
        title: cleanTitle,
        category,
        videoLayout: category === 'Video' ? videoLayout : undefined,
        language,
        seatCount: category === 'Video' ? 6 : seatCount,
        isFamilyOnly,
        coverImage,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              maxWidth: isTablet ? 560 : 500,
              maxHeight: Math.min(Math.round(height * 0.86), 640),
              paddingHorizontal: isCompact ? 14 : SPACING.lg,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>Customize room</Text>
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

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.scroll}>
            <View style={styles.form}>
              <Text style={styles.label}>Room title</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="My Party Room"
                placeholderTextColor="#5C6478"
                maxLength={40}
              />

              <Text style={styles.label}>Room type</Text>
              <View style={styles.modeGrid}>
                {CATEGORIES.map((c) => {
                  const active = category === c.key;
                  return (
                    <TouchableOpacity
                      key={c.key}
                      onPress={() => setCategory(c.key)}
                      style={[styles.modeCard, active && styles.modeActive]}
                    >
                      <c.icon size={15} color={active ? '#05060A' : '#94A3B8'} />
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

              {category === 'Video' ? (
                <>
                  <Text style={styles.label}>Camera layout</Text>
                  <View style={styles.seatRow}>
                    {VIDEO_LAYOUTS.map((layout) => {
                      const active = videoLayout === layout.key;
                      return (
                        <TouchableOpacity
                          key={layout.key}
                          onPress={() => setVideoLayout(layout.key)}
                          style={[styles.seatBtn, active && styles.seatActive]}
                        >
                          <Video size={13} color={active ? '#05060A' : '#94A3B8'} />
                          <Text style={[styles.seatText, active && styles.seatTextActive]}>
                            {layout.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.label}>Mic seats</Text>
                  <View style={styles.seatRow}>
                    {SEAT_COUNTS.map((count) => {
                      const active = seatCount === count;
                      return (
                        <TouchableOpacity
                          key={count}
                          onPress={() => setSeatCount(count)}
                          style={[styles.seatBtn, active && styles.seatActive]}
                        >
                          <Mic size={13} color={active ? '#05060A' : '#94A3B8'} />
                          <Text style={[styles.seatText, active && styles.seatTextActive]}>
                            {count}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <TouchableOpacity
                onPress={async () => {
                  if (!user?.id || uploadingCover) return;
                  setUploadingCover(true);
                  try {
                    const res = await pickAndUploadImage(user.id, 'covers');
                    if (res.url) setCoverImage(res.url);
                  } catch {
                    // ignore upload error
                  } finally {
                    setUploadingCover(false);
                  }
                }}
                style={[styles.familyToggle, !!coverImage && styles.familyToggleActive]}
              >
                <ImageIcon size={14} color={coverImage ? '#F5D08A' : '#94A3B8'} />
                <Text style={[styles.familyToggleText, coverImage && { color: '#F5D08A' }]}>
                  {uploadingCover
                    ? 'Uploading room cover...'
                    : coverImage
                      ? 'Room cover uploaded ✓ (Tap to change)'
                      : 'Upload custom room cover'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsFamilyOnly((f) => !f)}
                style={[styles.familyToggle, isFamilyOnly && styles.familyToggleActive]}
              >
                <Shield size={14} color={isFamilyOnly ? '#F5D08A' : '#94A3B8'} />
                <Text style={[styles.familyToggleText, isFamilyOnly && { color: '#F5D08A' }]}>
                  {isFamilyOnly ? 'Family members only' : 'Open to everyone'}
                </Text>
              </TouchableOpacity>
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
            </View>
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.9}
            disabled={loading}
            onPress={handleCreate}
          >
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.createBtn}
            >
              {loading ? (
                <ActivityIndicator color="#05060A" />
              ) : (
                <Text style={styles.createText}>Go Live</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
    gap: 12,
  },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', alignSelf: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 17, fontWeight: '700' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#171A26', alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0 },
  form: { gap: 11 },
  label: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#171A26',
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    fontSize: 14.5,
    fontWeight: '600',
  },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeCard: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#171A26',
  },
  modeActive: { backgroundColor: '#F5D08A' },
  modeText: { color: '#94A3B8', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  modeTextActive: { color: '#05060A', fontWeight: '800' },
  langRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: '#171A26' },
  chipActive: { backgroundColor: '#F5D08A' },
  chipText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#05060A', fontWeight: '700' },
  seatRow: { flexDirection: 'row', gap: 8 },
  seatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
  },
  seatActive: { backgroundColor: '#F5D08A' },
  seatText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  seatTextActive: { color: '#05060A', fontWeight: '800' },
  familyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#171A26',
    marginTop: 2,
  },
  familyToggleActive: { backgroundColor: 'rgba(245,208,138,0.12)' },
  familyToggleText: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600' },
  errorText: { color: '#F87171', fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: 4 },
  createBtn: { paddingVertical: 14, borderRadius: RADIUS.full, alignItems: 'center' },
  createText: { color: '#05060A', fontWeight: '800', fontSize: 15 },
});
