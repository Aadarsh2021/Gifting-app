import React, { memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Video, VideoOff, Coins, MicOff, SwitchCamera } from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';
import LiveVideoTile, { CameraTrackRef } from './LiveVideoTile';
import { SEAT_AVATARS } from '../constants';
import { SeatInfo } from '../types';
import { VideoLayoutMode } from '../../../types';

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
  onToggleCam: () => void;
  onFlipCam?: () => void;
  cameraTracks: CameraTrackRef[];
  onSeatPress: (seat: SeatInfo) => void;
  isShort?: boolean;
}

export const VideoStage = memo(function VideoStage({
  videoLayout,
  seats,
  mySeatNo,
  hostName,
  participantId,
  camOn,
  facingMode = 'user',
  onToggleCam,
  onFlipCam,
  cameraTracks,
  onSeatPress,
  isShort = false,
}: VideoStageProps) {
  return (
    <View style={styles.videoStageCard}>
      <View style={styles.videoStageBar}>
        <View style={styles.videoLivePill}>
          <View style={styles.videoLiveDot} />
          <Text style={styles.videoLiveLabel}>VIDEO LIVE</Text>
        </View>

        {mySeatNo !== null ? (
          <View style={styles.camControlsRow}>
            {onFlipCam && camOn ? (
              <TouchableOpacity
                onPress={onFlipCam}
                style={styles.camToggleBtn}
                accessibilityRole="button"
                accessibilityLabel="Switch camera"
              >
                <SwitchCamera size={12} color="#F8FAFC" />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={onToggleCam}
              style={styles.camToggleBtn}
              accessibilityRole="button"
              accessibilityLabel={camOn ? 'Turn off camera' : 'Turn on camera'}
            >
              {camOn ? <Video size={12} color="#F8FAFC" /> : <VideoOff size={12} color="#F87171" />}
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {videoLayout === 'solo' ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => seats[0] && onSeatPress(seats[0])}
          style={[
            styles.soloCamFrame,
            isShort && { height: 150 },
            seats[0]?.speaking && styles.tileSpeakingBorder,
          ]}
        >
          {mySeatNo === 1 && !camOn ? (
            <View style={styles.camOffBox}>
              <VideoOff size={26} color="#64748B" />
              <Text style={styles.camOffText}>Host camera paused</Text>
            </View>
          ) : (
            <LiveVideoTile
              fallbackUri={seats[0]?.avatar || SEAT_AVATARS[0]}
              camOn={mySeatNo === 1 ? camOn : true}
              style={styles.videoFeedImg}
              cameraTracks={cameraTracks}
              participantId={seats[0]?.userId}
              isLocalSeat={mySeatNo === 1 || seats[0]?.userId === participantId}
              mirror={facingMode === 'user' && (mySeatNo === 1 || seats[0]?.userId === participantId)}
            />
          )}
          <LinearGradient
            colors={['rgba(5,6,10,0.45)', 'transparent', 'rgba(5,6,10,0.9)']}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={styles.videoBottomMeta}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}>
              <Text style={styles.videoHostName} numberOfLines={1}>👑 {hostName}</Text>
              {seats[0]?.muted ? <MicOff size={11} color="#F87171" /> : null}
            </View>
            <View style={styles.seatCoinsPill}>
              <Coins size={9} color="#F5D08A" />
              <Text style={styles.seatCoinsText}>{formatSeatCoins(seats[0]?.coinsEarned)}</Text>
            </View>
          </View>
        </TouchableOpacity>
      ) : videoLayout === 'panel' ? (
        <View style={styles.panelWrap}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => seats[0] && onSeatPress(seats[0])}
            style={[
              styles.panelMainCam,
              isShort && { height: 112 },
              seats[0]?.speaking && styles.tileSpeakingBorder,
            ]}
          >
            {mySeatNo === 1 && !camOn ? (
              <View style={styles.camOffBox}>
                <VideoOff size={22} color="#64748B" />
                <Text style={styles.camOffText}>Camera off</Text>
              </View>
            ) : (
              <LiveVideoTile
                fallbackUri={seats[0]?.avatar || SEAT_AVATARS[0]}
                camOn={mySeatNo === 1 ? camOn : true}
                style={styles.videoFeedImg}
                cameraTracks={cameraTracks}
                participantId={seats[0]?.userId}
                isLocalSeat={mySeatNo === 1 || seats[0]?.userId === participantId}
                mirror={facingMode === 'user' && (mySeatNo === 1 || seats[0]?.userId === participantId)}
              />
            )}
            <LinearGradient
              colors={['transparent', 'rgba(5,6,10,0.88)']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.videoBottomMeta}>
              <Text style={styles.videoHostName}>👑 {hostName}</Text>
              <Text style={styles.seatCoinsText}>{formatSeatCoins(seats[0]?.coinsEarned)}</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.panelGuestRow}>
            {seats.slice(1, 4).map((seat, idx) => {
              const isMe = seat.seatNo === mySeatNo;
              return (
                <TouchableOpacity
                  key={seat.seatNo}
                  activeOpacity={0.85}
                  onPress={() => onSeatPress(seat)}
                  style={[
                    styles.panelGuestTile,
                    seat.speaking && styles.tileSpeakingBorder,
                  ]}
                >
                  {seat.userId ? (
                    <>
                      {isMe && !camOn ? (
                        <View style={styles.camOffBox}>
                          <VideoOff size={16} color="#64748B" />
                        </View>
                      ) : (
                        <LiveVideoTile
                          fallbackUri={seat.avatar || SEAT_AVATARS[(idx + 1) % SEAT_AVATARS.length]}
                          camOn={isMe ? camOn : true}
                          style={styles.videoFeedImg}
                          cameraTracks={cameraTracks}
                          participantId={seat.userId}
                          isLocalSeat={isMe}
                          mirror={isMe && facingMode === 'user'}
                        />
                      )}
                      <LinearGradient
                        colors={['transparent', 'rgba(5,6,10,0.88)']}
                        style={StyleSheet.absoluteFillObject}
                      />
                      <View style={styles.videoBottomMeta}>
                        <Text style={styles.videoGuestName} numberOfLines={1}>
                          {isMe ? 'You' : seat.userName}
                        </Text>
                        {seat.muted ? <MicOff size={10} color="#F87171" /> : null}
                      </View>
                    </>
                  ) : (
                    <View style={styles.joinCamBox}>
                      <Video size={14} color="#F5D08A" />
                      <Text style={styles.joinCamText}>+ Join</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={styles.fourWayGrid}>
          {seats.slice(0, 4).map((seat, idx) => {
            const isHost = seat.seatNo === 1;
            const isMe = seat.seatNo === mySeatNo;
            return (
              <TouchableOpacity
                key={seat.seatNo}
                activeOpacity={0.86}
                onPress={() => onSeatPress(seat)}
                style={[
                  styles.fourWayTile,
                  isHost && styles.fourWayTileActive,
                  seat.speaking && styles.tileSpeakingBorder,
                ]}
              >
                {seat.userId ? (
                  <>
                    {isMe && !camOn ? (
                      <View style={styles.camOffBox}>
                        <VideoOff size={18} color="#64748B" />
                        <Text style={styles.camOffText}>Cam off</Text>
                      </View>
                    ) : (
                      <LiveVideoTile
                        fallbackUri={seat.avatar || SEAT_AVATARS[idx % SEAT_AVATARS.length]}
                        camOn={isMe ? camOn : true}
                        style={styles.videoFeedImg}
                        cameraTracks={cameraTracks}
                        participantId={seat.userId}
                        isLocalSeat={isMe}
                        mirror={isMe && facingMode === 'user'}
                      />
                    )}
                    <LinearGradient
                      colors={['rgba(5,6,10,0.45)', 'transparent', 'rgba(5,6,10,0.88)']}
                      style={StyleSheet.absoluteFillObject}
                    />
                    <View style={styles.videoBottomMeta}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
                        <Text style={styles.videoHostName} numberOfLines={1}>
                          {isHost ? `👑 ${hostName}` : isMe ? 'You' : seat.userName}
                        </Text>
                        {seat.muted ? <MicOff size={10} color="#F87171" /> : null}
                      </View>
                      <Text style={styles.fourWayScore}>{formatSeatCoins(seat.coinsEarned)}</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.joinCamBox}>
                    <Video size={16} color="#F5D08A" />
                    <Text style={styles.joinCamText}>+ Join Cam</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  videoStageCard: {
    backgroundColor: 'rgba(13, 15, 24, 0.88)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.2)',
    padding: 10,
    gap: 8,
    marginBottom: 8,
  },
  videoStageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  videoLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(225, 29, 116, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  videoLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FB7185' },
  videoLiveLabel: { color: '#FDA4AF', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  camControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tileSpeakingBorder: {
    borderColor: '#34D399',
    borderWidth: 2,
  },
  camToggleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soloCamFrame: {
    height: 184,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0E0B16',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.24)',
    justifyContent: 'flex-end',
  },
  panelWrap: { gap: 6 },
  panelMainCam: {
    height: 132,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#0E0B16',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.22)',
    justifyContent: 'flex-end',
  },
  panelGuestRow: { flexDirection: 'row', gap: 6 },
  panelGuestTile: {
    flex: 1,
    height: 68,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#161124',
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.2)',
  },
  fourWayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fourWayTile: {
    width: '48.8%',
    height: 92,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.22)',
    backgroundColor: '#0E0B16',
  },
  fourWayTileActive: { borderColor: '#F5D08A', borderWidth: 2 },
  videoFeedImg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  camOffBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D0F18',
    gap: 4,
  },
  camOffText: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700' },
  videoBottomMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  videoHostName: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  videoGuestName: { color: '#F8FAFC', fontSize: 10.5, fontWeight: '700' },
  seatCoinsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(5,6,10,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  seatCoinsText: { color: '#F5D08A', fontSize: 10, fontWeight: '800' },
  fourWayScore: { color: '#F5D08A', fontSize: 11.5, fontWeight: '900' },
  joinCamBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(23, 26, 38, 0.9)',
  },
  joinCamText: { color: '#F5D08A', fontSize: 11, fontWeight: '700' },
});

export default VideoStage;
