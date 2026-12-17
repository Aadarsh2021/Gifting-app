import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Video, VideoOff, Coins, MicOff, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';
import LiveVideoTile, { CameraTrackRef } from './LiveVideoTile';
import { SEAT_AVATARS } from '../constants';
import { SeatInfo } from '../types';
import { VideoLayoutMode } from '../../../types';
import { VideoGridMode } from '../utils/roomLayout';
import { LiveKitConnectionStatus } from '../hooks/useLiveKitRoom';
import { COLORS } from '../../../theme/tokens';

function formatSeatCoins(coins?: number): string {
  if (!coins || coins <= 0) return '0';
  if (coins >= 1000) return `${(coins / 1000).toFixed(1)}k`;
  return String(coins);
}

interface VideoStageProps {
  videoLayout: VideoLayoutMode;
  seats: SeatInfo[];
  mySeatNo: number | null;
  hostName: string;
  participantId: string;
  camOn: boolean;
  facingMode?: 'user' | 'environment';
  cameraTracks: CameraTrackRef[];
  onSeatPress: (seat: SeatInfo) => void;
  stageHeight?: number;
  tileHeight?: number;
  gridModeOverride?: VideoGridMode;
  isLandscape?: boolean;
  lkStatus?: LiveKitConnectionStatus;
}

const PAGE_SIZE = 4;

export const VideoStage = memo(function VideoStage({
  seats,
  mySeatNo,
  hostName,
  participantId,
  camOn,
  facingMode = 'user',
  cameraTracks,
  onSeatPress,
  stageHeight,
  tileHeight = 160,
  gridModeOverride,
  isLandscape = false,
  lkStatus,
}: VideoStageProps) {
  const occupiedSeats = useMemo(() => {
    const active = seats.filter((s) => Boolean(s.userId));
    if (active.length > 0) return active;
    return seats[0] ? [seats[0]] : [];
  }, [seats]);

  const totalPages = Math.max(1, Math.ceil(occupiedSeats.length / PAGE_SIZE));
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  const gridMode: VideoGridMode =
    gridModeOverride ??
    (occupiedSeats.length <= 1
      ? 'single'
      : occupiedSeats.length === 2
        ? 'split'
        : occupiedSeats.length <= 4
          ? 'grid2x2'
          : 'paginated');

  const visibleSeats = useMemo(() => {
    if (gridMode === 'paginated') {
      const start = page * PAGE_SIZE;
      return occupiedSeats.slice(start, start + PAGE_SIZE);
    }
    return occupiedSeats.slice(0, PAGE_SIZE);
  }, [gridMode, occupiedSeats, page]);

  const hasActiveTrack = (seat: SeatInfo, isMe: boolean): boolean => {
    if (isMe && !camOn) return false;
    const track = cameraTracks.find((t) =>
      isMe
        ? t.participant.isLocal
        : seat.userId
          ? t.participant.identity === seat.userId
          : false,
    );
    return Boolean(track && !track.publication?.isMuted);
  };

  const renderTile = (seat: SeatInfo, idx: number, singleFull: boolean) => {
    const isHost = seat.seatNo === 1;
    const isMe = seat.seatNo === mySeatNo || (Boolean(seat.userId) && seat.userId === participantId);
    const activeCam = hasActiveTrack(seat, isMe);
    const displayName = isHost ? hostName : isMe ? 'You' : seat.userName;
    const fallbackUri = seat.avatar || SEAT_AVATARS[idx % SEAT_AVATARS.length];

    return (
      <TouchableOpacity
        key={seat.userId ? `user:${seat.userId}` : `seat:${seat.seatNo}`}
        activeOpacity={0.88}
        onPress={() => onSeatPress(seat)}
        style={[
          singleFull ? styles.singleTile : gridMode === 'split' && !isLandscape ? styles.splitPortraitTile : styles.gridTile,
          { height: tileHeight },
          isHost && styles.hostBorder,
          seat.speaking && styles.speakingBorder,
        ]}
      >
        {seat.userId ? (
          <>
            <LiveVideoTile
              fallbackUri={fallbackUri}
              camOn={isMe ? camOn : true}
              style={styles.videoFeedImg}
              cameraTracks={cameraTracks}
              participantId={seat.userId}
              isLocalSeat={isMe}
              mirror={isMe && facingMode === 'user'}
            />
            {!activeCam ? (
              <View style={styles.camOffOverlay}>
                <View style={styles.camOffBadge}>
                  <VideoOff size={12} color="#E2E8F0" />
                  <Text style={styles.camOffBadgeText}>Camera Off</Text>
                </View>
              </View>
            ) : null}
            <LinearGradient
              colors={['rgba(5,5,10,0.35)', 'transparent', 'rgba(5,5,10,0.88)']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.tileMetaRow}>
              <View style={styles.tileNameRow}>
                {isHost ? <Text style={styles.hostCrown}>👑</Text> : null}
                <Text style={styles.tileName} numberOfLines={1}>
                  {displayName}
                </Text>
                {seat.muted ? <MicOff size={11} color="#F87171" /> : null}
              </View>
              <View style={styles.coinsPill}>
                <Coins size={9} color={COLORS.goldSoft} />
                <Text style={styles.coinsText}>{formatSeatCoins(seat.coinsEarned)}</Text>
              </View>
            </View>
          </>
        ) : (
          <View style={styles.emptyTileBox}>
            <Video size={18} color={COLORS.goldSoft} />
            <Text style={styles.emptyTileText}>Tap to Join Video</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.videoStageCard, stageHeight ? { maxHeight: stageHeight } : undefined]}>
      <View style={styles.videoStageBar}>
        <View style={styles.stageLeft}>
          <View style={styles.videoLivePill}>
            <View style={styles.videoLiveDot} />
            <Text style={styles.videoLiveLabel}>VIDEO LIVE</Text>
          </View>
          <Text style={styles.participantCountText}>
            {occupiedSeats.length} {occupiedSeats.length === 1 ? 'Host' : 'On Stage'}
          </Text>
          {lkStatus === 'reconnecting' ? (
            <Text style={styles.reconnectingText}>Reconnecting...</Text>
          ) : null}
        </View>

        {totalPages > 1 ? (
          <View style={styles.paginationRow}>
            <TouchableOpacity
              onPress={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              style={[styles.pageBtn, page === 0 && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel="Previous video page"
            >
              <ChevronLeft size={13} color={COLORS.goldSoft} />
            </TouchableOpacity>
            <Text style={styles.pageText}>
              {page + 1}/{totalPages}
            </Text>
            <TouchableOpacity
              onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              style={[styles.pageBtn, page >= totalPages - 1 && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel="Next video page"
            >
              <ChevronRight size={13} color={COLORS.goldSoft} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.gridWrap,
          gridMode === 'split' && !isLandscape ? styles.splitPortraitWrap : undefined,
        ]}
      >
        {visibleSeats.map((seat, idx) =>
          renderTile(seat, idx, gridMode === 'single'),
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  videoStageCard: {
    backgroundColor: 'rgba(14, 11, 22, 0.9)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.22)',
    padding: 8,
    gap: 8,
    marginBottom: 6,
    overflow: 'hidden',
  },
  videoStageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stageLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  videoLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(225, 29, 116, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  videoLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FB7185' },
  videoLiveLabel: { color: '#FDA4AF', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  participantCountText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  reconnectingText: {
    color: COLORS.goldSoft,
    fontSize: 10.5,
    fontWeight: '800',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageText: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  splitPortraitWrap: {
    flexDirection: 'column',
  },
  singleTile: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#05050A',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.24)',
    justifyContent: 'flex-end',
  },
  splitPortraitTile: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#05050A',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.22)',
    justifyContent: 'flex-end',
  },
  gridTile: {
    width: '48.8%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#05050A',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.22)',
    justifyContent: 'flex-end',
  },
  hostBorder: {
    borderColor: COLORS.goldSoft,
    borderWidth: 1.5,
  },
  speakingBorder: {
    borderColor: '#34D399',
    borderWidth: 2,
  },
  videoFeedImg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  camOffOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 5, 10, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camOffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14, 11, 22, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  camOffBadgeText: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '700',
  },
  tileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 6,
  },
  tileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  hostCrown: {
    fontSize: 11,
  },
  tileName: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  coinsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(5, 5, 10, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  coinsText: {
    color: COLORS.goldSoft,
    fontSize: 10,
    fontWeight: '800',
  },
  emptyTileBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(14, 11, 22, 0.92)',
  },
  emptyTileText: {
    color: COLORS.goldSoft,
    fontSize: 11,
    fontWeight: '700',
  },
});

export default VideoStage;
