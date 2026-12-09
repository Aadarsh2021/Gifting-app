import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Coins, Sparkles, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

const GREEDY_OPTIONS = [
  { label: '2x', multiplier: 2, winChance: 47.5, odds: '47.5%' },
  { label: '5x', multiplier: 5, winChance: 19, odds: '19%' },
  { label: '10x', multiplier: 10, winChance: 9.5, odds: '9.5%' },
];

const BET_AMOUNTS = [10, 50, 100, 500];

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function GreedyGameModal({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { user, updateBalances, addTransaction } = useAppStore();
  const [game, setGame] = useState<'Greedy' | 'Dice'>('Greedy');
  const [bet, setBet] = useState<number>(50);
  const [greedyPick, setGreedyPick] = useState<number>(0);
  const [dicePick, setDicePick] = useState<'Even' | 'Odd'>('Even');
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ text: string; won: boolean } | null>(null);

  const playRound = () => {
    if (!user || user.coins < bet) {
      Alert.alert('Insufficient Coins', 'Need more Coins to place this bet.');
      return;
    }

    setSpinning(true);
    setResult(null);
    updateBalances(-bet, 0);

    setTimeout(() => {
      if (game === 'Greedy') {
        const option = GREEDY_OPTIONS[greedyPick];
        const win = Math.random() * 100 < option.winChance;
        const payout = win ? bet * option.multiplier : 0;
        if (payout > 0) updateBalances(payout, 0);
        addTransaction({
          title: win ? `Greedy ${option.label} Win` : `Greedy ${option.label} Bet`,
          amount: win ? `+${payout.toLocaleString()} Coins` : `-${bet.toLocaleString()} Coins`,
          kind: win ? 'credit' : 'debit',
        });
        setResult({
          won: win,
          text: win
            ? `Jackpot ${option.label}! Won +${payout.toLocaleString()} Coins!`
            : `No luck this spin (-${bet} Coins). Try again!`,
        });
      } else {
        const n = 1 + Math.floor(Math.random() * 6);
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
      }
      setSpinning(false);
    }, 550);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Sparkles size={16} color={COLORS.gold} />
              <Text style={styles.title}>Coin-Only Mini Games</Text>
            </View>
            <View style={styles.headerRight}>
              <View style={styles.balChip}>
                <Coins size={12} color={COLORS.gold} />
                <Text style={styles.balText}>{(user?.coins ?? 0).toLocaleString()}</Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.gameRow}>
            {(['Greedy', 'Dice'] as const).map((g) => {
              const active = game === g;
              return (
                <TouchableOpacity
                  key={g}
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

          {game === 'Greedy' ? (
            <View style={styles.optionList}>
              {GREEDY_OPTIONS.map((opt, idx) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.optionCard, greedyPick === idx && styles.optionSelected]}
                  onPress={() => setGreedyPick(idx)}
                >
                  <Text style={styles.optionLabel}>{opt.label}</Text>
                  <Text style={styles.optionOdds}>Win {opt.odds}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.optionList}>
              {(['Even', 'Odd'] as const).map((side) => (
                <TouchableOpacity
                  key={side}
                  style={[styles.optionCard, dicePick === side && styles.optionSelected]}
                  onPress={() => setDicePick(side)}
                >
                  <Text style={styles.optionLabel}>{side} (1.9x)</Text>
                  <Text style={styles.optionOdds}>{side === 'Even' ? 'Roll 2, 4, 6' : 'Roll 1, 3, 5'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Bet Selector */}
          <View style={styles.betRow}>
            <Text style={styles.betLabel}>Bet:</Text>
            {BET_AMOUNTS.map((amt) => {
              const active = bet === amt;
              return (
                <TouchableOpacity
                  key={amt}
                  onPress={() => setBet(amt)}
                  style={[styles.betChip, active && styles.betChipActive]}
                >
                  <Text style={[styles.betText, active && styles.betTextActive]}>{amt}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, spinning && { opacity: 0.7 }]}
            onPress={playRound}
            disabled={spinning}
          >
            <Text style={styles.primaryText}>
              {spinning ? 'Rolling...' : game === 'Greedy' ? `Spin (${bet} Coins)` : `Roll Dice (${bet} Coins)`}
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
            Transparent RNG odds • 5% house sink • Virtual coins only, non-withdrawable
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
    gap: 12,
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
  gameBtn: { flex: 1, paddingVertical: 11, borderRadius: RADIUS.md, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  gameBtnActive: { borderColor: COLORS.accentIndigoGlow, backgroundColor: 'rgba(99,102,241,0.2)' },
  gameText: { color: COLORS.textSecondary, fontWeight: '700', textAlign: 'center' },
  gameTextActive: { color: COLORS.textPrimary },
  optionList: { flexDirection: 'row', gap: 8 },
  optionCard: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 13, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: 'center' },
  optionSelected: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.14)' },
  optionLabel: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  optionOdds: { color: COLORS.textSecondary, fontSize: 11, marginTop: 3 },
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
