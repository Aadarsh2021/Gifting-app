import React, { memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Mic, MicOff, Volume2, VolumeX, Hand, Swords, Gift, Video, VideoOff, SwitchCamera } from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';

interface BottomDockProps {
  micMuted: boolean;
  isOnSeat: boolean;
  speakerOn: boolean;
  isRoomHost: boolean;
  canSendGifts?: boolean;
  pkRoleLabel?: string;
  isVideoRoom: boolean;
  camOn?: boolean;
  pkStatus: string;
  micQueueLength: number;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onToggleCam?: () => void;
  onFlipCam?: () => void;
  onMicQueue: () => void;
  onTogglePK: () => void;
  onOpenGiftTray: () => void;
}

export const BottomDock = memo(function BottomDock({
  micMuted,
  isOnSeat,
  speakerOn,
  isRoomHost,
  canSendGifts = true,
  pkRoleLabel,
  isVideoRoom,
  camOn = true,
  pkStatus,
  micQueueLength,
  onToggleMic,
  onToggleSpeaker,
  onToggleCam,
  onFlipCam,
  onMicQueue,
  onTogglePK,
  onOpenGiftTray,
}: BottomDockProps) {
  return (
    <View style={styles.dock}>
      <View style={styles.dockLeft}>
        <TouchableOpacity
          onPress={onToggleMic}
          style={[
            styles.iconCircle,
            !isOnSeat
              ? { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)', borderWidth: 1 }
              : micMuted
                ? { backgroundColor: 'rgba(239, 68, 68, 0.25)', borderColor: '#EF4444', borderWidth: 1 }
                : { backgroundColor: '#F5D08A' },
          ]}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={!isOnSeat ? 'Take a seat to speak' : micMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {!isOnSeat ? (
            <MicOff size={17} color="#64748B" />
          ) : micMuted ? (
            <MicOff size={17} color="#EF4444" />
          ) : (
            <Mic size={17} color="#05060A" />
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconCircle, !speakerOn && { borderColor: '#F87171', borderWidth: 1 }]}
          onPress={onToggleSpeaker}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={speakerOn ? 'Mute speaker' : 'Unmute speaker'}
        >
          {speakerOn ? (
            <Volume2 size={17} color="#34D399" />
          ) : (
            <VolumeX size={17} color="#94A3B8" />
          )}
        </TouchableOpacity>
        {isVideoRoom && isOnSeat && onToggleCam ? (
          <TouchableOpacity
            style={[
              styles.iconCircle,
              !camOn && { borderColor: '#EF4444', borderWidth: 1, backgroundColor: 'rgba(239, 68, 68, 0.2)' },
            ]}
            onPress={onToggleCam}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={camOn ? 'Turn camera off' : 'Turn camera on'}
          >
            {camOn ? <Video size={17} color="#F5D08A" /> : <VideoOff size={17} color="#EF4444" />}
          </TouchableOpacity>
        ) : null}
        {isVideoRoom && isOnSeat && camOn && onFlipCam ? (
          <TouchableOpacity
            style={styles.iconCircle}
            onPress={onFlipCam}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Switch camera"
          >
            <SwitchCamera size={17} color="#F5D08A" />
          </TouchableOpacity>
        ) : null}
        {isRoomHost || !isOnSeat ? (
          <TouchableOpacity
            style={styles.iconCircle}
            onPress={onMicQueue}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={isRoomHost ? 'Open mic request queue' : 'Raise hand to join mic'}
          >
            <Hand size={17} color="#F5D08A" />
            {isRoomHost && micQueueLength > 0 ? (
              <View style={styles.queueCountBadge}>
                <Text style={styles.queueCountText}>{micQueueLength}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.dockRight}>
        {isRoomHost ? (
          <TouchableOpacity
            onPress={onTogglePK}
            style={[styles.pkPill, pkStatus === 'running' && styles.pkPillRunning]}
          >
            <Swords size={14} color={pkStatus === 'running' ? '#F8FAFC' : '#F5D08A'} />
            <Text style={[styles.pkPillText, pkStatus === 'running' && { color: '#05060A' }]}>
              {pkStatus === 'running' ? 'End PK' : isVideoRoom ? 'Video PK' : 'Voice PK'}
            </Text>
          </TouchableOpacity>
        ) : null}
        {canSendGifts ? (
          <TouchableOpacity
            onPress={onOpenGiftTray}
            activeOpacity={0.9}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Open gift tray"
          >
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.giftCircle}
            >
              <Gift size={19} color="#05060A" />
            </LinearGradient>
          </TouchableOpacity>
        ) : pkRoleLabel ? (
          <View
            style={[
              styles.pkPill,
              pkRoleLabel.includes('RED')
                ? { borderColor: 'rgba(244,63,94,0.55)', backgroundColor: 'rgba(225,29,72,0.18)' }
                : { borderColor: 'rgba(192,132,252,0.55)', backgroundColor: 'rgba(147,51,234,0.18)' },
            ]}
          >
            <Text
              style={[
                styles.pkPillText,
                { color: pkRoleLabel.includes('RED') ? '#FDA4AF' : '#E9D5FF' },
              ]}
            >
              {pkRoleLabel}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  dockLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dockRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(16, 11, 28, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  queueCountBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#EF4444',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 999,
  },
  queueCountText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  pkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(40, 16, 34, 0.88)',
    borderColor: 'rgba(245, 208, 138, 0.45)',
    borderWidth: 1,
  },
  pkPillRunning: {
    backgroundColor: '#EF4444',
    borderColor: '#EF4444',
  },
  pkPillText: {
    color: '#F5D08A',
    fontSize: 11,
    fontWeight: '700',
  },
  giftCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FEF08A',
  },
});
