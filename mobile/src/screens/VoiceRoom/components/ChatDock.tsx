import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { ListChecks, Send } from 'lucide-react-native';
import { ChatMessage } from '../../../types';
import { FloatingParticle } from '../types';
import { QUICK_CHIPS, QUICK_REACTIONS } from '../constants';

interface ChatDockProps {
  messages: ChatMessage[];
  chatInput: string;
  setChatInput: (text: string) => void;
  onSendChat: (overrideText?: string) => void;
  onQuickReaction: (emoji: string) => void;
  onVoteTask: () => void;
  chatScrollRef: any;
  blockedUsers: string[];
  blockedUserIds: string[];
  user: any;
  equippedChatBubble?: string;
  chatAreaHeight?: number;
}

export const ChatDock = memo(function ChatDock({
  messages,
  chatInput,
  setChatInput,
  onSendChat,
  onQuickReaction,
  onVoteTask,
  chatScrollRef,
  blockedUsers,
  blockedUserIds,
  user,
  equippedChatBubble,
  chatAreaHeight,
}: ChatDockProps) {
  const isAtBottomRef = useRef(true);
  const prevCountRef = useRef(messages.length);
  const [hasNewMessages, setHasNewMessages] = useState(false);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      if (isAtBottomRef.current) {
        chatScrollRef.current?.scrollToEnd({ animated: true });
      } else {
        setHasNewMessages(true);
      }
    }
    prevCountRef.current = messages.length;
  }, [messages.length, chatScrollRef]);

  return (
    <>
      <View style={[styles.chatAreaWrap, chatAreaHeight ? { height: chatAreaHeight } : undefined]}>
        <ScrollView
          ref={chatScrollRef}
          style={styles.chatBox}
          contentContainerStyle={styles.chatContent}
          onScroll={(e) => {
            const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
            const atBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 24;
            isAtBottomRef.current = atBottom;
            if (atBottom && hasNewMessages) {
              setHasNewMessages(false);
            }
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => {
            if (isAtBottomRef.current) {
              chatScrollRef.current?.scrollToEnd({ animated: true });
            }
          }}
          showsVerticalScrollIndicator={false}
        >
          {messages
            .filter(
              (m) =>
                !blockedUsers.includes(m.user) &&
                !(m.userId && blockedUserIds.includes(m.userId)),
            )
            .map((m) => {
              const isOwnChat =
                m.kind === 'chat' &&
                ((m.userId && user?.id && m.userId === user.id) ||
                  (user?.name && m.user === user.name));
              const ownBubbleStyle =
                isOwnChat && equippedChatBubble !== 'default'
                  ? equippedChatBubble === 'gold'
                    ? { backgroundColor: 'rgba(245,208,138,0.16)', borderWidth: 1, borderColor: 'rgba(245,208,138,0.45)' }
                    : equippedChatBubble === 'neon'
                      ? { backgroundColor: 'rgba(129,140,248,0.18)', borderWidth: 1, borderColor: 'rgba(129,140,248,0.48)' }
                      : { backgroundColor: 'rgba(251,113,133,0.18)', borderWidth: 1, borderColor: 'rgba(251,113,133,0.48)' }
                  : undefined;
              return (
                <View
                  key={m.id}
                  style={[
                    styles.chatBubble,
                    m.kind === 'gift' && styles.chatBubbleGift,
                    m.kind === 'system' && styles.chatBubbleSys,
                    ownBubbleStyle,
                  ]}
                >
                  <Text style={styles.chatLine}>
                    {m.kind === 'chat' && m.pkTeam === 'red' ? (
                      <Text style={[styles.vipChatTag, { color: '#FB7185' }]}>[RED] </Text>
                    ) : m.kind === 'chat' && m.pkTeam === 'blue' ? (
                      <Text style={[styles.vipChatTag, { color: '#C084FC' }]}>[BLUE] </Text>
                    ) : null}
                    {m.kind === 'chat' && m.isHost ? (
                      <Text style={[styles.vipChatTag, { color: '#F5D08A' }]}>[HOST] </Text>
                    ) : null}
                    {m.vipBadge ? <Text style={styles.vipChatTag}>[{m.vipBadge}] </Text> : null}
                    <Text
                      style={[
                        styles.chatUser,
                        m.kind === 'gift' && { color: '#F5D08A' },
                        m.kind === 'system' && { color: '#34D399' },
                      ]}
                    >
                      {m.user}:{' '}
                    </Text>
                    {m.text}
                  </Text>
                </View>
              );
            })}
        </ScrollView>
        {hasNewMessages ? (
          <TouchableOpacity
            style={styles.newMsgPill}
            onPress={() => {
              isAtBottomRef.current = true;
              setHasNewMessages(false);
              chatScrollRef.current?.scrollToEnd({ animated: true });
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.newMsgText}>↓ New messages</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Quick Reaction & Chat Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.reactionBar}
        contentContainerStyle={styles.reactionBarContent}
      >
        {QUICK_REACTIONS.map((emoji) => (
          <TouchableOpacity
            key={emoji}
            style={styles.emojiBtn}
            onPress={() => onQuickReaction(emoji)}
          >
            <Text style={styles.emojiText}>{emoji}</Text>
          </TouchableOpacity>
        ))}
        {QUICK_CHIPS.map((chip) => (
          <TouchableOpacity
            key={chip}
            style={styles.quickChip}
            onPress={() => onSendChat(chip)}
          >
            <Text style={styles.quickChipText}>{chip}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.programChip} onPress={onVoteTask}>
          <ListChecks size={12} color="#F5D08A" />
          <Text style={styles.programChipText}>Vote Task</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Chat Input */}
      <View style={styles.chatInputRow}>
        <TextInput
          style={styles.input}
          placeholder="Say something..."
          placeholderTextColor="#64748B"
          value={chatInput}
          onChangeText={setChatInput}
          onSubmitEditing={() => onSendChat()}
          returnKeyType="send"
        />
        <TouchableOpacity
          style={styles.sendChatBtn}
          onPress={() => onSendChat()}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Send chat message"
        >
          <Send size={15} color="#05060A" />
        </TouchableOpacity>
      </View>
    </>
  );
});

const styles = StyleSheet.create({
  chatAreaWrap: {
    height: 120,
    marginTop: 6,
    position: 'relative',
  },
  newMsgPill: {
    position: 'absolute',
    right: 6,
    bottom: 4,
    backgroundColor: 'rgba(14, 11, 22, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.5)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  newMsgText: {
    color: '#F5D08A',
    fontSize: 10.5,
    fontWeight: '800',
  },
  chatBox: {
    flex: 1,
  },
  chatContent: {
    gap: 4,
    paddingRight: 8,
  },
  chatBubble: {
    backgroundColor: 'rgba(13, 9, 22, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    alignSelf: 'flex-start',
    maxWidth: '94%',
  },
  chatBubbleGift: {
    backgroundColor: 'rgba(40, 16, 34, 0.84)',
    borderColor: 'rgba(245, 208, 138, 0.45)',
    borderWidth: 1,
  },
  chatBubbleSys: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderWidth: 1,
  },
  chatLine: {
    color: '#F1F5F9',
    fontSize: 11.5,
    lineHeight: 16,
  },
  vipChatTag: {
    color: '#FDE047',
    fontWeight: '800',
    fontSize: 10,
  },
  chatUser: {
    fontWeight: '700',
    color: '#F5D08A',
  },
  reactionBar: {
    maxHeight: 28,
    marginTop: 4,
  },
  reactionBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emojiBtn: {
    backgroundColor: 'rgba(18, 11, 30, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.18)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  emojiText: {
    fontSize: 12,
  },
  quickChip: {
    backgroundColor: 'rgba(18, 11, 30, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.25)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  quickChipText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '600',
  },
  programChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 208, 138, 0.14)',
    borderColor: 'rgba(245, 208, 138, 0.42)',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  programChipText: {
    color: '#F5D08A',
    fontSize: 10,
    fontWeight: '700',
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 5,
    backgroundColor: 'rgba(16, 11, 28, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.24)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  input: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 12.5,
    paddingVertical: 4,
  },
  sendChatBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
