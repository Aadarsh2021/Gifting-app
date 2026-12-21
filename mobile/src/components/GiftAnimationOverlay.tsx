import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  UIManager,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Sparkles } from 'lucide-react-native';
import Gift3DArtwork from './Gift3DArtwork';
import GiftMediaPlayer, { preloadGiftMedia } from './GiftMediaPlayer';
import { GIFTS_CATALOG } from '../data/catalog';
import { triggerGiftFeedback } from '../services/giftAudio';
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

const GIFT_GLOW: Record<number, string> = {
  1: '#FB7185',
  2: '#F59E0B',
  3: '#818CF8',
  4: '#FDE047',
  5: '#F472B6',
  6: '#34D399',
  7: '#A78BFA',
  8: '#FDE68A',
};

const BURST_PARTICLES = [
  { angle: 0, dist: 126, color: '#FDE68A', size: 8, emoji: '✨' },
  { angle: 26, dist: 142, color: '#FB7185', size: 9 },
  { angle: 52, dist: 118, color: '#34D399', size: 7, emoji: '⭐' },
  { angle: 78, dist: 146, color: '#818CF8', size: 8 },
  { angle: 106, dist: 124, color: '#F5D08A', size: 9, emoji: '💛' },
  { angle: 134, dist: 138, color: '#F472B6', size: 7 },
  { angle: 162, dist: 120, color: '#FDE68A', size: 8, emoji: '✨' },
  { angle: 192, dist: 136, color: '#38BDF8', size: 8 },
  { angle: 220, dist: 122, color: '#FB7185', size: 9, emoji: '🔥' },
  { angle: 248, dist: 144, color: '#F5D08A', size: 7 },
  { angle: 278, dist: 128, color: '#A78BFA', size: 9, emoji: '💎' },
  { angle: 308, dist: 140, color: '#34D399', size: 8 },
  { angle: 334, dist: 124, color: '#FDE68A', size: 7, emoji: '✨' },
];

const FOUNTAIN_ARCS = [
  { dx: -118, peakY: -128, rot: '-24deg' },
  { dx: -68, peakY: -158, rot: '-12deg' },
  { dx: 68, peakY: -158, rot: '12deg' },
  { dx: 118, peakY: -128, rot: '24deg' },
  { dx: -95, peakY: -96, rot: '-18deg' },
  { dx: 95, peakY: -96, rot: '18deg' },
];

function cleanLabel(text: string): string {
  return text.replace(/\bRoyal\b/g, 'Velvet');
}

function getComboTierColors(count: number): {
  grad: readonly [string, string];
  border: string;
  badgeBg: string;
  badgeText: string;
} {
  if (count >= 66) {
    return {
      grad: ['rgba(127, 29, 29, 0.95)', 'rgba(153, 27, 27, 0.92)'],
      border: 'rgba(253, 224, 71, 0.78)',
      badgeBg: '#FDE047',
      badgeText: '#450A0A',
    };
  }
  if (count >= 10) {
    return {
      grad: ['rgba(69, 26, 3, 0.95)', 'rgba(120, 53, 15, 0.92)'],
      border: 'rgba(245, 208, 138, 0.7)',
      badgeBg: '#F5D08A',
      badgeText: '#05060A',
    };
  }
  return {
    grad: ['rgba(18, 12, 36, 0.94)', 'rgba(38, 20, 64, 0.94)'],
    border: 'rgba(167, 139, 250, 0.55)',
    badgeBg: '#A78BFA',
    badgeText: '#05060A',
  };
}

function Marquee({ text }: { text: string }) {
  const anim = useRef(new Animated.Value(240)).current;
  const label = cleanLabel(text);

  useEffect(() => {
    anim.setValue(240);
    const animation = Animated.loop(
      Animated.timing(anim, {
        toValue: -Math.max(260, label.length * 8.5),
        duration: 6200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [label, anim]);

  return (
    <LinearGradient
      colors={['rgba(17,19,29,0.95)', 'rgba(38,24,10,0.95)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.marqueeTrack}
    >
      <Animated.Text
        style={[styles.marqueeText, { transform: [{ translateX: anim }] }]}
        numberOfLines={1}
      >
        {label}
      </Animated.Text>
    </LinearGradient>
  );
}

function BurstParticle({
  angle,
  dist,
  color,
  size,
  emoji,
  triggerKey,
  multiplier = 1,
}: {
  angle: number;
  dist: number;
  color: string;
  size: number;
  emoji?: string;
  triggerKey: string;
  multiplier?: number;
}) {
  const prog = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    prog.setValue(0);
    Animated.timing(prog, {
      toValue: 1,
      duration: 1350,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [triggerKey, prog]);

  const rad = (angle * Math.PI) / 180;
  const targetX = Math.cos(rad) * dist * multiplier;
  const targetY = Math.sin(rad) * dist * multiplier - 18;
  const translateX = prog.interpolate({ inputRange: [0, 1], outputRange: [0, targetX] });
  const translateY = prog.interpolate({ inputRange: [0, 1], outputRange: [0, targetY] });
  const scale = prog.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.2, 1.35, 0.35] });
  const opacity = prog.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 0.9, 0] });

  if (emoji) {
    return (
      <Animated.Text
        style={[
          styles.burstEmoji,
          {
            transform: [{ perspective: 600 }, { translateX }, { translateY }, { scale }],
            opacity,
          },
        ]}
      >
        {emoji}
      </Animated.Text>
    );
  }

  return (
    <Animated.View
      style={[
        styles.sparkleDot,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          transform: [{ perspective: 600 }, { translateX }, { translateY }, { scale }],
          opacity,
        },
      ]}
    />
  );
}

function ComboFountainItem({
  giftId,
  dx,
  peakY,
  rot,
  delayMs,
  triggerKey,
}: {
  giftId: number;
  dx: number;
  peakY: number;
  rot: string;
  delayMs: number;
  triggerKey: string;
}) {
  const prog = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    prog.setValue(0);
    Animated.sequence([
      Animated.delay(delayMs),
      Animated.timing(prog, {
        toValue: 1,
        duration: 1200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [triggerKey, delayMs, prog]);

  const translateX = prog.interpolate({ inputRange: [0, 1], outputRange: [0, dx] });
  const translateY = prog.interpolate({ inputRange: [0, 0.45, 1], outputRange: [12, peakY, 45] });
  const scale = prog.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.25, 0.95, 0.4] });
  const opacity = prog.interpolate({ inputRange: [0, 0.14, 0.78, 1], outputRange: [0, 1, 0.85, 0] });

  return (
    <Animated.View
      style={[
        styles.fountainItem,
        {
          opacity,
          transform: [
            { perspective: 700 },
            { translateX },
            { translateY },
            { rotateY: rot },
            { scale },
          ],
        },
      ]}
    >
      <Gift3DArtwork giftId={giftId} size={34} />
    </Animated.View>
  );
}

export default function GiftAnimationOverlay({ isVideoStage = false }: { isVideoStage?: boolean } = {}) {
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
    clearMarquee,
    clearEntrance,
  } = useGiftStore();

  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.35)).current;
  const slideXAnim = useRef(new Animated.Value(0)).current;
  const riseYAnim = useRef(new Animated.Value(0)).current;
  const rotYProg = useRef(new Animated.Value(0)).current;
  const rotXProg = useRef(new Animated.Value(0)).current;
  const rotZProg = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    preloadGiftMedia(GIFTS_CATALOG);
  }, []);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const shock1Anim = useRef(new Animated.Value(0)).current;
  const shock2Anim = useRef(new Animated.Value(0)).current;
  const shadowScale = useRef(new Animated.Value(0.7)).current;

  const comboSlide = useRef(new Animated.Value(-280)).current;
  const comboPop = useRef(new Animated.Value(0.8)).current;
  const comboBar = useRef(new Animated.Value(1)).current;
  const entranceSlide = useRef(new Animated.Value(340)).current;

  useEffect(() => {
    if (!marqueeText) return;
    const t = setTimeout(() => clearMarquee(), 6400);
    return () => clearTimeout(t);
  }, [marqueeText, clearMarquee]);

  useEffect(() => {
    if (!comboBanner) return;
    comboSlide.setValue(-280);
    comboPop.setValue(1.55);
    comboBar.setValue(1);

    Animated.parallel([
      Animated.spring(comboSlide, { toValue: 0, friction: 6, tension: 95, useNativeDriver: true }),
      Animated.spring(comboPop, { toValue: 1, friction: 4, tension: 135, useNativeDriver: true }),
      Animated.timing(comboBar, {
        toValue: 0,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ]).start();

    const t = setTimeout(() => clearCombo(), 3200);
    return () => clearTimeout(t);
  }, [comboBanner, clearCombo, comboBar, comboPop, comboSlide]);

  useEffect(() => {
    if (!vipEntrance) return;
    entranceSlide.setValue(340);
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

    const gid = activeFullGift.giftId;
    const isMega = gid >= 6 || activeFullGift.coinsSpent >= 1000 || activeFullGift.multiplier > 1;
    const isCar = gid === 6;
    const isCastle = gid === 7;
    const isJet = gid === 8;
    const durationMs = isMega ? 3000 : 1950;
    triggerGiftFeedback(isMega).catch(() => undefined);

    overlayOpacity.setValue(0);
    scaleAnim.setValue(0.32);
    spinAnim.setValue(0);
    shock1Anim.setValue(0);
    shock2Anim.setValue(0);
    shadowScale.setValue(0.6);
    rotYProg.setValue(0);
    rotXProg.setValue(0);
    rotZProg.setValue(0);

    Animated.sequence([
      Animated.timing(overlayOpacity, { toValue: 1, duration: 170, useNativeDriver: true }),
      Animated.delay(durationMs - 430),
      Animated.timing(overlayOpacity, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();

    if (isCar || isJet || isCastle || resolvedFullScreen) {
      // Smooth scale-pop & gentle float so both SVGA/Lottie and 3D SVG fallback look crisp
      slideXAnim.setValue(isVehicleGift ? -40 : 0);
      riseYAnim.setValue(18);
      rotYProg.setValue(0);
      rotXProg.setValue(0);
      rotZProg.setValue(0);
      Animated.parallel([
        Animated.spring(slideXAnim, {
          toValue: 0,
          friction: 6,
          tension: 70,
          useNativeDriver: true,
        }),
        Animated.timing(riseYAnim, {
          toValue: -8,
          duration: durationMs - 250,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Normal & Lucky gifts (if fallback to static artwork): 3D turntable swing + gentle levitation
      slideXAnim.setValue(0);
      riseYAnim.setValue(28);
      rotYProg.setValue(-1);
      rotXProg.setValue(0.6);
      rotZProg.setValue(0);

      Animated.parallel([
        Animated.timing(riseYAnim, {
          toValue: -14,
          duration: durationMs - 200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(rotYProg, {
            toValue: 0.85,
            duration: Math.floor(durationMs * 0.45),
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(rotYProg, {
            toValue: -0.25,
            duration: Math.floor(durationMs * 0.3),
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(rotYProg, {
            toValue: 0,
            duration: Math.floor(durationMs * 0.2),
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(rotXProg, {
          toValue: -0.15,
          duration: durationMs - 250,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    }

    Animated.spring(scaleAnim, {
      toValue: isMega ? 1.08 : 1,
      friction: 4.5,
      tension: 105,
      useNativeDriver: true,
    }).start();

    Animated.sequence([
      Animated.timing(shadowScale, { toValue: 1.15, duration: 420, useNativeDriver: true }),
      Animated.timing(shadowScale, { toValue: 0.85, duration: durationMs - 500, useNativeDriver: true }),
    ]).start();

    Animated.stagger(220, [
      Animated.timing(shock1Anim, {
        toValue: 1,
        duration: 1150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(shock2Anim, {
        toValue: 1,
        duration: 1150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 2800,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    spinLoop.start();

    const finishTimer = setTimeout(() => {
      finishActiveGift();
    }, durationMs);

    return () => {
      spinLoop.stop();
      clearTimeout(finishTimer);
    };
  }, [
    activeFullGift,
    finishActiveGift,
    overlayOpacity,
    riseYAnim,
    rotXProg,
    rotYProg,
    rotZProg,
    scaleAnim,
    shadowScale,
    shock1Anim,
    shock2Anim,
    slideXAnim,
    spinAnim,
    width,
  ]);

  const spinRotate = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const counterSpin = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const rotYDeg = rotYProg.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-28deg', '0deg', '28deg'] });
  const rotXDeg = rotXProg.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-20deg', '0deg', '20deg'] });
  const rotZDeg = rotZProg.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-18deg', '0deg', '18deg'] });

  const gid = activeFullGift?.giftId ?? 1;
  const catalogGift = GIFTS_CATALOG.find((g) => g.id === gid);
  const resolvedAnimType = activeFullGift?.animationType ?? catalogGift?.animationType ?? 'svg3d';
  const resolvedAnimUrl = activeFullGift?.animationUrl ?? catalogGift?.animationUrl;
  const resolvedFullScreen =
    activeFullGift?.isFullScreen ?? catalogGift?.isFullScreen ?? false;
  const glowColor = GIFT_GLOW[gid] ?? '#F5D08A';
  const isMegaGift = Boolean(
    activeFullGift &&
      (activeFullGift.giftId >= 6 ||
        activeFullGift.coinsSpent >= 1000 ||
        activeFullGift.multiplier > 1),
  );
  const isVehicleGift = gid === 6 || gid === 8;
  const isLuckyGift = gid === 4 || gid === 5 || (activeFullGift?.multiplier ?? 1) > 1;
  const showComboFountain = Boolean(
    activeFullGift && ((activeFullGift.comboCount ?? 1) >= 10 || isMegaGift),
  );

  const stageSize = isMegaGift ? (isCompact ? 236 : 278) : isCompact ? 176 : 206;
  const artworkSize = isMegaGift ? (isCompact ? 158 : 190) : isCompact ? 112 : 134;

  const shock1Scale = shock1Anim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 2.2] });
  const shock1Opacity = shock1Anim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.85, 0] });
  const shock2Scale = shock2Anim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 2.55] });
  const shock2Opacity = shock2Anim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.72, 0] });

  const comboTier = comboBanner ? getComboTierColors(comboBanner.comboCount) : null;
  const rideGiftId =
    vipEntrance?.rideName === 'Golden Jet'
      ? 8
      : vipEntrance?.rideName === 'Royal Carriage'
        ? 4
        : 6;
  const rideDisplay = vipEntrance ? cleanLabel(vipEntrance.rideName) : '';

  return (
    <View style={styles.container} pointerEvents="none">
      {marqueeText ? (
        <View style={[styles.marqueeWrap, { top: Math.max(insets.top + 6, 14) }]}>
          <Marquee text={marqueeText} />
        </View>
      ) : null}

      {vipEntrance ? (
        <Animated.View
          style={[
            styles.entranceBannerWrap,
            { top: Math.max(insets.top + 48, 58), transform: [{ translateX: entranceSlide }] },
          ]}
        >
          <LinearGradient
            colors={['#FDE68A', '#E5A93C']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.entranceBanner}
          >
            <View style={styles.entranceIconCircle}>
              <Gift3DArtwork giftId={rideGiftId} size={24} />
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

      {comboBanner && comboTier ? (
        <Animated.View
          style={[
            styles.comboToast,
            comboBanner.pkSide || isVideoStage
              ? { bottom: Math.max(insets.bottom + 148, 165), top: undefined }
              : { top: Math.max(insets.top + (vipEntrance ? 136 : 86), 92) },
            {
              transform: [{ translateX: comboSlide }],
            },
          ]}
        >
          <LinearGradient
            colors={
              comboBanner.pkSide === 'red'
                ? ['rgba(127, 29, 29, 0.94)', 'rgba(159, 18, 57, 0.92)']
                : comboBanner.pkSide === 'blue'
                  ? ['rgba(59, 7, 100, 0.94)', 'rgba(107, 33, 168, 0.92)']
                  : comboTier.grad
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[
              styles.comboGrad,
              {
                borderColor:
                  comboBanner.pkSide === 'red'
                    ? 'rgba(251, 113, 133, 0.8)'
                    : comboBanner.pkSide === 'blue'
                      ? 'rgba(192, 132, 252, 0.8)'
                      : comboTier.border,
              },
            ]}
          >
            <View
              style={[
                styles.comboAvatar,
                comboBanner.pkSide === 'red' && { backgroundColor: '#FDA4AF' },
                comboBanner.pkSide === 'blue' && { backgroundColor: '#D8B4FE' },
              ]}
            >
              <Text style={styles.comboAvatarText}>
                {comboBanner.senderName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.comboTextCol}>
              <View style={styles.comboSenderRow}>
                {comboBanner.pkSide ? (
                  <View
                    style={[
                      styles.pkTeamPill,
                      comboBanner.pkSide === 'red' ? styles.pkTeamRed : styles.pkTeamBlue,
                    ]}
                  >
                    <Text style={styles.pkTeamPillText}>
                      {comboBanner.pkSide === 'red' ? 'RED' : 'BLUE'}
                    </Text>
                  </View>
                ) : null}
                <Text style={styles.comboSender} numberOfLines={1}>
                  {comboBanner.senderName}
                  {comboBanner.recipientName ? ` → ${comboBanner.recipientName}` : ''}
                </Text>
              </View>
              <Text style={styles.comboGift} numberOfLines={1}>
                {cleanLabel(comboBanner.giftName)} ·{' '}
                {comboBanner.pkPoints
                  ? `+${comboBanner.pkPoints.toLocaleString()} PK Pts`
                  : `+${comboBanner.hostPoints.toLocaleString()} pts`}
              </Text>
              <View style={styles.comboProgressTrack}>
                <Animated.View
                  style={[
                    styles.comboProgressFill,
                    { backgroundColor: comboTier.badgeBg, transform: [{ scaleX: comboBar }] },
                  ]}
                />
              </View>
            </View>
            <View style={styles.comboMini3D}>
              <Gift3DArtwork giftId={comboBanner.giftId} size={32} />
            </View>
            <Animated.View
              style={[
                styles.comboBadge,
                {
                  backgroundColor: comboTier.badgeBg,
                  transform: [{ perspective: 600 }, { scale: comboPop }],
                },
              ]}
            >
              <Text style={[styles.comboNum, { color: comboTier.badgeText }]}>
                x{comboBanner.comboCount}
              </Text>
            </Animated.View>
          </LinearGradient>
        </Animated.View>
      ) : null}

      {activeFullGift ? (
        <Animated.View
          style={[
            styles.stageOverlay,
            activeFullGift.pkSide && !resolvedFullScreen && { paddingTop: 95 },
            resolvedFullScreen && styles.stageOverlayMega,
            { opacity: overlayOpacity },
          ]}
          pointerEvents="none"
        >
          {queue.length > 0 ? (
            <View style={[styles.queuePill, { top: Math.max(insets.top + 54, 62) }]}>
              <Text style={styles.queueText}>+{queue.length} more incoming</Text>
            </View>
          ) : null}

          {resolvedFullScreen && resolvedAnimUrl ? (
            <View style={styles.megaFullWrap} pointerEvents="none">
              <Animated.View
                style={[
                  styles.megaMediaBox,
                  {
                    transform: [
                      { translateX: slideXAnim },
                      { translateY: riseYAnim },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
              >
                <GiftMediaPlayer
                  giftId={gid}
                  animationType={resolvedAnimType}
                  animationUrl={resolvedAnimUrl}
                  size={artworkSize}
                  isFullScreen
                />
              </Animated.View>
              <View
                style={[
                  styles.bannerCard,
                  styles.bannerCardMega,
                  styles.bannerCardMegaAbsolute,
                  activeFullGift.pkSide === 'red' && styles.bannerCardRed,
                  activeFullGift.pkSide === 'blue' && styles.bannerCardBlue,
                  { bottom: Math.max(insets.bottom + 110, 125) },
                ]}
              >
                <Text style={styles.overlayTitle} numberOfLines={1}>
                  {activeFullGift.pkSide ? `[${activeFullGift.pkSide.toUpperCase()} TEAM] ` : ''}
                  {activeFullGift.senderName} sent {cleanLabel(activeFullGift.name)}
                  {(activeFullGift.comboCount ?? 1) > 1 ? ` x${activeFullGift.comboCount}` : ''}
                  {activeFullGift.recipientName ? ` → ${activeFullGift.recipientName}` : ''}
                </Text>
                <Text style={styles.overlaySub}>
                  {activeFullGift.pkPoints
                    ? `+${activeFullGift.pkPoints.toLocaleString()} PK Pts · `
                    : `+${activeFullGift.hostPoints.toLocaleString()} Host Pts · `}
                  🪙 {activeFullGift.coinsSpent.toLocaleString()}
                </Text>
              </View>
            </View>
          ) : (
            <View style={[styles.stageWrap, { width: stageSize, height: stageSize }]}>
              {/* 3D Tilted Floor Stage Ring + Shockwaves */}
              <Animated.View
                style={[
                  styles.floorPortal,
                  {
                    borderColor: `${glowColor}88`,
                    backgroundColor: `${glowColor}14`,
                    transform: [
                      { perspective: 700 },
                      { translateY: isMegaGift ? 68 : 52 },
                      { rotateX: '68deg' },
                      { scale: shadowScale },
                    ],
                  },
                ]}
              />

              <Animated.View
                style={[
                  styles.shockRing,
                  {
                    borderColor: glowColor,
                    transform: [{ perspective: 700 }, { rotateX: '58deg' }, { scale: shock1Scale }],
                    opacity: shock1Opacity,
                  },
                ]}
              />

              {isMegaGift || isLuckyGift ? (
                <Animated.View
                  style={[
                    styles.shockRing,
                    {
                      borderColor: '#FDE68A',
                      transform: [{ perspective: 700 }, { rotateX: '58deg' }, { scale: shock2Scale }],
                      opacity: shock2Opacity,
                    },
                  ]}
                />
              ) : null}

              {/* 3D Gyroscope Orbital Rings for Lucky / Mega Gifts */}
              {isMegaGift || isLuckyGift ? (
                <>
                  <Animated.View
                    style={[
                      styles.gyroRing,
                      {
                        borderColor: `${glowColor}99`,
                        transform: [
                          { perspective: 800 },
                          { rotateX: '64deg' },
                          { rotateZ: spinRotate },
                        ],
                      },
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.gyroRingInner,
                      {
                        borderColor: 'rgba(253, 230, 138, 0.72)',
                        transform: [
                          { perspective: 800 },
                          { rotateY: '24deg' },
                          { rotateX: '72deg' },
                          { rotateZ: counterSpin },
                        ],
                      },
                    ]}
                  />
                </>
              ) : null}

              {/* Combo / Mega 3D Gift Fountain */}
              {showComboFountain
                ? FOUNTAIN_ARCS.map((arc, idx) => (
                    <ComboFountainItem
                      key={`fountain-${activeFullGift.id}-${idx}`}
                      giftId={activeFullGift.giftId}
                      dx={arc.dx}
                      peakY={arc.peakY}
                      rot={arc.rot}
                      delayMs={idx * 75}
                      triggerKey={activeFullGift.id}
                    />
                  ))
                : null}

              {/* Multi-Directional Sparkle Burst */}
              {BURST_PARTICLES.slice(0, isMegaGift ? BURST_PARTICLES.length : 8).map((p, idx) => (
                <BurstParticle
                  key={`${activeFullGift.id}-${idx}`}
                  angle={p.angle}
                  dist={p.dist}
                  color={p.color}
                  size={p.size}
                  emoji={p.emoji}
                  triggerKey={activeFullGift.id}
                  multiplier={isMegaGift ? 1.18 : 0.88}
                />
              ))}

              {/* Main 3D Perspective Stage Object */}
              <Animated.View
                style={[
                  styles.giftShowcase,
                  {
                    transform: [
                      { perspective: 900 },
                      { translateX: slideXAnim },
                      { translateY: riseYAnim },
                      { rotateY: rotYDeg },
                      { rotateX: rotXDeg },
                      { rotateZ: rotZDeg },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
              >
                <GiftMediaPlayer
                  giftId={gid}
                  animationType={resolvedAnimType}
                  animationUrl={resolvedAnimUrl}
                  size={artworkSize}
                />
              </Animated.View>
            </View>
          )}

          {!resolvedFullScreen && (
            <>
              {activeFullGift.multiplier > 1 ? (
                <LinearGradient
                  colors={['#FDE68A', '#F59E0B']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.luckyBurst}
                >
                  <Text style={styles.luckyBurstText}>
                    🔥 {activeFullGift.multiplier}x LUCKY WIN · +{activeFullGift.luckyBonus.toLocaleString()} 🪙
                  </Text>
                </LinearGradient>
              ) : null}

              <View
                style={[
                  styles.bannerCard,
                  isMegaGift && styles.bannerCardMega,
                  activeFullGift.pkSide === 'red' && styles.bannerCardRed,
                  activeFullGift.pkSide === 'blue' && styles.bannerCardBlue,
                ]}
              >
                <Text style={styles.overlayTitle} numberOfLines={1}>
                  {activeFullGift.pkSide ? `[${activeFullGift.pkSide.toUpperCase()} TEAM] ` : ''}
                  {activeFullGift.senderName} sent {cleanLabel(activeFullGift.name)}
                  {(activeFullGift.comboCount ?? 1) > 1 ? ` x${activeFullGift.comboCount}` : ''}
                  {activeFullGift.recipientName ? ` → ${activeFullGift.recipientName}` : ''}
                </Text>
                <Text style={styles.overlaySub}>
                  {activeFullGift.pkPoints
                    ? `+${activeFullGift.pkPoints.toLocaleString()} PK Pts · `
                    : `+${activeFullGift.hostPoints.toLocaleString()} Host Pts · `}
                  🪙 {activeFullGift.coinsSpent.toLocaleString()}
                </Text>
              </View>
            </>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
    justifyContent: 'center',
  },
  marqueeWrap: { position: 'absolute', left: 16, right: 16, zIndex: 20 },
  marqueeTrack: {
    overflow: 'hidden',
    borderRadius: RADIUS.full,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.35)',
  },
  marqueeText: { color: '#F5D08A', fontSize: 12, fontWeight: '700' },
  entranceBannerWrap: { position: 'absolute', right: 16, maxWidth: '86%', zIndex: 20 },
  entranceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
  },
  entranceIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#05060A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  entranceTitle: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  entranceSub: { color: 'rgba(5,6,10,0.78)', fontSize: 10, fontWeight: '700' },
  comboToast: { position: 'absolute', left: 12, maxWidth: '86%', zIndex: 25 },
  comboGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.2,
    borderRadius: RADIUS.full,
    paddingLeft: 8,
    paddingRight: 8,
    paddingVertical: 6,
  },
  comboAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  comboAvatarText: { color: '#05060A', fontSize: 13, fontWeight: '900' },
  comboTextCol: { maxWidth: 165, gap: 2 },
  comboSenderRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pkTeamPill: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  pkTeamRed: { backgroundColor: '#E11D48' },
  pkTeamBlue: { backgroundColor: '#9333EA' },
  pkTeamPillText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  comboSender: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  bannerCardRed: { borderColor: '#E11D48', backgroundColor: 'rgba(69,10,24,0.92)' },
  bannerCardBlue: { borderColor: '#9333EA', backgroundColor: 'rgba(38,14,66,0.92)' },
  comboGift: { color: '#CBD5E1', fontSize: 10, fontWeight: '600' },
  comboProgressTrack: {
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
    marginTop: 2,
  },
  comboProgressFill: {
    width: '100%',
    height: '100%',
  },
  comboMini3D: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comboBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  comboNum: { fontSize: 14.5, fontWeight: '900' },
  stageOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 70,
    zIndex: 15,
  },
  megaFullWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 70,
  },
  megaMediaBox: {
    width: '100%',
    height: '72%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageOverlayMega: {
    backgroundColor: 'rgba(5, 6, 10, 0.62)',
  },
  queuePill: {
    position: 'absolute',
    right: 16,
    backgroundColor: 'rgba(245,208,138,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  queueText: { color: '#F5D08A', fontSize: 11, fontWeight: '800' },
  stageWrap: { alignItems: 'center', justifyContent: 'center' },
  floorPortal: {
    position: 'absolute',
    width: 146,
    height: 146,
    borderRadius: 73,
    borderWidth: 2,
  },
  shockRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2.5,
  },
  gyroRing: {
    position: 'absolute',
    width: 212,
    height: 212,
    borderRadius: 106,
    borderWidth: 2.5,
    borderStyle: 'dashed',
  },
  gyroRingInner: {
    position: 'absolute',
    width: 174,
    height: 174,
    borderRadius: 87,
    borderWidth: 1.8,
  },
  fountainItem: { position: 'absolute' },
  sparkleDot: { position: 'absolute' },
  burstEmoji: { position: 'absolute', fontSize: 16 },
  giftShowcase: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  speedTrailWrap: { position: 'absolute', left: -68, gap: 8, alignItems: 'flex-end' },
  speedTrail: { height: 3.5, borderRadius: 2 },
  luckyBurst: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  luckyBurstText: { color: '#05060A', fontSize: 12.5, fontWeight: '900' },
  bannerCard: {
    backgroundColor: 'rgba(17, 19, 29, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.35)',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 3,
    maxWidth: '92%',
  },
  bannerCardMega: {
    borderColor: 'rgba(245, 208, 138, 0.65)',
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  bannerCardMegaAbsolute: {
    position: 'absolute',
    bottom: '22%',
    alignSelf: 'center',
    zIndex: 100,
  },
  overlayTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800', textAlign: 'center' },
  overlaySub: { color: '#34D399', fontSize: 11.5, fontWeight: '700' },
});
