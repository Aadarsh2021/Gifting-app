import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Image,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, Send, X, Volume2, VolumeX, Radio, Mic, MicOff, PhoneOff, Plus } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';

interface DmMessage {
  id: string;
  fromMe: boolean;
  text: string;
  time: string;
}

interface ChatThread {
  id: string;
  name: string;
  badge: string;
  avatar: string;
  online: boolean;
  unread: number;
  time: string;
  messages: DmMessage[];
}

const INITIAL_THREADS: ChatThread[] = [
  {
    id: 't1',
    name: 'Ananya',
    badge: 'VIP 4',
    avatar: 'https://i.pravatar.cc/120?u=indigo-riya',
    online: true,
    unread: 2,
    time: '2m',
    messages: [
      { id: 'm1', fromMe: false, text: 'Join Bollywood Jam — 15 seats open!', time: '2:12 PM' },
      { id: 'm2', fromMe: false, text: 'Need a co-host for tonight PK!', time: '2:14 PM' },
    ],
  },
  {
    id: 't2',
    name: 'Kabir',
    badge: 'Family Leader',
    avatar: 'https://i.pravatar.cc/120?u=indigo-kabir',
    online: true,
    unread: 1,
    time: '14m',
    messages: [
      { id: 'm3', fromMe: false, text: 'Ready for 1v1 PK tonight at 9 PM?', time: '2:00 PM' },
    ],
  },
  {
    id: 't3',
    name: 'Simran',
    badge: 'Game Host',
    avatar: 'https://i.pravatar.cc/120?u=indigo-simran',
    online: false,
    unread: 0,
    time: '1h',
    messages: [
      { id: 'm4', fromMe: true, text: 'Great Ludo + Greedy session!', time: '1:05 PM' },
      { id: 'm5', fromMe: false, text: 'Same time tomorrow!', time: '1:10 PM' },
    ],
  },
];

function ThreadAvatar({ uri, name }: { uri: string; name: string }) {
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

const QUICK_REPLIES = ['Join Room?', 'Ready for PK!', 'GG!'];
const NEW_CONTACTS = [
  { name: 'Riya', badge: 'Shayari Host', avatar: 'https://i.pravatar.cc/120?u=indigo-riya2' },
  { name: 'Aarav', badge: 'VIP 6', avatar: 'https://i.pravatar.cc/120?u=indigo-aarav' },
  { name: 'Meera', badge: 'Singer', avatar: 'https://i.pravatar.cc/120?u=indigo-meera' },
];

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [threads, setThreads] = useState<ChatThread[]>(INITIAL_THREADS);
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);

  // 1v1 VoIP Call State
  const [callTarget, setCallTarget] = useState<ChatThread | null>(null);
  const [callState, setCallState] = useState<'ringing' | 'connected'>('ringing');
  const [callSeconds, setCallSeconds] = useState(0);
  const [callMuted, setCallMuted] = useState(false);
  const [callSpeaker, setCallSpeaker] = useState(true);
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const horizontalPad = width >= 600 ? 24 : width < 360 ? 12 : 16;

  useEffect(() => {
    return () => {
      if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!callTarget) return;
    setCallState('ringing');
    setCallSeconds(0);
    const ringTimer = setTimeout(() => setCallState('connected'), 1100);
    return () => clearTimeout(ringTimer);
  }, [callTarget]);

  useEffect(() => {
    if (!callTarget || callState !== 'connected') return;
    const tick = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, [callTarget, callState]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.badge.toLowerCase().includes(q),
    );
  }, [threads, query]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? null,
    [threads, activeId],
  );

  const openThread = (id: string) => {
    setActiveId(id);
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unread: 0 } : t)));
  };

  const startThreadWith = (contact: { name: string; badge: string; avatar: string }) => {
    const existing = threads.find((t) => t.name === contact.name);
    if (existing) {
      setNewChatOpen(false);
      openThread(existing.id);
      return;
    }
    const id = `t-${Date.now()}`;
    const created: ChatThread = {
      id,
      name: contact.name,
      badge: contact.badge,
      avatar: contact.avatar,
      online: true,
      unread: 0,
      time: 'Now',
      messages: [
        { id: `m-${Date.now()}`, fromMe: false, text: `Hey! Up for a voice room or 1v1 PK?`, time: 'Now' },
      ],
    };
    setThreads((prev) => [created, ...prev]);
    setNewChatOpen(false);
    setActiveId(id);
  };

  const sendDm = (overrideText?: string) => {
    const text = (overrideText ?? draft).trim();
    if (!text || !activeThread) return;
    const threadId = activeThread.id;
    const msg: DmMessage = {
      id: `dm-${Date.now()}`,
      fromMe: true,
      text,
      time: 'Now',
    };
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? { ...t, time: 'Now', messages: [...t.messages, msg] }
          : t,
      ),
    );
    if (!overrideText) setDraft('');

    if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    replyTimerRef.current = setTimeout(() => {
      replyTimerRef.current = null;
      const replies = [
        'Sounds good! Jumping on the mic now.',
        'Awesome, send me the room invite!',
        'Let’s go! Ready for 2x buff!',
      ];
      const reply = replies[Math.floor(Math.random() * replies.length)];
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                time: 'Now',
                messages: [
                  ...t.messages,
                  { id: `rx-${Date.now()}`, fromMe: false, text: reply, time: 'Now' },
                ],
              }
            : t,
        ),
      );
    }, 900);
  };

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
          <Text style={styles.chatHeader}>Messages &amp; 1v1 VoIP</Text>
          <View style={styles.headerActions}>
            <View style={styles.onlineChip}>
              <View style={styles.greenDot} />
              <Text style={styles.onlineChipText}>Online</Text>
            </View>
            <TouchableOpacity
              style={styles.newChatBtn}
              onPress={() => setNewChatOpen(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Start new chat"
            >
              <Plus size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Search size={14} color={COLORS.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search friends or family leaders..."
            placeholderTextColor={COLORS.textSecondary}
            style={styles.searchInput}
          />
          {query ? (
            <TouchableOpacity
              onPress={() => setQuery('')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <X size={14} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 30), gap: 10 }}
        >
          {filtered.map((t) => {
            const lastMsg = t.messages[t.messages.length - 1];
            return (
              <TouchableOpacity
                key={t.id}
                activeOpacity={0.85}
                style={styles.chatCard}
                onPress={() => openThread(t.id)}
              >
                <View style={styles.avatarWrap}>
                  <View style={styles.avatar}>
                    <ThreadAvatar uri={t.avatar} name={t.name} />
                  </View>
                  {t.online ? <View style={styles.statusDot} /> : null}
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.chatName}>{t.name}</Text>
                    <View style={styles.badgePill}>
                      <Text style={styles.badgeText}>{t.badge}</Text>
                    </View>
                  </View>
                  <Text style={styles.chatPreview} numberOfLines={1}>
                    {lastMsg?.fromMe ? `You: ${lastMsg.text}` : lastMsg?.text}
                  </Text>
                </View>

                <View style={styles.rightCol}>
                  <Text style={styles.chatTime}>{t.time}</Text>
                  {t.unread > 0 ? (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadText}>{t.unread}</Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 1v1 DM & VoIP Call Sheet */}
      <Modal
        visible={!!activeThread}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveId(null)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
            {activeThread ? (
              <>
                <View style={styles.dmHeader}>
                  <TouchableOpacity
                    style={styles.dmLeft}
                    onPress={() => {
                      const profile = { name: activeThread.name, avatar: activeThread.avatar };
                      setActiveId(null);
                      setViewedProfile(profile);
                    }}
                  >
                    <View style={styles.avatarSmall}>
                      <ThreadAvatar uri={activeThread.avatar} name={activeThread.name} />
                    </View>
                    <View>
                      <Text style={styles.dmName}>{activeThread.name}</Text>
                      <Text style={styles.dmStatus}>
                        {activeThread.online ? 'Active now • Tap to view profile' : 'Last seen recently'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <View style={styles.dmActions}>
                    <TouchableOpacity
                      style={styles.voipBtn}
                      onPress={() => {
                        const target = activeThread;
                        setActiveId(null);
                        setCallTarget(target);
                      }}
                    >
                      <Radio size={14} color={COLORS.bgPrimary} />
                      <Text style={styles.voipText}>Call</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setActiveId(null)}
                      style={styles.closeBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel="Close chat"
                    >
                      <X size={16} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView style={styles.dmList} contentContainerStyle={{ gap: 8 }}>
                  {activeThread.messages.map((m) => (
                    <View
                      key={m.id}
                      style={[styles.bubble, m.fromMe ? styles.bubbleMe : styles.bubbleThem]}
                    >
                      <Text style={styles.bubbleText}>{m.text}</Text>
                      <Text style={styles.bubbleTime}>{m.time}</Text>
                    </View>
                  ))}
                </ScrollView>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickReplyRow}>
                  {QUICK_REPLIES.map((qr) => (
                    <TouchableOpacity key={qr} style={styles.quickChip} onPress={() => sendDm(qr)}>
                      <Text style={styles.quickChipText}>{qr}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View style={styles.dmInputRow}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={`Message ${activeThread.name}...`}
                    placeholderTextColor={COLORS.textSecondary}
                    onSubmitEditing={() => sendDm()}
                    style={styles.dmInput}
                  />
                  <TouchableOpacity
                    style={styles.sendBtn}
                    onPress={() => sendDm()}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Send message"
                  >
                    <Send size={15} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* New Chat Contact Picker Modal */}
      <Modal visible={newChatOpen} transparent animationType="slide" onRequestClose={() => setNewChatOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.newChatSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
            <View style={styles.dmHeader}>
              <Text style={styles.dmName}>Start New Chat</Text>
              <TouchableOpacity
                onPress={() => setNewChatOpen(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close new chat"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            {NEW_CONTACTS.map((c) => (
              <TouchableOpacity key={c.name} style={styles.chatCard} onPress={() => startThreadWith(c)}>
                <View style={styles.avatar}>
                  <ThreadAvatar uri={c.avatar} name={c.name} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.chatName}>{c.name}</Text>
                  <Text style={styles.chatPreview}>{c.badge} • Tap to message</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Interactive 1v1 VoIP Call Modal */}
      <Modal visible={!!callTarget} transparent animationType="fade" onRequestClose={() => setCallTarget(null)}>
        <View style={styles.callOverlay}>
          {callTarget ? (
            <View style={[styles.callCard, { paddingBottom: Math.max(insets.bottom + 24, 32) }]}>
              <Text style={styles.callTag}>INDIGO HD 1v1 VOIP</Text>
              <View style={styles.callAvatar}>
                <ThreadAvatar uri={callTarget.avatar} name={callTarget.name} />
              </View>
              <Text style={styles.callName}>{callTarget.name}</Text>
              <Text style={styles.callStatus}>
                {callState === 'ringing'
                  ? 'Ringing...'
                  : `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')} • Encrypted`}
              </Text>

              <View style={styles.callControls}>
                <TouchableOpacity
                  style={[styles.callCtrlBtn, callMuted && styles.callCtrlActive]}
                  onPress={() => setCallMuted((m) => !m)}
                >
                  {callMuted ? <MicOff size={20} color="#FFFFFF" /> : <Mic size={20} color="#FFFFFF" />}
                  <Text style={styles.callCtrlLabel}>{callMuted ? 'Muted' : 'Mic'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.callCtrlBtn, callSpeaker && styles.callCtrlActive]}
                  onPress={() => setCallSpeaker((s) => !s)}
                >
                  {callSpeaker ? <Volume2 size={20} color="#FFFFFF" /> : <VolumeX size={20} color="#FFFFFF" />}
                  <Text style={styles.callCtrlLabel}>{callSpeaker ? 'Speaker' : 'Earpiece'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.callCtrlBtn, styles.hangupBtn]}
                  onPress={() => setCallTarget(null)}
                >
                  <PhoneOff size={20} color="#FFFFFF" />
                  <Text style={styles.callCtrlLabel}>End</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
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
  shell: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chatHeader: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  onlineChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(16,185,129,0.14)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  greenDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.emerald },
  onlineChipText: { color: COLORS.emerald, fontSize: 11, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13, padding: 0 },
  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bgCard,
    padding: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  avatarWrap: { width: 46, height: 46 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 16 },
  statusDot: { position: 'absolute', bottom: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.emerald, borderWidth: 2, borderColor: COLORS.bgCard },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatName: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 14.5 },
  badgePill: { backgroundColor: 'rgba(245,158,11,0.16)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  badgeText: { color: COLORS.gold, fontSize: 10, fontWeight: '800' },
  chatPreview: { color: COLORS.textSecondary, fontSize: 12.5, marginTop: 3 },
  rightCol: { alignItems: 'flex-end', gap: 6 },
  chatTime: { color: COLORS.textSecondary, fontSize: 11 },
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.accentMagenta, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    height: '76%',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 12,
  },
  dmHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)', paddingBottom: 10 },
  dmLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarSmall: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.accentIndigo, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  dmName: { color: COLORS.textPrimary, fontSize: 15.5, fontWeight: '800' },
  dmStatus: { color: COLORS.emerald, fontSize: 11 },
  dmActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  voipBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.emerald, paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.full },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  dmList: { flex: 1 },
  bubble: { maxWidth: '80%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.md, gap: 2 },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: COLORS.accentIndigo },
  bubbleThem: { alignSelf: 'flex-start', backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  bubbleText: { color: '#FFFFFF', fontSize: 13.5 },
  bubbleTime: { color: 'rgba(255,255,255,0.6)', fontSize: 10, alignSelf: 'flex-end' },
  dmInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dmInput: { flex: 1, backgroundColor: COLORS.bgPrimary, color: COLORS.textPrimary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle, fontSize: 13 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.accentMagenta, alignItems: 'center', justifyContent: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  newChatBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  voipText: { color: COLORS.bgPrimary, fontSize: 11.5, fontWeight: '800' },
  quickReplyRow: { gap: 8, paddingVertical: 2 },
  quickChip: { backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: 'rgba(99,102,241,0.4)', borderRadius: RADIUS.full, paddingHorizontal: 12, paddingVertical: 6 },
  quickChipText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '600' },
  newChatSheet: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: COLORS.bgCard, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, gap: 10 },
  callOverlay: { flex: 1, backgroundColor: 'rgba(6,8,16,0.95)', justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  callCard: { width: '100%', maxWidth: 380, backgroundColor: COLORS.bgCard, borderRadius: 24, padding: SPACING.xl, alignItems: 'center', gap: 14, borderWidth: 1, borderColor: 'rgba(99,102,241,0.35)' },
  callTag: { color: COLORS.emerald, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  callAvatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: COLORS.accentIndigo, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: COLORS.emerald },
  callName: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  callStatus: { color: COLORS.textSecondary, fontSize: 13.5, fontWeight: '600' },
  callControls: { flexDirection: 'row', gap: 16, marginTop: 12 },
  callCtrlBtn: { width: 68, height: 68, borderRadius: 34, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  callCtrlActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  hangupBtn: { backgroundColor: COLORS.danger, borderColor: COLORS.danger },
  callCtrlLabel: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },
});
