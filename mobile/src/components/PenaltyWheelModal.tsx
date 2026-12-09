import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Swords } from 'lucide-react-native';
import { LinearGradient } from './LinearGradient';
import { RADIUS } from '../theme/tokens';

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
  const { width } = useWindowDimensions();
  const [dareIndex, setDareIndex] = useState(0);
  const [settled, setSettled] = useState(false);
  const spinAnim = useRef(new Animated.Value(0)).current;

  const isCompact = width < 360;
  const cardWidth = Math.min(Math.round(width * 0.88), 372);
  const wheelSize = isCompact ? 104 : 118;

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
        <View style={[styles.card, { width: cardWidth }]}>
          <View style={styles.badge}>
            <Swords size={13} color="#F5D08A" />
            <Text style={styles.badgeText}>PK Finished</Text>
          </View>

          <Text style={[styles.winnerText, isCompact && { fontSize: 19 }]}>
            {winner === 'red'
              ? 'Red Squad Wins!'
              : winner === 'blue'
                ? 'Blue Squad Wins!'
                : "It's a Draw!"}
          </Text>

          <Animated.View
            style={[
              styles.wheel,
              {
                width: wheelSize,
                height: wheelSize,
                borderRadius: wheelSize / 2,
                transform: [{ rotate }],
              },
            ]}
          >
            <View
              style={[
                styles.wheelInner,
                {
                  width: wheelSize - 26,
                  height: wheelSize - 26,
                  borderRadius: (wheelSize - 26) / 2,
                },
              ]}
            >
              <Text style={styles.wheelLabel}>{settled ? 'Dare set' : 'Spinning...'}</Text>
            </View>
          </Animated.View>

          <View style={styles.dareCard}>
            <Text style={styles.dareText}>{DARES[dareIndex]}</Text>
          </View>

          <Text style={styles.loserText}>Penalty dare for the losing side</Text>

          <TouchableOpacity onPress={onClose} activeOpacity={0.9} style={{ width: '100%' }}>
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.closeBtn}
            >
              <Text style={styles.closeText}>{settled ? 'Accept & Close' : 'Skip Spin'}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#11131D',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245,208,138,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
  },
  badgeText: { color: '#F5D08A', fontSize: 11, fontWeight: '700' },
  winnerText: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  wheel: {
    borderWidth: 3.5,
    borderColor: '#F5D08A',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,208,138,0.08)',
  },
  wheelInner: {
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  wheelLabel: { color: '#F5D08A', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  dareCard: {
    width: '100%',
    backgroundColor: '#171A26',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  dareText: { color: '#F8FAFC', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  loserText: { color: '#94A3B8', fontSize: 12 },
  closeBtn: {
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    marginTop: 2,
  },
  closeText: { color: '#05060A', fontWeight: '800', fontSize: 14 },
});
