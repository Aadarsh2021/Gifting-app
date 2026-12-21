import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Inbox } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import SkeletonBox from '../SkeletonBox';
import { LuxuryButton } from './LuxuryButton';

export interface LuxuryEmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function LuxuryEmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}: LuxuryEmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}>
        {icon ?? <Inbox size={26} color={COLORS.gold} />}
      </View>
      <Text style={[TYPOGRAPHY.h3, styles.centerText]}>{title}</Text>
      {description ? (
        <Text style={[TYPOGRAPHY.bodySmall, styles.centerText, styles.desc]}>{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <LuxuryButton label={actionLabel} onPress={onAction} variant="outline" size="sm" />
      ) : null}
    </View>
  );
}

export interface LuxuryErrorStateProps {
  message: string;
  title?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function LuxuryErrorState({
  message,
  title = 'Something went wrong',
  onRetry,
  retryLabel = 'Try Again',
}: LuxuryErrorStateProps) {
  return (
    <View style={styles.container}>
      <View style={[styles.iconCircle, styles.errorCircle]}>
        <AlertTriangle size={26} color={COLORS.error} />
      </View>
      <Text style={[TYPOGRAPHY.h3, styles.centerText]}>{title}</Text>
      <Text style={[TYPOGRAPHY.bodySmall, styles.centerText, styles.desc]}>{message}</Text>
      {onRetry ? (
        <LuxuryButton label={retryLabel} onPress={onRetry} variant="primaryGold" size="sm" />
      ) : null}
    </View>
  );
}

export function LuxuryListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <View style={styles.skeletonWrap}>
      {Array.from({ length: rows }).map((_, idx) => (
        <View key={idx} style={styles.skeletonRow}>
          <SkeletonBox width={38} height={38} borderRadius={19} />
          <View style={styles.skeletonMeta}>
            <SkeletonBox width="58%" height={13} borderRadius={6} />
            <SkeletonBox width="32%" height={10} borderRadius={5} />
          </View>
          <SkeletonBox width={52} height={18} borderRadius={9} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xxl,
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldSubtle,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  errorCircle: {
    backgroundColor: COLORS.errorSubtle,
    borderColor: 'rgba(248, 113, 113, 0.36)',
  },
  centerText: {
    textAlign: 'center',
  },
  desc: {
    maxWidth: 280,
    marginBottom: SPACING.sm,
  },
  skeletonWrap: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: SPACING.xs,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  skeletonMeta: {
    flex: 1,
    gap: 6,
  },
});
