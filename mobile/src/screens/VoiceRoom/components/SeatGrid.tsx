import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Mic, MicOff, Lock, Coins, Users, ChevronRight } from 'lucide-react-native';
import SeatAvatar from './SeatAvatar';
import { SEAT_AVATARS } from '../constants';
import { SeatInfo } from '../types';
import { RoyalAvatarFrame } from '../../../components/RoyalAvatarFrame';
import { LinearGradient } from '../../../components/LinearGradient';
import { COLORS } from '../../../theme/tokens';

function formatSeatCoins(coins?: number): string {
  if (!coins || coins <= 0) return '0';
  if (coins >= 1000) return `${(coins / 1000).toFixed(1)}k`;
  return String(coins);
}

interface SeatGridProps {
  seats: SeatInfo[];
  mySeatNo: number | null;
  totalSeats: number;
  containerWidth: number;
  isCompact: boolean;
  isShort: boolean;
  isTablet: boolean;
  equippedMicWave?: string;
  speakPulse: any;
  seatReactions: Record<number, string>;
  seatGridMaxHeight?: number;
  colsOverride?: number;
  seatGapOverride?: number;
  seatCircleSizeOverride?: number;
  hostAvatarSizeOverride?: number;
  listenersCount?: number;
  listenersPreview?: Array<{ userId: string; userName: string; avatar: string }>;
  switchingSeatNo?: number | null;
  onOpenListeners?: () => void;
  onSeatPress: (seat: SeatInfo) => void;
  onSeatLongPress: (seatNo: number) => void;
}

export const SeatGrid = memo(function SeatGrid({
  seats,
  mySeatNo,
  totalSeats,
  containerWidth,
  isCompact,
  isShort,
  isTablet,
  equippedMicWave,
  speakPulse,
  seatReactions,
  seatGridMaxHeight,
  colsOverride,
  seatGapOverride,
  seatCircleSizeOverride,
  hostAvatarSizeOverride,
  listenersCount = 0,
  listenersPreview = [],
  switchingSeatNo = null,
  onOpenListeners,
  onSeatPress,
  onSeatLongPress,
}: SeatGridProps) {
  const hostSeat = seats.find((s) => s.seatNo === 1) ?? seats[0];
  const guestSeats = seats.filter((s) => s.seatNo !== hostSeat?.seatNo);

  const cols = colsOverride ?? (totalSeats > 15 ? (isTablet ? 6 : 5) : isTablet ? 6 : 4);
  const seatGap = seatGapOverride ?? (totalSeats > 15 ? 6 : 8);
  const seatItemWidth = Math.floor((containerWidth - seatGap * (cols - 1)) / cols);
  const seatCircleSize =
    seatCircleSizeOverride ?? (totalSeats > 15 ? (isCompact ? 42 : 46) : isCompact ? 46 : 52);
  const hostAvatarSize = hostAvatarSizeOverride ?? (isShort ? 54 : isCompact ? 60 : 66);

  return (
    <View style={styles.stageWrap}>
      {/* Hero Host Seat #1 */}
      {hostSeat ? (
        <TouchableOpacity
          style={styles.heroHostWrap}
          activeOpacity={0.86}
          onPress={() => onSeatPress(hostSeat)}
          onLongPress={() => onSeatLongPress(hostSeat.seatNo)}
        >
          <View style={styles.heroFrameBox}>
            {hostSeat.speaking && hostSeat.userId ? (
              <Animated.View
                style={[
                  styles.heroSpeakHalo,
                  {
                    width: hostAvatarSize + 14,
                    height: hostAvatarSize + 14,
                    borderRadius: (hostAvatarSize + 14) / 2,
                    opacity: speakPulse,
                  },
                ]}
              />
            ) : null}
            <RoyalAvatarFrame size={hostAvatarSize} variant="gold" showCrown showLaurels>
              {hostSeat.userId ? (
                <SeatAvatar
                  uri={hostSeat.avatar || SEAT_AVATARS[0]}
                  label={hostSeat.userName}
                  isSpeaking={hostSeat.speaking}
                />
              ) : switchingSeatNo === hostSeat.seatNo ? (
                <ActivityIndicator size="small" color={COLORS.goldSoft} />
              ) : (
                <Mic size={20} color={COLORS.goldSoft} />
              )}
            </RoyalAvatarFrame>
            {seatReactions[hostSeat.seatNo] ? (
              <View style={styles.heroReactionBubble}>
                <Text style={{ fontSize: 16 }}>{seatReactions[hostSeat.seatNo]}</Text>
              </View>
            ) : null}
          </View>

          <LinearGradient
            colors={['#7E22CE', '#4C1D95']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hostRolePill}
          >
            <Text style={styles.hostRoleText}>Host</Text>
          </LinearGradient>

          <Text style={styles.heroHostName} numberOfLines={1}>
            {hostSeat.seatNo === mySeatNo ? 'You (Host)' : hostSeat.userName || 'Host'}
          </Text>

          {hostSeat.userId && (hostSeat.coinsEarned ?? 0) > 0 ? (
            <View style={styles.coinTag}>
              <Coins size={8.5} color={COLORS.goldSoft} />
              <Text style={styles.coinTagText}>{formatSeatCoins(hostSeat.coinsEarned)}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      ) : null}

      {/* Guest Circular Golden Seats Grid */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={
          seatGridMaxHeight
            ? { maxHeight: seatGridMaxHeight, flexGrow: 0 }
            : totalSeats > 15
              ? { maxHeight: isShort ? 156 : 192, flexGrow: 0 }
              : { maxHeight: isShort ? 154 : 186, flexGrow: 0 }
        }
        contentContainerStyle={[styles.seatGrid, { gap: seatGap }]}
      >
        {guestSeats.map((seat, idx) => {
          const isMe = seat.seatNo === mySeatNo;
          const myWaveColor =
            equippedMicWave === 'solar'
              ? COLORS.goldSoft
              : equippedMicWave === 'neon'
                ? COLORS.neonPurpleGlow
                : equippedMicWave === 'crimson'
                  ? '#FB7185'
                  : '#34D399';
          const ringColor = isMe
            ? myWaveColor
            : seat.speaking
              ? '#FDE047'
              : seat.userId
                ? COLORS.goldSoft
                : 'rgba(245, 208, 138, 0.34)';

          const displayNo = seat.seatNo - 1;

          return (
            <TouchableOpacity
              key={seat.seatNo}
              style={[styles.seatItem, { width: seatItemWidth }]}
              activeOpacity={0.82}
              onPress={() => onSeatPress(seat)}
              onLongPress={() => onSeatLongPress(seat.seatNo)}
            >
              <View
                style={[
                  styles.seatCircleWrap,
                  { width: seatCircleSize + 6, height: seatCircleSize + 6 },
                ]}
              >
                {seat.speaking && seat.userId ? (
                  <Animated.View
                    style={[
                      styles.speakHalo,
                      {
                        width: seatCircleSize + 6,
                        height: seatCircleSize + 6,
                        borderRadius: (seatCircleSize + 6) / 2,
                        borderColor: ringColor,
                        opacity: speakPulse,
                      },
                    ]}
                  />
                ) : null}
                <View
                  style={[
                    styles.seatCircle,
                    {
                      width: seatCircleSize,
                      height: seatCircleSize,
                      borderRadius: seatCircleSize / 2,
                      borderColor: ringColor,
                    },
                  ]}
                >
                  {seat.userId ? (
                    <SeatAvatar
                      uri={seat.avatar || SEAT_AVATARS[(idx + 1) % SEAT_AVATARS.length]}
                      label={seat.userName}
                      isSpeaking={seat.speaking}
                    />
                  ) : switchingSeatNo === seat.seatNo ? (
                    <ActivityIndicator size="small" color={COLORS.goldSoft} />
                  ) : seat.locked ? (
                    <Lock size={14} color={COLORS.goldSoft} />
                  ) : (
                    <Mic size={14} color="rgba(245, 208, 138, 0.55)" />
                  )}
                </View>

                {seat.userId ? (
                  <View style={[styles.micBadgePin, seat.muted && styles.mutePin]}>
                    {seat.muted ? (
                      <MicOff size={8.5} color="#FFFFFF" />
                    ) : (
                      <Mic size={8.5} color={COLORS.goldSoft} />
                    )}
                  </View>
                ) : null}

                {seatReactions[seat.seatNo] ? (
                  <View style={styles.seatReactionBubble}>
                    <Text style={{ fontSize: 14 }}>{seatReactions[seat.seatNo]}</Text>
                  </View>
                ) : null}
              </View>

              <Text
                style={[
                  styles.seatLabel,
                  isMe && { color: '#34D399', fontWeight: '800' },
                ]}
                numberOfLines={1}
              >
                {displayNo} {isMe ? 'You' : seat.userName}
              </Text>

              {seat.userId && (seat.coinsEarned ?? 0) > 0 ? (
                <View style={styles.coinTag}>
                  <Coins size={8} color={COLORS.goldSoft} />
                  <Text style={styles.coinTagText}>{formatSeatCoins(seat.coinsEarned)}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {onOpenListeners ? (
        <TouchableOpacity
          style={styles.audienceStrip}
          onPress={onOpenListeners}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Open audience and listeners list"
        >
          <View style={styles.audienceLeft}>
            <Users size={12} color={COLORS.goldSoft} />
            <Text style={styles.audienceLabel}>Audience ({listenersCount})</Text>
            {listenersPreview.length > 0 ? (
              <View style={styles.audienceAvatars}>
                {listenersPreview.slice(0, 4).map((l, i) => (
                  <View key={l.userId || i} style={[styles.audienceAvatarRing, { marginLeft: i === 0 ? 0 : -6 }]}>
                    <SeatAvatar uri={l.avatar || SEAT_AVATARS[i % SEAT_AVATARS.length]} label={l.userName} />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
          <ChevronRight size={13} color={COLORS.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  stageWrap: {
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  heroHostWrap: {
    alignItems: 'center',
    marginBottom: 2,
  },
  heroFrameBox: {
    position: 'relative',
    alignItems: 'center',
  },
  heroReactionBubble: {
    position: 'absolute',
    top: 4,
    right: -4,
    backgroundColor: 'rgba(13, 10, 22, 0.92)',
    borderRadius: 14,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
  },
  hostRolePill: {
    marginTop: -12,
    paddingHorizontal: 12,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
  },
  hostRoleText: {
    color: '#F8FAFC',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heroHostName: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 3,
    maxWidth: 150,
  },
  seatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 2,
  },
  seatItem: {
    alignItems: 'center',
    gap: 3,
  },
  seatCircleWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  speakHalo: {
    position: 'absolute',
    borderWidth: 2,
  },
  seatCircle: {
    backgroundColor: 'rgba(18, 11, 30, 0.82)',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  micBadgePin: {
    position: 'absolute',
    bottom: 0,
    right: 1,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#1E1132',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: COLORS.goldBorderStrong,
  },
  mutePin: {
    backgroundColor: '#B91C1C',
    borderColor: '#05050A',
  },
  seatReactionBubble: {
    position: 'absolute',
    top: -6,
    right: -4,
    backgroundColor: 'rgba(13, 10, 22, 0.92)',
    borderRadius: 12,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  seatLabel: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  coinTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(245, 208, 138, 0.14)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    borderWidth: 0.8,
    borderColor: COLORS.goldBorder,
  },
  coinTagText: {
    color: COLORS.goldSoft,
    fontSize: 8.5,
    fontWeight: '700',
  },
  heroSpeakHalo: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: COLORS.goldSoft,
  },
  audienceStrip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(14, 11, 22, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.18)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 2,
  },
  audienceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  audienceLabel: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  audienceAvatars: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
  },
  audienceAvatarRing: {
    width: 18,
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.goldSoft,
  },
});
