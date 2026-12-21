import React from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS, RADIUS, SIZES, SPACING, TYPOGRAPHY } from '../../theme/tokens';

export type LuxuryButtonVariant = 'primaryGold' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type LuxuryButtonSize = 'sm' | 'md' | 'lg';

export interface LuxuryButtonProps {
  label: string;
  onPress: () => void;
  variant?: LuxuryButtonVariant;
  size?: LuxuryButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const HEIGHT_BY_SIZE: Record<LuxuryButtonSize, number> = {
  sm: SIZES.buttonSm,
  md: SIZES.buttonMd,
  lg: SIZES.buttonLg,
};

export function LuxuryButton({
  label,
  onPress,
  variant = 'primaryGold',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  fullWidth = false,
  accessibilityLabel,
  style,
  textStyle,
}: LuxuryButtonProps) {
  const isDisabled = disabled || loading;
  const height = HEIGHT_BY_SIZE[size];
  const minHeight = Math.max(height, size === 'sm' ? SIZES.buttonSm : SIZES.touchTargetMin);

  const labelColor =
    variant === 'primaryGold'
      ? COLORS.textOnGold
      : variant === 'danger'
        ? '#FFFFFF'
        : variant === 'outline' || variant === 'ghost'
          ? COLORS.gold
          : COLORS.textPrimary;

  const content = (
    <View style={styles.inner}>
      {loading ? (
        <ActivityIndicator size="small" color={labelColor} />
      ) : (
        <>
          {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
          <Text
            style={[
              TYPOGRAPHY.button,
              { color: labelColor },
              size === 'sm' && styles.labelSm,
              textStyle,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </>
      )}
    </View>
  );

  if (variant === 'primaryGold') {
    return (
      <TouchableOpacity
        activeOpacity={0.84}
        onPress={onPress}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={[
          styles.base,
          styles.primaryGold,
          { height, minHeight },
          fullWidth && styles.fullWidth,
          isDisabled && styles.disabled,
          style,
        ]}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        { height, minHeight },
        variant === 'secondary' && styles.secondary,
        variant === 'outline' && styles.outline,
        variant === 'ghost' && styles.ghost,
        variant === 'danger' && styles.danger,
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {content}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  primaryGold: {
    backgroundColor: COLORS.gold,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelSm: {
    fontSize: 12.5,
  },
  fullWidth: {
    width: '100%',
  },
  secondary: {
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
  },
  ghost: {
    backgroundColor: 'transparent',
    paddingHorizontal: SPACING.sm,
  },
  danger: {
    backgroundColor: '#DC2626',
  },
  disabled: {
    opacity: 0.48,
  },
});
