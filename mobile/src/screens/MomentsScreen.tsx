import React, { useEffect, useMemo, useState, useCallback, memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { FlashList } from '@shopify/flash-list';
import CachedImage from '../components/CachedImage';
import SkeletonBox from '../components/SkeletonBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
import { APP_THEMES } from '../theme/tokens';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Heart,
  MessageCircle,
  Plus,
  Play,
  Pause,
  Gift,
  X,
  Send,
  Trash2,
  Mic,
  ImageIcon,
  Radio,
  Flag,
  Globe,
  AudioWaveform,
  Sparkles,
} from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import ReportModal, { ReportTarget } from '../components/ReportModal';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import { isUuid, supabase } from '../services/supabase';
import {
  pickAndUploadImage,
  pickAndUploadAudio,
  startVoiceRecording,
  stopAndUploadVoiceRecording,
} from '../services/mediaUpload';
import {
  commentMomentApi,
  createMomentApi,
  deleteMomentApi,
  getMomentCommentsApi,
  giftMomentApi,
  toggleMomentLikeApi,
} from '../services/api';

interface PostComment {
  id: string;
  user: string;
  text: string;
  time: string;
}

interface MomentPost {
  id: string;
  userId?: string;
  user: string;
  handle: string;
  avatar: string;
  time: string;
  text: string;
  imageUri?: string;
  likes: number;
  liked?: boolean;
  gifts: number;
  commentsCount?: number;
  commentsList: PostComment[];
  isVoice: boolean;
  audioUrl?: string;
  duration?: string;
  durationSec?: number;
  liveRoom?: {
    roomId: string;
    title: string;
    category: 'Party' | 'PK' | 'Game';
  };
  isMine?: boolean;
}

const PHOTO_PRESETS = [
  'https://picsum.photos/seed/indigo-night-studio/900/600',
  'https://picsum.photos/seed/indigo-chai-session/900/600',
  'https://picsum.photos/seed/indigo-party-lights/900/600',
];

const WAVE_HEIGHTS = [10, 18, 26, 14, 24, 30, 16, 22, 12, 28, 20, 14, 24, 18, 12, 22, 26, 15];

const INITIAL_POSTS: MomentPost[] = [
  {
    id: 'm1',
    user: 'Aarav',
    handle: '@aarav.live',
    avatar: 'https://i.pravatar.cc/120?u=indigo-aarav',
    time: '4m',
    text: 'Late night acoustic & Bollywood karaoke with the squad. Come grab a mic if you are up.',
    imageUri: 'https://picsum.photos/seed/indigo-karaoke-post/900/620',
    likes: 142,
    gifts: 18,
    commentsList: [
      { id: 'c1', user: 'Ananya', text: 'Joining in 2 mins!', time: '3m' },
      { id: 'c2', user: 'Kabir', text: 'Save seat #3 for me', time: '1m' },
    ],
    isVoice: false,
    liveRoom: {
      roomId: 'room-101',
      title: 'Midnight Music & Karaoke',
      category: 'Party',
    },
  },
  {
    id: 'm2',
    user: 'Kabir',
    handle: '@kabir.pk',
    avatar: 'https://i.pravatar.cc/120?u=indigo-kabir',
    time: '22m',
    text: 'Last-second comeback in the PK room tonight — listen to the final 18 seconds!',
    likes: 89,
    gifts: 27,
    commentsList: [{ id: 'c4', user: 'Aarav', text: 'Best PK of the week!', time: '14m' }],
    isVoice: true,
    duration: '0:18',
    durationSec: 18,
    liveRoom: {
      roomId: 'room-103',
      title: 'PK Battle Arena (1v1)',
      category: 'PK',
    },
  },
  {
    id: 'm3',
    user: 'Simran',
    handle: '@simran.gg',
    avatar: 'https://i.pravatar.cc/120?u=indigo-simran',
    time: '48m',
    text: 'Hit 10x on the wheel in Ludo + Greedy Party. Room is still open for rematch!',
    imageUri: 'https://picsum.photos/seed/indigo-ludo-night/900/580',
    likes: 64,
    gifts: 9,
    commentsList: [{ id: 'c3', user: 'Riya', text: 'Congrats! Send some luck here', time: '25m' }],
    isVoice: false,
  },
  {
    id: 'm4',
    user: 'Riya',
    handle: '@riya.shayari',
    avatar: 'https://i.pravatar.cc/120?u=indigo-riya',
    time: '2h',
    text: 'Chai, rain, and Urdu poetry tonight. Recorded a quick verse before going live.',
    likes: 118,
    gifts: 15,
    commentsList: [],
    isVoice: true,
    duration: '0:24',
    durationSec: 24,
  },
];

function PostAvatar({ uri, name }: { uri: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) {
    return (
      <CachedImage
        source={uri}
        style={styles.avatarImg}
        contentFit="cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return <Text style={styles.avatarText}>{name.charAt(0)}</Text>;
}

function PostPhoto({ uri, photoHeight }: { uri: string; photoHeight: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <CachedImage
      source={uri}
      style={[styles.postPhoto, { height: photoHeight }]}
      contentFit="cover"
      onError={() => setFailed(true)}
    />
  );
}

function formatMomentTime(iso?: string | null): string {
  if (!iso) return 'Now';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

interface MomentCardProps {
  item: MomentPost;
  photoHeight: number;
  isPlaying: boolean;
  playElapsed: number;
  isFollowing: boolean;
  horizontalPad: number;
  isCompact: boolean;
  onTogglePlay: (id: string) => void;
  onToggleLike: (id: string) => void;
  onSendGift: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleFollow: (user: string, userId?: string) => void;
  onReport: (user: string, userId?: string) => void;
  onOpenProfile: (name: string, avatar: string) => void;
  onOpenComments: (id: string) => void;
  onOpenRoom: (room: any) => void;
}

const MomentCard = React.memo(function MomentCard({
  item: p,
  photoHeight,
  isPlaying,
  playElapsed,
  isFollowing,
  horizontalPad,
  isCompact,
  onTogglePlay,
  onToggleLike,
  onSendGift,
  onDelete,
  onToggleFollow,
  onReport,
  onOpenProfile,
  onOpenComments,
  onOpenRoom,
}: MomentCardProps) {
  const maxSec = p.durationSec ?? 20;
  const progressRatio = isPlaying ? Math.min(1, playElapsed / maxSec) : 0;

  return (
    <View style={[styles.postContainer, { paddingHorizontal: horizontalPad }]}>
      {/* 1. Account Row */}
      <View style={styles.authorRow}>
        <TouchableOpacity
          style={[styles.avatarWrap, p.liveRoom && styles.avatarLiveRing]}
          onPress={() => onOpenProfile(p.user, p.avatar)}
        >
          <PostAvatar uri={p.avatar} name={p.user} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.authorMeta}
          onPress={() => onOpenProfile(p.user, p.avatar)}
        >
          <View style={styles.nameLine}>
            <Text style={styles.userName} numberOfLines={1}>
              {p.user}
            </Text>
            <Text style={styles.timeDot}>·</Text>
            <Text style={styles.timeText}>{p.time}</Text>
          </View>
          <Text style={styles.handleText} numberOfLines={1}>
            {p.handle}
          </Text>
        </TouchableOpacity>

        {p.isMine ? (
          <TouchableOpacity
            onPress={() => onDelete(p.id)}
            style={styles.deleteBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Delete post"
          >
            <Trash2 size={14} color="#F87171" />
          </TouchableOpacity>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              onPress={() => onToggleFollow(p.user, p.userId)}
              style={[styles.followBtn, isFollowing && styles.followingBtn]}
            >
              <Text style={[styles.followText, isFollowing && styles.followingText]}>
                {isFollowing ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onReport(p.user, p.userId)}
              style={styles.flagBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`Report ${p.user}`}
            >
              <Flag size={13} color="#64748B" />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* 2. Post Content Directly Under Account */}
      <View style={[styles.postBody, isCompact && { paddingLeft: 0 }]}>
        <Text style={styles.captionText}>{p.text}</Text>

        {p.imageUri ? <PostPhoto uri={p.imageUri} photoHeight={photoHeight} /> : null}

        {p.isVoice ? (
          <TouchableOpacity
            activeOpacity={0.86}
            onPress={() => onTogglePlay(p.id)}
            style={[styles.voiceCard, isPlaying && styles.voiceCardActive]}
          >
            <View style={styles.playCircle}>
              {isPlaying ? (
                <Pause size={13} color="#05060A" fill="#05060A" />
              ) : (
                <Play size={13} color="#05060A" fill="#05060A" />
              )}
            </View>

            <View style={styles.waveBars}>
              {WAVE_HEIGHTS.map((h, i) => {
                const filled = i / WAVE_HEIGHTS.length <= progressRatio;
                return (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      {
                        height: h,
                        backgroundColor: filled
                          ? '#F5D08A'
                          : isPlaying
                            ? 'rgba(245,208,138,0.32)'
                            : 'rgba(255,255,255,0.22)',
                      },
                    ]}
                  />
                );
              })}
            </View>

            <Text style={[styles.durationText, isPlaying && { color: '#F5D08A' }]}>
              {isPlaying
                ? `0:${String(playElapsed).padStart(2, '0')}`
                : p.duration ?? '0:20'}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* 3. Social Action Bar + Live Room Tag */}
        <View style={styles.actionsRow}>
          <View style={styles.actionsLeft}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onToggleLike(p.id)}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`Like post, ${p.likes} likes`}
            >
              <Heart
                size={16}
                color={p.liked ? '#FB7185' : '#94A3B8'}
                fill={p.liked ? '#FB7185' : 'transparent'}
              />
              <Text style={[styles.actionCount, p.liked && { color: '#FB7185' }]}>
                {p.likes}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onOpenComments(p.id)}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`View comments, ${p.commentsCount ?? p.commentsList.length}`}
            >
              <MessageCircle size={16} color="#94A3B8" />
              <Text style={styles.actionCount}>{p.commentsCount ?? p.commentsList.length}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onSendGift(p.id)}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`Send 10 coin gift, ${p.gifts} gifts`}
            >
              <Gift size={15} color="#F5D08A" />
              <Text style={[styles.actionCount, { color: '#F5D08A' }]}>{p.gifts}</Text>
            </TouchableOpacity>
          </View>

          {p.liveRoom ? (
            <TouchableOpacity
              style={styles.liveRoomPill}
              onPress={() => onOpenRoom(p.liveRoom)}
            >
              <Radio size={11} color="#34D399" />
              <Text style={styles.liveRoomText}>Live now</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
});

MomentCard.displayName = 'MomentCard';

export default function MomentsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, followingIds, blockedUsers, blockedUserIds, toggleFollow, updateBalances } = useAppStore();

  const [feedTab, setFeedTab] = useState<'For you' | 'Following'>('For you');
  const [posts, setPosts] = useState<MomentPost[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playElapsed, setPlayElapsed] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftVoice, setDraftVoice] = useState(false);
  const [draftAudioUrl, setDraftAudioUrl] = useState<string | null>(null);
  const [draftAudioDuration, setDraftAudioDuration] = useState<number>(15);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const voiceRecordingRef = React.useRef<any>(null);
  const soundRef = React.useRef<any>(null);
  const [draftPhotoUrl, setDraftPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : isCompact ? 14 : 16;
  const photoHeight = Math.min(240, Math.max(168, Math.round(width * 0.46)));

  const loadMomentsFromSupabase = React.useCallback(async () => {
    if (!supabase) return;
    try {
      const [momentsRes, likesRes] = await Promise.all([
        supabase
          .from('moments')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(35),
        user?.id && isUuid(user.id)
          ? supabase.from('moment_likes').select('moment_id').eq('user_id', user.id)
          : Promise.resolve({ data: [] as Array<{ moment_id: string }> }),
      ]);
      const { data, error } = momentsRes;
      if (error || !data) return;

      const likedSet = new Set((likesRes.data ?? []).map((r: { moment_id: string }) => String(r.moment_id)));

      const remotePosts: MomentPost[] = data.map((row) => {
        const name = String(row.author_name || 'Host');
        const avatar = String(row.author_avatar || 'https://i.pravatar.cc/120?u=indigo-host');
        const audioUrl = row.audio_url ? String(row.audio_url) : undefined;
        const id = String(row.id);
        return {
          id,
          userId: row.user_id ? String(row.user_id) : undefined,
          user: name,
          handle: `@${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'indigo'}`,
          avatar,
          time: formatMomentTime(row.created_at ? String(row.created_at) : null),
          text: String(row.content || ''),
          imageUri: row.media_url ? String(row.media_url) : undefined,
          likes: Number(row.likes_count ?? 0),
          liked: likedSet.has(id),
          gifts: Number((row as { gifts_count?: number }).gifts_count ?? 0),
          commentsCount: Number((row as { comments_count?: number }).comments_count ?? 0),
          commentsList: [],
          isVoice: Boolean(audioUrl),
          audioUrl,
          duration: audioUrl ? '0:15' : undefined,
          durationSec: audioUrl ? 15 : undefined,
          isMine: Boolean(user?.id && row.user_id === user.id),
        };
      });
      setPosts(remotePosts);
    } catch {
      // Offline fallback preserves INITIAL_POSTS
    }
  }, [user?.id]);

  useFocusEffect(
    React.useCallback(() => {
      void loadMomentsFromSupabase();
    }, [loadMomentsFromSupabase]),
  );

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel('realtime-moments')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'moments' },
        () => {
          void loadMomentsFromSupabase();
        },
      )
      .subscribe();
    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [loadMomentsFromSupabase]);

  useEffect(() => {
    if (!playingId) {
      setPlayElapsed(0);
      return;
    }
    const target = posts.find((p) => p.id === playingId);
    const maxSec = target?.durationSec ?? 20;
    const t = setInterval(() => {
      setPlayElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [playingId, posts]);

  useEffect(() => {
    if (!playingId) return;
    const target = posts.find((p) => p.id === playingId);
    const maxSec = target?.durationSec ?? 20;
    if (playElapsed >= maxSec) {
      setPlayingId(null);
      setPlayElapsed(0);
    }
  }, [playingId, playElapsed, posts]);

  const visiblePosts = useMemo(() => {
    const unblocked = posts.filter(
      (p) =>
        !blockedUsers.includes(p.user) &&
        !(p.userId && blockedUserIds.includes(p.userId)),
    );
    if (feedTab === 'Following') {
      return unblocked.filter((p) => p.isMine || followingIds.includes(p.user));
    }
    return unblocked;
  }, [posts, feedTab, followingIds, blockedUsers, blockedUserIds]);

  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRefreshing(true);
    try {
      await loadMomentsFromSupabase();
    } finally {
      setRefreshing(false);
    }
  }, [loadMomentsFromSupabase]);

  useEffect(() => {
    if (!voiceRecordingRef.current) {
      setRecordingSec(0);
      return;
    }
    const timer = setInterval(() => {
      setRecordingSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [uploadingAudio]);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        void soundRef.current.unloadAsync?.().catch(() => {});
        soundRef.current = null;
      }
    };
  }, []);

  const toggleVoicePlay = useCallback(async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (soundRef.current) {
      await soundRef.current.unloadAsync?.().catch(() => {});
      soundRef.current = null;
    }
    if (playingId === id) {
      setPlayingId(null);
      setPlayElapsed(0);
      return;
    }
    const target = posts.find((p) => p.id === id);
    setPlayElapsed(0);
    setPlayingId(id);
    if (target?.audioUrl) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { Audio } = require('expo-av') as typeof import('expo-av');
        const { sound } = await Audio.Sound.createAsync(
          { uri: target.audioUrl },
          { shouldPlay: true },
          (status: any) => {
            if (status?.isLoaded && status.didJustFinish) {
              setPlayingId(null);
              setPlayElapsed(0);
            }
          },
        );
        soundRef.current = sound;
      } catch {
        // Fallback to visual progress timer if remote audio format unsupported
      }
    }
  }, [playingId, posts]);

  const toggleLike = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = posts.find((p) => p.id === id);
    const delta = current?.liked ? -1 : 1;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, liked: !p.liked, likes: Math.max(0, p.likes + delta) }
          : p,
      ),
    );
    if (isUuid(id) && user && isUuid(user.id)) {
      void toggleMomentLikeApi(id)
        .then((res) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === id ? { ...p, liked: res.liked, likes: res.likesCount } : p,
            ),
          );
        })
        .catch(() => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === id
                ? { ...p, liked: current?.liked, likes: current?.likes ?? 0 }
                : p,
            ),
          );
        });
    }
  }, [posts, user]);

  const sendPostGift = async (id: string) => {
    if (!user || !isUuid(user.id) || !isUuid(id)) return;
    if ((user.coins ?? 0) < 10) {
      setDialog({
        title: 'Insufficient Coins',
        message: 'You need at least 10 coins to gift a moment.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }
    try {
      const res = await giftMomentApi(id);
      if (typeof res.senderCoins === 'number') {
        const delta = res.senderCoins - user.coins;
        if (delta !== 0) updateBalances(delta, 0);
      } else {
        updateBalances(-10, 0);
      }
      setPosts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, gifts: res.giftsCount } : p)),
      );
    } catch (err) {
      setDialog({
        title: 'Gift Failed',
        message: err instanceof Error ? err.message : 'Could not send moment gift.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    }
  };

  const deletePost = (id: string) => {
    if (playingId === id) setPlayingId(null);
    const removed = posts.find((p) => p.id === id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
    if (isUuid(id) && user && isUuid(user.id)) {
      void deleteMomentApi(id).catch((err) => {
        if (removed) setPosts((prev) => [removed, ...prev]);
        setDialog({
          title: 'Delete Failed',
          message: err instanceof Error ? err.message : 'Could not delete moment.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      });
    }
  };

  const publishPost = async () => {
    const clean = draftText.trim();
    if (!clean && !draftPhotoUrl && !draftAudioUrl) return;
    const name = user?.name || 'You';
    const mediaUrl = draftPhotoUrl || undefined;
    const audioUrl = draftAudioUrl || undefined;
    const hasVoice = Boolean(draftAudioUrl);
    const audioSec = draftAudioDuration || 15;
    const durationLabel = `0:${audioSec < 10 ? '0' : ''}${audioSec}`;

    const tempId = `m-${Date.now()}`;
    const newPost: MomentPost = {
      id: tempId,
      userId: user?.id,
      user: name,
      handle: `@${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'indigo'}`,
      avatar: user?.avatar || 'https://i.pravatar.cc/120?u=indigo-you',
      time: 'Just now',
      text: clean,
      imageUri: mediaUrl,
      likes: 1,
      liked: true,
      gifts: 0,
      commentsList: [],
      isVoice: hasVoice,
      duration: hasVoice ? durationLabel : undefined,
      durationSec: hasVoice ? audioSec : undefined,
      isMine: true,
    };
    setPosts((prev) => [newPost, ...prev]);
    setDraftText('');
    setDraftVoice(false);
    setDraftAudioUrl(null);
    setDraftPhotoUrl(null);
    setComposeOpen(false);

    try {
      const res = await createMomentApi({
        content: clean,
        mediaUrl,
        audioUrl,
        authorName: name,
        authorAvatar: newPost.avatar,
      });
      if (res.moment?.id) {
        setPosts((prev) =>
          prev.map((p) => (p.id === tempId ? { ...p, id: String(res.moment.id) } : p)),
        );
      }
    } catch (err) {
      setPosts((prev) => prev.filter((p) => p.id !== tempId));
      setDialog({
        title: 'Could Not Post Moment',
        message: err instanceof Error ? err.message : 'Please check your post content or try again later.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    }
  };

  const openComments = useCallback((id: string) => {
    setActiveCommentPostId(id);
    if (isUuid(id)) {
      void getMomentCommentsApi(id)
        .then((res) => {
          const mapped: PostComment[] = res.comments.map((c) => ({
            id: String(c.id),
            user: String(c.author_name || 'Indigo User'),
            text: String(c.text || ''),
            time: formatMomentTime(c.created_at),
          }));
          setPosts((prev) =>
            prev.map((p) =>
              p.id === id ? { ...p, commentsList: mapped, commentsCount: mapped.length } : p,
            ),
          );
        })
        .catch(() => {});
    }
  }, []);

  const addComment = async () => {
    const text = commentDraft.trim();
    if (!text || !activeCommentPostId) return;
    const targetId = activeCommentPostId;
    const tempId = `c-${Date.now()}`;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === targetId
          ? {
              ...p,
              commentsCount: (p.commentsCount ?? p.commentsList.length) + 1,
              commentsList: [
                ...p.commentsList,
                { id: tempId, user: user?.name || 'You', text, time: 'Just now' },
              ],
            }
          : p,
      ),
    );
    setCommentDraft('');
    if (isUuid(targetId) && user && isUuid(user.id)) {
      try {
        const res = await commentMomentApi(targetId, text);
        setPosts((prev) =>
          prev.map((p) =>
            p.id === targetId
              ? {
                  ...p,
                  commentsCount: res.commentsCount,
                  commentsList: p.commentsList.map((c) =>
                    c.id === tempId ? { ...c, id: res.comment.id } : c,
                  ),
                }
              : p,
          ),
        );
      } catch (err) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === targetId
              ? {
                  ...p,
                  commentsList: p.commentsList.filter((c) => c.id !== tempId),
                }
              : p,
          ),
        );
        setDialog({
          title: 'Comment Failed',
          message: err instanceof Error ? err.message : 'Could not post comment.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      }
    }
  };

  const commentPost = posts.find((p) => p.id === activeCommentPostId) ?? null;

  return (
    <View style={styles.screen}>
      <AppBackground />
      <View style={[styles.shell, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        {/* Header + Feed Tabs */}
        <View style={[styles.topBar, { paddingHorizontal: horizontalPad }]}>
          <Text style={styles.headerTitle}>Moments</Text>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setComposeOpen(true)}
            style={styles.composeBtn}
          >
            <Plus size={15} color="#05060A" />
            <Text style={styles.composeBtnText}>New post</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.tabBar, { paddingHorizontal: horizontalPad }]}>
          {(['For you', 'Following'] as const).map((tab) => {
            const active = feedTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setFeedTab(tab)}
                style={styles.tabBtn}
                activeOpacity={0.85}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
                <View style={[styles.tabUnderline, !active && { opacity: 0 }]} />
              </TouchableOpacity>
            );
          })}
        </View>

        {visiblePosts.length === 0 ? (
          <View style={styles.emptyFeed}>
            <Text style={styles.emptyTitle}>No posts from people you follow yet</Text>
            <TouchableOpacity
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setFeedTab('For you');
              }}
              style={styles.emptyBtn}
            >
              <Text style={styles.emptyBtnText}>Browse For you</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlashList
            data={visiblePosts}
            keyExtractor={(item) => item.id}
            estimatedItemSize={280}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 30) }}
            renderItem={({ item }) => (
              <MomentCard
                item={item}
                photoHeight={photoHeight}
                isPlaying={playingId === item.id}
                playElapsed={playElapsed}
                isFollowing={followingIds.includes(item.user)}
                horizontalPad={horizontalPad}
                isCompact={isCompact}
                onTogglePlay={toggleVoicePlay}
                onToggleLike={toggleLike}
                onSendGift={sendPostGift}
                onDelete={deletePost}
                onToggleFollow={toggleFollow}
                onReport={(name, userId) =>
                  setReportTarget({
                    targetName: name,
                    targetUserId: userId,
                    label: `${name}'s post`,
                  })
                }
                onOpenProfile={(name, avatar) => setViewedProfile({ name, avatar })}
                onOpenComments={openComments}
                onOpenRoom={(room) =>
                  navigation.navigate('VoiceRoom', {
                    roomId: room.roomId,
                    title: room.title,
                    hostName: room.host,
                    category: room.category,
                  })
                }
              />
            )}
          />
        )}
      </View>

      {/* Compose Moment Sheet */}
      <Modal
        visible={composeOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setComposeOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.sheet,
              {
                maxWidth: isTablet ? 560 : 500,
                maxHeight: Math.min(Math.round(height * 0.84), 540),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create Moment</Text>
              <TouchableOpacity
                onPress={() => setComposeOpen(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Author Profile Header */}
            <View style={styles.composerAuthorRow}>
              <View style={styles.composerAvatar}>
                <PostAvatar uri={user?.avatar || ''} name={user?.name || 'User'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.composerAuthorName} numberOfLines={1}>
                  {user?.name || 'You'}
                </Text>
                <View style={styles.composerPrivacyBadge}>
                  <Globe size={10} color="#34D399" />
                  <Text style={styles.composerPrivacyText}>Public Moment</Text>
                </View>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 10 }}
            >
              <View style={styles.draftInputWrap}>
                <TextInput
                  value={draftText}
                  onChangeText={(text) => {
                    if (text.length <= 300) setDraftText(text);
                  }}
                  placeholder="Share a story, thought, or voice note with the squad..."
                  placeholderTextColor="#64748B"
                  multiline
                  style={styles.draftInput}
                />
                <Text style={styles.charCountText}>{draftText.length}/300</Text>
              </View>

              {/* Photo Preview Card */}
              {draftPhotoUrl ? (
                <View style={styles.previewPhotoWrap}>
                  <CachedImage
                    source={draftPhotoUrl}
                    style={styles.previewPhoto}
                    contentFit="cover"
                  />
                  <LinearGradient
                    colors={['rgba(0,0,0,0.6)', 'transparent']}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <TouchableOpacity
                    style={styles.removePhotoBtn}
                    onPress={() => setDraftPhotoUrl(null)}
                  >
                    <Trash2 size={13} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ) : null}

              {/* Voice Note Preview Card */}
              {(draftAudioUrl || draftVoice) ? (
                <View style={styles.voicePreviewCard}>
                  <View style={styles.voicePreviewLeft}>
                    <View style={styles.voiceIconBadge}>
                      <AudioWaveform size={18} color="#05060A" />
                    </View>
                    <View>
                      <Text style={styles.voiceTitle}>
                        {draftAudioUrl ? 'Real Voice Recording Attached' : 'Voice Clip Attached'}
                      </Text>
                      <Text style={styles.voiceSub}>
                        0:{draftAudioDuration < 10 ? '0' : ''}{draftAudioDuration}s HD Audio • Max 5MB / 30s
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      setDraftVoice(false);
                      setDraftAudioUrl(null);
                    }}
                    style={styles.removeVoiceBtn}
                  >
                    <X size={14} color="#94A3B8" />
                  </TouchableOpacity>
                </View>
              ) : null}

              {/* Toolbar */}
              <View style={styles.attachRow}>
                <TouchableOpacity
                  onPress={async () => {
                    if (!user?.id || uploadingPhoto) return;
                    setUploadingPhoto(true);
                    const res = await pickAndUploadImage(user.id, 'moments');
                    setUploadingPhoto(false);
                    if (res.url) {
                      setDraftPhotoUrl(res.url);
                    } else if (res.error) {
                      setDialog({
                        title: 'Photo Upload',
                        message: res.error,
                        tone: 'info',
                        confirmLabel: 'OK',
                      });
                    }
                  }}
                  style={[styles.attachChip, !!draftPhotoUrl && styles.attachChipActive]}
                >
                  <ImageIcon size={15} color={draftPhotoUrl ? '#05060A' : '#F5D08A'} />
                  <Text
                    style={[
                      styles.attachChipText,
                      !!draftPhotoUrl && { color: '#05060A' },
                    ]}
                  >
                    {uploadingPhoto
                      ? 'Uploading...'
                      : draftPhotoUrl
                        ? 'Photo Added'
                        : 'Add Photo'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={async () => {
                    if (!user?.id) return;
                    if (Platform.OS === 'web') {
                      if (uploadingAudio) return;
                      setUploadingAudio(true);
                      const res = await pickAndUploadAudio(user.id);
                      setUploadingAudio(false);
                      if (res.url) {
                        setDraftAudioUrl(res.url);
                        setDraftAudioDuration(res.durationSec || 15);
                        setDraftVoice(true);
                      } else if (res.error) {
                        setDialog({
                          title: 'Audio Upload',
                          message: res.error,
                          tone: 'info',
                          confirmLabel: 'OK',
                        });
                      }
                      return;
                    }

                    if (voiceRecordingRef.current) {
                      const rec = voiceRecordingRef.current;
                      voiceRecordingRef.current = null;
                      const dur = Math.max(1, recordingSec);
                      setUploadingAudio(true);
                      const res = await stopAndUploadVoiceRecording(rec, user.id, dur);
                      setUploadingAudio(false);
                      if (res.url) {
                        setDraftAudioUrl(res.url);
                        setDraftAudioDuration(res.durationSec || dur);
                        setDraftVoice(true);
                      } else if (res.error) {
                        setDialog({
                          title: 'Voice Upload',
                          message: res.error,
                          tone: 'info',
                          confirmLabel: 'OK',
                        });
                      }
                      return;
                    }

                    const started = await startVoiceRecording();
                    if (started.recording) {
                      voiceRecordingRef.current = started.recording;
                      setRecordingSec(0);
                      setUploadingAudio(true);
                    } else if (started.error) {
                      setDialog({
                        title: 'Voice Recording',
                        message: started.error,
                        tone: 'info',
                        confirmLabel: 'OK',
                      });
                    }
                  }}
                  style={[styles.attachChip, (!!draftAudioUrl || draftVoice || !!voiceRecordingRef.current) && styles.attachChipActive]}
                >
                  <Mic size={15} color={(draftAudioUrl || draftVoice || voiceRecordingRef.current) ? '#05060A' : '#EC4899'} />
                  <Text style={[styles.attachChipText, (draftAudioUrl || draftVoice || voiceRecordingRef.current) && { color: '#05060A' }]}>
                    {voiceRecordingRef.current
                      ? `Stop (${recordingSec}s)`
                      : uploadingAudio
                        ? 'Uploading Audio...'
                        : draftAudioUrl
                          ? `Voice Ready (${draftAudioDuration}s)`
                          : Platform.OS === 'web'
                            ? 'Add Audio'
                            : 'Record Voice'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={publishPost}
              disabled={!draftText.trim() && !draftPhotoUrl && !draftAudioUrl && !draftVoice}
              style={[
                styles.publishBtn,
                (!draftText.trim() && !draftPhotoUrl && !draftAudioUrl && !draftVoice) && { opacity: 0.5 },
              ]}
            >
              <LinearGradient
                colors={['#FDE68A', '#E5A93C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.publishGradient}
              >
                <Sparkles size={16} color="#05060A" />
                <Text style={styles.publishText}>Publish Moment</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Comments Sheet */}
      <Modal
        visible={!!commentPost}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveCommentPostId(null)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.sheet,
              {
                maxWidth: isTablet ? 560 : 500,
                maxHeight: Math.min(Math.round(height * 0.78), 540),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 14, 20),
              },
            ]}
          >
            <View style={styles.handle} />
            {commentPost ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>
                    Replies ({commentPost.commentsList.length})
                  </Text>
                  <TouchableOpacity
                    onPress={() => setActiveCommentPostId(null)}
                    style={styles.closeBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <X size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  style={{ flexShrink: 1 }}
                  contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                >
                  {commentPost.commentsList.length === 0 ? (
                    <Text style={styles.emptyComments}>No replies yet. Start the conversation.</Text>
                  ) : (
                    commentPost.commentsList.map((c) => (
                      <View key={c.id} style={styles.commentItem}>
                        <View style={styles.commentTop}>
                          <Text style={styles.commentUser}>{c.user}</Text>
                          <Text style={styles.commentTime}>{c.time}</Text>
                        </View>
                        <Text style={styles.commentText}>{c.text}</Text>
                      </View>
                    ))
                  )}
                </ScrollView>

                <View style={styles.commentInputRow}>
                  <TextInput
                    value={commentDraft}
                    onChangeText={setCommentDraft}
                    placeholder="Write a reply..."
                    placeholderTextColor="#5C6478"
                    returnKeyType="send"
                    onSubmitEditing={addComment}
                    style={styles.commentInput}
                  />
                  <TouchableOpacity
                    style={styles.commentSendBtn}
                    onPress={addComment}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Send size={15} color="#05060A" />
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <UserProfileModal
        visible={!!viewedProfile}
        profile={viewedProfile}
        onClose={() => setViewedProfile(null)}
      />

      <ReportModal
        visible={!!reportTarget}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(blockedToo) =>
          setDialog({
            title: blockedToo ? 'Reported & Blocked' : 'Report Submitted',
            message: blockedToo
              ? 'We received your report and hid this user from your feeds.'
              : 'Our moderation team will review this within 24 hours.',
            tone: 'success',
            confirmLabel: 'Done',
          })
        }
      />

      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060A' },
  shell: { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerTitle: { color: '#F8FAFC', fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  composeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: RADIUS.full,
  },
  composeBtnText: { color: '#05060A', fontSize: 12.5, fontWeight: '800' },
  tabBar: {
    flexDirection: 'row',
    gap: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  tabBtn: { paddingTop: 6, alignItems: 'center' },
  tabText: { color: '#64748B', fontSize: 14.5, fontWeight: '600' },
  tabTextActive: { color: '#F8FAFC', fontWeight: '700' },
  tabUnderline: {
    marginTop: 7,
    height: 2.5,
    width: '100%',
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  emptyFeed: { alignItems: 'center', paddingVertical: 54, gap: 12 },
  emptyTitle: { color: '#94A3B8', fontSize: 14 },
  emptyBtn: {
    backgroundColor: '#151824',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  emptyBtnText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  postContainer: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    gap: 10,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarLiveRing: { borderWidth: 1.8, borderColor: '#34D399' },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: '#F8FAFC', fontWeight: '800', fontSize: 16 },
  authorMeta: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  userName: { color: '#F8FAFC', fontSize: 15, fontWeight: '700', flexShrink: 1 },
  timeDot: { color: '#64748B', fontSize: 12 },
  timeText: { color: '#64748B', fontSize: 12.5, fontWeight: '500' },
  handleText: { color: '#64748B', fontSize: 12, marginTop: 1 },
  followBtn: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  followingBtn: { backgroundColor: '#171A26' },
  followText: { color: '#05060A', fontSize: 12, fontWeight: '700' },
  followingText: { color: '#94A3B8' },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(248,113,113,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postBody: { gap: 11, paddingLeft: 51 },
  captionText: { color: '#E2E8F0', fontSize: 14.5, lineHeight: 21 },
  postPhoto: {
    width: '100%',
    height: 210,
    borderRadius: 16,
    backgroundColor: '#11131D',
  },
  voiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#11131D',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  voiceCardActive: { borderColor: 'rgba(245,208,138,0.45)' },
  playCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveBars: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 30 },
  waveBar: { width: 3, borderRadius: 2 },
  durationText: { color: '#94A3B8', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  actionsLeft: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionCount: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600' },
  liveRoomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(52,211,153,0.1)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  liveRoomText: { color: '#34D399', fontSize: 11, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  previewPhotoWrap: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    height: 112,
    backgroundColor: '#171A26',
  },
  previewPhoto: { width: '100%', height: '100%' },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(5,6,10,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '700' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftInputWrap: {
    backgroundColor: '#11131D',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  draftInput: {
    color: '#F8FAFC',
    minHeight: 80,
    textAlignVertical: 'top',
    fontSize: 14.5,
    padding: 0,
  },
  charCountText: {
    color: '#64748B',
    fontSize: 11,
    textAlign: 'right',
    marginTop: 4,
  },
  composerAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  composerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#171A26',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerAuthorName: {
    color: '#F8FAFC',
    fontSize: 14.5,
    fontWeight: '700',
  },
  composerPrivacyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  composerPrivacyText: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '600',
  },
  voicePreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(236,72,153,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.3)',
    borderRadius: 14,
    padding: 10,
  },
  voicePreviewLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  voiceIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  voiceSub: {
    color: '#EC4899',
    fontSize: 11,
    fontWeight: '600',
  },
  removeVoiceBtn: {
    padding: 4,
  },
  attachRow: { flexDirection: 'row', gap: 10 },
  attachChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#11131D',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  attachChipActive: { backgroundColor: '#F5D08A', borderColor: '#F5D08A' },
  attachChipText: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '700' },
  publishBtn: {
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginTop: 4,
  },
  publishGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    width: '100%',
  },
  publishText: { color: '#05060A', fontSize: 14.5, fontWeight: '800' },
  emptyComments: { color: '#64748B', fontSize: 13, textAlign: 'center', paddingVertical: 18 },
  commentItem: { backgroundColor: '#171A26', borderRadius: 12, padding: 11, gap: 3 },
  commentTop: { flexDirection: 'row', justifyContent: 'space-between' },
  commentUser: { color: '#F5D08A', fontSize: 12.5, fontWeight: '700' },
  commentTime: { color: '#64748B', fontSize: 11 },
  commentText: { color: '#E2E8F0', fontSize: 13 },
  commentInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  commentInput: {
    flex: 1,
    backgroundColor: '#171A26',
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    fontSize: 13.5,
  },
  commentSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
