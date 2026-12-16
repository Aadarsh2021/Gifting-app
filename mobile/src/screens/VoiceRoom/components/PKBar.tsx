import React, { memo } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { Flame, Video, Swords, VideoOff, Mic } from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';
import LiveVideoTile from './LiveVideoTile';
import { SEAT_AVATARS } from '../constants';
import { PKWinner } from '../../../components/PenaltyWheelModal';

interface PKBarProps {
  pkStatus: string;
  pkMode: string;
  redScore: number;
  blueScore: number;
  fourWaySquads: any[];
  fourWayTargetIdx: number;
  fourWayRanks: string[];
  secondsLeft: number;
  is2xBuff: boolean;
  buffPulse: any;
  opponentName: string;
  hostName: string;
  isRoomHost: boolean;
  camOn: boolean;
  setCamOn: (f: (c: boolean) => boolean) => void;
  cameraTracks: any[];
  seats: any[];
  mySeatNo: number | null;
  participantId: string;
  roomId: string;
  syncPK: (patch: any) => void;
  getSocket: () => any;
  setFourWayTarget: (idx: number) => void;
  setPenaltyWinner: (w: PKWinner | null) => void;
  isShort?: boolean;
}

export const PKBar = memo(function PKBar({
  pkStatus,
  pkMode,
  redScore,
  blueScore,
  fourWaySquads,
  fourWayTargetIdx,
  fourWayRanks,
  secondsLeft,
  is2xBuff,
  buffPulse,
  opponentName,
  hostName,
  isRoomHost,
  camOn,
  setCamOn,
  cameraTracks,
  seats,
  mySeatNo,
  participantId,
  roomId,
  syncPK,
  getSocket,
  setFourWayTarget,
  setPenaltyWinner,
  isShort = false,
}: PKBarProps) {
  if (pkStatus !== 'running') return null;

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);
  const clampedClashPct = Math.min(88, Math.max(12, redPct));

  if (pkMode === 'voice') {
    return (
      <View style={[styles.pkHeaderRow, { marginBottom: 12 }]}>
        {isRoomHost ? (
          <View style={styles.pkModeToggle}>
            <TouchableOpacity
              onPress={() => {
                syncPK({ mode: 'voice' });
                getSocket().emit('pk:mode', { roomId, mode: 'voice' });
              }}
              style={[styles.pkModeBtn, styles.pkModeBtnActive]}
            >
              <Mic size={10} color="#05060A" />
              <Text style={[styles.pkModeText, { color: '#05060A' }]}>Voice</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                syncPK({ mode: 'video' });
                getSocket().emit('pk:mode', { roomId, mode: 'video' });
              }}
              style={styles.pkModeBtn}
            >
              <Video size={10} color="#94A3B8" />
              <Text style={styles.pkModeText}>Video</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.pkModeToggle}>
            <View style={[styles.pkModeBtn, styles.pkModeBtnActive]}>
              <Mic size={10} color="#05060A" />
              <Text style={[styles.pkModeText, { color: '#05060A' }]}>Voice PK</Text>
            </View>
          </View>
        )}

        <View style={{ flex: 1, marginHorizontal: 10 }}>
          <View style={styles.voicePkScoreRow}>
            <Text style={[styles.voicePkScore, { color: '#F472B6' }]}>{redScore.toLocaleString()}</Text>
            <Text style={styles.voicePkLeadNote}>
              {is2xBuff ? '2x Bonus!' : redScore >= blueScore ? 'Red Lead' : 'Blue Lead'}
            </Text>
            <Text style={[styles.voicePkScore, { color: '#818CF8' }]}>{blueScore.toLocaleString()}</Text>
          </View>
          <View style={[styles.clashBarShell, { marginTop: 2 }]}>
            <View style={[styles.clashRedFill, { width: `${clampedClashPct}%` as `${number}%` }]} />
            <View style={styles.clashBlueFill} />
          </View>
        </View>

        <Animated.View
          style={[
            styles.pkTimerPill,
            is2xBuff && { borderColor: '#F5D08A', borderWidth: 1, opacity: buffPulse },
          ]}
        >
          <Flame size={12} color={is2xBuff ? '#F5D08A' : '#F472B6'} />
          <Text style={styles.pkTimerText}>
            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </Text>
          {is2xBuff ? <Text style={styles.buffTag}>2x</Text> : null}
        </Animated.View>
      </View>
    );
  }

  return (
    <Animated.View
      style={[
        styles.pkStageBox,
        is2xBuff && {
          borderColor: '#FF2A55',
          borderWidth: 2,
          shadowColor: '#FF2A55',
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.8,
          shadowRadius: 10,
          elevation: 10,
        },
      ]}
    >
      {is2xBuff && (
        <View style={styles.hypeTag}>
          <Text style={styles.hypeTagText}>🔥 2X POINTS 🔥</Text>
        </View>
      )}
      <View style={styles.pkHeaderRow}>
        {isRoomHost ? (
          <View style={styles.pkModeToggle}>
            <TouchableOpacity
              onPress={() => {
                syncPK({ mode: 'video' });
                getSocket().emit('pk:mode', { roomId, mode: 'video' });
              }}
              style={[styles.pkModeBtn, pkMode === 'video' && styles.pkModeBtnActive]}
            >
              <Video size={10} color={pkMode === 'video' ? '#05060A' : '#94A3B8'} />
              <Text style={[styles.pkModeText, pkMode === 'video' && { color: '#05060A' }]}>
                Video
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                syncPK({ mode: 'fourway' });
                getSocket().emit('pk:mode', { roomId, mode: 'fourway' });
              }}
              style={[styles.pkModeBtn, pkMode === 'fourway' && styles.pkModeBtnActive]}
            >
              <Swords size={10} color={pkMode === 'fourway' ? '#05060A' : '#94A3B8'} />
              <Text style={[styles.pkModeText, pkMode === 'fourway' && { color: '#05060A' }]}>
                4-Way
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.pkModeToggle}>
            <View style={[styles.pkModeBtn, styles.pkModeBtnActive]}>
              <Swords size={10} color="#05060A" />
              <Text style={[styles.pkModeText, { color: '#05060A' }]}>
                {pkMode === 'fourway' ? '4-Way PK' : 'Video PK'}
              </Text>
            </View>
          </View>
        )}

        <Animated.View
          style={[
            styles.pkTimerPill,
            is2xBuff && { borderColor: '#F5D08A', borderWidth: 1, opacity: buffPulse },
          ]}
        >
          <Flame size={12} color={is2xBuff ? '#F5D08A' : '#F472B6'} />
          <Text style={styles.pkTimerText}>
            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </Text>
          {is2xBuff ? <Text style={styles.buffTag}>2x</Text> : null}
        </Animated.View>
      </View>

      {pkMode === 'video' ? (
        <View style={[styles.videoSplitRow, isShort && { height: 124 }]}>
          <View style={styles.videoTile}>
            {camOn ? (
              <LiveVideoTile
                fallbackUri={SEAT_AVATARS[0]}
                camOn={camOn}
                style={styles.videoFeedImg}
                cameraTracks={cameraTracks}
                participantId={seats[0]?.userId}
                isLocalSeat={mySeatNo === 1 || seats[0]?.userId === participantId}
              />
            ) : (
              <View style={styles.camOffBox}>
                <VideoOff size={22} color="#64748B" />
                <Text style={styles.camOffText}>Camera off</Text>
              </View>
            )}
            <LinearGradient
              colors={['rgba(5,6,10,0.55)', 'transparent', 'rgba(5,6,10,0.88)']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.videoTopTags}>
              <View style={styles.redLiveBadge}>
                <Text style={styles.liveBadgeText}>Red</Text>
              </View>
              {mySeatNo !== null ? (
                <TouchableOpacity
                  onPress={() => setCamOn((c) => !c)}
                  style={styles.camToggleBtn}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={camOn ? 'Turn off camera' : 'Turn on camera'}
                >
                  {camOn ? (
                    <Video size={11} color="#F8FAFC" />
                  ) : (
                    <VideoOff size={11} color="#F8FAFC" />
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.videoBottomMeta}>
              <Text style={styles.videoHostName} numberOfLines={1}>
                {redScore >= blueScore ? '👑 ' : ''}
                {hostName}
              </Text>
              <Text style={styles.videoScoreRed}>{redScore.toLocaleString()}</Text>
            </View>
          </View>

          <View style={styles.vsBadge}>
            <Text style={styles.vsText}>VS</Text>
          </View>

          <View style={styles.videoTile}>
            <LiveVideoTile
              fallbackUri={SEAT_AVATARS[1]}
              camOn
              style={styles.videoFeedImg}
              cameraTracks={cameraTracks}
              participantId={seats[1]?.userId}
              fallbackRemote
            />
            <LinearGradient
              colors={['rgba(5,6,10,0.55)', 'transparent', 'rgba(5,6,10,0.88)']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.videoTopTags}>
              <View style={styles.blueLiveBadge}>
                <Text style={styles.liveBadgeText}>Blue</Text>
              </View>
            </View>
            <View style={styles.videoBottomMeta}>
              <Text style={styles.videoHostName} numberOfLines={1}>
                {blueScore > redScore ? '👑 ' : ''}
                {opponentName}
              </Text>
              <Text style={styles.videoScoreBlue}>{blueScore.toLocaleString()}</Text>
            </View>
          </View>
        </View>
      ) : pkMode === 'fourway' ? (
        <View style={styles.fourWayGrid}>
          {fourWaySquads.map((sq, idx) => {
            const rank = fourWayRanks.indexOf(sq.id) + 1;
            const isTarget = fourWayTargetIdx === idx;
            return (
              <TouchableOpacity
                key={sq.id}
                activeOpacity={0.85}
                onPress={() => setFourWayTarget(idx)}
                style={[
                  styles.fourWayCard,
                  { borderColor: sq.color },
                  isTarget && styles.fourWayCardActive,
                ]}
              >
                <View style={styles.fourWayTopRow}>
                  <Text style={[styles.fourWayRankText, { color: sq.color }]}>#{rank}</Text>
                </View>
                <Text style={styles.fourWayName} numberOfLines={1}>
                  {sq.name}
                </Text>
                <Text style={styles.fourWayScore}>{sq.score.toLocaleString()}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      <View style={styles.clashBarShell}>
        <View style={[styles.clashRedFill, { width: `${clampedClashPct}%` }]} />
        <View style={styles.clashBlueFill} />
        <Text style={styles.clashPctText}>
          {redPct}% - {100 - redPct}%
        </Text>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  pkStageBox: {
    backgroundColor: 'rgba(13,15,24,0.85)',
    borderRadius: 16,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    position: 'relative',
  },
  hypeTag: {
    position: 'absolute',
    top: -12,
    left: '50%',
    transform: [{ translateX: -40 }],
    backgroundColor: '#FF2A55',
    paddingHorizontal: 12,
    paddingVertical: 2,
    borderRadius: 10,
    zIndex: 10,
  },
  hypeTagText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 12,
  },
  pkHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  pkModeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
    padding: 2,
  },
  pkModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pkModeBtnActive: {
    backgroundColor: '#F5D08A',
  },
  pkModeText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  pkTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pkTimerText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
  },
  buffTag: {
    color: '#F5D08A',
    fontSize: 9,
    fontWeight: '900',
  },
  videoSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 140,
  },
  videoTile: {
    flex: 1,
    height: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#05060A',
  },
  videoFeedImg: {
    width: '100%',
    height: '100%',
  },
  camOffBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D0F18',
  },
  camOffText: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
  },
  videoTopTags: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 2,
  },
  redLiveBadge: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  blueLiveBadge: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  camToggleBtn: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBottomMeta: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 2,
  },
  videoHostName: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  videoScoreRed: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '800',
  },
  videoScoreBlue: {
    color: '#3B82F6',
    fontSize: 12,
    fontWeight: '800',
  },
  vsBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  vsText: {
    color: '#05060A',
    fontSize: 10,
    fontWeight: '900',
  },
  fourWayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fourWayCard: {
    width: '48%',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10,
    padding: 6,
    borderWidth: 1,
  },
  fourWayCardActive: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  fourWayTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fourWayRankText: {
    fontSize: 10,
    fontWeight: '800',
  },
  fourWayBoostBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fourWayBoostText: {
    color: '#05060A',
    fontSize: 9,
    fontWeight: '800',
  },
  fourWayName: {
    color: '#F8FAFC',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  fourWayScore: {
    color: '#F5D08A',
    fontSize: 11,
    fontWeight: '800',
  },
  clashBarShell: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    overflow: 'hidden',
    marginTop: 8,
    position: 'relative',
  },
  clashRedFill: {
    height: '100%',
    backgroundColor: '#EF4444',
  },
  clashBlueFill: {
    flex: 1,
    height: '100%',
    backgroundColor: '#3B82F6',
  },
  clashPctText: {
    position: 'absolute',
    alignSelf: 'center',
    color: '#F8FAFC',
    fontSize: 8,
    fontWeight: '800',
  },
  voicePkScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  voicePkScore: {
    fontSize: 11,
    fontWeight: '800',
  },
  voicePkLeadNote: {
    color: '#F5D08A',
    fontSize: 10,
    fontWeight: '700',
  },
});
