import React, { memo, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { Flame, Video, Swords, VideoOff, Mic, Crown } from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';
import LiveVideoTile from './LiveVideoTile';
import { SEAT_AVATARS } from '../constants';
import { PKWinner } from '../../../components/PenaltyWheelModal';
import { PKScoreEvent, PKSupporter } from '../../../types';
import { COLORS } from '../../../theme/tokens';

interface PKBarProps {
  pkStatus: string;
  pkMode: string;
  redScore: number;
  blueScore: number;
  fourWaySquads: any[];
  fourWayTargetIdx: number;
  fourWayRanks: string[];
  supporters?: {
    red: PKSupporter[];
    blue: PKSupporter[];
  };
  lastScoreEvent?: PKScoreEvent | null;
  secondsLeft: number;
  is2xBuff: boolean;
  buffPulse: any;
  challengerId?: string;
  challengerName?: string;
  opponentId?: string;
  opponentName: string;
  opponentAvatar?: string;
  hostName: string;
  isRoomHost: boolean;
  isRedFighter?: boolean;
  isBlueFighter?: boolean;
  isLandscape?: boolean;
  pkVideoTileHeight?: number;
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
  supporters,
  lastScoreEvent,
  secondsLeft,
  is2xBuff,
  buffPulse,
  challengerId,
  challengerName,
  opponentId,
  opponentName,
  opponentAvatar,
  hostName,
  isRoomHost,
  isRedFighter = false,
  isBlueFighter = false,
  isLandscape = false,
  pkVideoTileHeight = 148,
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
  const redDisplayName = challengerName || hostName;
  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = redScore === blueScore ? 50 : Math.round((redScore / totalPK) * 100);
  const clampedClashPct = Math.min(88, Math.max(12, redPct));
  const leadLabel =
    redScore > blueScore
      ? `${redDisplayName} Lead`
      : blueScore > redScore
        ? `${opponentName} Lead`
        : 'Tied';

  const clashAnim = useRef(new Animated.Value(clampedClashPct)).current;
  const deltaAnim = useRef(new Animated.Value(0)).current;
  const lastEventAtRef = useRef<number>(0);

  useEffect(() => {
    if (pkStatus !== 'running') return;
    Animated.timing(clashAnim, {
      toValue: clampedClashPct,
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [pkStatus, clampedClashPct, clashAnim]);

  useEffect(() => {
    if (pkStatus !== 'running') return;
    if (!lastScoreEvent?.at || lastScoreEvent.at === lastEventAtRef.current) return;
    lastEventAtRef.current = lastScoreEvent.at;
    deltaAnim.setValue(0);
    Animated.sequence([
      Animated.timing(deltaAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.delay(900),
      Animated.timing(deltaAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  }, [pkStatus, lastScoreEvent?.at, deltaAnim]);

  if (pkStatus !== 'running') return null;

  const animatedRedWidth = clashAnim.interpolate({
    inputRange: [12, 88],
    outputRange: ['12%', '88%'],
  });

  const redSupporters = supporters?.red ?? [];
  const blueSupporters = supporters?.blue ?? [];
  const hasSupporters = redSupporters.length > 0 || blueSupporters.length > 0;

  const renderSupportersRow = () =>
    hasSupporters ? (
      <View style={styles.supportersRow}>
        <View style={styles.supporterSide}>
          {redSupporters.slice(0, 3).map((s, idx) => (
            <View key={s.userId} style={styles.supporterChipRed}>
              <Text style={styles.supporterRank}>{idx + 1}</Text>
              <Text style={styles.supporterName} numberOfLines={1}>
                {s.userName}
              </Text>
              <Text style={styles.supporterPts}>{s.points.toLocaleString()}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.supporterSide, { justifyContent: 'flex-end' }]}>
          {blueSupporters.slice(0, 3).map((s, idx) => (
            <View key={s.userId} style={styles.supporterChipBlue}>
              <Text style={styles.supporterRank}>{idx + 1}</Text>
              <Text style={styles.supporterName} numberOfLines={1}>
                {s.userName}
              </Text>
              <Text style={styles.supporterPts}>{s.points.toLocaleString()}</Text>
            </View>
          ))}
        </View>
      </View>
    ) : null;

  const renderAnimatedClashBar = () => (
    <View style={styles.clashBarWrap}>
      <View style={styles.clashBarShell}>
        <Animated.View style={[styles.clashRedFill, { width: animatedRedWidth }]} />
        <View style={styles.clashBlueFill} />
        <View style={styles.clashDivider} />
      </View>
      {lastScoreEvent ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.deltaPop,
            lastScoreEvent.team === 'red' ? { left: 8 } : { right: 8 },
            {
              opacity: deltaAnim,
              transform: [
                {
                  translateY: deltaAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [6, -6],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={styles.deltaPopText}>
            +{lastScoreEvent.points.toLocaleString()}
            {lastScoreEvent.multiplier > 1 ? ` (${lastScoreEvent.multiplier}x)` : ''}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );

  if (pkMode === 'voice') {
    return (
      <Animated.View
        style={[
          styles.pkStageBox,
          is2xBuff && {
            borderColor: COLORS.gold,
            borderWidth: 1.5,
          },
        ]}
      >
        {is2xBuff && (
          <View style={styles.hypeTag}>
            <Text style={styles.hypeTagText}>2X FINAL SURGE</Text>
          </View>
        )}
        <View style={styles.pkHeaderRow}>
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

          <View style={styles.leadPill}>
            <Crown size={11} color={COLORS.gold} />
            <Text style={styles.leadPillText} numberOfLines={1}>
              {leadLabel}
            </Text>
          </View>

          <Animated.View
            style={[
              styles.pkTimerPill,
              is2xBuff && { borderColor: COLORS.gold, borderWidth: 1, opacity: buffPulse },
            ]}
          >
            <Flame size={12} color={is2xBuff ? COLORS.gold : '#F472B6'} />
            <Text style={styles.pkTimerText}>
              {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
            </Text>
            {is2xBuff ? <Text style={styles.buffTag}>2x</Text> : null}
          </Animated.View>
        </View>

        <View style={styles.voiceTeamsRow}>
          <View style={styles.voiceTeamCol}>
            <Text style={styles.voiceTeamNameRed} numberOfLines={1}>
              {redScore > blueScore ? '👑 ' : ''}
              {redDisplayName}
              {isRedFighter ? ' (You)' : ''}
            </Text>
            <Text style={styles.voiceScoreRed}>{redScore.toLocaleString()}</Text>
          </View>
          <View style={styles.vsBadge}>
            <Text style={styles.vsText}>VS</Text>
          </View>
          <View style={[styles.voiceTeamCol, { alignItems: 'flex-end' }]}>
            <Text style={styles.voiceTeamNameBlue} numberOfLines={1}>
              {blueScore > redScore ? '👑 ' : ''}
              {opponentName}
              {isBlueFighter ? ' (You)' : ''}
            </Text>
            <Text style={styles.voiceScoreBlue}>{blueScore.toLocaleString()}</Text>
          </View>
        </View>

        {renderAnimatedClashBar()}
        {renderSupportersRow()}
      </Animated.View>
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

      {pkMode === 'video' ? (() => {
        const redParticipantId = challengerId || seats[0]?.userId;
        const isRedLocal = Boolean(
          isRedFighter || (redParticipantId && redParticipantId === participantId),
        );
        const blueParticipantId = opponentId;
        const isBlueLocal = Boolean(
          isBlueFighter || (blueParticipantId && blueParticipantId === participantId),
        );
        const redAvatar =
          seats.find((s) => s.userId === redParticipantId)?.avatar ||
          seats[0]?.avatar ||
          SEAT_AVATARS[0];
        const blueAvatar =
          opponentAvatar ||
          seats.find((s) => s.userId === blueParticipantId)?.avatar ||
          SEAT_AVATARS[1];

        const renderRedTile = (tileStyle: any) => (
          <View style={[styles.videoTile, tileStyle, isRedLocal && styles.redTileBorder]}>
            {isRedLocal && !camOn ? (
              <View style={styles.camOffBox}>
                <VideoOff size={22} color="#64748B" />
                <Text style={styles.camOffText}>Camera off</Text>
              </View>
            ) : (
              <LiveVideoTile
                key={`red-${redParticipantId || 'host'}`}
                fallbackUri={redAvatar}
                camOn={isRedLocal ? camOn : true}
                style={styles.videoFeedImg}
                cameraTracks={cameraTracks}
                participantId={redParticipantId}
                isLocalSeat={isRedLocal}
                mirror={isRedLocal}
              />
            )}
            <LinearGradient
              colors={['rgba(5,6,10,0.48)', 'transparent', 'rgba(5,6,10,0.88)']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.videoTopTags}>
              <View style={styles.redLiveBadge}>
                <Text style={styles.liveBadgeText}>
                  RED TEAM{isRedLocal ? ' • YOU' : ''}
                </Text>
              </View>
              {isRedLocal ? (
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
                {redScore > blueScore ? '👑 ' : ''}
                {redDisplayName}
              </Text>
              <Text style={styles.videoScoreRed}>{redScore.toLocaleString()}</Text>
            </View>
          </View>
        );

        const renderBlueTile = (tileStyle: any) => (
          <View style={[styles.videoTile, tileStyle, isBlueLocal && styles.blueTileBorder]}>
            {isBlueLocal && !camOn ? (
              <View style={styles.camOffBox}>
                <VideoOff size={22} color="#64748B" />
                <Text style={styles.camOffText}>Camera off</Text>
              </View>
            ) : (
              <LiveVideoTile
                key={`blue-${blueParticipantId || 'opp'}`}
                fallbackUri={blueAvatar}
                camOn={isBlueLocal ? camOn : true}
                style={styles.videoFeedImg}
                cameraTracks={cameraTracks}
                participantId={blueParticipantId}
                isLocalSeat={isBlueLocal}
                fallbackRemote={!isBlueLocal}
                mirror={isBlueLocal}
              />
            )}
            <LinearGradient
              colors={['rgba(5,6,10,0.48)', 'transparent', 'rgba(5,6,10,0.88)']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.videoTopTags}>
              <View style={styles.blueLiveBadge}>
                <Text style={styles.liveBadgeText}>
                  BLUE TEAM{isBlueLocal ? ' • YOU' : ''}
                </Text>
              </View>
              {isBlueLocal ? (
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
                {blueScore > redScore ? '👑 ' : ''}
                {opponentName}
              </Text>
              <Text style={styles.videoScoreBlue}>{blueScore.toLocaleString()}</Text>
            </View>
          </View>
        );

        if (isLandscape) {
          return (
            <View style={[styles.videoSplitRow, { height: pkVideoTileHeight }]}>
              {renderRedTile({ flex: 1, height: '100%' })}
              <View style={styles.vsBadge}>
                <Text style={styles.vsText}>VS</Text>
              </View>
              {renderBlueTile({ flex: 1, height: '100%' })}
            </View>
          );
        }

        return (
          <View style={styles.videoStackedWrap}>
            {renderRedTile({ width: '100%', height: pkVideoTileHeight })}
            <View style={styles.centerDividerWrap}>
              <View style={styles.centerScoreHeader}>
                <Text style={styles.centerScoreRed} numberOfLines={1}>
                  {redScore.toLocaleString()}
                </Text>
                <View style={styles.centerVsPill}>
                  <Text style={styles.vsText}>VS</Text>
                </View>
                <Text style={styles.centerScoreBlue} numberOfLines={1}>
                  {blueScore.toLocaleString()}
                </Text>
              </View>
              {renderAnimatedClashBar()}
            </View>
            {renderBlueTile({ width: '100%', height: pkVideoTileHeight })}
          </View>
        );
      })() : pkMode === 'fourway' ? (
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

      {(pkMode !== 'video' || isLandscape) && renderAnimatedClashBar()}
      {renderSupportersRow()}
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
  videoStackedWrap: {
    gap: 6,
  },
  centerDividerWrap: {
    backgroundColor: 'rgba(14, 11, 22, 0.92)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.22)',
  },
  centerScoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  centerScoreRed: {
    color: '#F43F5E',
    fontSize: 13,
    fontWeight: '900',
    flex: 1,
  },
  centerScoreBlue: {
    color: '#C084FC',
    fontSize: 13,
    fontWeight: '900',
    flex: 1,
    textAlign: 'right',
  },
  centerVsPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  redTileBorder: {
    borderWidth: 1.5,
    borderColor: 'rgba(244, 63, 94, 0.7)',
  },
  blueTileBorder: {
    borderWidth: 1.5,
    borderColor: 'rgba(192, 132, 252, 0.7)',
  },
  videoTile: {
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#05060A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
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
    color: '#F43F5E',
    fontSize: 12,
    fontWeight: '800',
  },
  videoScoreBlue: {
    color: '#C084FC',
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
    backgroundColor: '#E11D48',
  },
  clashBlueFill: {
    flex: 1,
    height: '100%',
    backgroundColor: '#9333EA',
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
  leadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245,208,138,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.35)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 120,
  },
  leadPillText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
  },
  voiceTeamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  voiceTeamCol: {
    flex: 1,
  },
  voiceTeamNameRed: {
    color: '#FDA4AF',
    fontSize: 11,
    fontWeight: '700',
  },
  voiceTeamNameBlue: {
    color: '#D8B4FE',
    fontSize: 11,
    fontWeight: '700',
  },
  voiceScoreRed: {
    color: '#F43F5E',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 1,
  },
  voiceScoreBlue: {
    color: '#C084FC',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 1,
  },
  clashBarWrap: {
    position: 'relative',
    marginTop: 8,
  },
  clashDivider: {
    width: 2,
    height: '100%',
    backgroundColor: COLORS.gold,
  },
  deltaPop: {
    position: 'absolute',
    top: -18,
    backgroundColor: 'rgba(14,11,22,0.94)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    zIndex: 8,
  },
  deltaPopText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
  },
  supportersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  supporterSide: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  supporterChipRed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(225,29,72,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(244,63,94,0.35)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: 110,
  },
  supporterChipBlue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(147,51,234,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(192,132,252,0.35)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: 110,
  },
  supporterRank: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
  },
  supporterName: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '600',
    flexShrink: 1,
  },
  supporterPts: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '800',
  },
});
