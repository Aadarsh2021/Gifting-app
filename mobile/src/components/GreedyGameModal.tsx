import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path, Circle, Text as SvgText, Polygon } from 'react-native-svg';
import { Coins, Crown, Dices, Sparkles, Trophy, X } from 'lucide-react-native';
import { LinearGradient } from './LinearGradient';
import { RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { AppDialogCard, AppDialogConfig } from './AppDialog';
import { playRoomGame } from '../services/api';
import { isUuid } from '../services/supabase';
import { getSocket } from '../services/socket';
import { ENV } from '../config/env';

function formatCompactCoins(coins: number): string {
  if (coins >= 1_000_000_000) return `${(coins / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (coins >= 1_000_000) return `${(coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (coins >= 100_000) return `${(coins / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return coins.toLocaleString();
}

interface WheelSlice {
  id: number;
  name: string;
  short: string;
  multiplier: number;
  winChance: number;
  color: string;
}

const GREEDY_SLICES: WheelSlice[] = [
  { id: 0, name: 'Pizza', short: '2x', multiplier: 2, winChance: 47.5, color: '#3730A3' },
  { id: 1, name: 'Chai', short: '2x', multiplier: 2, winChance: 47.5, color: '#0F766E' },
  { id: 2, name: 'Crown', short: '10x', multiplier: 10, winChance: 9.5, color: '#B45309' },
  { id: 3, name: 'Burger', short: '2x', multiplier: 2, winChance: 47.5, color: '#5B21B6' },
  { id: 4, name: 'Trophy', short: '5x', multiplier: 5, winChance: 19, color: '#9D174D' },
  { id: 5, name: 'Donut', short: '2x', multiplier: 2, winChance: 47.5, color: '#1E40AF' },
  { id: 6, name: 'Gem', short: '5x', multiplier: 5, winChance: 19, color: '#86198F' },
  { id: 7, name: 'Fire', short: '2x', multiplier: 2, winChance: 47.5, color: '#065F46' },
];

const GREEDY_TIERS = [
  { label: '2x Food', sliceIndices: [0, 1, 3, 5, 7], multiplier: 2, winChance: 47.5, odds: '47.5%' },
  { label: '5x Star', sliceIndices: [4, 6], multiplier: 5, winChance: 19, odds: '19%' },
  { label: '10x Crown', sliceIndices: [2], multiplier: 10, winChance: 9.5, odds: '9.5%' },
];

interface GameTickerItem {
  id: string;
  text: string;
  won?: boolean;
  multiplier?: number;
  game?: string;
}

const BET_AMOUNTS = [10, 50, 100, 500];

const LUDO_PLAYERS = [
  { id: 'you', name: 'You', color: '#34D399' },
  { id: 'kabir', name: 'Kabir', color: '#F472B6' },
  { id: 'simran', name: 'Simran', color: '#F5D08A' },
  { id: 'riya', name: 'Riya', color: '#818CF8' },
];

const LUDO_GOAL = 20;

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
          <Circle key={idx} cx={cx} cy={cy} r={10} fill="#0D0F18" />
        ))}
      </Svg>
    </View>
  );
}

interface Props {
  visible: boolean;
  roomId?: string;
  onClose: () => void;
}

export default function GreedyGameModal({ visible, roomId, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, updateProfile, updateBalances, addTransaction } = useAppStore();
  const [game, setGame] = useState<'Greedy' | 'Dice' | 'Ludo'>('Greedy');
  const [bet, setBet] = useState<number>(50);
  const [greedyPick, setGreedyPick] = useState<number>(0);
  const [dicePick, setDicePick] = useState<'Even' | 'Odd'>('Even');
  const [rolledFace, setRolledFace] = useState<number>(6);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ text: string; won: boolean } | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  const [ludoActive, setLudoActive] = useState(false);
  const [ludoPos, setLudoPos] = useState<number[]>([0, 0, 0, 0]);
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [liveTicker, setLiveTicker] = useState<GameTickerItem[]>([]);
  const [roomRound, setRoomRound] = useState<{
    roundId: string;
    gameType: string;
    secondsLeft: number;
    betsCount: number;
    totalPool: number;
  } | null>(null);
  const ludoMatchIdRef = useRef<string>('');

  const wheelDegRef = useRef(0);
  const wheelSpinAnim = useRef(new Animated.Value(0)).current;
  const diceSpinAnim = useRef(new Animated.Value(0)).current;
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isCompact = width < 360;
  const isShort = height < 660;
  const wheelSize = isCompact || isShort ? 156 : 184;
  const ludoCellSize = isCompact ? 24 : 28;

  useEffect(() => {
    if (!visible) return;
    let active = true;
    fetch(`${ENV.API_URL}/api/games/ticker`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: GameTickerItem[] } | null) => {
        if (active && Array.isArray(data?.items)) {
          setLiveTicker(data.items);
        }
      })
      .catch(() => {});

    const socket = getSocket();
    const onTicker = (entry: GameTickerItem) => {
      if (!active || !entry?.id) return;
      setLiveTicker((prev) => [entry, ...prev.filter((i) => i.id !== entry.id)].slice(0, 15));
    };
    const onRoomGameState = (state: {
      roundId: string;
      gameType: string;
      secondsLeft: number;
      betsCount: number;
      totalPool: number;
    }) => {
      if (!active) return;
      setRoomRound(state);
    };
    const onRoomGameResult = (payload: {
      winningOption: { id: number; label: string; mult: number };
      winners: { userId: string; userName: string; payout: number }[];
    }) => {
      if (!active) return;
      setRoomRound(null);
      const myWin = payload.winners?.find((w) => w.userId === user?.id);
      if (myWin) {
        updateBalances(myWin.payout, 0);
        setResult({
          won: true,
          text: `Room Round Winner: ${payload.winningOption.label} (${payload.winningOption.mult}x)! You won +${myWin.payout} Coins!`,
        });
      } else {
        const names = (payload.winners || []).map((w) => w.userName).slice(0, 3).join(', ');
        setResult({
          won: false,
          text: `Room Round: ${payload.winningOption.label} (${payload.winningOption.mult}x)${names ? ` • Winners: ${names}` : ''}`,
        });
      }
    };
    const onRoomGameError = (payload: { message?: string }) => {
      if (active && payload?.message) {
        setDialog({
          title: 'Room Bet',
          message: payload.message,
          tone: 'danger',
          confirmLabel: 'OK',
        });
      }
    };
    const onRoomGameBalance = (payload: { coins?: number }) => {
      if (active && typeof payload?.coins === 'number' && Number.isFinite(payload.coins)) {
        updateProfile({ coins: payload.coins });
      }
    };
    socket.on('game:ticker', onTicker);
    socket.on('room:game:state', onRoomGameState);
    socket.on('room:game:result', onRoomGameResult);
    socket.on('room:game:error', onRoomGameError);
    socket.on('room:game:balance', onRoomGameBalance);
    return () => {
      active = false;
      socket.off('game:ticker', onTicker);
      socket.off('room:game:state', onRoomGameState);
      socket.off('room:game:result', onRoomGameResult);
      socket.off('room:game:error', onRoomGameError);
      socket.off('room:game:balance', onRoomGameBalance);
    };
  }, [visible, user?.id, updateBalances]);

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

  const animateGreedyToSlice = (
    landingIdx: number,
    win: boolean,
    payout: number,
    authoritativeCoins?: number,
  ) => {
    const option = GREEDY_TIERS[greedyPick];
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
      if (typeof authoritativeCoins === 'number') {
        updateProfile({ coins: authoritativeCoins });
      } else if (payout > 0) {
        updateBalances(payout, 0);
      }
      addTransaction({
        title: win ? `Greedy ${landedSlice.name} ${landedSlice.multiplier}x Win` : `Greedy ${option.label} Bet`,
        amount: win ? `+${payout.toLocaleString()} Coins` : `-${bet.toLocaleString()} Coins`,
        kind: win ? 'credit' : 'debit',
      });
      setResult({
        won: win,
        text: win
          ? `Landed ${landedSlice.name} (${landedSlice.multiplier}x) • Won +${payout.toLocaleString()} Coins!`
          : `Landed ${landedSlice.name} (${landedSlice.short}) • -${bet} Coins`,
      });
      setSpinning(false);
    }, 1950);
  };

  const animateDiceResult = (
    rolled: number,
    win: boolean,
    payout: number,
    authoritativeCoins?: number,
  ) => {
    diceSpinAnim.setValue(0);
    Animated.timing(diceSpinAnim, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.back(1.2)),
      useNativeDriver: true,
    }).start();

    spinTimerRef.current = setTimeout(() => {
      spinTimerRef.current = null;
      setRolledFace(rolled);
      const parity = rolled % 2 === 0 ? 'Even' : 'Odd';
      if (typeof authoritativeCoins === 'number') {
        updateProfile({ coins: authoritativeCoins });
      } else if (payout > 0) {
        updateBalances(payout, 0);
      }
      addTransaction({
        title: win ? `Dice ${parity} Win (${rolled})` : `Dice ${parity} Bet (${rolled})`,
        amount: win ? `+${payout.toLocaleString()} Coins` : `-${bet.toLocaleString()} Coins`,
        kind: win ? 'credit' : 'debit',
      });
      setResult({
        won: win,
        text: win
          ? `Rolled ${rolled} (${parity}) • Won +${payout.toLocaleString()} Coins!`
          : `Rolled ${rolled} (${parity}) • -${bet} Coins`,
      });
      setSpinning(false);
    }, 680);
  };

  const playRound = async () => {
    if (spinning || bet <= 0 || !user || user.coins < bet) {
      if (!spinning && (!user || user.coins < bet)) {
        setDialog({
          title: 'Insufficient Coins',
          message: `You need ${bet.toLocaleString()} Coins to play this round.`,
          tone: 'gold',
          confirmLabel: 'OK',
        });
      }
      return;
    }

    setSpinning(true);
    setResult(null);

    if (isUuid(user.id)) {
      try {
        const idempotencyKey = `${game.toLowerCase()}-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const res = await playRoomGame({
          game,
          bet,
          pick: game === 'Greedy' ? greedyPick : dicePick,
          action: 'play',
          idempotencyKey,
        });

        if (game === 'Greedy') {
          animateGreedyToSlice(res.landingIdx ?? 0, res.won, res.payout, res.coins);
        } else {
          animateDiceResult(res.rolledFace ?? 6, res.won, res.payout, res.coins);
        }
      } catch (err) {
        setSpinning(false);
        setDialog({
          title: 'Game Error',
          message: err instanceof Error ? err.message : 'Unable to play round right now.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      }
      return;
    }

    // Offline / demo fallback
    updateBalances(-bet, 0);
    if (game === 'Greedy') {
      const option = GREEDY_TIERS[greedyPick];
      const win = Math.random() * 100 < option.winChance;
      const candidateSlices = win
        ? option.sliceIndices
        : GREEDY_SLICES.map((_, i) => i).filter((i) => !option.sliceIndices.includes(i));
      const landingIdx = candidateSlices[Math.floor(Math.random() * candidateSlices.length)];
      const payout = win ? bet * option.multiplier : 0;
      animateGreedyToSlice(landingIdx, win, payout);
      return;
    }

    const n = 1 + Math.floor(Math.random() * 6);
    const parity = n % 2 === 0 ? 'Even' : 'Odd';
    const win = dicePick === parity;
    const payout = win ? Math.floor(bet * 1.9) : 0;
    animateDiceResult(n, win, payout);
  };

  const startOrRollLudo = async () => {
    if (spinning) return;

    if (user && isUuid(user.id)) {
      if (!ludoActive) {
        if (user.coins < bet) {
          setDialog({
            title: 'Insufficient Coins',
            message: `You need ${bet.toLocaleString()} Coins to join the Ludo pot.`,
            tone: 'gold',
            confirmLabel: 'OK',
          });
          return;
        }
        setSpinning(true);
        const matchId = `ludo-${user.id}-${Date.now()}`;
        ludoMatchIdRef.current = matchId;
        try {
          const res = await playRoomGame({
            game: 'Ludo',
            bet,
            action: 'entry',
            matchId,
            idempotencyKey: `${matchId}-entry`,
          });
          updateProfile({ coins: res.coins });
          addTransaction({
            title: `Ludo Match Entry (🪙 ${bet})`,
            amount: `-${bet.toLocaleString()} Coins`,
            kind: 'debit',
          });
          setLudoPos(res.ludoPos ?? [0, 0, 0, 0]);
          setLastRoll(null);
          setResult(null);
          setLudoActive(true);
        } catch (err) {
          setDialog({
            title: 'Ludo Error',
            message: err instanceof Error ? err.message : 'Unable to join Ludo pot.',
            tone: 'danger',
            confirmLabel: 'OK',
          });
        } finally {
          setSpinning(false);
        }
        return;
      }

      setSpinning(true);
      try {
        const res = await playRoomGame({
          game: 'Ludo',
          bet,
          action: 'roll',
          matchId: ludoMatchIdRef.current,
          idempotencyKey: `ludo-roll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        });
        const myRoll = res.rolledFace ?? 1;
        setLastRoll(myRoll);
        if (res.ludoPos) setLudoPos(res.ludoPos);
        updateProfile({ coins: res.coins });

        const winnerIdx = res.ludoWinnerIdx ?? -1;
        if (winnerIdx !== -1) {
          setLudoActive(false);
          if (res.won) {
            addTransaction({
              title: 'In-Room Ludo Winner!',
              amount: `+${res.payout.toLocaleString()} Coins`,
              kind: 'credit',
            });
            setResult({
              won: true,
              text: `You reached Center Crown first (rolled ${myRoll})! Won +${res.payout.toLocaleString()} Coins!`,
            });
          } else {
            setResult({
              won: false,
              text: `${LUDO_PLAYERS[winnerIdx]?.name || 'Opponent'} reached Center Crown first. Try again!`,
            });
          }
        }
      } catch (err) {
        setDialog({
          title: 'Ludo Error',
          message: err instanceof Error ? err.message : 'Unable to roll Ludo dice.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      } finally {
        setSpinning(false);
      }
      return;
    }

    // Offline / demo fallback
    if (!ludoActive) {
      if (!user || user.coins < bet) {
        setDialog({
          title: 'Insufficient Coins',
          message: `You need ${bet.toLocaleString()} Coins to join the Ludo pot.`,
          tone: 'gold',
          confirmLabel: 'OK',
        });
        return;
      }
      updateBalances(-bet, 0);
      addTransaction({
        title: `Ludo Match Entry (🪙 ${bet})`,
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
          text: `${LUDO_PLAYERS[winnerIdx].name} reached Center Crown first. Try again!`,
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
        <View
          style={[
            styles.sheet,
            {
              paddingHorizontal: isCompact ? 14 : 18,
              paddingBottom: Math.max(insets.bottom + 14, 20),
              maxHeight: Math.min(height * 0.9, 640),
            },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Sparkles size={16} color="#F5D08A" />
              <Text style={styles.title}>Room Games</Text>
            </View>
            <View style={styles.headerRight}>
              <View style={styles.balChip}>
                <Coins size={12} color="#F5D08A" />
                <Text style={styles.balText} numberOfLines={1}>{formatCompactCoins(user?.coins ?? 0)}</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close room games"
              >
                <X size={16} color="#94A3B8" />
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

          {roomId && game !== 'Ludo' ? (
            <View style={styles.roomRoundBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.roomRoundTitle}>
                  {roomRound
                    ? `Live Room Round • ${roomRound.secondsLeft}s left`
                    : 'Shared Room Round (20s)'}
                </Text>
                <Text style={styles.roomRoundSub}>
                  {roomRound
                    ? `${roomRound.betsCount} players • Pool 🪙 ${roomRound.totalPool.toLocaleString()}`
                    : 'Everyone in this room bets together!'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.roomRoundBtn}
                onPress={() => {
                  if (!user || user.coins < bet) {
                    setDialog({
                      title: 'Insufficient Coins',
                      message: `Need ${bet} coins to join the room round.`,
                      tone: 'gold',
                      confirmLabel: 'OK',
                    });
                    return;
                  }
                  updateBalances(-bet, 0);
                  getSocket().emit('room:game:bet', {
                    roomId,
                    gameType: game === 'Dice' ? 'dice' : 'greedy',
                    optionId: game === 'Dice' ? (dicePick === 'Even' ? 1 : 2) : greedyPick,
                    amount: bet,
                    userName: user.name,
                  });
                }}
              >
                <Text style={styles.roomRoundBtnText}>Bet 🪙 {bet}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <ScrollView
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: Math.min(height * 0.48, 370) }}
            contentContainerStyle={{ gap: 10 }}
          >
            {game === 'Greedy' ? (
              <View style={styles.greedyWrap}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tickerRow}
                >
                  {liveTicker.length > 0 ? (
                    liveTicker.map((item) => (
                      <View
                        key={item.id}
                        style={[
                          styles.tickerPill,
                          item.won && {
                            borderColor: 'rgba(52,211,153,0.4)',
                            backgroundColor: 'rgba(52,211,153,0.1)',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tickerText,
                            item.won && { color: '#34D399' },
                          ]}
                        >
                          {item.text}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <View style={styles.tickerPill}>
                      <Text style={styles.tickerText}>
                        Live Bets: Place a bet to start the round
                      </Text>
                    </View>
                  )}
                </ScrollView>

                <View style={styles.wheelStage}>
                  <View style={styles.pointerWrap}>
                    <Svg width={24} height={18} viewBox="0 0 24 18">
                      <Polygon
                        points="12,18 2,2 22,2"
                        fill="#F5D08A"
                        stroke="#05060A"
                        strokeWidth={2}
                      />
                    </Svg>
                  </View>

                  <Animated.View style={{ transform: [{ rotate: wheelRotate }] }}>
                    <Svg width={wheelSize} height={wheelSize} viewBox="0 0 200 200">
                      <Circle
                        cx={100}
                        cy={100}
                        r={98}
                        fill="#0D0F18"
                        stroke="#F5D08A"
                        strokeWidth={3.5}
                      />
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
                                stroke={isSelected ? '#FDE68A' : 'rgba(255,255,255,0.22)'}
                                strokeWidth={isSelected ? 2.5 : 1}
                              />
                              <SvgText
                                x={labelPos.x}
                                y={labelPos.y}
                                fill="#F8FAFC"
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
                                fill="#FDE68A"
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
                      <Circle
                        cx={100}
                        cy={100}
                        r={20}
                        fill="#F5D08A"
                        stroke="#05060A"
                        strokeWidth={2.5}
                      />
                      <SvgText
                        x={100}
                        y={104}
                        fill="#05060A"
                        fontSize={10}
                        fontWeight="900"
                        textAnchor="middle"
                      >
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
                <Text style={styles.diceHint}>
                  Last roll: {rolledFace} ({rolledFace % 2 === 0 ? 'Even' : 'Odd'})
                </Text>

                <View style={styles.optionList}>
                  {(['Even', 'Odd'] as const).map((side) => (
                    <TouchableOpacity
                      key={side}
                      disabled={spinning}
                      style={[styles.optionCard, dicePick === side && styles.optionSelected]}
                      onPress={() => setDicePick(side)}
                    >
                      <Text style={styles.optionLabel}>{side} (1.9x)</Text>
                      <Text style={styles.optionOdds}>
                        {side === 'Even' ? 'Roll 2, 4, 6' : 'Roll 1, 3, 5'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.ludoBoard}>
                <View style={styles.ludoTop}>
                  <View style={styles.ludoTitleWrap}>
                    <Dices size={14} color="#F5D08A" />
                    <Text style={styles.ludoTitle}>Party Ludo (3.6x Pot)</Text>
                  </View>
                  {lastRoll ? (
                    <View style={styles.ludoRollChip}>
                      <DiceFace value={lastRoll} size={22} />
                      <Text style={styles.ludoRollTag}>+{lastRoll}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.ludoGrid}>
                  {Array.from({ length: 7 }, (_, r) => (
                    <View key={r} style={styles.ludoGridRow}>
                      {Array.from({ length: 7 }, (_, c) => {
                        const isTL = r < 2 && c < 2;
                        const isTR = r < 2 && c > 4;
                        const isBL = r > 4 && c < 2;
                        const isBR = r > 4 && c > 4;
                        const isCenter = r === 3 && c === 3;
                        const trackIdx = TRACK_CELLS.findIndex(
                          ([tr, tc]) => tr === r && tc === c,
                        );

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

                        let cellBg = 'rgba(255,255,255,0.03)';
                        if (isTL) cellBg = 'rgba(52,211,153,0.18)';
                        else if (isTR) cellBg = 'rgba(244,114,182,0.18)';
                        else if (isBL) cellBg = 'rgba(245,208,138,0.2)';
                        else if (isBR) cellBg = 'rgba(129,140,248,0.2)';
                        else if (isCenter) cellBg = 'rgba(245,208,138,0.3)';
                        else if (trackIdx >= 0) cellBg = 'rgba(255,255,255,0.09)';

                        return (
                          <View
                            key={`${r}-${c}`}
                            style={[
                              styles.ludoCell,
                              {
                                width: ludoCellSize,
                                height: ludoCellSize,
                                backgroundColor: cellBg,
                              },
                              isCenter && styles.ludoCenterCell,
                            ]}
                          >
                            {isCenter && pawnsHere.length === 0 ? (
                              <Crown size={12} color="#F5D08A" />
                            ) : null}
                            <View style={styles.pawnCluster}>
                              {pawnsHere.map((p) => (
                                <View
                                  key={p.id}
                                  style={[styles.pawnDot, { backgroundColor: p.color }]}
                                />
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
                  <Trophy size={12} color="#F5D08A" />
                  <Text style={styles.ludoFootText}>
                    First to Center wins +{Math.floor(bet * 3.6).toLocaleString()} Coins
                  </Text>
                </View>
              </View>
            )}

            {/* Bet Selector */}
            <View style={styles.betRow}>
              <Text style={styles.betLabel}>Entry</Text>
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
            onPress={game === 'Ludo' ? startOrRollLudo : playRound}
            disabled={spinning}
            activeOpacity={0.9}
          >
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.primaryBtn, spinning && { opacity: 0.7 }]}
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
            </LinearGradient>
          </TouchableOpacity>

          {result ? (
            <View style={[styles.resultBox, result.won ? styles.resultWin : styles.resultLose]}>
              <Text
                style={[
                  styles.resultText,
                  { color: result.won ? '#34D399' : '#CBD5E1' },
                ]}
              >
                {result.text}
              </Text>
            </View>
          ) : null}

          <Text style={styles.note}>Fair RNG odds • Coins only</Text>
        </View>

        {dialog ? (
          <AppDialogCard {...dialog} onClose={() => setDialog(null)} />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.74)',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, minWidth: 0 },
  title: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  balChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#171A26',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    flexShrink: 1,
    minWidth: 0,
  },
  balText: { color: '#F5D08A', fontSize: 12, fontWeight: '800', flexShrink: 1 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    gap: 6,
  },
  gameBtn: {
    flex: 1,
    paddingVertical: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  gameBtnActive: { borderBottomColor: '#F5D08A' },
  gameText: { color: '#94A3B8', fontWeight: '600', textAlign: 'center', fontSize: 13.5 },
  gameTextActive: { color: '#F8FAFC', fontWeight: '800' },
  greedyWrap: { gap: 10, alignItems: 'center' },
  tickerRow: { gap: 6, paddingHorizontal: 2 },
  tickerPill: {
    backgroundColor: '#171A26',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
  },
  tickerText: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },
  wheelStage: { alignItems: 'center', justifyContent: 'center', paddingTop: 10 },
  pointerWrap: { position: 'absolute', top: 0, zIndex: 10 },
  diceStageWrap: { alignItems: 'center', gap: 10, paddingTop: 6 },
  diceCube: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  diceHint: { color: '#F5D08A', fontSize: 12.5, fontWeight: '700' },
  optionList: { flexDirection: 'row', gap: 8, width: '100%' },
  optionCard: {
    flex: 1,
    backgroundColor: '#171A26',
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
  },
  optionSelected: {
    borderColor: '#F5D08A',
    backgroundColor: 'rgba(245,208,138,0.12)',
  },
  optionLabel: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
  optionOdds: { color: '#94A3B8', fontSize: 10.5, marginTop: 3 },
  ludoBoard: {
    backgroundColor: '#0D0F18',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 8,
  },
  ludoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ludoTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ludoTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '800' },
  ludoRollChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(245,208,138,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  ludoRollTag: { color: '#F5D08A', fontSize: 12, fontWeight: '800' },
  ludoGrid: {
    alignSelf: 'center',
    gap: 3,
    padding: 6,
    borderRadius: 12,
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  ludoGridRow: { flexDirection: 'row', gap: 3 },
  ludoCell: {
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  ludoCenterCell: { borderColor: '#F5D08A', borderWidth: 1.5 },
  pawnCluster: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pawnDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  ludoLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  ludoLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  ludoSteps: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700' },
  ludoFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  ludoFootText: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  betRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  betLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  betChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
    alignItems: 'center',
  },
  betChipActive: { backgroundColor: '#F5D08A' },
  betText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  betTextActive: { color: '#05060A', fontWeight: '800' },
  primaryBtn: {
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  primaryText: { color: '#05060A', fontWeight: '800', fontSize: 14 },
  resultBox: { padding: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  resultWin: { backgroundColor: 'rgba(52,211,153,0.12)', borderColor: 'rgba(52,211,153,0.4)' },
  resultLose: { backgroundColor: '#171A26', borderColor: 'rgba(255,255,255,0.06)' },
  resultText: { fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  note: { color: '#64748B', fontSize: 11, textAlign: 'center' },
  roomRoundBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: 'rgba(245,208,138,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.3)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 4,
  },
  roomRoundTitle: { color: '#FDE68A', fontSize: 12, fontWeight: '800' },
  roomRoundSub: { color: '#CBD5E1', fontSize: 10.5, fontWeight: '600', marginTop: 1 },
  roomRoundBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  roomRoundBtnText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
});
