import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { AudioWaveform, Sparkles } from 'lucide-react-native';
import { LinearGradient } from './LinearGradient';
import { COLORS, RADIUS } from '../theme/tokens';

interface Props {
  onFinish: () => void;
}

export default function BootSplash({ onFinish }: Props) {
  const logoScale = useRef(new Animated.Value(0.65)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textTranslate = useRef(new Animated.Value(18)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;
  const pulseOpacity = useRef(new Animated.Value(0.65)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulseAnim = Animated.loop(
      Animated.parallel([
        Animated.timing(pulseScale, {
          toValue: 1.45,
          duration: 950,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseOpacity, {
          toValue: 0,
          duration: 950,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    pulseAnim.start();

    Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 6,
          tension: 70,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(textTranslate, {
          toValue: 0,
          duration: 500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(progress, {
        toValue: 1,
        duration: 1050,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: false,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true,
      }),
    ]).start(() => {
      pulseAnim.stop();
      onFinish();
    });
  }, [logoOpacity, logoScale, onFinish, overlayOpacity, progress, pulseOpacity, pulseScale, textTranslate]);

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['8%', '100%'],
  });

  return (
    <Animated.View style={[styles.container, { opacity: overlayOpacity }]}>
      <View style={styles.center}>
        <View style={styles.orbWrap}>
          <Animated.View
            style={[
              styles.pulseRing,
              { transform: [{ scale: pulseScale }], opacity: pulseOpacity },
            ]}
          />
          <Animated.View
            style={{
              transform: [{ scale: logoScale }],
              opacity: logoOpacity,
            }}
          >
            <LinearGradient
              colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
              style={styles.orb}
            >
              <AudioWaveform size={40} color="#FFFFFF" />
            </LinearGradient>
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.textBlock,
            {
              opacity: logoOpacity,
              transform: [{ translateY: textTranslate }],
            },
          ]}
        >
          <View style={styles.badge}>
            <Sparkles size={11} color="#2A1700" />
            <Text style={styles.badgeText}>LIVE AUDIO</Text>
          </View>
          <Text style={styles.brand}>VibeCast</Text>
          <Text style={styles.tagline}>LIVE VOICES. REAL REWARDS.</Text>
        </Animated.View>
      </View>

      <View style={styles.footer}>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { width: barWidth }]} />
        </View>
        <Text style={styles.loadingText}>Initializing Studio Audio...</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'space-between',
    paddingVertical: 64,
    paddingHorizontal: 36,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbWrap: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 2,
    borderColor: COLORS.accentMagenta,
    backgroundColor: 'rgba(99, 102, 241, 0.16)',
  },
  orb: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  textBlock: {
    alignItems: 'center',
    marginTop: 22,
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    color: '#2A1700',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  brand: {
    color: COLORS.textPrimary,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tagline: {
    color: COLORS.accentIndigoGlow,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  footer: {
    alignItems: 'center',
    gap: 10,
  },
  track: {
    width: '72%',
    height: 4,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgCard,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.accentMagenta,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
});
