import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Crown, Swords, Trophy, Video, Mic, Users, X, Clock } from 'lucide-react-native';
import { COLORS, GRADIENTS } from '../../../theme/tokens';
import { LinearGradient } from '../../../components/LinearGradient';
import { RoyalAvatarFrame } from '../../../components/RoyalAvatarFrame';
import { PKMode, PKOpponentSummary, PKRequestState } from '../../../types';
import { SeatInfo } from '../types';

interface Candidate {
  userId: string;
  userName: string;
  avatar: string;
  roleLabel: string;
}

interface PKModalsProps {
  pickerVisible: boolean;
  onClosePicker: () => void;
  seats: SeatInfo[];
  listenersList: { userId: string; userName: string; avatar: string }[];
  participantId: string;
  isVideoRoom: boolean;
  onSendRequest: (targetUserId: string, targetName: string, mode: PKMode) => void;

  pendingRequest: PKRequestState | null;
  onCancelRequest: () => void;
  onAcceptRequest: () => void;
  onRejectRequest: () => void;

  pkStatus: 'idle' | 'countdown' | 'running' | 'finished';
  countdownSeconds: number;
  hostName: string;
  opponentName: string;
  redScore: number;
  blueScore: number;
  winner: 'red' | 'blue' | 'draw' | null;
  resultDismissed: boolean;
  isRoomHost: boolean;
  lastOpponent: PKOpponentSummary | null;
  onRematch: () => void;
  onCloseResult: () => void;
}

function useExpirySeconds(expiresAt?: number): number {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!expiresAt) {
      setSec(0);
      return;
    }
    const tick = () => setSec(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [expiresAt]);
  return sec;
}

export function PKModals({
  pickerVisible,
  onClosePicker,
  seats,
  listenersList,
  participantId,
  isVideoRoom,
  onSendRequest,
  pendingRequest,
  onCancelRequest,
  onAcceptRequest,
  onRejectRequest,
  pkStatus,
  countdownSeconds,
  hostName,
  opponentName,
  redScore,
  blueScore,
  winner,
  resultDismissed,
  isRoomHost,
  lastOpponent,
  onRematch,
  onCloseResult,
}: PKModalsProps) {
  const [selectedMode, setSelectedMode] = useState<PKMode>(isVideoRoom ? 'video' : 'voice');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const requestSecondsLeft = useExpirySeconds(
    pendingRequest?.status === 'requested' ? pendingRequest.expiresAt : undefined,
  );

  useEffect(() => {
    if (pickerVisible) {
      setSelectedMode(isVideoRoom ? 'video' : 'voice');
      setSelectedUserId(null);
    }
  }, [pickerVisible, isVideoRoom]);

  const candidates = useMemo<Candidate[]>(() => {
    const map = new Map<string, Candidate>();
    for (const s of seats) {
      if (s.userId && s.userId !== participantId) {
        map.set(s.userId, {
          userId: s.userId,
          userName: s.userName || 'Participant',
          avatar: s.avatar || '',
          roleLabel: `Seat #${s.seatNo}`,
        });
      }
    }
    for (const l of listenersList) {
      if (l.userId && l.userId !== participantId && !map.has(l.userId)) {
        map.set(l.userId, {
          userId: l.userId,
          userName: l.userName || 'Listener',
          avatar: l.avatar || '',
          roleLabel: 'In Room',
        });
      }
    }
    return Array.from(map.values());
  }, [seats, listenersList, participantId]);

  const selectedCandidate = candidates.find((c) => c.userId === selectedUserId) ?? candidates[0] ?? null;
  const isOutgoing = Boolean(
    pendingRequest &&
      pendingRequest.status === 'requested' &&
      pendingRequest.challengerId === participantId,
  );
  const isIncoming = Boolean(
    pendingRequest &&
      pendingRequest.status === 'requested' &&
      pendingRequest.targetUserId === participantId,
  );

  const resultHeadline =
    winner === 'draw'
      ? 'PK Draw!'
      : winner === 'red'
        ? `${hostName} Wins!`
        : `${opponentName} Wins!`;

  return (
    <>
      {/* 1. Challenger Picker Modal */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType="slide"
        onRequestClose={onClosePicker}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <View style={styles.titleRow}>
                <Swords size={18} color={COLORS.goldSoft} />
                <Text style={styles.sheetTitle}>Start PK Battle</Text>
              </View>
              <TouchableOpacity onPress={onClosePicker} style={styles.closeBtn} accessibilityLabel="Close PK picker">
                <X size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>BATTLE MODE</Text>
            <View style={styles.modeRow}>
              {(['voice', 'video', 'fourway'] as PKMode[]).map((mode) => {
                const active = selectedMode === mode;
                const label = mode === 'voice' ? 'Voice PK' : mode === 'video' ? 'Video PK' : '4-Way';
                return (
                  <TouchableOpacity
                    key={mode}
                    onPress={() => setSelectedMode(mode)}
                    style={[styles.modeChip, active && styles.modeChipActive]}
                    activeOpacity={0.85}
                  >
                    {mode === 'voice' ? (
                      <Mic size={14} color={active ? '#05050A' : COLORS.goldSoft} />
                    ) : mode === 'video' ? (
                      <Video size={14} color={active ? '#05050A' : COLORS.goldSoft} />
                    ) : (
                      <Users size={14} color={active ? '#05050A' : COLORS.goldSoft} />
                    )}
                    <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>SELECT OPPONENT IN ROOM</Text>
            <ScrollView style={styles.candidateList} contentContainerStyle={{ gap: 8 }}>
              {candidates.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>No opponent in room yet</Text>
                  <Text style={styles.emptySub}>
                    Invite a friend or wait for another participant to join this room before sending a PK challenge.
                  </Text>
                </View>
              ) : (
                candidates.map((cand) => {
                  const chosen = selectedCandidate?.userId === cand.userId;
                  return (
                    <TouchableOpacity
                      key={cand.userId}
                      onPress={() => setSelectedUserId(cand.userId)}
                      style={[styles.candidateRow, chosen && styles.candidateRowActive]}
                      activeOpacity={0.85}
                    >
                      <RoyalAvatarFrame size={42} variant={chosen ? 'gold' : 'purple'}>
                        {cand.avatar ? (
                          <Image source={{ uri: cand.avatar }} style={{ width: 34, height: 34, borderRadius: 17 }} />
                        ) : (
                          <View style={styles.avatarFallbackSm}>
                            <Text style={styles.avatarFallbackText}>
                              {(cand.userName || 'P').charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </RoyalAvatarFrame>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.candidateName} numberOfLines={1}>{cand.userName}</Text>
                        <Text style={styles.candidateRole}>{cand.roleLabel}</Text>
                      </View>
                      <View style={[styles.radioOuter, chosen && styles.radioOuterActive]}>
                        {chosen ? <View style={styles.radioInner} /> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              disabled={!selectedCandidate}
              onPress={() => {
                if (selectedCandidate) {
                  onSendRequest(selectedCandidate.userId, selectedCandidate.userName, selectedMode);
                }
              }}
              activeOpacity={0.88}
              style={{ marginTop: 14, opacity: selectedCandidate ? 1 : 0.45 }}
            >
              <LinearGradient colors={GRADIENTS.goldHighlight} style={styles.primaryCta}>
                <Swords size={16} color="#05050A" />
                <Text style={styles.primaryCtaText}>
                  {selectedCandidate ? `Challenge ${selectedCandidate.userName}` : 'Waiting for Opponent'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 2. Outgoing PK Request Banner */}
      {isOutgoing && pendingRequest ? (
        <View style={styles.outgoingBanner}>
          <View style={styles.outgoingLeft}>
            <Swords size={16} color={COLORS.goldSoft} />
            <View style={{ flex: 1 }}>
              <Text style={styles.outgoingTitle} numberOfLines={1}>
                Challenging {pendingRequest.targetName}...
              </Text>
              <Text style={styles.outgoingSub}>
                Waiting for response • {requestSecondsLeft}s
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={onCancelRequest} style={styles.cancelChip}>
            <Text style={styles.cancelChipText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* 3. Incoming PK Request Modal */}
      <Modal
        visible={isIncoming}
        transparent
        animationType="fade"
        onRequestClose={onRejectRequest}
      >
        <View style={styles.backdropCenter}>
          <View style={styles.dialogCard}>
            <View style={styles.vsBadge}>
              <Swords size={18} color="#05050A" />
              <Text style={styles.vsBadgeText}>PK CHALLENGE</Text>
            </View>

            <View style={{ marginVertical: 14, alignItems: 'center' }}>
              <RoyalAvatarFrame size={76} variant="gold" showCrown>
                {pendingRequest?.challengerAvatar ? (
                  <Image
                    source={{ uri: pendingRequest.challengerAvatar }}
                    style={{ width: 62, height: 62, borderRadius: 31 }}
                  />
                ) : (
                  <View style={styles.avatarFallbackLg}>
                    <Text style={styles.avatarFallbackLgText}>
                      {(pendingRequest?.challengerName || 'H').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </RoyalAvatarFrame>
            </View>

            <Text style={styles.dialogTitle}>
              {pendingRequest?.challengerName || 'Host'} invites you to a PK Battle!
            </Text>
            <View style={styles.metaPill}>
              <Clock size={12} color={COLORS.goldSoft} />
              <Text style={styles.metaPillText}>
                {(pendingRequest?.mode || 'voice').toUpperCase()} MODE • {requestSecondsLeft}s left
              </Text>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity onPress={onRejectRequest} style={styles.declineBtn} activeOpacity={0.85}>
                <Text style={styles.declineBtnText}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onAcceptRequest} style={{ flex: 1 }} activeOpacity={0.88}>
                <LinearGradient colors={GRADIENTS.goldHighlight} style={styles.acceptBtn}>
                  <Text style={styles.acceptBtnText}>Accept PK</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 4. Synchronized 3-Second Countdown Overlay */}
      <Modal visible={pkStatus === 'countdown'} transparent animationType="fade">
        <View style={styles.backdropCenter}>
          <View style={styles.countdownCard}>
            <Text style={styles.countdownLabel}>PK BATTLE STARTING</Text>
            <Text style={styles.countdownMatchup}>
              {hostName}  VS  {opponentName}
            </Text>
            <View style={styles.countdownCircle}>
              <Text style={styles.countdownDigit}>{Math.max(1, countdownSeconds || 3)}</Text>
            </View>
            <Text style={styles.countdownHint}>Send gifts to your team to win!</Text>
          </View>
        </View>
      </Modal>

      {/* 5. Dedicated PK Result Modal */}
      <Modal
        visible={pkStatus === 'finished' && !resultDismissed}
        transparent
        animationType="fade"
        onRequestClose={onCloseResult}
      >
        <View style={styles.backdropCenter}>
          <View style={styles.dialogCard}>
            <View style={styles.trophyCircle}>
              {winner === 'draw' ? (
                <Swords size={28} color={COLORS.goldSoft} />
              ) : (
                <Trophy size={28} color={COLORS.goldSoft} />
              )}
            </View>

            <Text style={styles.resultTag}>PK BATTLE COMPLETE</Text>
            <Text style={styles.dialogTitle}>{resultHeadline}</Text>

            <View style={styles.scoreSummary}>
              <View style={styles.scoreCol}>
                <View style={styles.teamLabelRow}>
                  {winner === 'red' ? <Crown size={14} color={COLORS.goldSoft} /> : null}
                  <Text style={styles.teamName} numberOfLines={1}>{hostName}</Text>
                </View>
                <Text style={styles.teamScoreRed}>{redScore.toLocaleString()}</Text>
              </View>
              <Text style={styles.vsDivider}>VS</Text>
              <View style={styles.scoreCol}>
                <View style={styles.teamLabelRow}>
                  {winner === 'blue' ? <Crown size={14} color={COLORS.goldSoft} /> : null}
                  <Text style={styles.teamName} numberOfLines={1}>{opponentName}</Text>
                </View>
                <Text style={styles.teamScoreBlue}>{blueScore.toLocaleString()}</Text>
              </View>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity onPress={onCloseResult} style={styles.declineBtn} activeOpacity={0.85}>
                <Text style={styles.declineBtnText}>Return to Room</Text>
              </TouchableOpacity>
              {isRoomHost && lastOpponent ? (
                <TouchableOpacity onPress={onRematch} style={{ flex: 1 }} activeOpacity={0.88}>
                  <LinearGradient colors={GRADIENTS.goldHighlight} style={styles.acceptBtn}>
                    <Swords size={15} color="#05050A" />
                    <Text style={styles.acceptBtnText}>Rematch</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 5, 10, 0.78)',
    justifyContent: 'flex-end',
  },
  backdropCenter: {
    flex: 1,
    backgroundColor: 'rgba(5, 5, 10, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheetCard: {
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.goldBorder,
    padding: 18,
    maxHeight: '78%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    color: COLORS.goldSoft,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 4,
  },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  modeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  modeChipActive: {
    backgroundColor: COLORS.goldSoft,
    borderColor: COLORS.gold,
  },
  modeChipText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  modeChipTextActive: { color: '#05050A' },
  candidateList: { maxHeight: 240 },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  candidateRowActive: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.surfacePurple,
  },
  candidateName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  candidateRole: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: COLORS.goldSoft },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.goldSoft },
  emptyBox: {
    padding: 20,
    borderRadius: 14,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: 'center',
  },
  emptyTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700', marginBottom: 4 },
  emptySub: { color: COLORS.textSecondary, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  primaryCta: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: { color: '#05050A', fontSize: 15, fontWeight: '800' },
  outgoingBanner: {
    position: 'absolute',
    top: 112,
    left: 16,
    right: 16,
    zIndex: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfacePurple,
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  outgoingLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  outgoingTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  outgoingSub: { color: COLORS.goldSoft, fontSize: 11, marginTop: 2 },
  cancelChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceBurgundy,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.45)',
  },
  cancelChipText: { color: '#FCA5A5', fontSize: 12, fontWeight: '700' },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.bgCard,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
    padding: 20,
    alignItems: 'center',
  },
  vsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  vsBadgeText: { color: '#05050A', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  dialogTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.surfacePurple,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  metaPillText: { color: COLORS.goldSoft, fontSize: 11, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 18, width: '100%' },
  declineBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineBtnText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '700' },
  acceptBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  acceptBtnText: { color: '#05050A', fontSize: 14, fontWeight: '800' },
  countdownCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: COLORS.surfacePurple,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    padding: 24,
    alignItems: 'center',
  },
  countdownLabel: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  countdownMatchup: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  countdownCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 3,
    borderColor: COLORS.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 16,
  },
  countdownDigit: { color: COLORS.goldBright, fontSize: 42, fontWeight: '900' },
  countdownHint: { color: COLORS.textSecondary, fontSize: 12 },
  trophyCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.surfacePurple,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  resultTag: { color: COLORS.goldSoft, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  scoreSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
  },
  scoreCol: { flex: 1, alignItems: 'center' },
  teamLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  teamName: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', maxWidth: 100 },
  teamScoreRed: { color: '#FB7185', fontSize: 20, fontWeight: '900', marginTop: 4 },
  teamScoreBlue: { color: '#C084FC', fontSize: 20, fontWeight: '900', marginTop: 4 },
  vsDivider: { color: COLORS.goldSoft, fontSize: 13, fontWeight: '900', marginHorizontal: 8 },
  avatarFallbackSm: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfacePurple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { color: COLORS.goldSoft, fontSize: 14, fontWeight: '800' },
  avatarFallbackLg: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.surfacePurple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackLgText: { color: COLORS.goldSoft, fontSize: 24, fontWeight: '900' },
});
