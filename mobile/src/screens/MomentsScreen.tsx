import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Image,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../components/LinearGradient';
import { Heart, Mic, MessageCircle, Plus, AudioWaveform, X, Send, Trash2 } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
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
  avatar: string;
  time: string;
  text: string;
  likes: number;
  liked?: boolean;
  commentsList: PostComment[];
  isVoice: boolean;
  duration?: string;
  durationSec?: number;
  isMine?: boolean;
}

const INITIAL_POSTS: MomentPost[] = [
  {
    id: 'm1',
    user: 'Aarav',
    avatar: 'https://i.pravatar.cc/120?u=indigo-aarav',
    time: '4m ago',
    text: 'Late night Bollywood karaoke with the squad — drop into Room 101!',
    likes: 42,
    commentsList: [
      { id: 'c1', user: 'Ananya', text: 'Joining in 2 mins!', time: '3m' },
      { id: 'c2', user: 'Kabir', text: 'Save seat #3 for me', time: '1m' },
    ],
    isVoice: true,
    duration: '0:24',
    durationSec: 24,
  },
  {
    id: 'm2',
    user: 'Simran',
    avatar: 'https://i.pravatar.cc/120?u=indigo-simran',
    time: '19m ago',
    text: 'Won 10x on Greedy game tonight! Punjabi room is on fire.',
    likes: 18,
    commentsList: [{ id: 'c3', user: 'Riya', text: 'Congrats! Send some luck here', time: '10m' }],
    isVoice: false,
  },
  {
    id: 'm3',
    user: 'Kabir',
    avatar: 'https://i.pravatar.cc/120?u=indigo-kabir',
    time: '42m ago',
    text: 'Last-second 2x buff PK battle comeback was insane!',
    likes: 57,
    commentsList: [{ id: 'c4', user: 'Aarav', text: 'Best PK of the week!', time: '30m' }],
    isVoice: true,
    duration: '0:18',
    durationSec: 18,
  },
  {
    id: 'm4',
    user: 'Riya',
    avatar: 'https://i.pravatar.cc/120?u=indigo-riya',
    time: '1h ago',
    text: 'Shayari & chill chai session starting at 10 PM.',
    likes: 25,
    commentsList: [],
    isVoice: false,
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

export default function MomentsScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, followingIds, toggleFollow } = useAppStore();

  const [posts, setPosts] = useState<MomentPost[]>(INITIAL_POSTS);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playElapsed, setPlayElapsed] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftVoice, setDraftVoice] = useState(false);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);

  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : width < 360 ? 12 : 16;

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

  const deletePost = (id: string) => {
    if (playingId === id) setPlayingId(null);
    setPosts((prev) => prev.filter((p) => p.id !== id));
  };

  const publishPost = () => {
    const clean = draftText.trim();
    if (!clean) return;
    const newPost: MomentPost = {
      id: `m-${Date.now()}`,
      user: user?.name || 'You',
      avatar: 'https://i.pravatar.cc/120?u=indigo-you',
      time: 'Just now',
      text: clean,
      likes: 1,
      liked: true,
      commentsList: [],
      isVoice: draftVoice,
      duration: draftVoice ? '0:15' : undefined,
      durationSec: draftVoice ? 15 : undefined,
      isMine: true,
    };
    setPosts((prev) => [newPost, ...prev]);
    setDraftText('');
    setDraftVoice(false);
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
      <View
        style={[
          styles.shell,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingHorizontal: horizontalPad,
          },
        ]}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.header}>Moments</Text>
            <Text style={styles.subHeader}>Voice clips &amp; room highlights</Text>
          </View>
          <TouchableOpacity activeOpacity={0.9} onPress={() => setComposeOpen(true)}>
            <LinearGradient
              colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.postBtn}
            >
              <Plus size={15} color="#FFFFFF" />
              <Text style={styles.postBtnText}>Post</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 30), gap: 12 }}
        >
          {posts.map((p) => {
            const isPlaying = playingId === p.id;
            const maxSec = p.durationSec ?? 20;
            const pct = isPlaying ? Math.min(100, Math.max(12, Math.round((playElapsed / maxSec) * 100))) : 28;
            const isFollowing = followingIds.includes(p.user);
            return (
              <View key={p.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <TouchableOpacity
                    style={styles.avatar}
                    onPress={() => setViewedProfile({ name: p.user, avatar: p.avatar })}
                  >
                    <PostAvatar uri={p.avatar} name={p.user} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => setViewedProfile({ name: p.user, avatar: p.avatar })}
                  >
                    <Text style={styles.userName}>{p.user}</Text>
                    <Text style={styles.timeText}>{p.time}</Text>
                  </TouchableOpacity>
                  {p.isMine ? (
                    <TouchableOpacity
                      onPress={() => deletePost(p.id)}
                      style={styles.deletePostBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel="Delete post"
                    >
                      <Trash2 size={14} color="#F87171" />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => toggleFollow(p.user)}
                      style={[styles.followChip, isFollowing && styles.followingChip]}
                    >
                      <Text style={styles.followChipText}>
                        {isFollowing ? 'Following' : '+ Follow'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {p.isVoice ? (
                    <View style={styles.voiceBadge}>
                      <Mic size={11} color={COLORS.emerald} />
                      <Text style={styles.voiceBadgeText}>Voice</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.cardText}>{p.text}</Text>

                {p.isVoice ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => toggleVoicePlay(p.id)}
                    style={[styles.voicePlayer, isPlaying && styles.voicePlayerActive]}
                  >
                    <AudioWaveform size={18} color={isPlaying ? COLORS.gold : COLORS.accentIndigoGlow} />
                    <View style={styles.waveTrack}>
                      <View style={[styles.waveFill, { width: `${pct}%` as `${number}%` }]} />
                    </View>
                    <Text style={[styles.durationText, isPlaying && { color: COLORS.gold }]}>
                      {isPlaying
                        ? `0:${String(playElapsed).padStart(2, '0')} / ${p.duration ?? '0:20'}`
                        : p.duration ?? '0:20'}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.actionPill}
                    onPress={() => toggleLike(p.id)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={p.liked ? `Unlike post, ${p.likes} likes` : `Like post, ${p.likes} likes`}
                  >
                    <Heart
                      size={15}
                      color={p.liked ? COLORS.accentMagenta : COLORS.textSecondary}
                      fill={p.liked ? COLORS.accentMagenta : 'transparent'}
                    />
                    <Text style={[styles.actionText, p.liked && { color: COLORS.accentMagenta }]}>
                      {p.likes}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionPill}
                    onPress={() => setActiveCommentPostId(p.id)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={`View comments, ${p.commentsList.length}`}
                  >
                    <MessageCircle size={15} color={COLORS.textSecondary} />
                    <Text style={styles.actionText}>{p.commentsList.length}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* Compose Moment Modal */}
      <Modal visible={composeOpen} transparent animationType="slide" onRequestClose={() => setComposeOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Share a Moment</Text>
              <TouchableOpacity
                onPress={() => setComposeOpen(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close compose modal"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <TextInput
              value={draftText}
              onChangeText={setDraftText}
              placeholder="What's happening in your room?"
              placeholderTextColor={COLORS.textSecondary}
              multiline
              style={styles.draftInput}
            />
            <TouchableOpacity
              onPress={() => setDraftVoice((v) => !v)}
              style={[styles.voiceToggle, draftVoice && styles.voiceToggleActive]}
            >
              <Mic size={15} color={draftVoice ? COLORS.emerald : COLORS.textSecondary} />
              <Text style={[styles.voiceToggleText, draftVoice && { color: COLORS.emerald }]}>
                {draftVoice ? 'Voice Note Attached (0:15)' : 'Attach 15s Voice Clip'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={publishPost} style={styles.publishBtn}>
              <Text style={styles.publishText}>Publish Moment</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Interactive Comments Modal */}
      <Modal
        visible={!!commentPost}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveCommentPostId(null)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxHeight: '72%', paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
            {commentPost ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>
                    Comments ({commentPost.commentsList.length})
                  </Text>
                  <TouchableOpacity
                    onPress={() => setActiveCommentPostId(null)}
                    style={styles.closeBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel="Close comments"
                  >
                    <X size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 8 }}>
                  {commentPost.commentsList.length === 0 ? (
                    <Text style={styles.emptyComments}>No comments yet. Be the first to reply!</Text>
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
                    placeholder="Write a comment..."
                    placeholderTextColor={COLORS.textSecondary}
                    onSubmitEditing={addComment}
                    style={styles.commentInput}
                  />
                  <TouchableOpacity
                    style={styles.commentSendBtn}
                    onPress={addComment}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Send comment"
                  >
                    <Send size={15} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </View>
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
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  shell: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  subHeader: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  postBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.full },
  postBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.bgCard,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(99,102,241,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: COLORS.accentIndigoGlow, fontWeight: '800', fontSize: 17 },
  userName: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  timeText: { color: COLORS.textSecondary, fontSize: 11, marginTop: 1 },
  voiceBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(16,185,129,0.14)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.full },
  voiceBadgeText: { color: COLORS.emerald, fontSize: 10.5, fontWeight: '700' },
  cardText: { color: COLORS.textPrimary, fontSize: 13.5, lineHeight: 19 },
  voicePlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.full,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  voicePlayerActive: { borderColor: COLORS.gold },
  waveTrack: { flex: 1, height: 5, backgroundColor: '#2C303B', borderRadius: 3, overflow: 'hidden' },
  waveFill: { height: '100%', backgroundColor: COLORS.accentIndigoGlow, borderRadius: 3 },
  durationText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingTop: 2 },
  actionPill: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  draftInput: {
    backgroundColor: COLORS.bgPrimary,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    minHeight: 90,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  voiceToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    padding: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  voiceToggleActive: { borderColor: COLORS.emerald, backgroundColor: 'rgba(16,185,129,0.12)' },
  voiceToggleText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  publishBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 13, borderRadius: RADIUS.full, alignItems: 'center' },
  publishText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  followChip: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  followingChip: { backgroundColor: 'rgba(255,255,255,0.12)' },
  followChipText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  deletePostBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(186,26,26,0.14)', alignItems: 'center', justifyContent: 'center' },
  emptyComments: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 18 },
  commentItem: { backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.md, padding: 10, gap: 4 },
  commentTop: { flexDirection: 'row', justifyContent: 'space-between' },
  commentUser: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '800' },
  commentTime: { color: COLORS.textSecondary, fontSize: 10.5 },
  commentText: { color: COLORS.textPrimary, fontSize: 13 },
  commentInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  commentInput: { flex: 1, backgroundColor: COLORS.bgPrimary, color: COLORS.textPrimary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle, fontSize: 13 },
  commentSendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
});
