import React, { useEffect, useRef } from "react";
import { View, Text, Modal, StyleSheet, Animated } from "react-native";
import LottieView from "lottie-react-native";
import { useGiftStore } from "../store/useGiftStore";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";

// Lottie asset (fallback to an animated View if the .json is missing)
let lottieSource: unknown = undefined;
try {
  // @ts-ignore - resolved by Metro at bundle time
  lottieSource = require("../../assets/lottie/gift.json");
} catch {
  lottieSource = undefined;
}

function Marquee({ text }: { text: string }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: -text.length * 7, duration: 10, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 10, useNativeDriver: true }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [text, anim]);
  return (
    <View style={styles.marqueeTrack}>
      <Animated.Text style={{ transform: [{ translateX: anim }] }}>{text}</Animated.Text>
    </View>
  );
}

export default function GiftAnimationOverlay() {
  const { activeFullGift, comboBanner, marqueeText, finishActiveGift, clearCombo } = useGiftStore();

  useEffect(() => {
    if (!comboBanner) return;
    const t = setTimeout(() => clearCombo(), 3000);
    return () => clearTimeout(t);
  }, [comboBanner, clearCombo]);

  return (
    <View style={styles.container} pointerEvents="none">
      {marqueeText ? <Marquee text={marqueeText} /> : null}
      {comboBanner ? (
        <View style={styles.comboToast}>
          <Text style={styles.comboText}>{comboBanner}</Text>
        </View>
      ) : null}
      <Modal visible={!!activeFullGift} transparent animationType="fade" onRequestClose={() => finishActiveGift()}>
        <View style={styles.overlay}>
          {lottieSource ? (
            <LottieView
              source={lottieSource as never}
              autoPlay
              loop={false}
              onAnimationFinish={() => finishActiveGift()}
              style={styles.lottie}
            />
          ) : (
            <Animated.View style={[styles.fallback, { width: 220, height: 220, borderRadius: 110, backgroundColor: COLORS.accentIndigo, opacity: 0.85 }]} />
          )}
          <Text style={styles.overlayText}>
            {activeFullGift ? `${activeFullGift.senderName} sent ${activeFullGift.name}` : ""}
          </Text>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end" },
  marqueeTrack: { overflow: "hidden", maxWidth: "100%" },
  comboToast: {
    position: "absolute",
    top: 60,
    left: SPACING.md,
    backgroundColor: "rgba(245, 158, 11, 0.2)",
    borderColor: COLORS.gold,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  comboText: { color: COLORS.gold, fontSize: 12, fontWeight: "700" },
  overlay: { flex: 1, backgroundColor: "rgba(5, 8, 15, 0.92)", alignItems: "center", justifyContent: "center", gap: SPACING.md, padding: SPACING.xl },
  lottie: { width: 240, height: 240 },
  fallback: {},
  overlayText: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "800", textAlign: "center" },
});
