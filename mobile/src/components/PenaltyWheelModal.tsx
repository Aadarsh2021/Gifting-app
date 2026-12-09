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
import * as Haptics from 'expo-haptics';
import Svg, { G, Path, Circle, Text as SvgText, Polygon, Defs, RadialGradient, Stop, Rect, LinearGradient as SvgLinearGradient } from 'react-native-svg';
import { Swords, Sparkles, AlertTriangle } from 'lucide-react-native';
import { LinearGradient } from './LinearGradient';
import { RADIUS } from '../theme/tokens';

const DARES = [
  'Do 20 push-ups live',
  'Sing a Bollywood chorus',
  'Speak 30s in 3 languages',
  '5-minute funny accent',
  'Compliment opponent',
  'Confess a funny secret',
];

export type PKWinner = 'red' | 'blue' | 'draw';

interface Props {
  visible: boolean;
  winner: PKWinner | null;
  onClose: () => void;
}

// Helpers for SVG Pie Chart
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

export default function PenaltyWheelModal({ visible, winner, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const [dareIndex, setDareIndex] = useState(0);
  const [settled, setSettled] = useState(false);

  // Animation Values
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pointerAnim = useRef(new Animated.Value(0)).current;
  const revealScale = useRef(new Animated.Value(0.5)).current;
  const revealOpacity = useRef(new Animated.Value(0)).current;

  const isCompact = width < 360;
  const isShort = height < 660;
  const cardWidth = Math.min(Math.round(width * 0.92), 380);
  const wheelSize = isCompact || isShort ? 220 : 260;

  useEffect(() => {
    if (!visible) return;
    setSettled(false);
    spinAnim.setValue(0);
    revealScale.setValue(0.5);
    revealOpacity.setValue(0);

    const targetIdx = Math.floor(Math.random() * DARES.length);
    const sliceAngle = 360 / DARES.length;
    const landingCenterDeg = targetIdx * sliceAngle + sliceAngle / 2;
    const targetMod = (360 - landingCenterDeg) % 360;

    // Rotate 5 full times (1800) + the target remainder
    const totalRotation = 360 * 5 + targetMod;

    // Haptic feedback loop while spinning
    let hapticInterval: NodeJS.Timeout;
    if (visible && !settled) {
      hapticInterval = setInterval(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }, 150); // Tick every 150ms simulating wheel pegs
    }

    // Pointer jitter animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pointerAnim, { toValue: -15, duration: 75, useNativeDriver: true }),
        Animated.timing(pointerAnim, { toValue: 0, duration: 75, useNativeDriver: true })
      ])
    ).start();

    // Wheel Spin Physics (Springy finish)
    Animated.timing(spinAnim, {
      toValue: totalRotation,
      duration: 3800,
      easing: Easing.bezier(0.1, 0.9, 0.2, 1), // Dramatic fast start, slow buttery stop
      useNativeDriver: true,
    }).start(() => {
      clearInterval(hapticInterval);
      pointerAnim.stopAnimation();
      pointerAnim.setValue(0);

      setDareIndex(targetIdx);
      setSettled(true);

      // Heavy haptic impact on land
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Explosive Dare Reveal
      Animated.parallel([
        Animated.spring(revealScale, {
          toValue: 1,
          friction: 4,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.timing(revealOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        })
      ]).start();
    });

    return () => {
      clearInterval(hapticInterval);
    };
  }, [visible, spinAnim, pointerAnim, revealScale, revealOpacity, settled]);

  if (!visible || !winner) return null;

  const rotate = spinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  });

  const pointerRotate = pointerAnim.interpolate({
    inputRange: [-20, 20],
    outputRange: ['-20deg', '20deg']
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { width: cardWidth }]}>
          {/* Ambient Glow Behind Wheel */}
          <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                  <Stop offset="0%" stopColor="#F5D08A" stopOpacity="0.15" />
                  <Stop offset="100%" stopColor="#05060A" stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#glow)" />
            </Svg>
          </View>

          <View style={styles.badge}>
            <Swords size={14} color="#05060A" />
            <Text style={styles.badgeText}>PK Finished</Text>
          </View>

          <View style={styles.headerTitles}>
            <Text style={[styles.winnerText, isCompact && { fontSize: 22 }]}>
              {winner === 'red'
                ? '🔴 Red Squad Wins!'
                : winner === 'blue'
                  ? '🔵 Blue Squad Wins!'
                  : "🤝 It's a Draw!"}
            </Text>
            <Text style={styles.loserText}>Penalty Dare for the losing side</Text>
          </View>

          {/* The Royal Wheel Stage */}
          <View style={styles.wheelStage}>
            {/* The Pointer (Bounces) */}
            <Animated.View style={[styles.pointerWrap, { transform: [{ rotate: pointerRotate }] }]}>
              <Svg width={32} height={34} viewBox="0 0 32 34">
                <Defs>
                  <SvgLinearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor="#FDE68A" />
                    <Stop offset="100%" stopColor="#D97706" />
                  </SvgLinearGradient>
                </Defs>
                <Polygon points="16,34 2,2 30,2" fill="url(#goldGrad)" stroke="#FFFFFF" strokeWidth={2} />
              </Svg>
            </Animated.View>

            {/* The Wheel */}
            <Animated.View style={{ transform: [{ rotate }], shadowColor: '#F5D08A', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 15 }}>
              <Svg width={wheelSize} height={wheelSize} viewBox="0 0 200 200">
                {/* Outer Golden Rim */}
                <Circle cx={100} cy={100} r={98} fill="#0D0F18" stroke="#F5D08A" strokeWidth={5} />

                <G>
                  {DARES.map((dare, idx) => {
                    const sliceAngle = 360 / DARES.length;
                    const start = idx * sliceAngle;
                    const end = start + sliceAngle;
                    const mid = start + sliceAngle / 2;
                    const labelPos = polarToCartesian(100, 100, 60, mid);

                    // Luxury Alternating Colors (Crimson Velvet vs Obsidian Blue)
                    const color = idx % 2 === 0 ? '#11131D' : '#4C1D95';

                    return (
                      <G key={idx}>
                        <Path
                          d={buildSlicePath(100, 100, 93, start, end)}
                          fill={color}
                          stroke="#F5D08A"
                          strokeWidth={1.5}
                        />
                        <SvgText
                          x={labelPos.x}
                          y={labelPos.y}
                          fill={idx % 2 === 0 ? "#F8FAFC" : "#FDE68A"}
                          fontSize={11.5}
                          fontWeight="900"
                          textAnchor="middle"
                          alignmentBaseline="middle"
                          transform={`rotate(${mid + 90}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          Dare {idx + 1}
                        </SvgText>
                      </G>
                    );
                  })}
                </G>

                {/* Center Hub */}
                <Circle cx={100} cy={100} r={24} fill="#05060A" stroke="#F5D08A" strokeWidth={4} />
                <Circle cx={100} cy={100} r={18} fill="#11131D" />
                <SvgText x={100} y={105} fill="#F5D08A" fontSize={13} fontWeight="900" textAnchor="middle">
                  PK
                </SvgText>
              </Svg>
            </Animated.View>
          </View>

          {/* Dynamic Reveal Box */}
          <View style={styles.dareContainer}>
            {settled ? (
              <Animated.View style={[styles.dareCardRevealed, { opacity: revealOpacity, transform: [{ scale: revealScale }] }]}>
                <View style={styles.dareCardHeader}>
                  <AlertTriangle size={16} color="#F87171" />
                  <Text style={styles.dareLabel}>LOSER'S DARE</Text>
                  <AlertTriangle size={16} color="#F87171" />
                </View>
                <Text style={styles.dareText}>{DARES[dareIndex]}</Text>
              </Animated.View>
            ) : (
              <View style={styles.dareCardSpinning}>
                <Sparkles size={18} color="#F5D08A" />
                <Text style={styles.spinningText}>Selecting Dare...</Text>
              </View>
            )}
          </View>

          <TouchableOpacity onPress={onClose} activeOpacity={0.9} style={{ width: '100%', marginTop: 8 }}>
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.closeBtn}
            >
              <Text style={styles.closeText}>{settled ? 'Accept Penalty & Close' : 'Skip Animation'}</Text>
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
    backgroundColor: 'rgba(0,0,0,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: '#05060A',
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: 'rgba(245,208,138,0.4)',
    padding: 24,
    alignItems: 'center',
    overflow: 'hidden',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    marginBottom: 12,
  },
  badgeText: { color: '#05060A', fontSize: 13, fontWeight: '900', letterSpacing: 0.5, textTransform: 'uppercase' },
  headerTitles: {
    alignItems: 'center',
    gap: 4,
  },
  winnerText: {
    color: '#F8FAFC',
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  loserText: { color: '#94A3B8', fontSize: 14, fontWeight: '600' },
  wheelStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 24,
  },
  pointerWrap: {
    position: 'absolute',
    top: -16,
    zIndex: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  dareContainer: {
    width: '100%',
    minHeight: 100,
    justifyContent: 'center',
  },
  dareCardSpinning: {
    width: '100%',
    backgroundColor: 'rgba(245,208,138,0.05)',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.2)',
    alignItems: 'center',
    gap: 8,
  },
  spinningText: {
    color: '#F5D08A',
    fontSize: 16,
    fontWeight: '700',
  },
  dareCardRevealed: {
    width: '100%',
    backgroundColor: '#4C1D95', // Deep purple punch
    borderRadius: 20,
    padding: 20,
    borderWidth: 2,
    borderColor: '#F87171',
    alignItems: 'center',
    shadowColor: '#F87171',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  dareCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  dareLabel: { color: '#FCA5A5', fontSize: 14, fontWeight: '900', letterSpacing: 1 },
  dareText: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', textAlign: 'center', lineHeight: 28 },
  closeBtn: {
    paddingVertical: 16,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    shadowColor: '#F5D08A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  closeText: { color: '#05060A', fontWeight: '900', fontSize: 16 },
});
