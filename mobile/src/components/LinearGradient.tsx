import React from "react";
import { View, StyleSheet, ViewProps, StyleProp, ViewStyle } from "react-native";
import { LinearGradient as ExpoLinearGradient } from "expo-linear-gradient";

interface LinearGradientProps extends ViewProps {
  colors: readonly [string, string, ...string[]];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  locations?: readonly [number, number, ...number[]];
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export function LinearGradient({
  colors,
  style,
  children,
  start = { x: 0.5, y: 0 },
  end = { x: 0.5, y: 1 },
  locations,
  ...rest
}: LinearGradientProps) {
  // Ensure valid colors array is supplied
  const safeColors = colors && colors.length >= 2 ? colors : (['#0A1329', '#04050A'] as const);

  return (
    <View style={[styles.container, style]} {...rest}>
      <ExpoLinearGradient
        colors={safeColors as any}
        start={start}
        end={end}
        locations={locations as any}
        style={StyleSheet.absoluteFillObject}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
});

export default LinearGradient;
