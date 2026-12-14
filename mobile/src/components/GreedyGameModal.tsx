// @ts-nocheck
// TEMPORARILY DISABLED — games paused for v1 launch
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
import { Coins, Crown, Dices, Plus, Sparkles, Trophy, X } from 'lucide-react-native';
import { LinearGradient } from './LinearGradient';
import { RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { AppDialogCard, AppDialogConfig } from './AppDialog';
import CoinRechargeModal from './CoinRechargeModal';
import { playRoomGame } from '../services/api';
import { isUuid } from '../services/supabase';
import { getSocket } from '../services/socket';
import { ENV } from '../config/env';
import { triggerGiftFeedback } from '../services/giftAudio';

function formatCompactCoins(coins: number): string {
  if (coins >= 1_000_000_000) return `${(coins / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (coins >= 1_000_000) return `${(coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (coins >= 100_000) return `${(coins / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return coins.toLocaleString();
}

interface WheelSlice {
  id: number;
  name: string;
  emoji: string;
  short: string;
  multiplier: number;
  winChance: number;
  color: string;
}

const GREEDY_SLICES: WheelSlice[] = [
  { id: 0, name: 'Pizza', emoji: '🍕', short: '2x', multiplier: 2, winChance: 47.5, color: '#3730A3' },
  { id: 1, name: 'Chai', emoji: '☕', short: '2x', multiplier: 2, winChance: 47.5, color: '#0F766E' },
  { id: 2, name: 'Crown', emoji: '👑', short: '10x', multiplier: 10, winChance: 9.5, color: '#B45309' },
  { id: 3, name: 'Burger', emoji: '🍔', short: '2x', multiplier: 2, winChance: 47.5, color: '#5B21B6' },
  { id: 4, name: 'Trophy', emoji: '🏆', short: '5x', multiplier: 5, winChance: 19, color: '#9D174D' },
  { id: 5, name: 'Donut', emoji: '🍩', short: '2x', multiplier: 2, winChance: 47.5, color: '#1E40AF' },
  { id: 6, name: 'Gem', emoji: '💎', short: '5x', multiplier: 5, winChance: 19, color: '#86198F' },
  { id: 7, name: 'Fire', emoji: '🔥', short: '2x', multiplier: 2, winChance: 47.5, color: '#065F46' },
];

const GREEDY_TIERS = [
  { label: 'Food', emoji: '🍕', sliceIndices: [0, 1, 3, 5, 7], multiplier: 2, winChance: 47.5, odds: '47.5%', accent: '#34D399' },
  { label: 'Star', emoji: '🏆', sliceIndices: [4, 6], multiplier: 5, winChance: 19, odds: '19%', accent: '#F472B6' },
  { label: 'Crown', emoji: '👑', sliceIndices: [2], multiplier: 10, winChance: 9.5, odds: '9.5%', accent: '#F5D08A' },
];

const RIM_BULBS = Array.from({ length: 16 }, (_, i) => i);

interface GameTickerItem {
  id: string;
  text: string;
  won?: boolean;
  multiplier?: number;
  game?: string;
}

const BET_CHIPS = [
  { amount: 10, label: '10', color: '#34D399' },
  { amount: 50, label: '50', color: '#38BDF8' },
  { amount: 100, label: '100', color: '#A855F7' },
  { amount: 500, label: '500', color: '#F59E0B' },
  { amount: 1000, label: '1K', color: '#FB7185' },
];

const LUDO_PLAYERS = [
  { id: 'you', name: 'You', color: '#22C55E', light: 'rgba(34,197,94,0.22)', border: 'rgba(34,197,94,0.55)' },
  { id: 'kabir', name: 'Kabir', color: '#3B82F6', light: 'rgba(59,130,246,0.22)', border: 'rgba(59,130,246,0.55)' },
  { id: 'riya', name: 'Riya', color: '#F59E0B', light: 'rgba(245,158,11,0.22)', border: 'rgba(245,158,11,0.55)' },
  { id: 'simran', name: 'Simran', color: '#EF4444', light: 'rgba(239,68,68,0.22)', border: 'rgba(239,68,68,0.55)' },
] as const;

const LUDO_GOAL = 57;

// 52-cell main track (clockwise). Index matches backend toTrackIdx.
const LUDO_TRACK: readonly [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  [6, 0],
];

const LUDO_HOME_STRETCH: readonly (readonly [number, number][])[] = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]], // p0
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]], // p1
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]], // p2
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]], // p3
];

const LUDO_BASES: readonly (readonly [number, number][])[] = [
  [[2, 2], [2, 3], [3, 2], [3, 3]],       // p0 top-left
  [[2, 11], [2, 12], [3, 11], [3, 12]],   // p1 top-right
  [[11, 11], [11, 12], [12, 11], [12, 12]], // p2 bottom-right
  [[11, 2], [11, 3], [12, 2], [12, 3]],   // p3 bottom-left
];

const LUDO_SAFE_TRACK = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const LUDO_START_TRACK = [0, 13, 26, 39] as const;

function ludoCellForPlayer(pIdx: number, pos: number): [number, number] {
  if (pos <= 0) return LUDO_BASES[pIdx][0];
  if (pos >= LUDO_GOAL) return [7, 7];
  if (pos >= 52) return LUDO_HOME_STRETCH[pIdx][Math.min(5, pos - 52)] as [number, number];
  const trackIdx = (pos - 1 + pIdx * 13) % 52;
  return LUDO_TRACK[trackIdx] as [number, number];
}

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
  initialGame?: 'Greedy' | 'Dice' | 'Ludo';
  onClose: () => void;
}

export default function GreedyGameModal({ visible, roomId, initialGame, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, updateProfile, updateBalances, addTransaction } = useAppStore();
  const [game, setGame] = useState<'Greedy' | 'Dice' | 'Ludo'>(initialGame ?? 'Greedy');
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
  const [greedyHistory, setGreedyHistory] = useState<WheelSlice[]>([
    GREEDY_SLICES[0],
    GREEDY_SLICES[4],
    GREEDY_SLICES[1],
    GREEDY_SLICES[2],
    GREEDY_SLICES[6],
  ]);
  const [diceHistory, setDiceHistory] = useState<number[]>([6, 3, 4, 1, 6]);
  const [ledTick, setLedTick] = useState(0);
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [ludoEmote, setLudoEmote] = useState<string | null>(null);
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
  const resultPopAnim = useRef(new Animated.Value(1)).current;
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isCompact = width < 360;
  const isShort = height < 660;
  const wheelSize = isCompact || isShort ? 156 : 184;
  const ludoCellSize = isCompact ? 24 : 28;

  useEffect(() => {
    if (visible && initialGame) {
      setGame(initialGame);
    }
  }, [visible, initialGame]);

  useEffect(() => {
    if (!result?.won) return;
    resultPopAnim.setValue(0.86);
    Animated.spring(resultPopAnim, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [result, resultPopAnim]);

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
      gameType?: 'greedy' | 'dice';
      winningOption: { id: number; label: string; mult: number };
      winners: { userId: string; userName: string; payout: number }[];
    }) => {
      if (!active || !payload?.winningOption) return;
      setRoomRound(null);
      const myWin = payload.winners?.find((w) => w.userId === user?.id);
      const names = (payload.winners || []).map((w) => w.userName).slice(0, 3).join(', ');

      const finishAnnouncement = () => {
        if (!active) return;
        if (myWin) {
          if (!isUuid(user?.id)) {
            updateBalances(myWin.payout, 0);
          }
          void triggerGiftFeedback(payload.winningOption.mult >= 5);
          setResult({
            won: true,
            text: `Room Round Winner: ${payload.winningOption.label} (${payload.winningOption.mult}x)! You won +${myWin.payout.toLocaleString()} Coins!`,
          });
        } else {
          setResult({
            won: false,
            text: `Room Round: ${payload.winningOption.label} (${payload.winningOption.mult}x)${names ? ` • Winners: ${names}` : ''}`,
          });
        }
      };

      if (payload.gameType === 'dice') {
        const isOdd = payload.winningOption.id === 2;
        const pool = isOdd ? [1, 3, 5] : [2, 4, 6];
        const rolled = pool[Math.floor(Math.random() * pool.length)];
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
          setDiceHistory((prev) => [rolled, ...prev].slice(0, 8));
          finishAnnouncement();
        }, 680);
        return;
      }

      const tier = GREEDY_TIERS[payload.winningOption.id] ?? GREEDY_TIERS[0];
      const landingIdx = tier.sliceIndices[Math.floor(Math.random() * tier.sliceIndices.length)] ?? 0;
      const sliceAngle = 360 / GREEDY_SLICES.length;
      const landingCenterDeg = landingIdx * sliceAngle + sliceAngle / 2;
      const targetMod = (360 - landingCenterDeg) % 360;
      const currentMod = wheelDegRef.current % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const nextDeg = wheelDegRef.current + 360 * 3 + delta;
      wheelDegRef.current = nextDeg;
      Animated.timing(wheelSpinAnim, {
        toValue: nextDeg,
        duration: 1650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      spinTimerRef.current = setTimeout(() => {
        spinTimerRef.current = null;
        setGreedyHistory((prev) => [GREEDY_SLICES[landingIdx], ...prev].slice(0, 8));
        finishAnnouncement();
      }, 1700);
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
    if (!visible) return;
    const t = setInterval(() => {
      setLedTick((prev) => (prev + 1) % 2);
    }, spinning ? 180 : 650);
    return () => clearInterval(t);
  }, [visible, spinning]);

  useEffect(() => {
    if (!result?.won) return;
    resultPopAnim.setValue(0.9);
    Animated.spring(resultPopAnim, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [result, resultPopAnim]);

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
      setGreedyHistory((prev) => [landedSlice, ...prev].slice(0, 8));
      if (win) void triggerGiftFeedback(landedSlice.multiplier >= 5);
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
      setDiceHistory((prev) => [rolled, ...prev].slice(0, 8));
      if (win) void triggerGiftFeedback(false);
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

    const next = [...ludoPos];
    const safe = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
    const toTrack = (pIdx: number, pos: number) => (pos >= 1 && pos <= 51 ? (pos - 1 + pIdx * 13) % 52 : -1);
    for (let idx = 0; idx < next.length; idx += 1) {
      const step = idx === 0 ? myRoll : 1 + Math.floor(Math.random() * 6);
      const candidate = next[idx] + step;
      if (candidate <= LUDO_GOAL) next[idx] = candidate;
      const landed = toTrack(idx, next[idx]);
      if (landed !== -1 && !safe.has(landed)) {
        for (let other = 0; other < next.length; other += 1) {
          if (other !== idx && toTrack(other, next[other]) === landed) next[other] = 0;
        }
      }
    }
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
              <TouchableOpacity
                onPress={() => setRechargeOpen(true)}
                activeOpacity={0.85}
                style={styles.balChip}
                accessibilityRole="button"
                accessibilityLabel="Recharge coins"
              >
                <Coins size={12} color="#F5D08A" />
                <Text style={styles.balText} numberOfLines={1}>{formatCompactCoins(user?.coins ?? 0)}</Text>
                <View style={styles.balPlusPill}>
                  <Plus size={10} color="#05060A" strokeWidth={3} />
                </View>
              </TouchableOpacity>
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
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.roomRoundTopRow}>
                  <View style={styles.liveRoundDot} />
                  <Text style={styles.roomRoundTitle}>
                    {roomRound
                      ? `Live Room Round • ${roomRound.secondsLeft}s`
                      : 'Shared Room Round (20s)'}
                  </Text>
                </View>
                <Text style={styles.roomRoundSub}>
                  {roomRound
                    ? `${roomRound.betsCount} players • Pool 🪙 ${roomRound.totalPool.toLocaleString()}`
                    : 'Everyone in this room bets together!'}
                </Text>
                {roomRound ? (
                  <View style={styles.roundBarTrack}>
                    <View
                      style={[
                        styles.roundBarFill,
                        { width: `${Math.min(100, Math.max(5, (roomRound.secondsLeft / 20) * 100))}%` },
                      ]}
                    />
                  </View>
                ) : null}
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
                  if (!isUuid(user.id)) {
                    updateBalances(-bet, 0);
                  }
                  getSocket().emit('room:game:bet', {
                    roomId,
                    gameType: game === 'Dice' ? 'dice' : 'greedy',
                    optionId: game === 'Dice' ? (dicePick === 'Even' ? 1 : 2) : greedyPick,
                    amount: bet,
                    userName: user.name,
                  });
                  setResult({
                    won: false,
                    text: `Bet placed: 🪙 ${bet.toLocaleString()} on ${game === 'Dice' ? dicePick : GREEDY_TIERS[greedyPick].label}. Waiting for round result...`,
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

                <View style={styles.historyStrip}>
                  <Text style={styles.historyLabel}>History</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {greedyHistory.map((h, i) => (
                      <View
                        key={`${h.id}-${i}`}
                        style={[
                          styles.historyChip,
                          i === 0 && styles.historyChipLatest,
                          h.multiplier >= 10 && { borderColor: 'rgba(245,208,138,0.6)', backgroundColor: 'rgba(245,208,138,0.14)' },
                        ]}
                      >
                        <Text style={styles.historyChipText}>
                          {h.emoji} {h.short}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>

                <View style={styles.wheelStage}>
                  <View style={styles.pointerWrap}>
                    <Svg width={26} height={20} viewBox="0 0 26 20">
                      <Polygon
                        points="13,20 2,2 24,2"
                        fill="#FDE68A"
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
                        fill="#090B12"
                        stroke="#F5D08A"
                        strokeWidth={4}
                      />
                      {RIM_BULBS.map((b) => {
                        const angle = (b * 360) / RIM_BULBS.length;
                        const pos = polarToCartesian(100, 100, 94.5, angle);
                        const lit = b % 2 === ledTick;
                        return (
                          <Circle
                            key={b}
                            cx={pos.x}
                            cy={pos.y}
                            r={lit ? 2.6 : 1.8}
                            fill={lit ? '#FDE68A' : 'rgba(245,208,138,0.28)'}
                          />
                        );
                      })}
                      <G>
                        {GREEDY_SLICES.map((slice, idx) => {
                          const sliceAngle = 360 / GREEDY_SLICES.length;
                          const start = idx * sliceAngle;
                          const end = start + sliceAngle;
                          const mid = start + sliceAngle / 2;
                          const emojiPos = polarToCartesian(100, 100, 72, mid);
                          const labelPos = polarToCartesian(100, 100, 52, mid);
                          const multPos = polarToCartesian(100, 100, 34, mid);
                          const isSelected = GREEDY_TIERS[greedyPick].sliceIndices.includes(idx);

                          return (
                            <G key={slice.id}>
                              <Path
                                d={buildSlicePath(100, 100, 89, start, end)}
                                fill={slice.color}
                                stroke={isSelected ? '#FDE68A' : 'rgba(255,255,255,0.24)'}
                                strokeWidth={isSelected ? 2.5 : 1}
                              />
                              <SvgText
                                x={emojiPos.x}
                                y={emojiPos.y}
                                fontSize={14}
                                textAnchor="middle"
                                alignmentBaseline="middle"
                              >
                                {slice.emoji}
                              </SvgText>
                              <SvgText
                                x={labelPos.x}
                                y={labelPos.y}
                                fill="#F8FAFC"
                                fontSize={8.5}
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
                                fontSize={9.5}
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
                        r={21}
                        fill="#F5D08A"
                        stroke="#05060A"
                        strokeWidth={3}
                      />
                      <SvgText
                        x={100}
                        y={104}
                        fill="#05060A"
                        fontSize={10}
                        fontWeight="900"
                        textAnchor="middle"
                      >
                        {spinning ? '...' : 'SPIN'}
                      </SvgText>
                    </Svg>
                  </Animated.View>

                  <TouchableOpacity
                    onPress={playRound}
                    disabled={spinning}
                    style={styles.wheelCenterTap}
                    accessibilityRole="button"
                    accessibilityLabel="Spin greedy wheel"
                  />
                </View>

                <View style={styles.optionList}>
                  {GREEDY_TIERS.map((opt, idx) => {
                    const active = greedyPick === idx;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        disabled={spinning}
                        style={[
                          styles.optionCard,
                          active && {
                            borderColor: opt.accent,
                            backgroundColor: 'rgba(245,208,138,0.12)',
                          },
                        ]}
                        onPress={() => setGreedyPick(idx)}
                      >
                        <View style={styles.tierTopRow}>
                          <Text style={styles.tierEmoji}>{opt.emoji}</Text>
                          <View style={[styles.multBadge, { backgroundColor: opt.accent }]}>
                            <Text style={styles.multBadgeText}>{opt.multiplier}X</Text>
                          </View>
                        </View>
                        <Text style={styles.optionLabel}>{opt.label}</Text>
                        <Text style={styles.optionOdds}>
                          {opt.odds} • +{formatCompactCoins(bet * opt.multiplier)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : game === 'Dice' ? (
              <View style={styles.diceStageWrap}>
                <LinearGradient
                  colors={['rgba(6,78,59,0.55)', 'rgba(13,15,24,0.95)']}
                  style={styles.diceFeltArena}
                >
                  <Animated.View
                    style={{
                      transform: [{ rotate: diceRotate }, { scale: diceScale }],
                    }}
                  >
                    <DiceFace value={rolledFace} size={78} />
                  </Animated.View>
                  <Text style={styles.diceHint}>
                    Last Roll: {rolledFace} • {rolledFace % 2 === 0 ? 'EVEN' : 'ODD'}
                  </Text>
                  <View style={styles.diceHistRow}>
                    {diceHistory.map((d, i) => (
                      <View
                        key={`${d}-${i}`}
                        style={[
                          styles.diceHistChip,
                          d % 2 === 0 ? styles.diceHistEven : styles.diceHistOdd,
                          i === 0 && { borderColor: '#F5D08A', borderWidth: 1.5 },
                        ]}
                      >
                        <Text style={styles.diceHistText}>{d}</Text>
                      </View>
                    ))}
                  </View>
                </LinearGradient>

                <View style={styles.optionList}>
                  {(['Even', 'Odd'] as const).map((side) => {
                    const active = dicePick === side;
                    return (
                      <TouchableOpacity
                        key={side}
                        disabled={spinning}
                        style={[styles.optionCard, active && styles.optionSelected]}
                        onPress={() => setDicePick(side)}
                      >
                        <View style={styles.tierTopRow}>
                          <Text style={styles.tierEmoji}>{side === 'Even' ? '🎲' : '⚡'}</Text>
                          <View style={[styles.multBadge, { backgroundColor: side === 'Even' ? '#34D399' : '#F472B6' }]}>
                            <Text style={styles.multBadgeText}>1.9X</Text>
                          </View>
                        </View>
                        <Text style={styles.optionLabel}>{side}</Text>
                        <Text style={styles.optionOdds}>
                          {side === 'Even' ? '2, 4, 6' : '1, 3, 5'} • Win +{formatCompactCoins(Math.floor(bet * 1.9))}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={styles.ludoBoard}>
                <View style={styles.ludoTop}>
                  <View style={styles.ludoTitleWrap}>
                    <Dices size={14} color="#F5D08A" />
                    <Text style={styles.ludoTitle}>Real Ludo • 3.6x Pot</Text>
                    <View style={[styles.ludoTurnPill, ludoActive && styles.ludoTurnPillActive]}>
                      <Text style={[styles.ludoTurnText, ludoActive && { color: '#05060A' }]}>
                        {ludoActive ? 'LIVE' : 'READY'}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={startOrRollLudo} disabled={spinning} style={styles.ludoRollChip} activeOpacity={0.85}>
                    <DiceFace value={lastRoll ?? 6} size={22} />
                    <Text style={styles.ludoRollTag}>{lastRoll ? `+${lastRoll}` : 'ROLL'}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.ludoGrid15}>
                  {Array.from({ length: 15 }, (_, r) => (
                    <View key={r} style={styles.ludoGridRow15}>
                      {Array.from({ length: 15 }, (_, c) => {
                        const isCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8 && !(r === 7 && c === 7);
                        const isHomeCenter = r === 7 && c === 7;
                        const inP0Home = r >= 0 && r <= 5 && c >= 0 && c <= 5;
                        const inP1Home = r >= 0 && r <= 5 && c >= 9 && c <= 14;
                        const inP2Home = r >= 9 && r <= 14 && c >= 9 && c <= 14;
                        const inP3Home = r >= 9 && r <= 14 && c >= 0 && c <= 5;
                        const isBaseCell = (inP0Home && ((r === 2 || r === 3) && (c === 2 || c === 3))) ||
                          (inP1Home && ((r === 2 || r === 3) && (c === 11 || c === 12))) ||
                          (inP2Home && ((r === 11 || r === 12) && (c === 11 || c === 12))) ||
                          (inP3Home && ((r === 11 || r === 12) && (c === 2 || c === 3)));
                        const trackIdx = LUDO_TRACK.findIndex(([tr, tc]) => tr === r && tc === c);
                        const stretchIdx = LUDO_HOME_STRETCH.findIndex((stretch) => stretch.some(([sr, sc]) => sr === r && sc === c));
                        const isSafe = trackIdx >= 0 && LUDO_SAFE_TRACK.has(trackIdx);
                        const isStart = trackIdx >= 0 && LUDO_START_TRACK.includes(trackIdx as any);

                        let bg = '#111827';
                        let border = 'rgba(255,255,255,0.04)';
                        if (inP0Home) { bg = LUDO_PLAYERS[0].light; border = LUDO_PLAYERS[0].border; }
                        if (inP1Home) { bg = LUDO_PLAYERS[1].light; border = LUDO_PLAYERS[1].border; }
                        if (inP2Home) { bg = LUDO_PLAYERS[2].light; border = LUDO_PLAYERS[2].border; }
                        if (inP3Home) { bg = LUDO_PLAYERS[3].light; border = LUDO_PLAYERS[3].border; }
                        if (trackIdx >= 0) { bg = 'rgba(255,255,255,0.08)'; border = 'rgba(255,255,255,0.08)'; }
                        if (stretchIdx === 0) { bg = 'rgba(34,197,94,0.35)'; border = LUDO_PLAYERS[0].border; }
                        if (stretchIdx === 1) { bg = 'rgba(59,130,246,0.35)'; border = LUDO_PLAYERS[1].border; }
                        if (stretchIdx === 2) { bg = 'rgba(245,158,11,0.35)'; border = LUDO_PLAYERS[2].border; }
                        if (stretchIdx === 3) { bg = 'rgba(239,68,68,0.35)'; border = LUDO_PLAYERS[3].border; }
                        if (isStart && trackIdx === 0) bg = 'rgba(34,197,94,0.55)';
                        if (isStart && trackIdx === 13) bg = 'rgba(59,130,246,0.55)';
                        if (isStart && trackIdx === 26) bg = 'rgba(245,158,11,0.55)';
                        if (isStart && trackIdx === 39) bg = 'rgba(239,68,68,0.55)';
                        if (isCenter) { bg = 'rgba(245,208,138,0.28)'; border = 'rgba(245,208,138,0.55)'; }
                        if (isHomeCenter) { bg = '#FDE68A'; border = '#F5D08A'; }

                        const pawnsHere = LUDO_PLAYERS.map((pl, pIdx) => {
                          const [pr, pc] = ludoCellForPlayer(pIdx, ludoPos[pIdx]);
                          return pr === r && pc === c ? pl : null;
                        }).filter(Boolean) as typeof LUDO_PLAYERS[number][];

                        return (
                          <View key={`${r}-${c}`} style={[styles.ludoCell15, { backgroundColor: bg, borderColor: border }]}>
                            {isHomeCenter ? <Crown size={10} color="#7C2D12" /> : null}
                            {!isHomeCenter && isSafe ? <Text style={styles.ludoSafeStar}>★</Text> : null}
                            {isBaseCell && pawnsHere.length === 0 ? <View style={[styles.baseDot, { backgroundColor: inP0Home ? LUDO_PLAYERS[0].color : inP1Home ? LUDO_PLAYERS[1].color : inP2Home ? LUDO_PLAYERS[2].color : LUDO_PLAYERS[3].color }]} /> : null}
                            {pawnsHere.length > 0 ? (
                              <View style={styles.pawnCluster}>
                                {pawnsHere.map((p) => (
                                  <View key={p.id} style={[styles.pawnDot, { backgroundColor: p.color }]} />
                                ))}
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>

                <View style={styles.ludoEmoteRow}>
                  <Text style={styles.ludoEmoteHint}>Quick Emote:</Text>
                  {(['🔥', '😂', '🍀', '⚡'] as const).map((em) => (
                    <TouchableOpacity key={em} style={styles.ludoEmoteBtn} onPress={() => { setLudoEmote(em); setTimeout(() => setLudoEmote(null), 1400); }}>
                      <Text style={{ fontSize: 13 }}>{em}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.ludoLegendRow}>
                  {(() => {
                    const maxPos = Math.max(...ludoPos);
                    return LUDO_PLAYERS.map((pl, idx) => {
                      const pct = Math.min(100, Math.round((ludoPos[idx] / LUDO_GOAL) * 100));
                      const isLeading = maxPos > 0 && ludoPos[idx] === maxPos;
                      return (
                        <View key={pl.id} style={styles.ludoLegendItem}>
                          <View style={styles.ludoLegendTop}>
                            <View style={[styles.legendDot, { backgroundColor: pl.color }]} />
                            <Text style={styles.ludoSteps} numberOfLines={1}>{isLeading ? '👑 ' : ''}{pl.name} {ludoPos[idx]}/{LUDO_GOAL}</Text>
                          </View>
                          <View style={styles.ludoBarTrack}>
                            <View style={[styles.ludoBarFill, { width: `${pct}%`, backgroundColor: pl.color }]} />
                          </View>
                        </View>
                      );
                    });
                  })()}
                </View>

                <View style={styles.ludoFoot}>
                  <Trophy size={12} color="#F5D08A" />
                  <Text style={styles.ludoFootText}>Capture on unsafe tiles • Reach center to win +{Math.floor(bet * 3.6).toLocaleString()} Coins</Text>
                </View>
              </View>
            )}

            {/* Casino Chip Selector */}
            <View style={styles.betRow}>
              <Text style={styles.betLabel}>Chip</Text>
              {BET_CHIPS.map((chip) => {
                const active = bet === chip.amount;
                return (
                  <TouchableOpacity
                    key={chip.amount}
                    disabled={spinning || (ludoActive && game === 'Ludo')}
                    onPress={() => setBet(chip.amount)}
                    style={[
                      styles.betChip,
                      { borderColor: active ? chip.color : `${chip.color}55` },
                      active && {
                        backgroundColor: chip.color,
                        transform: [{ translateY: -2 }],
                      },
                    ]}
                  >
                    <Text style={[styles.betText, active && styles.betTextActive]}>{chip.label}</Text>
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
            <Animated.View
              style={[
                styles.resultBox,
                result.won ? styles.resultWin : styles.resultLose,
                result.won ? { transform: [{ scale: resultPopAnim }] } : undefined,
              ]}
            >
              <Text
                style={[
                  styles.resultText,
                  { color: result.won ? '#34D399' : '#CBD5E1' },
                ]}
              >
                {result.won ? '🎉 ' : ''}
                {result.text}
              </Text>
            </Animated.View>
          ) : null}

          <Text style={styles.note}>Fair RNG odds • Coins only</Text>
        </View>

        {dialog ? (
          <AppDialogCard {...dialog} onClose={() => setDialog(null)} />
        ) : null}
        <CoinRechargeModal visible={rechargeOpen} onClose={() => setRechargeOpen(false)} />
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
  balPlusPill: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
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
  wheelCenterTap: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    zIndex: 12,
  },
  historyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    backgroundColor: '#0D0F18',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  historyLabel: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700' },
  historyChip: {
    backgroundColor: '#171A26',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  historyChipLatest: {
    borderColor: '#34D399',
    backgroundColor: 'rgba(52,211,153,0.12)',
  },
  historyChipText: { color: '#F8FAFC', fontSize: 10.5, fontWeight: '800' },
  diceStageWrap: { alignItems: 'center', gap: 10, paddingTop: 4, width: '100%' },
  diceFeltArena: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.38)',
  },
  diceHistRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  diceHistChip: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diceHistEven: { backgroundColor: 'rgba(52,211,153,0.2)' },
  diceHistOdd: { backgroundColor: 'rgba(244,114,182,0.2)' },
  diceHistText: { color: '#F8FAFC', fontSize: 11, fontWeight: '800' },
  tierTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  tierEmoji: { fontSize: 15 },
  multBadge: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: RADIUS.full },
  multBadgeText: { color: '#05060A', fontSize: 9.5, fontWeight: '900' },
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
  ludoTurnPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  ludoTurnPillActive: { backgroundColor: '#34D399' },
  ludoTurnText: { color: '#94A3B8', fontSize: 9, fontWeight: '900', letterSpacing: 0.4 },
  ludoSafeStar: { color: 'rgba(245,208,138,0.65)', fontSize: 10, fontWeight: '900' },
  ludoCornerEmote: { position: 'absolute', fontSize: 13, zIndex: 5 },
  ludoEmoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ludoEmoteHint: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700' },
  ludoEmoteBtn: {
    backgroundColor: '#171A26',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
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
  ludoGrid15: {
    alignSelf: 'center',
    gap: 1,
    padding: 4,
    borderRadius: 10,
    backgroundColor: '#0B1020',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ludoGridRow15: { flexDirection: 'row', gap: 1 },
  ludoCell15: {
    width: 16,
    height: 16,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
  },
  baseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.85,
  },
  pawnCluster: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pawnDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  ludoLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  ludoLegendItem: { flex: 1, gap: 4 },
  ludoLegendTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ludoBarTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  ludoBarFill: { height: '100%', borderRadius: 2 },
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
  roomRoundTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveRoundDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#34D399' },
  roundBarTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    marginTop: 2,
  },
  roundBarFill: { height: '100%', backgroundColor: '#34D399', borderRadius: 2 },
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
