import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Animated, Easing, StyleSheet } from 'react-native';
import { Swords } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';

const DARES = [
  'Do 20 push-ups live',
  'Sing a Bollywood chorus',
  'Speak 30s in 3 languages',
  '5-minute funny accent challenge',
  'Compliment opponent for 1 minute',
];

export type PKWinner = 'red' | 'blue' | 'draw';

interface Props {
  visible: boolean;
  winner: PKWinner | null;
  onClose: () => void;
}

export default function PenaltyWheelModal({ visible, winner, onClose }: Props) {
  const [dareIndex, setDareIndex] = useState(0);
  const [settled, setSettled] = useState(false);
  const spinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    setSettled(false);
    spinAnim.setValue(0);

    const targetIdx = Math.floor(Math.random() * DARES.length);
    const ticker = setInterval(() => {
      setDareIndex((i) => (i + 1) % DARES.length);
    }, 120);

    Animated.timing(spinAnim, {
      toValue: 1,
      duration: 1600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      clearInterval(ticker);
      setDareIndex(targetIdx);
      setSettled(true);
    });

    return () => clearInterval(ticker);
  }, [visible, spinAnim]);

  if (!visible || !winner) {
    return null;
  }

  const rotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '720deg'],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <Swords size={14} color="#2A1700" />
            <Text style={styles.badgeText}>PK BATTLE COMPLETE</Text>
          </View>

          <Text style={styles.winnerText}>
            {winner === 'red' ? 'Red Squad Wins!' : winner === 'blue' ? 'Blue Squad Wins!' : "It's a Draw!"}
          </Text>

          <Animated.View style={[styles.wheel, { transform: [{ rotate }] }]}>
            <View style={styles.wheelInner}>
              <Text style={styles.wheelLabel}>{settled ? 'DARE LOCKED' : 'SPINNING...'}</Text>
            </View>
          </Animated.View>

          <View style={styles.dareCard}>
            <Text style={styles.dareText}>{DARES[dareIndex]}</Text>
          </View>

          <Text style={styles.loserText}>Fun Penalty for the losing host</Text>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>{settled ? 'Accept & Close' : 'Skip Spin'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: SPACING.xl },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 12,
  },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  badgeText: { color: '#2A1700', fontSize: 10.5, fontWeight: '800' },
  winnerText: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  wheel: {
    width: 118,
    height: 118,
    borderRadius: 59,
    borderWidth: 4,
    borderColor: COLORS.gold,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,158,11,0.1)',
  },
  wheelInner: { width: 88, height: 88, borderRadius: 44, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center', padding: 6 },
  wheelLabel: { color: COLORS.gold, fontSize: 10, fontWeight: '800', textAlign: 'center' },
  dareCard: {
    width: '100%',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  dareText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  loserText: { color: COLORS.textSecondary, fontSize: 12 },
  closeBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 24, paddingVertical: 11, borderRadius: RADIUS.full, marginTop: 2 },
  closeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
});
