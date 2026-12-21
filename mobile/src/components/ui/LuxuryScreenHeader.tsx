import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { COLORS, RADIUS, SIZES, SPACING, TYPOGRAPHY } from '../../theme/tokens';

export interface LuxuryScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  titleIcon?: React.ReactNode;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function LuxuryScreenHeader({
  title,
  subtitle,
  onBack,
  titleIcon,
  rightAction,
  style,
}: LuxuryScreenHeaderProps) {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.sideSlot}>
        {onBack ? (
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.backBtn}
          >
            <ArrowLeft size={SIZES.iconMd} color={COLORS.textPrimary} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.center}>
        <View style={styles.titleLine}>
          {titleIcon ? <View style={styles.titleIcon}>{titleIcon}</View> : null}
          <Text style={[TYPOGRAPHY.h2, styles.titleText]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {subtitle ? (
          <Text style={[TYPOGRAPHY.caption, styles.subtitle]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={[styles.sideSlot, styles.rightSlot]}>{rightAction ?? null}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: SIZES.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  sideSlot: {
    width: SIZES.touchTargetMin,
    minHeight: SIZES.touchTargetMin,
    justifyContent: 'center',
  },
  rightSlot: {
    alignItems: 'flex-end',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm + 2,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  titleIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleText: {
    color: COLORS.textPrimary,
    letterSpacing: 0.2,
  },
  subtitle: {
    marginTop: 1,
  },
});
