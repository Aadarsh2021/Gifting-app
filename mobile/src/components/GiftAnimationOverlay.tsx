import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Easing,
  UIManager,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import {
  Crown,
  Sparkles,
  X,
  Car,
  Zap,
  Heart,
  Coffee,
  Mic,
  Shield,
  Plane,
  type LucideIcon,
} from 'lucide-react-native';
import { useGiftStore } from '../store/useGiftStore';
import { RADIUS } from '../theme/tokens';

interface LottieProps {
  source: number | Record<string, unknown>;
  autoPlay?: boolean;
  loop?: boolean;
  style?: StyleProp<ViewStyle>;
}

const hasNativeLottie = Boolean(
  UIManager.getViewManagerConfig && UIManager.getViewManagerConfig('LottieAnimationView'),
);

const NativeLottieView = hasNativeLottie
  ? (require('lottie-react-native').default as React.ComponentType<LottieProps>)
  : null;

const GIFT_ICONS: Record<number, { icon: LucideIcon; grad: readonly [string, string] }> = {
  1: { icon: Heart, grad: ['#F472B6', '#9D174D'] },
  2: { icon: Coffee, grad: ['#F5D08A', '#B45309'] },
  3: { icon: Mic, grad: ['#818CF8', '#3730A3'] },
  4: { icon: Crown, grad: ['#FDE68A', '#D97706'] },
  5: { icon: Sparkles, grad: ['#F472B6', '#6366F1'] },
  6: { icon: Car, grad: ['#34D399', '#059669'] },
  7: { icon: Shield, grad: ['#A78BFA', '#6D28D9'] },
  8: { icon: Plane, grad: ['#FDE68A', '#E5A93C'] },
};

const SPARKLE_SEEDS = [
  { x: -120, delay: 0, color: '#FDE68A' },
  { x: -90, delay: 110, color: '#F472B6' },
  { x: -55, delay: 220, color: '#34D399' },
  { x: -20, delay: 70, color: '#818CF8' },
  { x: 20, delay: 170, color: '#F5D08A' },
  { x: 55, delay: 280, color: '#F472B6' },
  { x: 90, delay: 90, color: '#FDE68A' },
  { x: 120, delay: 240, color: '#E5A93C' },
  { x: -75, delay: 330, color: '#A78BFA' },
  { x: 75, delay: 310, color: '#34D399' },
  { x: -35, delay: 150, color: '#FB7185' },
  { x: 40, delay: 40, color: '#F5D08A' },
];

function cleanLabel(text: string): string {
  return text.replace(/\bRoyal\b/g, 'Velvet');
}

function Marquee({ text }: { text: string }) {
  const anim = useRef(new Animated.Value(220)).current;
  const label = cleanLabel(text);

  useEffect(() => {
    anim.setValue(220);
    const animation = Animated.loop(
      Animated.timing(anim, {
        toValue: -Math.max(240, label.length * 8),
        duration: 6500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [label, anim]);

  return (
    <LinearGradient
      colors={['rgba(17,19,29,0.94)', 'rgba(28,22,12,0.94)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.marqueeTrack}
    >
      <Animated.Text style={[styles.marqueeText, { transform: [{ translateX: anim }] }]} numberOfLines={1}>
        {label}
      </Animated.Text>
    </LinearGradient>
  );
}

function RisingSparkle({ x, delay, color }: { x: number; delay: number; color: string }) {
  const prog = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    prog.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(prog, {
          toValue: 1,
          duration: 1350,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, prog]);

  const translateY = prog.interpolate({ inputRange: [0, 1], outputRange: [70, -150] });
  const opacity = prog.interpolate({ inputRange: [0, 0.2, 0.85, 1], outputRange: [0, 1, 0.9, 0] });
  const scale = prog.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.4, 1.25, 0.6] });

  return (
    <Animated.View
      style={[
        styles.sparkleDot,
        {
          backgroundColor: color,
          transform: [{ translateX: x }, { translateY }, { scale }],
          opacity,
        },
      ]}
    />
  );
}

export default function GiftAnimationOverlay() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const {
    activeFullGift,
    comboBanner,
    vipEntrance,
    marqueeText,
    queue,
    finishActiveGift,
    clearCombo,
    clearEntrance,
  } = useGiftStore();

  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  const slideXAnim = useRef(new Animated.Value(0)).current;
  const riseYAnim = useRef(new Animated.Value(0)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0.6)).current;
  const comboSlide = useRef(new Animated.Value(-220)).current;
  const comboPop = useRef(new Animated.Value(0.8)).current;
  const entranceSlide = useRef(new Animated.Value(300)).current;

  useEffect(() => {
    if (!comboBanner) return;
    comboSlide.setValue(-220);
    comboPop.setValue(1.35);

    Animated.parallel([
      Animated.spring(comboSlide, { toValue: 0, friction: 6, tension: 90, useNativeDriver: true }),
      Animated.spring(comboPop, { toValue: 1, friction: 4, tension: 110, useNativeDriver: true }),
    ]).start();

    const t = setTimeout(() => clearCombo(), 3000);
    return () => clearTimeout(t);
  }, [comboBanner, clearCombo, comboPop, comboSlide]);

  useEffect(() => {
    if (!vipEntrance) return;
    entranceSlide.setValue(320);
    Animated.spring(entranceSlide, {
      toValue: 0,
      friction: 6,
      tension: 75,
      useNativeDriver: true,
    }).start();

    const t = setTimeout(() => clearEntrance(), 3200);
    return () => clearTimeout(t);
  }, [vipEntrance, clearEntrance, entranceSlide]);

  useEffect(() => {
    if (!activeFullGift) return;
    scaleAnim.setValue(0.45);
    spinAnim.setValue(0);
    glowAnim.setValue(0.6);

    const isVehicle = activeFullGift.giftId === 6 || activeFullGift.giftId === 8;
    const isCastle = activeFullGift.giftId === 7;

    if (isVehicle) {
      slideXAnim.setValue(-240);
      riseYAnim.setValue(0);
      Animated.sequence([
        Animated.spring(slideXAnim, { toValue: 0, friction: 6, tension: 70, useNativeDriver: true }),
        Animated.delay(1450),
        Animated.timing(slideXAnim, {
          toValue: 260,
          duration: 420,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (isCastle) {
      slideXAnim.setValue(0);
      riseYAnim.setValue(120);
      Animated.spring(riseYAnim, {
        toValue: 0,
        friction: 5,
        tension: 65,
        useNativeDriver: true,
      }).start();
    } else {
      slideXAnim.setValue(0);
      riseYAnim.setValue(0);
    }

    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 4,
      tension: 85,
      useNativeDriver: true,
    }).start();

    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 2800,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.65, duration: 420, useNativeDriver: true }),
      ]),
    );

    spinLoop.start();
    pulseLoop.start();

    const safetyTimer = setTimeout(() => {
      finishActiveGift();
    }, 2800);

    return () => {
      spinLoop.stop();
      pulseLoop.stop();
      clearTimeout(safetyTimer);
    };
  }, [activeFullGift, finishActiveGift, glowAnim, riseYAnim, scaleAnim, slideXAnim, spinAnim]);

  const spinRotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const giftArt = activeFullGift ? (GIFT_ICONS[activeFullGift.giftId] ?? GIFT_ICONS[4]) : GIFT_ICONS[4];
  const GiftIcon = giftArt.icon;
  const isVehicleGift = activeFullGift?.giftId === 6 || activeFullGift?.giftId === 8;

  const RideIcon =
    vipEntrance?.rideName === 'Golden Jet'
      ? Plane
      : vipEntrance?.rideName === 'Cyber Superbike'
        ? Zap
        : vipEntrance?.rideName === 'Royal Carriage'
          ? Crown
          : Car;

  const rideDisplay = vipEntrance ? cleanLabel(vipEntrance.rideName) : '';
  const stageSize = isCompact ? 220 : 260;

  return (
    <View style={styles.container} pointerEvents="none">
      {marqueeText ? (
        <View style={[styles.marqueeWrap, { top: Math.max(insets.top + 4, 12) }]}>
          <Marquee text={marqueeText} />
        </View>
      ) : null}

      {vipEntrance ? (
        <Animated.View
          style={[
            styles.entranceBannerWrap,
            { top: Math.max(insets.top + 46, 56), transform: [{ translateX: entranceSlide }] },
          ]}
        >
          <LinearGradient
            colors={['#FDE68A', '#E5A93C']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.entranceBanner}
          >
            <View style={styles.entranceIconCircle}>
              <RideIcon size={15} color="#F5D08A" />
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.entranceTitle} numberOfLines={1}>
                VIP {vipEntrance.vipTier} • {vipEntrance.userName}
              </Text>
              <Text style={styles.entranceSub} numberOfLines={1}>
                Entered in {rideDisplay}
              </Text>
            </View>
            <Sparkles size={14} color="#05060A" />
          </LinearGradient>
        </Animated.View>
      ) : null}

      {comboBanner ? (
        <Animated.View
          style={[
            styles.comboToast,
            { top: Math.max(insets.top + (vipEntrance ? 104 : 46), 56), transform: [{ translateX: comboSlide }] },
          ]}
        >
          <LinearGradient
            colors={['rgba(17,19,29,0.96)', 'rgba(23,26,38,0.96)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.comboGrad}
          >
            <Sparkles size={14} color="#F5D08A" />
            <View>
              <Text style={styles.comboSender}>{comboBanner.senderName}</Text>
              <Text style={styles.comboGift}>
                sent {cleanLabel(comboBanner.giftName)} (+{comboBanner.hostPoints.toLocaleString()} pts)
              </Text>
            </View>
            <Animated.View style={[styles.comboBadge, { transform: [{ scale: comboPop }] }]}>
              <Text style={styles.comboNum}>x{comboBanner.comboCount}</Text>
            </Animated.View>
          </LinearGradient>
        </Animated.View>
      ) : null}

      <Modal
        visible={!!activeFullGift}
        transparent
        animationType="fade"
        onRequestClose={() => finishActiveGift()}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => finishActiveGift()}
          style={styles.overlay}
        >
          <View style={[styles.overlayTopRow, { top: Math.max(insets.top + 12, 24) }]}>
            {queue.length > 0 ? (
              <View style={styles.queuePill}>
                <Text style={styles.queueText}>+{queue.length} queued</Text>
              </View>
            ) : (
              <View />
            )}
            <TouchableOpacity
              onPress={() => finishActiveGift()}
              style={styles.skipBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Skip gift animation"
            >
              <X size={16} color="#F8FAFC" />
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.stageWrap, { width: stageSize, height: stageSize }]}>
            {NativeLottieView ? (
              <NativeLottieView
                source={require('../../assets/lottie/gift.json')}
                autoPlay
                loop
                style={{ position: 'absolute', width: stageSize, height: stageSize }}
              />
            ) : null}

            {SPARKLE_SEEDS.map((s, idx) => (
              <RisingSparkle key={idx} x={s.x} delay={s.delay} color={s.color} />
            ))}

            <Animated.View style={[styles.outerHalo, { transform: [{ rotate: spinRotate }] }]} />

            <Animated.View
              style={[
                styles.giftShowcase,
                {
                  transform: [
                    { translateX: slideXAnim },
                    { translateY: riseYAnim },
                    { scale: scaleAnim },
                  ],
                },
              ]}
            >
              {isVehicleGift ? (
                <View style={styles.speedTrailWrap}>
                  <View style={[styles.speedTrail, { width: 44, opacity: 0.7 }]} />
                  <View style={[styles.speedTrail, { width: 28, opacity: 0.45 }]} />
                </View>
              ) : null}
              <Animated.View style={[styles.fallbackOrb, { opacity: glowAnim }]}>
                <LinearGradient colors={giftArt.grad} style={styles.fallbackInner}>
                  <GiftIcon size={54} color="#FFFFFF" />
                </LinearGradient>
              </Animated.View>
            </Animated.View>
          </View>

          {activeFullGift && activeFullGift.multiplier > 1 ? (
            <View style={styles.luckyBurst}>
              <Text style={styles.luckyBurstText}>
                {activeFullGift.multiplier}x Lucky Win • +{activeFullGift.luckyBonus.toLocaleString()} Coins
              </Text>
            </View>
          ) : null}

          <View style={styles.bannerCard}>
            <Text style={styles.overlayTitle}>
              {activeFullGift
                ? `${activeFullGift.senderName} sent ${cleanLabel(activeFullGift.name)}`
                : ''}
            </Text>
            {activeFullGift ? (
              <Text style={styles.overlaySub}>
                Host earned +{activeFullGift.hostPoints.toLocaleString()} pts
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  marqueeWrap: { position: 'absolute', left: 16, right: 16 },
  marqueeTrack: {
    overflow: 'hidden',
    borderRadius: RADIUS.full,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.28)',
  },
  marqueeText: { color: '#F5D08A', fontSize: 12, fontWeight: '700' },
  entranceBannerWrap: { position: 'absolute', right: 16, maxWidth: '86%' },
  entranceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
  },
  entranceIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#05060A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  entranceTitle: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  entranceSub: { color: 'rgba(5,6,10,0.78)', fontSize: 10, fontWeight: '700' },
  comboToast: { position: 'absolute', left: 16 },
  comboGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderColor: 'rgba(245,208,138,0.35)',
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
  },
  comboSender: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '800' },
  comboGift: { color: '#94A3B8', fontSize: 10, fontWeight: '600' },
  comboBadge: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  comboNum: { color: '#05060A', fontSize: 13, fontWeight: '900' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 6, 10, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  overlayTopRow: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  queuePill: {
    backgroundColor: 'rgba(245,208,138,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  queueText: { color: '#F5D08A', fontSize: 11, fontWeight: '800' },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#171A26',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  skipText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  stageWrap: { alignItems: 'center', justifyContent: 'center' },
  outerHalo: {
    position: 'absolute',
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 2.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(245,208,138,0.55)',
  },
  sparkleDot: { position: 'absolute', width: 7, height: 7, borderRadius: 3.5 },
  giftShowcase: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  speedTrailWrap: { position: 'absolute', left: -52, gap: 8, alignItems: 'flex-end' },
  speedTrail: { height: 3.5, borderRadius: 2, backgroundColor: '#FDE68A' },
  fallbackOrb: {
    width: 162,
    height: 162,
    borderRadius: 81,
    backgroundColor: 'rgba(245, 208, 138, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(245,208,138,0.55)',
  },
  fallbackInner: {
    width: 126,
    height: 126,
    borderRadius: 63,
    alignItems: 'center',
    justifyContent: 'center',
  },
  luckyBurst: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  luckyBurstText: { color: '#05060A', fontSize: 12, fontWeight: '800' },
  bannerCard: {
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.3)',
    borderRadius: 18,
    paddingHorizontal: 22,
    paddingVertical: 13,
    alignItems: 'center',
    gap: 4,
  },
  overlayTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  overlaySub: { color: '#34D399', fontSize: 12, fontWeight: '700' },
});
