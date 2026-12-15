import React, { memo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Animated, StyleSheet } from 'react-native';
import { Mic, MicOff, Lock, Crown, Coins } from 'lucide-react-native';
import SeatAvatar from './SeatAvatar';
import { SEAT_AVATARS } from '../constants';
import { SeatInfo } from '../types';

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
  onSeatPress,
  onSeatLongPress,
}: SeatGridProps) {
  const cols = totalSeats > 15 ? (isTablet ? 6 : 5) : isTablet ? 6 : 4;
  const seatGap = totalSeats > 15 ? 6 : 8;
  const seatItemWidth = Math.floor((containerWidth - seatGap * (cols - 1)) / cols);
  const seatCircleSize = totalSeats > 15 ? (isCompact ? 42 : 46) : isCompact ? 46 : 52;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={totalSeats > 15 ? { maxHeight: isShort ? 172 : 208, flexGrow: 0 } : { flexGrow: 0 }}
      contentContainerStyle={[styles.seatGrid, { gap: seatGap }]}
    >
      {seats.map((seat, idx) => {
        const isHost = seat.seatNo === 1;
        const isMe = seat.seatNo === mySeatNo;
        const myWaveColor =
          equippedMicWave === 'solar'
            ? '#F5D08A'
            : equippedMicWave === 'neon'
              ? '#818CF8'
              : equippedMicWave === 'crimson'
                ? '#FB7185'
                : '#34D399';
        const ringColor = isMe
          ? myWaveColor
          : isHost
            ? '#F5D08A'
            : seat.speaking
              ? seat.seatNo % 2 === 0
                ? '#818CF8'
                : '#F472B6'
              : 'rgba(255,255,255,0.12)';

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
                    uri={!isMe ? (seat.avatar || SEAT_AVATARS[idx % SEAT_AVATARS.length]) : undefined}
                    label={seat.userName}
                    isSpeaking={seat.speaking}
                  />
                ) : seat.locked ? (
                  <Lock size={15} color="#F5D08A" />
                ) : (
                  <Mic size={15} color="#64748B" />
                )}
              </View>
              {isHost ? (
                <View style={styles.crownPin}>
                  <Crown size={9} color="#05060A" />
                </View>
              ) : seat.userId && seat.muted ? (
                <View style={styles.mutePin}>
                  <MicOff size={9} color="#FFFFFF" />
                </View>
              ) : null}
              {seatReactions[seat.seatNo] ? (
                <View style={styles.seatReactionBubble}>
                  <Text style={{ fontSize: 15 }}>{seatReactions[seat.seatNo]}</Text>
                </View>
              ) : null}
            </View>

            <View
              style={[
                styles.seatBadge,
                isHost && { backgroundColor: '#F5D08A' },
                isMe && { backgroundColor: '#34D399' },
              ]}
            >
              <Text
                style={[
                  styles.seatLabel,
                  (isHost || isMe) && { color: '#05060A' },
                ]}
                numberOfLines={1}
              >
                {isHost ? 'Host' : isMe ? 'You' : seat.userName}
              </Text>
            </View>

            {seat.userId ? (
              <View style={styles.seatCoinsPill}>
                <Coins size={8} color="#F5D08A" />
                <Text style={styles.seatCoinsText}>{formatSeatCoins(seat.coinsEarned)}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  seatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  seatItem: {
    alignItems: 'center',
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
    backgroundColor: '#0D0F18',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  crownPin: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#F5D08A',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mutePin: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#EF4444',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatReactionBubble: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    backgroundColor: 'rgba(5,6,10,0.85)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 8,
  },
  seatBadge: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 4,
    maxWidth: '100%',
  },
  seatLabel: {
    color: '#CBD5E1',
    fontSize: 9.5,
    fontWeight: '600',
  },
  seatCoinsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  seatCoinsText: {
    color: '#F5D08A',
    fontSize: 9,
    fontWeight: '700',
  },
});
