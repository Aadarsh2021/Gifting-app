import React, { useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";

const GREEDY_OPTIONS = [
  { label: "2x", odds: "50%" },
  { label: "5x", odds: "30%" },
  { label: "10x", odds: "20%" },
];

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function GreedyGameModal({ visible, onClose }: Props) {
  const [game, setGame] = useState<"Greedy" | "Dice">("Greedy");
  const [greedyPick, setGreedyPick] = useState<number | null>(null);
  const [dicePick, setDicePick] = useState<"Even" | "Odd" | null>(null);
  const [phase, setPhase] = useState<"idle" | "ready" | "result">("idle");
  const [result, setResult] = useState("");

  const reset = () => {
    setPhase("idle");
    setResult("");
  };

  const startGreedy = () => {
    if (greedyPick === null) return;
    const option = GREEDY_OPTIONS[greedyPick];
    const win = Math.random() * 100 < parseFloat(option.odds);
    setPhase("result");
    setResult(win ? `Won ${option.label}!` : `Lost. Try again.`);
  };

  const rollDice = () => {
    if (dicePick === null) return;
    const n = 1 + Math.floor(Math.random() * 6);
    const parity = n % 2 === 0 ? "Even" : "Odd";
    const win = dicePick === parity;
    setPhase("result");
    setResult(win ? `Rolled ${n} (${parity}) — You win!` : `Rolled ${n} (${parity}) — You lose.`);
  };

  const canStart = game === "Greedy" ? greedyPick !== null : dicePick !== null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Fair Coin-Only Mini-Game</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.gameRow}>
            <TouchableOpacity
              style={[styles.gameBtn, game === "Greedy" && styles.gameBtnActive]}
              onPress={() => {
                setGame("Greedy");
                reset();
              }}
            >
              <Text style={[styles.gameText, game === "Greedy" && styles.gameTextActive]}>Greedy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.gameBtn, game === "Dice" && styles.gameBtnActive]}
              onPress={() => {
                setGame("Dice");
                reset();
              }}
            >
              <Text style={[styles.gameText, game === "Dice" && styles.gameTextActive]}>Dice</Text>
            </TouchableOpacity>
          </View>

          {game === "Greedy" ? (
            <View style={styles.optionList}>
              {GREEDY_OPTIONS.map((opt, idx) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.optionCard, greedyPick === idx && styles.optionSelected]}
                  onPress={() => setGreedyPick(idx)}
                >
                  <Text style={styles.optionLabel}>{opt.label}</Text>
                  <Text style={styles.optionOdds}>Odds: {opt.odds}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.optionList}>
              <TouchableOpacity
                style={[styles.optionCard, dicePick === "Even" && styles.optionSelected]}
                onPress={() => setDicePick("Even")}
              >
                <Text style={styles.optionLabel}>Even</Text>
                <Text style={styles.optionOdds}>Roll 2, 4, or 6</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.optionCard, dicePick === "Odd" && styles.optionSelected]}
                onPress={() => setDicePick("Odd")}
              >
                <Text style={styles.optionLabel}>Odd</Text>
                <Text style={styles.optionOdds}>Roll 1, 3, or 5</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.footer}>
            {game === "Greedy" ? (
              <TouchableOpacity style={styles.primaryBtn} onPress={startGreedy} disabled={!canStart}>
                <Text style={styles.primaryText}>Spin</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.primaryBtn} onPress={rollDice} disabled={!canStart}>
                <Text style={styles.primaryText}>Roll Dice</Text>
              </TouchableOpacity>
            )}
          </View>

          {phase === "result" ? <Text style={styles.result}>{result}</Text> : null}

          <Text style={styles.note}>
            Transparent RNG odds shown above • 5% house sink • Virtual coins only, non-withdrawable
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.bgCard, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, borderTopWidth: 1, borderColor: COLORS.borderSubtle },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  title: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  close: { color: COLORS.textSecondary, fontWeight: "600" },
  gameRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  gameBtn: { flex: 1, paddingVertical: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  gameBtnActive: { borderColor: COLORS.accentIndigo, backgroundColor: "rgba(99,102,241,0.15)" },
  gameText: { color: COLORS.textSecondary, fontWeight: "700", textAlign: "center" },
  gameTextActive: { color: COLORS.textPrimary },
  optionList: { flexDirection: "row", gap: 10, marginBottom: 14 },
  optionCard: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle },
  optionSelected: { borderColor: COLORS.gold, backgroundColor: "rgba(245,158,11,0.12)" },
  optionLabel: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  optionOdds: { color: COLORS.textSecondary, fontSize: 11, marginTop: 4 },
  footer: { marginTop: 4 },
  primaryBtn: { backgroundColor: COLORS.gold, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: "center" },
  primaryText: { color: COLORS.bgPrimary, fontWeight: "800", fontSize: 14 },
  result: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "700", marginTop: 12, textAlign: "center" },
  note: { color: COLORS.textSecondary, fontSize: 11, marginTop: 12, textAlign: "center" },
});
