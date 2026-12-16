import React, { useState, useEffect } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Hand, Music, X } from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';
import { getSocket } from '../../../services/socket';
import { PublicProfileData } from '../../../components/UserProfileModal';
import {
  BGM_TRACKS,
  ROOM_WALLPAPERS,
  SFX_TRIGGERS,
} from '../constants';
import { ProgramItem, SeatInfo } from '../types';

export interface MicRequestItem {
  userId: string;
  userName: string;
  avatar: string;
  requestedAt?: number;
}

export interface RoomListenerItem {
  userId: string;
  userName: string;
  avatar: string;
  joinedAt?: number;
}

export interface RoomModalsProps {
  roomId: string;
  bottomInset: number;
  modalMaxH: number;
  themeCardWidth: number;
  isRoomHost: boolean;
  participantId: string;
  userName?: string;
  userAvatar?: string;
  stageDeckVisible: boolean;
  onCloseStageDeck: () => void;
  aiNoiseCancel: boolean;
  onToggleAiNoiseCancel: () => void;
  wallpaperIdx: number;
  onSelectWallpaper: (idx: number) => void;
  activeBgm: (typeof BGM_TRACKS)[number];
  onSelectBgm: (track: (typeof BGM_TRACKS)[number]) => void;
  onTriggerSfx: (label: string, emoji: string) => void;
  roomNotice?: string;
  onUpdateNotice?: (notice: string) => void;
  onLockAllSeats?: (locked: boolean) => void;
  micQueueVisible: boolean;
  onCloseMicQueue: () => void;
  micQueue: MicRequestItem[];
  onAcceptMicRequest: (requester: MicRequestItem) => void;
  programVisible: boolean;
  onCloseProgram: () => void;
  programs: ProgramItem[];
  votedProgramId: string | null;
  totalVotes: number;
  onVoteProgram: (id: string) => void;
  listenersVisible: boolean;
  onCloseListeners: () => void;
  liveListeners: number;
  listenersList: RoomListenerItem[];
  seats: SeatInfo[];
  onInviteListenerToMic: (listener: RoomListenerItem) => void;
  onOpenProfile: (profile: PublicProfileData) => void;
}

export function RoomModals({
  roomId,
  bottomInset,
  modalMaxH,
  themeCardWidth,
  isRoomHost,
  participantId,
  userName,
  userAvatar,
  stageDeckVisible,
  onCloseStageDeck,
  aiNoiseCancel,
  onToggleAiNoiseCancel,
  wallpaperIdx,
  onSelectWallpaper,
  activeBgm,
  onSelectBgm,
  onTriggerSfx,
  roomNotice = '',
  onUpdateNotice,
  onLockAllSeats,
  micQueueVisible,
  onCloseMicQueue,
  micQueue,
  onAcceptMicRequest,
  programVisible,
  onCloseProgram,
  programs,
  votedProgramId,
  totalVotes,
  onVoteProgram,
  listenersVisible,
  onCloseListeners,
  liveListeners,
  listenersList,
  seats,
  onInviteListenerToMic,
  onOpenProfile,
}: RoomModalsProps) {
  const sheetPadBottom = Math.max(bottomInset + 16, 22);
  const [noticeDraft, setNoticeDraft] = useState(roomNotice);

  useEffect(() => {
    setNoticeDraft(roomNotice);
  }, [roomNotice, stageDeckVisible]);

  return (
    <>
      {/* Room Stage Wallpaper + BGM / SFX Deck Modal */}
      <Modal
        visible={stageDeckVisible}
        transparent
        animationType="slide"
        onRequestClose={onCloseStageDeck}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.actionSheet, { paddingBottom: sheetPadBottom }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Music size={16} color="#F5D08A" />
                <Text style={styles.sheetTitle}>Stage &amp; Soundboard</Text>
              </View>
              <TouchableOpacity
                onPress={onCloseStageDeck}
                style={styles.sheetCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close room soundboard"
              >
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: modalMaxH }}
              contentContainerStyle={{ gap: 12 }}
            >
              <View style={{ gap: 8 }}>
                <Text style={styles.deckLabel}>AI Audio &amp; Noise Cancellation</Text>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={onToggleAiNoiseCancel}
                  style={[
                    styles.bgmChip,
                    aiNoiseCancel && styles.bgmChipActive,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                    },
                  ]}
                >
                  <Text style={[styles.bgmText, aiNoiseCancel && { color: '#05060A' }]}>
                    AI Noise Cancellation (Echo + Background Filter)
                  </Text>
                  <Text style={[styles.bgmText, aiNoiseCancel && { color: '#05060A' }]}>
                    {aiNoiseCancel ? 'ON ✓' : 'OFF'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={styles.deckLabel}>Room Theme</Text>
                <View style={styles.themeGrid}>
                  {ROOM_WALLPAPERS.map((wp, idx) => {
                    const active = wallpaperIdx === idx;
                    return (
                      <TouchableOpacity
                        key={wp.name}
                        style={[
                          styles.themeCard,
                          { width: themeCardWidth },
                          active && styles.themeCardActive,
                        ]}
                        onPress={() => {
                          onSelectWallpaper(idx);
                          getSocket().emit('room:theme', {
                            roomId,
                            themeId: wp.name,
                          });
                        }}
                      >
                        <LinearGradient colors={wp.colors} style={styles.themeSwatch} />
                        <Text style={styles.themeName} numberOfLines={1}>
                          {wp.name}
                        </Text>
                        {active ? <Check size={13} color="#F5D08A" /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={styles.deckLabel}>Background Music</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {BGM_TRACKS.map((track) => {
                    const active = activeBgm === track;
                    return (
                      <TouchableOpacity
                        key={track}
                        style={[styles.bgmChip, active && styles.bgmChipActive]}
                        onPress={() => onSelectBgm(track)}
                      >
                        <Text style={[styles.bgmText, active && { color: '#05060A' }]}>
                          {track}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={styles.deckLabel}>Sound Effects</Text>
                <View style={styles.sfxRow}>
                  {SFX_TRIGGERS.map((sfx) => (
                    <TouchableOpacity
                      key={sfx.label}
                      style={styles.sfxBtn}
                      onPress={() => onTriggerSfx(sfx.label, sfx.emoji)}
                    >
                      <Text style={styles.sfxEmoji}>{sfx.emoji}</Text>
                      <Text style={styles.sfxText}>{sfx.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {isRoomHost ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.deckLabel}>Host Seat Controls</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.bgmChip, { flex: 1, alignItems: 'center' }]}
                      onPress={() => onLockAllSeats?.(true)}
                    >
                      <Text style={styles.bgmText}>Lock Empty Seats</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.bgmChip, { flex: 1, alignItems: 'center' }]}
                      onPress={() => onLockAllSeats?.(false)}
                    >
                      <Text style={styles.bgmText}>Unlock All Seats</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.deckLabel, { marginTop: 4 }]}>Room Announcement</Text>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TextInput
                      value={noticeDraft}
                      onChangeText={setNoticeDraft}
                      placeholder="Welcome message or rules..."
                      placeholderTextColor="#64748B"
                      maxLength={140}
                      style={{
                        flex: 1,
                        backgroundColor: 'rgba(255,255,255,0.06)',
                        color: '#F8FAFC',
                        borderRadius: 10,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        fontSize: 12,
                      }}
                    />
                    <TouchableOpacity
                      style={[styles.bgmChip, styles.bgmChipActive]}
                      onPress={() => onUpdateNotice?.(noticeDraft.trim())}
                    >
                      <Text style={[styles.bgmText, { color: '#05060A' }]}>Save</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Mic Request Queue Modal */}
      <Modal
        visible={micQueueVisible}
        transparent
        animationType="slide"
        onRequestClose={onCloseMicQueue}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.actionSheet, { paddingBottom: sheetPadBottom }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTop}>
              <Text style={styles.sheetTitle}>Mic Queue ({micQueue.length})</Text>
              <TouchableOpacity
                onPress={onCloseMicQueue}
                style={styles.sheetCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close mic queue"
              >
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: modalMaxH }}
              contentContainerStyle={{ gap: 8 }}
            >
              {micQueue.length === 0 ? (
                <Text style={styles.emptyQueueText}>No one is waiting for the mic right now.</Text>
              ) : (
                micQueue.map((requester) => (
                  <View key={requester.userId} style={styles.listenerRow}>
                    <TouchableOpacity
                      style={styles.listenerInfo}
                      onPress={() => {
                        onCloseMicQueue();
                        onOpenProfile({
                          userId: requester.userId,
                          name: requester.userName,
                          avatar: requester.avatar,
                        });
                      }}
                    >
                      <View style={styles.listenerAv}>
                        <Text style={styles.listenerInitial}>
                          {requester.userName.charAt(0)}
                        </Text>
                      </View>
                      <View>
                        <Text style={styles.listenerName}>{requester.userName}</Text>
                        <Text style={{ color: '#94A3B8', fontSize: 11 }}>Waiting to speak</Text>
                      </View>
                    </TouchableOpacity>
                    {isRoomHost ? (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity
                          style={styles.dismissBtn}
                          onPress={() =>
                            getSocket().emit('mic:resolve', {
                              roomId,
                              targetUserId: requester.userId,
                              approve: false,
                            })
                          }
                        >
                          <Text style={styles.dismissBtnText}>Dismiss</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.inviteBtn}
                          onPress={() => onAcceptMicRequest(requester)}
                        >
                          <Text style={styles.inviteBtnText}>Accept</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ))
              )}
            </ScrollView>

            {!isRoomHost ? (
              <TouchableOpacity
                style={styles.requestSelfBtn}
                onPress={() => {
                  if (micQueue.some((item) => item.userId === participantId)) return;
                  getSocket().emit('mic:request', {
                    roomId,
                    userName: userName || 'Listener',
                    avatar: userAvatar || '',
                  });
                }}
              >
                <Hand size={14} color="#05060A" />
                <Text style={styles.requestSelfText}>
                  {micQueue.some((item) => item.userId === participantId)
                    ? 'Request Sent (Waiting...)'
                    : 'Raise Hand (Join Queue)'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Viewer Program List Modal */}
      <Modal
        visible={programVisible}
        transparent
        animationType="slide"
        onRequestClose={onCloseProgram}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.actionSheet, { paddingBottom: sheetPadBottom }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTop}>
              <Text style={styles.sheetTitle}>Vote Next Room Task</Text>
              <TouchableOpacity
                onPress={onCloseProgram}
                style={styles.sheetCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close task list"
              >
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: modalMaxH }}
              contentContainerStyle={{ gap: 8 }}
            >
              {programs.map((item) => {
                const voted = votedProgramId === item.id;
                const pct = Math.round((item.votes / totalVotes) * 100);
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => onVoteProgram(item.id)}
                    style={[styles.programRow, voted && styles.programRowActive]}
                  >
                    <View style={styles.programRowTop}>
                      <Text style={styles.actionBtnText}>{item.label}</Text>
                      <Text style={styles.programVotes}>
                        {item.votes} votes ({pct}%)
                      </Text>
                    </View>
                    <View style={styles.programTrack}>
                      <View style={[styles.programFill, { width: `${pct}%` as `${number}%` }]} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Room Listeners Modal */}
      <Modal
        visible={listenersVisible}
        transparent
        animationType="slide"
        onRequestClose={onCloseListeners}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.actionSheet, { paddingBottom: sheetPadBottom }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTop}>
              <Text style={styles.sheetTitle}>Listeners ({liveListeners} Online)</Text>
              <TouchableOpacity
                onPress={onCloseListeners}
                style={styles.sheetCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close listeners list"
              >
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: modalMaxH }}
              contentContainerStyle={{ gap: 8 }}
            >
              {listenersList.length === 0 ? (
                <Text style={styles.emptyQueueText}>No listeners connected right now.</Text>
              ) : (
                listenersList.map((listener) => {
                  const isSeated = seats.some((s) => s.userId && s.userId === listener.userId);
                  const canInvite =
                    isRoomHost && listener.userId !== participantId && !isSeated;
                  return (
                    <View key={listener.userId} style={styles.listenerRow}>
                      <TouchableOpacity
                        style={styles.listenerInfo}
                        onPress={() => {
                          onCloseListeners();
                          onOpenProfile({
                            userId: listener.userId,
                            name: listener.userName,
                            avatar: listener.avatar,
                          });
                        }}
                      >
                        <View style={styles.listenerAv}>
                          <Text style={styles.listenerInitial}>
                            {(listener.userName || 'G').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.listenerName}>{listener.userName}</Text>
                      </TouchableOpacity>
                      {isSeated ? (
                        <View style={[styles.inviteBtn, styles.invitedBtn]}>
                          <Text style={[styles.inviteBtnText, { color: '#05060A' }]}>
                            On Mic
                          </Text>
                        </View>
                      ) : canInvite ? (
                        <TouchableOpacity
                          onPress={() => onInviteListenerToMic(listener)}
                          style={styles.inviteBtn}
                        >
                          <Text style={styles.inviteBtnText}>+ Invite</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 15, 25, 0.85)',
    justifyContent: 'flex-end',
  },
  actionSheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  sheetTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '800' },
  sheetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#171A26',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 9,
  },
  themeCardActive: {
    borderColor: '#F5D08A',
    backgroundColor: 'rgba(245,208,138,0.1)',
  },
  themeSwatch: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  themeName: { color: '#F8FAFC', fontSize: 12, fontWeight: '700', flex: 1 },
  bgmChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#171A26',
  },
  bgmChipActive: { backgroundColor: '#F5D08A' },
  bgmText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  sfxRow: { flexDirection: 'row', gap: 8 },
  sfxBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#171A26',
  },
  sfxEmoji: { fontSize: 20 },
  sfxText: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '700' },
  emptyQueueText: { color: '#94A3B8', fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  dismissBtn: {
    backgroundColor: '#1F2433',
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
  },
  dismissBtnText: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '700' },
  requestSelfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F5D08A',
    paddingVertical: 12,
    borderRadius: 999,
    marginTop: 2,
  },
  requestSelfText: { color: '#05060A', fontSize: 13.5, fontWeight: '800' },
  actionBtnText: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  programRow: {
    backgroundColor: '#171A26',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    gap: 8,
  },
  programRowActive: {
    borderColor: '#F5D08A',
    backgroundColor: 'rgba(245,208,138,0.1)',
  },
  programRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  programVotes: { color: '#F5D08A', fontSize: 12, fontWeight: '800' },
  programTrack: { height: 6, backgroundColor: '#0D0F18', borderRadius: 3, overflow: 'hidden' },
  programFill: { height: '100%', backgroundColor: '#F5D08A', borderRadius: 3 },
  listenerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#171A26',
    padding: 12,
    borderRadius: 14,
  },
  listenerInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listenerAv: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(245,208,138,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenerInitial: { color: '#F5D08A', fontWeight: '800', fontSize: 14 },
  listenerName: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  inviteBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
  },
  invitedBtn: { backgroundColor: '#34D399' },
  inviteBtnText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
});
