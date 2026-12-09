import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path, Circle, Text as SvgText, Polygon } from 'react-native-svg';
import { Coins, Crown, Dices, Sparkles, Trophy, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

interface WheelSlice {
  id: number;
  name: string;
  short: string;
  multiplier: number;
  winChance: number;
  color: string;
}

const GREEDY_SLICES: WheelSlice[] = [
  { id: 0, name: 'Pizza', short: '2x', multiplier: 2, winChance: 47.5, color: '#4F46E5' },
  { id: 1, name: 'Chai', short: '2x', multiplier: 2, winChance: 47.5, color: '#0F766E' },
  { id: 2, name: 'Crown', short: '10x', multiplier: 10, winChance: 9.5, color: '#D97706' },
  { id: 3, name: 'Burger', short: '2x', multiplier: 2, winChance: 47.5, color: '#7C3AED' },
  { id: 4, name: 'Trophy', short: '5x', multiplier: 5, winChance: 19, color: '#DB2777' },
  { id: 5, name: 'Donut', short: '2x', multiplier: 2, winChance: 47.5, color: '#2563EB' },
  { id: 6, name: 'Gem', short: '5x', multiplier: 5, winChance: 19, color: '#B4136D' },
  { id: 7, name: 'Fire', short: '2x', multiplier: 2, winChance: 47.5, color: '#059669' },
];

const GREEDY_TIERS = [
  { label: '2x Food', sliceIndices: [0, 1, 3, 5, 7], multiplier: 2, winChance: 47.5, odds: '47.5%' },
  { label: '5x Elite', sliceIndices: [4, 6], multiplier: 5, winChance: 19, odds: '19%' },
  { label: '10x Crown', sliceIndices: [2], multiplier: 10, winChance: 9.5, odds: '9.5%' },
];

const LIVE_TICKER = [
  'Aarav bet 100c -> 5x',
  'Simran won +500c',
  'Kabir bet 50c -> 10x',
];

const BET_AMOUNTS = [10, 50, 100, 500];

const LUDO_PLAYERS = [
  { id: 'you', name: 'You', color: COLORS.emerald },
  { id: 'kabir', name: 'Kabir', color: COLORS.accentMagenta },
  { id: 'simran', name: 'Simran', color: COLORS.gold },
  { id: 'riya', name: 'Riya', color: COLORS.accentIndigoGlow },
];

const LUDO_GOAL = 20;

// 7x7 grid perimeter coordinates (20 outer path cells mapped cleanly around 4 corner yards)
const TRACK_CELLS: readonly [number, number][] = [
  [0, 2], [0, 3], [0, 4],
  [1, 4], [2, 4], [2, 5], [2, 6],
  [3, 6], [4, 6], [4, 5], [4, 4],
  [5, 4], [6, 4], [6, 3], [6, 2],
  [5, 2], [4, 2], [4, 1], [4, 0],
  [3, 0],
];

const PIP_POSITIONS: Record<number, readonly [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function buildSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

function DiceFace({ value, size = 64 }: { value: number; size?: number }) {
  const pips = PIP_POSITIONS[value] ?? PIP_POSITIONS[6];
  return (
    <View style={[styles.diceCube, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {pips.map(([cx, cy], idx) => (
          <Circle key={idx} cx={cx} cy={cy} r={10} fill="#1E1B4B" />
        ))}
      </Svg>
    </View>
  );
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function GreedyGameModal({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { user, updateBalances, addTransaction } = useAppStore();
  const [game, setGame] = useState<'Greedy' | 'Dice' | 'Ludo'>('Greedy');
  const [bet, setBet] = useState<number>(50);
  const [greedyPick, setGreedyPick] = useState<number>(0);
  const [dicePick, setDicePick] = useState<'Even' | 'Odd'>('Even');
  const [rolledFace, setRolledFace] = useState<number>(6);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ text: string; won: boolean } | null>(null);

  // Quick Ludo 4-player 2D board state
  const [ludoActive, setLudoActive] = useState(false);
  const [ludoPos, setLudoPos] = useState<number[]>([0, 0, 0, 0]);
  const [lastRoll, setLastRoll] = useState<number | null>(null);

  const wheelDegRef = useRef(0);
  const wheelSpinAnim = useRef(new Animated.Value(0)).current;
  const diceSpinAnim = useRef(new Animated.Value(0)).current;
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible && spinTimerRef.current) {
      clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
      setSpinning(false);
    }
    return () => {
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
    };
  }, [visible]);

  const playRound = () => {
    if (spinning || bet <= 0 || !user || user.coins < bet) {
      if (!spinning && (!user || user.coins < bet)) {
        Alert.alert('Insufficient Coins', 'Need more Coins to place this bet.');
      }
      return;
    }

    setSpinning(true);
    setResult(null);
    updateBalances(-bet, 0);

    if (game === 'Greedy') {
      const option = GREEDY_TIERS[greedyPick];
      const win = Math.random() * 100 < option.winChance;
      const candidateSlices = win
        ? option.sliceIndices
        : GREEDY_SLICES.map((_, i) => i).filter((i) => !option.sliceIndices.includes(i));
      const landingIdx = candidateSlices[Math.floor(Math.random() * candidateSlices.length)];
      const sliceAngle = 360 / GREEDY_SLICES.length;
      const landingCenterDeg = landingIdx * sliceAngle + sliceAngle / 2;
      const targetMod = (360 - landingCenterDeg) % 360;
      const currentMod = wheelDegRef.current % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const nextDeg = wheelDegRef.current + 360 * 4 + delta;
      wheelDegRef.current = nextDeg;

      Animated.timing(wheelSpinAnim, {
        toValue: nextDeg,
        duration: 1900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();

      spinTimerRef.current = setTimeout(() => {
        spinTimerRef.current = null;
        const landedSlice = GREEDY_SLICES[landingIdx];
        const payout = win ? bet * option.multiplier : 0;
        if (payout > 0) updateBalances(payout, 0);
        addTransaction({
          title: win ? `Greedy ${landedSlice.name} ${option.multiplier}x Win` : `Greedy ${option.label} Bet`,
          amount: win ? `+${payout.toLocaleString()} Coins` : `-${bet.toLocaleString()} Coins`,
          kind: win ? 'credit' : 'debit',
        });
        setResult({
          won: win,
          text: win
            ? `Landed ${landedSlice.name} (${option.multiplier}x)! Won +${payout.toLocaleString()} Coins!`
            : `Landed ${landedSlice.name} (${landedSlice.short}) • -${bet} Coins. Try again!`,
        });
        setSpinning(false);
      }, 1950);
      return;
    }

    // Dice roll with tumbling cube animation
    diceSpinAnim.setValue(0);
    Animated.timing(diceSpinAnim, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.back(1.2)),
      useNativeDriver: true,
    }).start();

    spinTimerRef.current = setTimeout(() => {
      spinTimerRef.current = null;
      const n = 1 + Math.floor(Math.random() * 6);
      setRolledFace(n);
      const parity = n % 2 === 0 ? 'Even' : 'Odd';
      const win = dicePick === parity;
      const payout = win ? Math.floor(bet * 1.9) : 0;
      if (payout > 0) updateBalances(payout, 0);
      addTransaction({
        title: win ? `Dice ${parity} Win (${n})` : `Dice ${parity} Bet (${n})`,
        amount: win ? `+${payout.toLocaleString()} Coins` : `-${bet.toLocaleString()} Coins`,
        kind: win ? 'credit' : 'debit',
      });
      setResult({
        won: win,
        text: win
          ? `Rolled ${n} (${parity}) • Won +${payout.toLocaleString()} Coins!`
          : `Rolled ${n} (${parity}) • Lost -${bet} Coins.`,
      });
      setSpinning(false);
    }, 680);
  };

  const startOrRollLudo = () => {
    if (!ludoActive) {
      if (!user || user.coins < bet) {
        Alert.alert('Insufficient Coins', 'Need more Coins to join Ludo pot.');
        return;
      }
      updateBalances(-bet, 0);
      addTransaction({
        title: `Ludo Match Entry (${bet}c)`,
        amount: `-${bet.toLocaleString()} Coins`,
        kind: 'debit',
      });
      setLudoPos([0, 0, 0, 0]);
      setLastRoll(null);
      setResult(null);
      setLudoActive(true);
      return;
    }

    const myRoll = 1 + Math.floor(Math.random() * 6);
    setLastRoll(myRoll);

    const next = ludoPos.map((pos, idx) => {
      const step = idx === 0 ? myRoll : 1 + Math.floor(Math.random() * 6);
      return Math.min(LUDO_GOAL, pos + step);
    });
    setLudoPos(next);

    const winnerIdx = next.findIndex((p) => p >= LUDO_GOAL);
    if (winnerIdx !== -1) {
      setLudoActive(false);
      if (winnerIdx === 0) {
        const payout = Math.floor(bet * 3.6);
        updateBalances(payout, 0);
        addTransaction({
          title: 'In-Room Ludo Winner!',
          amount: `+${payout.toLocaleString()} Coins`,
          kind: 'credit',
        });
        setResult({
          won: true,
          text: `You reached Center Crown first (rolled ${myRoll})! Won +${payout.toLocaleString()} Coins!`,
        });
      } else {
        setResult({
          won: false,
          text: `${LUDO_PLAYERS[winnerIdx].name} reached Center Crown first. Play next match!`,
        });
      }
    }
  };

  const wheelRotate = wheelSpinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  });

  const diceRotate = diceSpinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const diceScale = diceSpinAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.18, 1],
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Sparkles size={16} color={COLORS.gold} />
              <Text style={styles.title}>Coin-Only Room Games</Text>
            </View>
            <View style={styles.headerRight}>
              <View style={styles.balChip}>
                <Coins size={12} color={COLORS.gold} />
                <Text style={styles.balText}>{(user?.coins ?? 0).toLocaleString()}</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close room games"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.gameRow}>
            {(['Greedy', 'Dice', 'Ludo'] as const).map((g) => {
              const active = game === g;
              return (
                <TouchableOpacity
                  key={g}
                  disabled={spinning}
                  style={[styles.gameBtn, active && styles.gameBtnActive]}
                  onPress={() => {
                    setGame(g);
                    setResult(null);
                  }}
                >
                  <Text style={[styles.gameText, active && styles.gameTextActive]}>{g}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: 370 }}
            contentContainerStyle={{ gap: 10 }}
          >
            {game === 'Greedy' ? (
              <View style={styles.greedyWrap}>
                {/* Live Room Bets Ticker */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tickerRow}>
                  {LIVE_TICKER.map((item) => (
                    <View key={item} style={styles.tickerPill}>
                      <Text style={styles.tickerText}>{item}</Text>
                    </View>
                  ))}
                </ScrollView>

                {/* Spinning 8-Slice Roulette Wheel */}
                <View style={styles.wheelStage}>
                  <View style={styles.pointerWrap}>
                    <Svg width={24} height={18} viewBox="0 0 24 18">
                      <Polygon points="12,18 2,2 22,2" fill={COLORS.gold} stroke="#2A1700" strokeWidth={2} />
                    </Svg>
                  </View>

                  <Animated.View style={{ transform: [{ rotate: wheelRotate }] }}>
                    <Svg width={186} height={186} viewBox="0 0 200 200">
                      <Circle cx={100} cy={100} r={98} fill="#1E1B4B" stroke={COLORS.gold} strokeWidth={4} />
                      <G>
                        {GREEDY_SLICES.map((slice, idx) => {
                          const sliceAngle = 360 / GREEDY_SLICES.length;
                          const start = idx * sliceAngle;
                          const end = start + sliceAngle;
                          const mid = start + sliceAngle / 2;
                          const labelPos = polarToCartesian(100, 100, 62, mid);
                          const multPos = polarToCartesian(100, 100, 42, mid);
                          const isSelected = GREEDY_TIERS[greedyPick].sliceIndices.includes(idx);

                          return (
                            <G key={slice.id}>
                              <Path
                                d={buildSlicePath(100, 100, 92, start, end)}
                                fill={slice.color}
                                stroke={isSelected ? '#FDE047' : 'rgba(255,255,255,0.28)'}
                                strokeWidth={isSelected ? 2.5 : 1}
                              />
                              <SvgText
                                x={labelPos.x}
                                y={labelPos.y}
                                fill="#FFFFFF"
                                fontSize={10}
                                fontWeight="800"
                                textAnchor="middle"
                                alignmentBaseline="middle"
                              >
                                {slice.name}
                              </SvgText>
                              <SvgText
                                x={multPos.x}
                                y={multPos.y}
                                fill="#FDE047"
                                fontSize={10.5}
                                fontWeight="900"
                                textAnchor="middle"
                                alignmentBaseline="middle"
                              >
                                {slice.short}
                              </SvgText>
                            </G>
                          );
                        })}
                      </G>
                      <Circle cx={100} cy={100} r={20} fill={COLORS.gold} stroke="#2A1700" strokeWidth={3} />
                      <SvgText x={100} y={104} fill="#2A1700" fontSize={10} fontWeight="900" textAnchor="middle">
                        SPIN
                      </SvgText>
                    </Svg>
                  </Animated.View>
                </View>

                <View style={styles.optionList}>
                  {GREEDY_TIERS.map((opt, idx) => (
                    <TouchableOpacity
                      key={opt.label}
                      disabled={spinning}
                      style={[styles.optionCard, greedyPick === idx && styles.optionSelected]}
                      onPress={() => setGreedyPick(idx)}
                    >
                      <Text style={styles.optionLabel}>{opt.label}</Text>
                      <Text style={styles.optionOdds}>Win {opt.odds}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : game === 'Dice' ? (
              <View style={styles.diceStageWrap}>
                <Animated.View
                  style={{
                    transform: [{ rotate: diceRotate }, { scale: diceScale }],
                  }}
                >
                  <DiceFace value={rolledFace} size={74} />
                </Animated.View>
                <Text style={styles.diceHint}>Last Rolled: {rolledFace} ({rolledFace % 2 === 0 ? 'Even' : 'Odd'})</Text>

                <View style={styles.optionList}>
                  {(['Even', 'Odd'] as const).map((side) => (
                    <TouchableOpacity
                      key={side}
                      disabled={spinning}
                      style={[styles.optionCard, dicePick === side && styles.optionSelected]}
                      onPress={() => setDicePick(side)}
                    >
                      <Text style={styles.optionLabel}>{side} (1.9x)</Text>
                      <Text style={styles.optionOdds}>{side === 'Even' ? 'Roll 2, 4, 6' : 'Roll 1, 3, 5'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.ludoBoard}>
                <View style={styles.ludoTop}>
                  <View style={styles.ludoTitleWrap}>
                    <Dices size={14} color={COLORS.gold} />
                    <Text style={styles.ludoTitle}>2D Party Ludo (Pot 3.6x)</Text>
                  </View>
                  {lastRoll ? (
                    <View style={styles.ludoRollChip}>
                      <DiceFace value={lastRoll} size={22} />
                      <Text style={styles.ludoRollTag}>+{lastRoll}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Real 7x7 2D Ludo Board */}
                <View style={styles.ludoGrid}>
                  {Array.from({ length: 7 }, (_, r) => (
                    <View key={r} style={styles.ludoGridRow}>
                      {Array.from({ length: 7 }, (_, c) => {
                        const isTL = r < 2 && c < 2;
                        const isTR = r < 2 && c > 4;
                        const isBL = r > 4 && c < 2;
                        const isBR = r > 4 && c > 4;
                        const isCenter = r === 3 && c === 3;
                        const trackIdx = TRACK_CELLS.findIndex(([tr, tc]) => tr === r && tc === c);

                        const pawnsHere = LUDO_PLAYERS.filter((_, pIdx) => {
                          const pos = ludoPos[pIdx];
                          if (pos >= LUDO_GOAL) return isCenter;
                          if (pos === 0) {
                            return (
                              (pIdx === 0 && r === 0 && c === 0) ||
                              (pIdx === 1 && r === 0 && c === 6) ||
                              (pIdx === 2 && r === 6 && c === 0) ||
                              (pIdx === 3 && r === 6 && c === 6)
                            );
                          }
                          return trackIdx === (pos - 1 + pIdx * 5) % TRACK_CELLS.length;
                        });

                        let cellBg = 'rgba(255,255,255,0.04)';
                        if (isTL) cellBg = 'rgba(16,185,129,0.24)';
                        else if (isTR) cellBg = 'rgba(236,72,153,0.24)';
                        else if (isBL) cellBg = 'rgba(245,158,11,0.24)';
                        else if (isBR) cellBg = 'rgba(99,102,241,0.26)';
                        else if (isCenter) cellBg = 'rgba(245,158,11,0.38)';
                        else if (trackIdx >= 0) cellBg = 'rgba(255,255,255,0.12)';

                        return (
                          <View
                            key={`${r}-${c}`}
                            style={[
                              styles.ludoCell,
                              { backgroundColor: cellBg },
                              isCenter && styles.ludoCenterCell,
                            ]}
                          >
                            {isCenter && pawnsHere.length === 0 ? (
                              <Crown size={12} color={COLORS.gold} />
                            ) : null}
                            <View style={styles.pawnCluster}>
                              {pawnsHere.map((p) => (
                                <View key={p.id} style={[styles.pawnDot, { backgroundColor: p.color }]} />
                              ))}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>

                <View style={styles.ludoLegendRow}>
                  {LUDO_PLAYERS.map((pl, idx) => (
                    <View key={pl.id} style={styles.ludoLegendItem}>
                      <View style={[styles.legendDot, { backgroundColor: pl.color }]} />
                      <Text style={styles.ludoSteps} numberOfLines={1}>
                        {pl.name} {ludoPos[idx]}/{LUDO_GOAL}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.ludoFoot}>
                  <Trophy size={12} color={COLORS.gold} />
                  <Text style={styles.ludoFootText}>
                    First pawn to Center Crown wins +{Math.floor(bet * 3.6).toLocaleString()} Coins
                  </Text>
                </View>
              </View>
            )}

            {/* Bet Selector */}
            <View style={styles.betRow}>
              <Text style={styles.betLabel}>Entry:</Text>
              {BET_AMOUNTS.map((amt) => {
                const active = bet === amt;
                return (
                  <TouchableOpacity
                    key={amt}
                    disabled={spinning || (ludoActive && game === 'Ludo')}
                    onPress={() => setBet(amt)}
                    style={[styles.betChip, active && styles.betChipActive]}
                  >
                    <Text style={[styles.betText, active && styles.betTextActive]}>{amt}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <TouchableOpacity
            style={[styles.primaryBtn, spinning && { opacity: 0.7 }]}
            onPress={game === 'Ludo' ? startOrRollLudo : playRound}
            disabled={spinning}
          >
            <Text style={styles.primaryText}>
              {game === 'Ludo'
                ? ludoActive
                  ? 'Roll Ludo Dice'
                  : `Join Ludo Pot (${bet} Coins)`
                : spinning
                  ? 'Spinning...'
                  : game === 'Greedy'
                    ? `Spin Wheel (${bet} Coins)`
                    : `Roll Dice (${bet} Coins)`}
            </Text>
          </TouchableOpacity>

          {result ? (
            <View style={[styles.resultBox, result.won ? styles.resultWin : styles.resultLose]}>
              <Text style={[styles.resultText, { color: result.won ? COLORS.emerald : COLORS.textPrimary }]}>
                {result.text}
              </Text>
            </View>
          ) : null}

          <Text style={styles.note}>
            Transparent RNG odds • Coin-only social mini-games (non-RMG)
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 10,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.bgPrimary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  balText: { color: COLORS.gold, fontSize: 12, fontWeight: '800' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  gameRow: { flexDirection: 'row', gap: 8 },
  gameBtn: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  gameBtnActive: { borderColor: COLORS.accentIndigoGlow, backgroundColor: 'rgba(99,102,241,0.2)' },
  gameText: { color: COLORS.textSecondary, fontWeight: '700', textAlign: 'center', fontSize: 13 },
  gameTextActive: { color: COLORS.textPrimary },
  greedyWrap: { gap: 10, alignItems: 'center' },
  tickerRow: { gap: 6, paddingHorizontal: 2 },
  tickerPill: {
    backgroundColor: 'rgba(99,102,241,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.35)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  tickerText: { color: COLORS.textPrimary, fontSize: 10.5, fontWeight: '700' },
  wheelStage: { alignItems: 'center', justifyContent: 'center', paddingTop: 10 },
  pointerWrap: { position: 'absolute', top: 0, zIndex: 10 },
  diceStageWrap: { alignItems: 'center', gap: 10, paddingTop: 6 },
  diceCube: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diceHint: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '700' },
  optionList: { flexDirection: 'row', gap: 8, width: '100%' },
  optionCard: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 11, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: 'center' },
  optionSelected: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.14)' },
  optionLabel: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '800' },
  optionOdds: { color: COLORS.textSecondary, fontSize: 10.5, marginTop: 3 },
  ludoBoard: { backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', gap: 8 },
  ludoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ludoTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ludoTitle: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '800' },
  ludoRollChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(245,158,11,0.16)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
  ludoRollTag: { color: COLORS.gold, fontSize: 12, fontWeight: '800' },
  ludoGrid: { alignSelf: 'center', gap: 3, padding: 6, borderRadius: 10, backgroundColor: '#0E1422', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  ludoGridRow: { flexDirection: 'row', gap: 3 },
  ludoCell: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  ludoCenterCell: { borderColor: COLORS.gold, borderWidth: 1.5 },
  pawnCluster: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, alignItems: 'center', justifyContent: 'center' },
  pawnDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#FFFFFF' },
  ludoLegendRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  ludoLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  ludoSteps: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700' },
  ludoFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  ludoFootText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  betRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  betLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  betChip: { flex: 1, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: 'center' },
  betChipActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  betText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  betTextActive: { color: COLORS.bgPrimary, fontWeight: '800' },
  primaryBtn: { backgroundColor: COLORS.gold, paddingVertical: 13, borderRadius: RADIUS.full, alignItems: 'center' },
  primaryText: { color: COLORS.bgPrimary, fontWeight: '800', fontSize: 14 },
  resultBox: { padding: 10, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center' },
  resultWin: { backgroundColor: 'rgba(16, 185, 129, 0.14)', borderColor: COLORS.emerald },
  resultLose: { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: COLORS.borderSubtle },
  resultText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  note: { color: COLORS.textSecondary, fontSize: 10.5, textAlign: 'center' },
});
