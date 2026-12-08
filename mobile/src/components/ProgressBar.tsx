import React from "react";
import { View, StyleSheet } from "react-native";
import { COLORS, RADIUS } from "../theme/tokens";

interface Props {
  value: number;
}

export default function ProgressBar({ value }: Props) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${clamped}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.full, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: COLORS.accentIndigo },
});
