import React, { memo } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, WifiOff } from 'lucide-react-native';
import { LiveKitConnectionStatus } from '../hooks/useLiveKitRoom';
import { COLORS } from '../../../theme/tokens';

export interface RoomConnectionBannerProps {
  roomError: string | null;
  roomJoined: boolean;
  lkToken: string | null;
  lkStatus: LiveKitConnectionStatus;
  lkError: string | null;
  permissionDenied?: boolean;
  onRetry: () => void;
  onExit: () => void;
}

export const RoomConnectionBanner = memo(function RoomConnectionBanner({
  roomError,
  roomJoined,
  lkToken,
  lkStatus,
  lkError,
  permissionDenied = false,
  onRetry,
  onExit,
}: RoomConnectionBannerProps) {
  if (roomError) {
    return (
      <View style={[styles.banner, styles.bannerError]}>
        <AlertTriangle size={14} color="#F87171" />
        <Text style={[styles.text, { color: '#FCA5A5' }]} numberOfLines={2}>
          {roomError}
        </Text>
        <TouchableOpacity onPress={onExit} style={styles.actionPill}>
          <Text style={styles.actionText}>Exit</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (permissionDenied) {
    return (
      <View style={[styles.banner, styles.bannerError]}>
        <AlertTriangle size={14} color="#F5D08A" />
        <Text style={[styles.text, { color: COLORS.textPrimary }]} numberOfLines={2}>
          Microphone or camera permission denied. Enable permissions to broadcast.
        </Text>
        <TouchableOpacity onPress={onRetry} style={styles.actionPill}>
          <Text style={styles.actionText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (lkStatus === 'failed' || lkStatus === 'disconnected') {
    return (
      <View style={[styles.banner, styles.bannerError]}>
        <WifiOff size={14} color="#F87171" />
        <Text style={[styles.text, { color: '#FCA5A5' }]} numberOfLines={2}>
          {lkError ||
            (lkStatus === 'disconnected'
              ? 'Disconnected from room media'
              : 'Media connection failed')}
        </Text>
        <TouchableOpacity onPress={onRetry} style={styles.actionPill}>
          <Text style={styles.actionText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (lkStatus === 'reconnecting') {
    return (
      <View style={styles.banner}>
        <ActivityIndicator color={COLORS.goldSoft} size="small" />
        <Text style={styles.text}>Reconnecting room media...</Text>
      </View>
    );
  }

  if (lkStatus === 'connected') {
    return null;
  }

  if (!lkToken || lkStatus === 'connecting' || lkStatus === 'idle' || !roomJoined) {
    return (
      <View style={styles.banner}>
        <ActivityIndicator color={COLORS.goldSoft} size="small" />
        <Text style={styles.text}>Connecting to room...</Text>
      </View>
    );
  }

  return null;
});

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(14, 11, 22, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.24)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  bannerError: {
    borderColor: 'rgba(248, 113, 113, 0.45)',
    backgroundColor: 'rgba(40, 16, 34, 0.9)',
  },
  text: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  actionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 208, 138, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.45)',
  },
  actionText: {
    color: COLORS.goldSoft,
    fontSize: 11,
    fontWeight: '800',
  },
});

export default RoomConnectionBanner;
