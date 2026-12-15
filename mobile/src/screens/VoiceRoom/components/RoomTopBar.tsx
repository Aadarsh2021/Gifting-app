import React, { memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Flag, Palette, ListChecks, Users, X } from 'lucide-react-native';
import SeatAvatar from './SeatAvatar';
import { SEAT_AVATARS } from '../constants';

interface RoomTopBarProps {
  title: string;
  roomId: string;
  hostName: string;
  hostUserId?: string;
  hostAvatar?: string;
  hostSpeaking?: boolean;
  isRoomHost: boolean;
  isGameRoom?: boolean;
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
  hostUserId,
  hostAvatar,
  hostSpeaking = false,
  isRoomHost,
  isGameRoom = false,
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
  return (
    <View style={styles.topBar}>
      <View style={styles.hostLeft}>
        <TouchableOpacity style={styles.hostAvatar} onPress={onOpenHostProfile}>
          <SeatAvatar uri={hostAvatar || SEAT_AVATARS[0]} label={hostName} isSpeaking={hostSpeaking} />
        </TouchableOpacity>
        <TouchableOpacity style={{ flexShrink: 1, minWidth: 0 }} onPress={onOpenHostProfile}>
          <Text style={styles.roomTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.roomSub} numberOfLines={1}>
            {isGameRoom ? '🎮 Game Room • ' : ''}
            {roomId} • {activeBgm === 'Off' ? 'Clean Audio' : `♪ ${activeBgm}`}
          </Text>
        </TouchableOpacity>
        {isRoomHost ? (
          <View style={[styles.followPill, styles.hostPill]}>
            <Text style={[styles.followText, { color: '#F5D08A' }]}>HOST</Text>
          </View>
        ) : (
          <TouchableOpacity
            onPress={onToggleFollow}
            style={[styles.followPill, following && styles.followingPill]}
          >
            <Text style={[styles.followText, following && { color: '#CBD5E1' }]}>
              {following ? 'Following' : '+ Follow'}
            </Text>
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
            <Palette size={13} color="#F5D08A" />
          </TouchableOpacity>
        )}
        {!isCompact ? (
          <TouchableOpacity
            style={styles.topIconBtn}
            onPress={onProgram}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Vote next task"
          >
            <ListChecks size={13} color="#F5D08A" />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={styles.viewerPill}
          onPress={onListeners}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="View room listeners"
        >
          <Users size={11} color="#F8FAFC" />
          <Text style={styles.viewerText}>{liveListeners}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.closeBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel={isRoomHost ? 'End room' : 'Exit room'}
          onPress={onExit}
        >
          <X size={16} color="#F8FAFC" />
        </TouchableOpacity>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  hostLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  hostAvatar: {
    width: 38,
    height: 38,
  },
  roomTitle: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '700',
  },
  roomSub: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '500',
  },
  followPill: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: '#F5D08A',
  },
  hostPill: {
    backgroundColor: 'rgba(245,208,138,0.18)',
    borderColor: 'rgba(245,208,138,0.45)',
    borderWidth: 1,
  },
  followingPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  followText: {
    color: '#05060A',
    fontSize: 10,
    fontWeight: '800',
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
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  viewerText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
