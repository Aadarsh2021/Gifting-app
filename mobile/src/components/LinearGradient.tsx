import React from "react";
import { UIManager, View, ViewProps, StyleProp, ViewStyle } from "react-native";

interface LinearGradientProps extends ViewProps {
  colors: readonly [string, string, ...string[]];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  locations?: readonly [number, number, ...number[]];
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

const hasNativeGradient = Boolean(
  UIManager.getViewManagerConfig &&
    UIManager.getViewManagerConfig("ExpoLinearGradient")
);

const NativeLinearGradient = hasNativeGradient
  ? (require("expo-linear-gradient").LinearGradient as React.ComponentType<LinearGradientProps>)
  : null;

export function LinearGradient({
  colors,
  style,
  children,
  start,
  end,
  locations,
  ...rest
}: LinearGradientProps) {
  if (NativeLinearGradient) {
    return (
      <NativeLinearGradient
        colors={colors}
        start={start}
        end={end}
        locations={locations}
        style={style}
        {...rest}
      >
        {children}
      </NativeLinearGradient>
    );
  }

  return (
    <View
      style={[{ backgroundColor: colors[0] }, style]}
      {...rest}
    >
      {children}
    </View>
  );
}

export default LinearGradient;
