import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ImageIcon, Mic, Radio, Shield, Swords, Video } from 'lucide-react-native';
import AppBackground from '../components/AppBackground';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import CachedImage from '../components/CachedImage';
import { GoLivePayload } from '../components/GoLiveModal';
import { LinearGradient } from '../components/LinearGradient';
import { INDIAN_LANGUAGES } from '../data/catalog';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { pickAndUploadImage } from '../services/mediaUpload';
import { useAppStore } from '../store/useAppStore';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import { AppLanguage, RoomCategory, VideoLayoutMode } from '../types';

const COVER_OPTIONS = [
  { label: 'Lounge', uri: 'https://picsum.photos/seed/indigo-studio-lounge/900/540' },
  { label: 'Karaoke', uri: 'https://picsum.photos/seed/indigo-studio-karaoke/900/540' },
  { label: 'Arena', uri: 'https://picsum.photos/seed/indigo-studio-arena/900/540' },
  { label: 'Night', uri: 'https://picsum.photos/seed/indigo-studio-night/900/540' },
] as const;

const ROOM_MODES = [
  { key: 'Video', label: 'Video Live', sub: 'Solo or 4-cam stage', icon: Video },
  { key: 'Party', label: 'Voice Party', sub: 'Open mic hangout', icon: Radio },
  { key: 'PK', label: 'PK Arena', sub: 'Head-to-head battle', icon: Swords },
] as const;

const SEAT_OPTIONS = [8, 12, 15, 30] as const;
const VIDEO_LAYOUT_OPTIONS = [
  { key: 'solo', label: 'Solo Cam' },
  { key: 'grid', label: '4-Cam Grid' },
] as const;

export default function GoLiveLauncher() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, createRoom } = useAppStore();
  const isCompact = width < 360;
  const isShort = height < 660;

  const [title, setTitle] = useState('Midnight Music & Chill');
  const [category, setCategory] = useState<RoomCategory>('Party');
  const [videoLayout, setVideoLayout] = useState<VideoLayoutMode>('grid');
  const [language, setLanguage] = useState<AppLanguage>((user?.language as AppLanguage) || 'Hindi');
  const [seatCount, setSeatCount] = useState<number>(12);
  const [coverIdx, setCoverIdx] = useState(0);
  const [customCoverUrl, setCustomCoverUrl] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [roomNotice, setRoomNotice] = useState('');
  const [isFamilyOnly, setIsFamilyOnly] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [titleError, setTitleError] = useState('');
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  const launchRoom = async ({
    title: roomTitle,
    category: roomCat,
    videoLayout: roomVideoLayout,
    language: roomLang,
    seatCount: seats,
    isFamilyOnly: familyOnly,
    coverImage,
  }: Omit<GoLivePayload, 'roomId'>) => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const hostName = user?.name || 'You';
      const hostAvatar = user?.avatar || 'https://i.pravatar.cc/120?u=indigo-you';
      const created = await createRoom({
        title: roomTitle,
        lang: roomLang,
        host: hostName,
        listeners: 1,
        category: roomCat,
        videoLayout: roomVideoLayout,
        maxSeats: seats,
        seatCount: seats,
        isFamilyOnly: familyOnly,
        coverImage: coverImage || COVER_OPTIONS[0].uri,
        hostAvatar,
        speakerAvatars: [hostAvatar],
      });
      navigation.navigate('VoiceRoom', {
        roomId: created.id,
        title: created.title,
        seatCount: created.maxSeats ?? seats,
        hostName: created.host,
        category: created.category,
        videoLayout: created.videoLayout ?? roomVideoLayout,
        notice: roomNotice.trim() || undefined,
      });
    } catch (err) {
      setDialog({
        title: 'Could Not Start Room',
        message: err instanceof Error ? err.message : 'Unable to start live room right now.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handlePickCover = async () => {
    if (uploadingCover) return;
    setUploadingCover(true);
    try {
      const res = await pickAndUploadImage(user?.id || '', 'covers');
      if (res.url) {
        setCustomCoverUrl(res.url);
      } else if (res.error) {
        setDialog({
          title: 'Cover Upload Failed',
          message: res.error,
          tone: 'danger',
          confirmLabel: 'OK',
        });
      }
    } catch (err) {
      setDialog({
        title: 'Cover Upload Failed',
        message: err instanceof Error ? err.message : 'Unable to upload cover image.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleGoLive = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setTitleError('Please enter a room title before going live.');
      return;
    }
    setTitleError('');
    const resolvedVideoSeats = videoLayout === 'solo' ? 1 : 4;
    void launchRoom({
      title: cleanTitle,
      category,
      videoLayout: category === 'Video' ? videoLayout : undefined,
      language,
      seatCount: category === 'Video' ? resolvedVideoSeats : seatCount,
      isFamilyOnly,
      coverImage: customCoverUrl || COVER_OPTIONS[coverIdx].uri,
    });
  };

  return (
    <View style={[styles.studioScreen, { backgroundColor: COLORS.bgPrimary }]}>
      <AppBackground />
      <KeyboardAvoidingView
        style={styles.studioScreen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.studioScroll,
          {
            paddingHorizontal: isCompact ? 14 : 18,
            paddingTop: Math.max(insets.top + 14, 24),
            paddingBottom: Math.max(insets.bottom + 24, 30),
          },
        ]}
      >
        <View style={styles.studioHeader}>
          <Text style={styles.studioTitle}>Go Live</Text>
          <Text style={styles.studioSub}>Set up your room and start in one tap</Text>
        </View>

        <View style={[styles.previewCard, isShort && { height: 150 }]}>
          <CachedImage
            source={customCoverUrl || COVER_OPTIONS[coverIdx].uri}
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
          />
          <LinearGradient
            colors={['rgba(5,6,10,0.3)', 'rgba(5,6,10,0.92)']}
            style={StyleSheet.absoluteFillObject}
          />

          <View style={styles.previewTop}>
            <View style={styles.hostPill}>
              <CachedImage
                source={user?.avatar || 'https://i.pravatar.cc/120?u=indigo-you'}
                style={styles.hostAvatar}
                contentFit="cover"
              />
              <Text style={styles.hostName}>{user?.name || 'DJ Sir'}</Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                onPress={handlePickCover}
                disabled={uploadingCover}
                style={styles.coverSwitchBtn}
              >
                <ImageIcon size={12} color="#F5D08A" />
                <Text style={styles.coverSwitchText}>
                  {uploadingCover ? 'Uploading...' : customCoverUrl ? 'Custom ✓' : 'Gallery'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setCustomCoverUrl(null);
                  setCoverIdx((i) => (i + 1) % COVER_OPTIONS.length);
                }}
                style={styles.coverSwitchBtn}
              >
                <Text style={styles.coverSwitchText}>{COVER_OPTIONS[coverIdx].label}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.previewBottom}>
            <Text style={styles.inputLabel}>Room title</Text>
            <TextInput
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                if (titleError) setTitleError('');
              }}
              placeholder="Give your room a name"
              placeholderTextColor="#94A3B8"
              maxLength={40}
              style={styles.titleInput}
            />
            {titleError ? <Text style={styles.errorText}>{titleError}</Text> : null}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Room mode</Text>
          <View style={styles.modeGrid}>
            {ROOM_MODES.map((m) => {
              const active = category === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  activeOpacity={0.86}
                  onPress={() => setCategory(m.key)}
                  style={[styles.modeCard, active && styles.modeCardActive]}
                >
                  <m.icon size={18} color={active ? '#05060A' : '#CBD5E1'} />
                  <Text style={[styles.modeTitle, active && styles.modeTitleActive]}>{m.label}</Text>
                  <Text style={[styles.modeSub, active && styles.modeSubActive]} numberOfLines={1}>
                    {m.sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {category === 'Video' ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Camera layout</Text>
            <View style={styles.seatRow}>
              {VIDEO_LAYOUT_OPTIONS.map((opt) => {
                const active = videoLayout === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setVideoLayout(opt.key)}
                    style={[styles.seatChip, active && styles.seatChipActive]}
                  >
                    <Video size={13} color={active ? '#05060A' : '#94A3B8'} />
                    <Text style={[styles.seatText, active && styles.seatTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Mic seats</Text>
            <View style={styles.seatRow}>
              {SEAT_OPTIONS.map((count) => {
                const active = seatCount === count;
                return (
                  <TouchableOpacity
                    key={count}
                    onPress={() => setSeatCount(count)}
                    style={[styles.seatChip, active && styles.seatChipActive]}
                  >
                    <Mic size={13} color={active ? '#05060A' : '#94A3B8'} />
                    <Text style={[styles.seatText, active && styles.seatTextActive]}>{count}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Language</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.langRow}>
            {INDIAN_LANGUAGES.map((lang) => {
              const active = language === lang;
              return (
                <TouchableOpacity
                  key={lang}
                  onPress={() => setLanguage(lang)}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text style={[styles.langText, active && styles.langTextActive]}>{lang}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Room announcement (optional)</Text>
          <TextInput
            value={roomNotice}
            onChangeText={setRoomNotice}
            placeholder="Welcome! Hop on mic & be respectful..."
            placeholderTextColor="#64748B"
            maxLength={140}
            style={styles.noticeInput}
          />
        </View>

        <TouchableOpacity
          onPress={() => setIsFamilyOnly((v) => !v)}
          style={[styles.accessRow, isFamilyOnly && styles.accessRowActive]}
          activeOpacity={0.85}
        >
          <View style={styles.accessLeft}>
            <Shield size={15} color={isFamilyOnly ? '#F5D08A' : '#94A3B8'} />
            <Text style={[styles.accessText, isFamilyOnly && { color: '#F5D08A' }]}>
              {isFamilyOnly ? 'Family members only' : 'Open to everyone'}
            </Text>
          </View>
          <Text style={styles.accessHint}>{isFamilyOnly ? 'Private' : 'Public'}</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.9} onPress={handleGoLive} disabled={isCreating} style={{ marginTop: 4 }}>
          <LinearGradient
            colors={GRADIENTS.goldHighlight}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.goLiveBtn}
          >
            {isCreating ? (
              <ActivityIndicator size="small" color="#05050A" />
            ) : (
              <>
                <Text style={styles.goLiveBtnText}>Start Live Room</Text>
                <ArrowRight size={17} color="#05050A" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  studioScreen: { flex: 1 },
  studioScroll: { width: '100%', maxWidth: 540, alignSelf: 'center', gap: 14 },
  studioHeader: { gap: 2 },
  studioTitle: { color: COLORS.textPrimary, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  studioSub: { color: COLORS.textSecondary, fontSize: 13 },
  previewCard: {
    height: 162,
    borderRadius: 20,
    overflow: 'hidden',
    padding: 14,
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  previewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(5,5,10,0.72)',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  hostAvatar: { width: 22, height: 22, borderRadius: 11 },
  hostName: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  coverSwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(5,5,10,0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  coverSwitchText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '600' },
  previewBottom: { gap: 4 },
  inputLabel: { color: COLORS.goldSoft, fontSize: 11, fontWeight: '700' },
  titleInput: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    paddingVertical: 4,
    paddingHorizontal: 0,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.goldBorder,
  },
  errorText: { color: '#FCA5A5', fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  noticeInput: {
    color: COLORS.textPrimary,
    fontSize: 13,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  section: { gap: 8 },
  sectionLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  modeGrid: { flexDirection: 'row', gap: 8 },
  modeCard: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  modeCardActive: { backgroundColor: COLORS.goldSoft, borderColor: COLORS.gold },
  modeTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700', marginTop: 2 },
  modeTitleActive: { color: '#05050A' },
  modeSub: { color: COLORS.textMuted, fontSize: 10 },
  modeSubActive: { color: 'rgba(5,5,10,0.72)' },
  seatRow: { flexDirection: 'row', gap: 8 },
  seatChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.bgCard,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  seatChipActive: { backgroundColor: COLORS.goldSoft, borderColor: COLORS.gold },
  seatText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  seatTextActive: { color: '#05050A', fontWeight: '800' },
  langRow: { gap: 8 },
  langChip: {
    backgroundColor: COLORS.bgCard,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  langChipActive: { backgroundColor: COLORS.goldSoft, borderColor: COLORS.gold },
  langText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  langTextActive: { color: '#05050A', fontWeight: '700' },
  accessRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  accessRowActive: { backgroundColor: 'rgba(245,208,138,0.12)', borderColor: COLORS.goldBorderStrong },
  accessLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  accessText: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  accessHint: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  goLiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.full,
  },
  goLiveBtnText: { color: '#05050A', fontSize: 15, fontWeight: '800' },
});
