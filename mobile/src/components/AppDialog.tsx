import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { AlertTriangle, Check, Coins, Info } from 'lucide-react-native';
import { COLORS, RADIUS, SIZES, SPACING } from '../theme/tokens';

export type AppDialogTone = 'gold' | 'success' | 'danger' | 'info';

export interface AppDialogConfig {
  title: string;
  message: string;
  tone?: AppDialogTone;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface CardProps extends AppDialogConfig {
  onClose: () => void;
}

export function AppDialogCard({
  title,
  message,
  tone = 'gold',
  confirmLabel = 'Done',
  cancelLabel,
  onConfirm,
  onCancel,
  onClose,
}: CardProps) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.round(width * 0.86), 340);

  const badgeBg =
    tone === 'success'
      ? COLORS.successSubtle
      : tone === 'danger'
        ? COLORS.errorSubtle
        : tone === 'info'
          ? 'rgba(104, 70, 165, 0.20)'
          : COLORS.goldSubtle;

  const iconColor =
    tone === 'success'
      ? COLORS.success
      : tone === 'danger'
        ? COLORS.error
        : tone === 'info'
          ? COLORS.neonPurpleGlow
          : COLORS.gold;

  const Icon =
    tone === 'success'
      ? Check
      : tone === 'danger'
        ? AlertTriangle
        : tone === 'info'
          ? Info
          : Coins;

  return (
    <View style={styles.overlay}>
      <View style={[styles.card, { width: cardWidth }]}>
        <View style={[styles.iconWrap, { backgroundColor: badgeBg }]}>
          <Icon size={22} color={iconColor} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>

        <View style={styles.btnRow}>
          {cancelLabel ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                onClose();
                onCancel?.();
              }}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              onClose();
              onConfirm?.();
            }}
            style={[
              styles.confirmBtn,
              tone === 'danger' && styles.confirmBtnDanger,
            ]}
          >
            <Text
              style={[
                styles.confirmText,
                tone === 'danger' && { color: '#FFFFFF' },
              ]}
            >
              {confirmLabel}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

interface ModalProps {
  dialog: AppDialogConfig | null;
  onClose: () => void;
}

export default function AppDialog({ dialog, onClose }: ModalProps) {
  return (
    <Modal
      visible={!!dialog}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {dialog ? <AppDialogCard {...dialog} onClose={onClose} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 50,
  },
  card: {
    backgroundColor: COLORS.bgCardElevated,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: SPACING.modalPad,
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  message: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
    minHeight: SIZES.touchTargetMin,
    backgroundColor: COLORS.bgSurfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 12,
    borderRadius: RADIUS.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '600' },
  confirmBtn: {
    flex: 1,
    minHeight: SIZES.touchTargetMin,
    backgroundColor: COLORS.gold,
    paddingVertical: 12,
    borderRadius: RADIUS.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDanger: { backgroundColor: '#DC2626' },
  confirmText: { color: COLORS.textOnGold, fontSize: 13.5, fontWeight: '700' },
});
