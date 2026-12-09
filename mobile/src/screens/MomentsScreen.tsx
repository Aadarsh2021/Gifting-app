import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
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
} from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';

interface PostComment {
  id: string;
  user: string;
  text: string;
  time: string;
}

interface MomentPost {
  id: string;
  user: string;
  handle: string;
  avatar: string;
  time: string;
  text: string;
  imageUri?: string;
  likes: number;
  liked?: boolean;
  gifts: number;
  commentsList: PostComment[];
  isVoice: boolean;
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
      <Image
        source={{ uri }}
        style={styles.avatarImg}
        resizeMode="cover"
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
    <Image
      source={{ uri }}
      style={[styles.postPhoto, { height: photoHeight }]}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function MomentsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, followingIds, toggleFollow, updateBalances } = useAppStore();

  const [feedTab, setFeedTab] = useState<'For you' | 'Following'>('For you');
  const [posts, setPosts] = useState<MomentPost[]>(INITIAL_POSTS);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playElapsed, setPlayElapsed] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftVoice, setDraftVoice] = useState(false);
  const [draftPhotoIdx, setDraftPhotoIdx] = useState<number | null>(null);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : isCompact ? 14 : 16;
  const photoHeight = Math.min(240, Math.max(168, Math.round(width * 0.46)));

  useEffect(() => {
    if (!playingId) {
      setPlayElapsed(0);
      return;
    }
    const target = posts.find((p) => p.id === playingId);
    const maxSec = target?.durationSec ?? 20;
    const t = setInterval(() => {
      setPlayElapsed((prev) => {
        if (prev + 1 >= maxSec) {
          setPlayingId(null);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [playingId, posts]);

  const visiblePosts = useMemo(() => {
    if (feedTab === 'Following') {
      return posts.filter((p) => p.isMine || followingIds.includes(p.user));
    }
    return posts;
  }, [posts, feedTab, followingIds]);

  const toggleVoicePlay = (id: string) => {
    if (playingId === id) {
      setPlayingId(null);
    } else {
      setPlayElapsed(0);
      setPlayingId(id);
    }
  };

  const toggleLike = (id: string) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, liked: !p.liked, likes: p.liked ? p.likes - 1 : p.likes + 1 }
          : p,
      ),
    );
  };

  const sendPostGift = (id: string) => {
    if ((user?.coins ?? 0) < 10) return;
    updateBalances(-10, 0);
    setPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, gifts: p.gifts + 1 } : p)),
    );
  };

  const deletePost = (id: string) => {
    if (playingId === id) setPlayingId(null);
    setPosts((prev) => prev.filter((p) => p.id !== id));
  };

  const publishPost = () => {
    const clean = draftText.trim();
    if (!clean) return;
    const name = user?.name || 'You';
    const newPost: MomentPost = {
      id: `m-${Date.now()}`,
      user: name,
      handle: `@${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'indigo'}`,
      avatar: user?.avatar || 'https://i.pravatar.cc/120?u=indigo-you',
      time: 'Just now',
      text: clean,
      imageUri: draftPhotoIdx !== null ? PHOTO_PRESETS[draftPhotoIdx] : undefined,
      likes: 1,
      liked: true,
      gifts: 0,
      commentsList: [],
      isVoice: draftVoice,
      duration: draftVoice ? '0:15' : undefined,
      durationSec: draftVoice ? 15 : undefined,
      isMine: true,
    };
    setPosts((prev) => [newPost, ...prev]);
    setDraftText('');
    setDraftVoice(false);
    setDraftPhotoIdx(null);
    setComposeOpen(false);
  };

  const addComment = () => {
    const text = commentDraft.trim();
    if (!text || !activeCommentPostId) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === activeCommentPostId
          ? {
              ...p,
              commentsList: [
                ...p.commentsList,
                { id: `c-${Date.now()}`, user: user?.name || 'You', text, time: 'Just now' },
              ],
            }
          : p,
      ),
    );
    setCommentDraft('');
  };

  const commentPost = posts.find((p) => p.id === activeCommentPostId) ?? null;

  return (
    <View style={styles.screen}>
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

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 30) }}
        >
          {visiblePosts.length === 0 ? (
            <View style={styles.emptyFeed}>
              <Text style={styles.emptyTitle}>No posts from people you follow yet</Text>
              <TouchableOpacity
                onPress={() => setFeedTab('For you')}
                style={styles.emptyBtn}
              >
                <Text style={styles.emptyBtnText}>Browse For you</Text>
              </TouchableOpacity>
            </View>
          ) : (
            visiblePosts.map((p) => {
              const isPlaying = playingId === p.id;
              const maxSec = p.durationSec ?? 20;
              const progressRatio = isPlaying ? Math.min(1, playElapsed / maxSec) : 0;
              const isFollowing = followingIds.includes(p.user);

              return (
                <View
                  key={p.id}
                  style={[styles.postContainer, { paddingHorizontal: horizontalPad }]}
                >
                  {/* 1. Account Row */}
                  <View style={styles.authorRow}>
                    <TouchableOpacity
                      style={[styles.avatarWrap, p.liveRoom && styles.avatarLiveRing]}
                      onPress={() => setViewedProfile({ name: p.user, avatar: p.avatar })}
                    >
                      <PostAvatar uri={p.avatar} name={p.user} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.authorMeta}
                      onPress={() => setViewedProfile({ name: p.user, avatar: p.avatar })}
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
                        onPress={() => deletePost(p.id)}
                        style={styles.deleteBtn}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel="Delete post"
                      >
                        <Trash2 size={14} color="#F87171" />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => toggleFollow(p.user)}
                        style={[styles.followBtn, isFollowing && styles.followingBtn]}
                      >
                        <Text style={[styles.followText, isFollowing && styles.followingText]}>
                          {isFollowing ? 'Following' : 'Follow'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* 2. Post Content Directly Under Account */}
                  <View style={[styles.postBody, isCompact && { paddingLeft: 0 }]}>
                    <Text style={styles.captionText}>{p.text}</Text>

                    {p.imageUri ? <PostPhoto uri={p.imageUri} photoHeight={photoHeight} /> : null}

                    {p.isVoice ? (
                      <TouchableOpacity
                        activeOpacity={0.86}
                        onPress={() => toggleVoicePlay(p.id)}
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
                          onPress={() => toggleLike(p.id)}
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
                          onPress={() => setActiveCommentPostId(p.id)}
                          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={`View comments, ${p.commentsList.length}`}
                        >
                          <MessageCircle size={16} color="#94A3B8" />
                          <Text style={styles.actionCount}>{p.commentsList.length}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.actionBtn}
                          onPress={() => sendPostGift(p.id)}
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
                          onPress={() =>
                            navigation.navigate('VoiceRoom', {
                              roomId: p.liveRoom!.roomId,
                              title: p.liveRoom!.title,
                              hostName: p.user,
                              category: p.liveRoom!.category,
                            })
                          }
                        >
                          <Radio size={11} color="#34D399" />
                          <Text style={styles.liveRoomText}>Live now</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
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
              <Text style={styles.modalTitle}>New Moment</Text>
              <TouchableOpacity
                onPress={() => setComposeOpen(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 12 }}
            >
              <TextInput
                value={draftText}
                onChangeText={setDraftText}
                placeholder="Share what's on your mind..."
                placeholderTextColor="#5C6478"
                multiline
                style={styles.draftInput}
              />

              {draftPhotoIdx !== null ? (
                <View style={styles.previewPhotoWrap}>
                  <Image
                    source={{ uri: PHOTO_PRESETS[draftPhotoIdx] }}
                    style={styles.previewPhoto}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    style={styles.removePhotoBtn}
                    onPress={() => setDraftPhotoIdx(null)}
                  >
                    <X size={13} color="#F8FAFC" />
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={styles.attachRow}>
                <TouchableOpacity
                  onPress={() =>
                    setDraftPhotoIdx((prev) =>
                      prev === null ? 0 : prev + 1 < PHOTO_PRESETS.length ? prev + 1 : null,
                    )
                  }
                  style={[styles.attachChip, draftPhotoIdx !== null && styles.attachChipActive]}
                >
                  <ImageIcon size={14} color={draftPhotoIdx !== null ? '#05060A' : '#CBD5E1'} />
                  <Text
                    style={[
                      styles.attachChipText,
                      draftPhotoIdx !== null && { color: '#05060A' },
                    ]}
                  >
                    {draftPhotoIdx !== null ? `Photo #${draftPhotoIdx + 1}` : 'Add photo'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setDraftVoice((v) => !v)}
                  style={[styles.attachChip, draftVoice && styles.attachChipActive]}
                >
                  <Mic size={14} color={draftVoice ? '#05060A' : '#CBD5E1'} />
                  <Text style={[styles.attachChipText, draftVoice && { color: '#05060A' }]}>
                    {draftVoice ? 'Voice 0:15' : 'Voice clip'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <TouchableOpacity onPress={publishPost} style={styles.publishBtn}>
              <Text style={styles.publishText}>Post</Text>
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
    width: 22,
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
  draftInput: {
    backgroundColor: '#171A26',
    color: '#F8FAFC',
    borderRadius: 14,
    padding: 13,
    minHeight: 96,
    textAlignVertical: 'top',
    fontSize: 14.5,
  },
  attachRow: { flexDirection: 'row', gap: 10 },
  attachChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#171A26',
    paddingVertical: 10,
    borderRadius: 12,
  },
  attachChipActive: { backgroundColor: '#F5D08A' },
  attachChipText: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '700' },
  publishBtn: {
    backgroundColor: '#F5D08A',
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    marginTop: 2,
  },
  publishText: { color: '#05060A', fontSize: 14, fontWeight: '800' },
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
