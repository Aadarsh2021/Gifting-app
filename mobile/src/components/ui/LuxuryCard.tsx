import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from '../LinearGradient';
import { COLORS, ELEVATION, GRADIENTS, RADIUS, SPACING } from '../../theme/tokens';

export type LuxuryCardVariant = 'base' | 'elevated' | 'royal' | 'goldAccent';

export interface LuxuryCardProps {
  children: React.ReactNode;
  variant?: LuxuryCardVariant;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function LuxuryCard({
  children,
  variant = 'base',
  compact = false,
  style,
}: LuxuryCardProps) {
  const paddingStyle = compact ? styles.padCompact : styles.padDefault;

  if (variant === 'royal') {
    return (
      <LinearGradient
        colors={GRADIENTS.royalCard}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.base, styles.royalBorder, ELEVATION.card, paddingStyle, style]}
      >
        {children}
      </LinearGradient>
    );
  }

  return (
    <View
      style={[
        styles.base,
        variant === 'base' && styles.surfaceBase,
        variant === 'elevated' && styles.surfaceElevated,
        variant === 'goldAccent' && styles.surfaceGold,
        paddingStyle,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
  },
  padDefault: {
    padding: SPACING.cardPad,
  },
  padCompact: {
    padding: SPACING.cardPadCompact,
  },
  surfaceBase: {
    backgroundColor: COLORS.bgCard,
    borderColor: COLORS.borderSubtle,
  },
  surfaceElevated: {
    backgroundColor: COLORS.bgCardElevated,
    borderColor: COLORS.borderStrong,
    ...ELEVATION.card,
  },
  surfaceGold: {
    backgroundColor: COLORS.bgCardElevated,
    borderColor: COLORS.goldBorder,
  },
  royalBorder: {
    borderColor: COLORS.borderPurple,
  },
});
