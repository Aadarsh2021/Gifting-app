import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';

export type LuxuryBadgeVariant =
  | 'gold'
  | 'indigo'
  | 'live'
  | 'success'
  | 'warning'
  | 'danger'
  | 'offline'
  | 'neutral';

export interface LuxuryBadgeProps {
  label: string;
  variant?: LuxuryBadgeVariant;
  icon?: React.ReactNode;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}

const VARIANT_STYLES: Record<
  LuxuryBadgeVariant,
  { bg: string; border: string; text: string; dotColor: string }
> = {
  gold: {
    bg: COLORS.goldSubtle,
    border: COLORS.goldBorder,
    text: COLORS.goldBright,
    dotColor: COLORS.gold,
  },
  indigo: {
    bg: 'rgba(104, 70, 165, 0.24)',
    border: COLORS.borderPurple,
    text: COLORS.textPrimary,
    dotColor: COLORS.neonPurpleGlow,
  },
  live: {
    bg: COLORS.liveSubtle,
    border: 'rgba(239, 68, 68, 0.45)',
    text: '#FCA5A5',
    dotColor: COLORS.live,
  },
  success: {
    bg: COLORS.successSubtle,
    border: 'rgba(52, 211, 153, 0.35)',
    text: COLORS.success,
    dotColor: COLORS.success,
  },
  warning: {
    bg: COLORS.warningSubtle,
    border: 'rgba(251, 191, 36, 0.35)',
    text: COLORS.warning,
    dotColor: COLORS.warning,
  },
  danger: {
    bg: COLORS.errorSubtle,
    border: 'rgba(248, 113, 113, 0.35)',
    text: COLORS.error,
    dotColor: COLORS.error,
  },
  offline: {
    bg: 'rgba(119, 113, 127, 0.16)',
    border: 'rgba(119, 113, 127, 0.30)',
    text: COLORS.textMutedAccessible,
    dotColor: COLORS.offline,
  },
  neutral: {
    bg: COLORS.bgSurfaceSecondary,
    border: COLORS.borderSubtle,
    text: COLORS.textSecondary,
    dotColor: COLORS.textSecondary,
  },
};

export function LuxuryBadge({
  label,
  variant = 'neutral',
  icon,
  dot = false,
  style,
}: LuxuryBadgeProps) {
  const palette = VARIANT_STYLES[variant];
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: palette.dotColor }]} /> : null}
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.label, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
