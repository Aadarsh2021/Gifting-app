import React, { memo, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Crown, Flame, Flag, Palette, ListChecks, Users, X, Music, Star, MoreVertical, Shield } from 'lucide-react-native';
import SeatAvatar from './SeatAvatar';
import { SEAT_AVATARS } from '../constants';
import { LinearGradient } from '../../../components/LinearGradient';
import { COLORS } from '../../../theme/tokens';

interface RoomTopBarProps {
  title: string;
  roomId: string;
  hostName: string;
  hostUserId?: string;
  hostAvatar?: string;
  hostSpeaking?: boolean;
  isRoomHost: boolean;
  isGameRoom?: boolean;
  category?: string;
  language?: string;
  isFamilyOnly?: boolean;
  activeBgm: string;
  following: boolean;
  liveListeners: number;
  isCompact: boolean;
  onOpenHostProfile: () => void;
  onToggleFollow: () => void;
  onReport: () => void;
  onStageDeck: () => void;
  onProgram: () => void;
  onListeners: () => void;
  onExit: () => void;
}

export const RoomTopBar = memo(function RoomTopBar({
  title,
  roomId,
  hostName,
  hostAvatar,
  hostSpeaking = false,
  isRoomHost,
  isGameRoom = false,
  category,
  language,
  isFamilyOnly = false,
  activeBgm,
  following,
  liveListeners,
  isCompact,
  onOpenHostProfile,
  onToggleFollow,
  onReport,
  onStageDeck,
  onProgram,
  onListeners,
  onExit,
}: RoomTopBarProps) {
  const [moreVisible, setMoreVisible] = useState(false);

  return (
    <View style={styles.wrapper}>
      {/* Primary Row: Host Pill + Action Controls */}
      <View style={styles.topBar}>
        <View style={styles.hostPillCard}>
          <TouchableOpacity style={styles.hostAvatarRing} onPress={onOpenHostProfile}>
            <SeatAvatar
              uri={hostAvatar || SEAT_AVATARS[0]}
              label={hostName}
              isSpeaking={hostSpeaking}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.hostMeta} onPress={onOpenHostProfile}>
            <View style={styles.titleRow}>
              <Text style={styles.roomTitle} numberOfLines={1}>
                {title}
              </Text>
              <Crown size={11} color={COLORS.goldSoft} />
            </View>
            <Text style={styles.roomSub} numberOfLines={1}>
              {hostName} • ID: {roomId.slice(0, 8)}
            </Text>
          </TouchableOpacity>

          {isRoomHost ? (
            <View style={styles.hostBadge}>
              <Text style={styles.hostBadgeText}>HOST</Text>
            </View>
          ) : (
            <TouchableOpacity onPress={onToggleFollow} activeOpacity={0.85}>
              {following ? (
                <View style={styles.followingPill}>
                  <Text style={styles.followingText}>Following</Text>
                </View>
              ) : (
                <LinearGradient
                  colors={['#FDE68A', '#E5A93C']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.followPill}
                >
                  <Text style={styles.followText}>+ Follow</Text>
                </LinearGradient>
              )}
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.topRight}>
          {!isRoomHost ? (
            <TouchableOpacity
              style={styles.topIconBtn}
              onPress={onReport}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Report room"
            >
              <Flag size={13} color="#F87171" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.topIconBtn}
              onPress={onStageDeck}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Room themes and audio deck"
            >
              <Palette size={13} color={COLORS.goldSoft} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.topIconBtn}
            onPress={() => setMoreVisible(true)}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="More room options"
          >
            <MoreVertical size={14} color={COLORS.goldSoft} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.closeBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={isRoomHost ? 'End room' : 'Exit room'}
            onPress={onExit}
          >
            <X size={15} color="#F8FAFC" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Secondary Metric Strip: Heat, Audio/Mode, Listeners */}
      <View style={styles.metricsRow}>
        <View style={styles.metricsLeft}>
          <View style={styles.metricPill}>
            <Flame size={11} color="#FB923C" />
            <Text style={styles.metricText}>{liveListeners}</Text>
          </View>
          <View style={styles.metricPill}>
            {isGameRoom ? (
              <Star size={11} color={COLORS.goldSoft} />
            ) : (
              <Music size={11} color={COLORS.neonPurpleGlow} />
            )}
            <Text style={styles.metricText} numberOfLines={1}>
              {isGameRoom ? 'Game Live' : activeBgm === 'Off' ? 'Royal Stage' : activeBgm}
            </Text>
          </View>
          {category ? (
            <View style={styles.metricPill}>
              <Text style={styles.metricText}>{category}</Text>
            </View>
          ) : null}
          {language && !isCompact ? (
            <View style={styles.metricPill}>
              <Text style={styles.metricText}>{language}</Text>
            </View>
          ) : null}
          {isFamilyOnly ? (
            <View style={[styles.metricPill, { borderColor: 'rgba(245, 208, 138, 0.35)' }]}>
              <Shield size={10} color={COLORS.goldSoft} />
              <Text style={[styles.metricText, { color: COLORS.goldSoft }]}>Family</Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.viewerPill}
          onPress={onListeners}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="View room listeners"
        >
          <Users size={11} color={COLORS.goldSoft} />
          <Text style={styles.viewerText}>+{liveListeners}</Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={moreVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMoreVisible(false)}
      >
        <TouchableOpacity
          style={styles.moreBackdrop}
          activeOpacity={1}
          onPress={() => setMoreVisible(false)}
        >
          <View style={styles.moreCard}>
            <Text style={styles.moreTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.moreSub}>
              ID: {roomId.slice(0, 8)} • {category || 'Voice'} {language ? `• ${language}` : ''} {isFamilyOnly ? '• Family Only' : '• Public'}
            </Text>

            <TouchableOpacity
              style={styles.moreItem}
              onPress={() => {
                setMoreVisible(false);
                onProgram();
              }}
            >
              <ListChecks size={15} color={COLORS.goldSoft} />
              <Text style={styles.moreItemText}>Vote Next Task</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.moreItem}
              onPress={() => {
                setMoreVisible(false);
                onListeners();
              }}
            >
              <Users size={15} color={COLORS.goldSoft} />
              <Text style={styles.moreItemText}>Audience &amp; Listeners ({liveListeners})</Text>
            </TouchableOpacity>

            {isRoomHost ? (
              <TouchableOpacity
                style={styles.moreItem}
                onPress={() => {
                  setMoreVisible(false);
                  onStageDeck();
                }}
              >
                <Palette size={15} color={COLORS.goldSoft} />
                <Text style={styles.moreItemText}>Stage, Notice &amp; Seat Locks</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.moreItem}
                onPress={() => {
                  setMoreVisible(false);
                  onReport();
                }}
              >
                <Flag size={15} color="#F87171" />
                <Text style={[styles.moreItemText, { color: '#FCA5A5' }]}>Report Room</Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  hostPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
    backgroundColor: 'rgba(16, 11, 28, 0.84)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    borderRadius: 999,
    paddingLeft: 4,
    paddingRight: 5,
    paddingVertical: 4,
  },
  hostAvatarRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: COLORS.goldSoft,
    overflow: 'hidden',
  },
  hostMeta: {
    flexShrink: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  roomTitle: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  roomSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '500',
  },
  hostBadge: {
    backgroundColor: 'rgba(245, 208, 138, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  hostBadgeText: {
    color: COLORS.goldSoft,
    fontSize: 10,
    fontWeight: '800',
  },
  followPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  followText: {
    color: '#05050A',
    fontSize: 10.5,
    fontWeight: '800',
  },
  followingPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  followingText: {
    color: '#CBD5E1',
    fontSize: 10.5,
    fontWeight: '700',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(16, 11, 28, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(16, 11, 28, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 11, 28, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  metricText: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '700',
  },
  viewerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 11, 28, 0.82)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  viewerText: {
    color: COLORS.goldSoft,
    fontSize: 10.5,
    fontWeight: '800',
  },
  moreBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 5, 10, 0.7)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 64,
    paddingRight: 14,
  },
  moreCard: {
    width: 248,
    backgroundColor: '#0E0B16',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.3)',
    padding: 12,
    gap: 8,
  },
  moreTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  moreSub: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '600',
    marginBottom: 4,
  },
  moreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  moreItemText: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
});
