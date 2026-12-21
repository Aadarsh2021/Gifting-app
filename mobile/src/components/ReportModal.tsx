import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Flag, ShieldBan, X, Check } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

const REPORT_REASONS = [
  'Harassment or bullying',
  'Spam or scam',
  'Inappropriate audio or media',
  'Hate speech',
  'Underage or safety concern',
] as const;

export interface ReportTarget {
  targetName?: string;
  targetUserId?: string;
  roomId?: string;
  label: string;
}

interface Props {
  visible: boolean;
  target: ReportTarget | null;
  onClose: () => void;
  onSubmitted?: (blockedToo: boolean) => void;
}

export default function ReportModal({ visible, target, onClose, onSubmitted }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { reportContent, blockUser } = useAppStore();

  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setReason(REPORT_REASONS[0]);
      setDetails('');
      setAlsoBlock(Boolean(target?.targetName));
      setErrorMsg('');
    }
  }, [visible, target?.targetName]);

  if (!visible || !target) return null;

  const isCompact = width < 360;
  const horizontalPad = isCompact ? 16 : 20;

  const handleSubmit = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await reportContent({
        targetName: target.targetName,
        targetUserId: target.targetUserId,
        roomId: target.roomId,
        reason,
        details,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not submit report.');
        return;
      }
      if (alsoBlock && target.targetName) {
        await blockUser(target.targetName, target.targetUserId);
      }
      onClose();
      onSubmitted?.(Boolean(alsoBlock && target.targetName));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              maxHeight: Math.min(Math.round(height * 0.84), 560),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(insets.bottom + 16, 22),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.titleWrap}>
              <Flag size={16} color="#F87171" />
              <Text style={styles.title} numberOfLines={1}>
                Report {target.label}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 10 }}
          >
            <Text style={styles.sectionLabel}>Select reason</Text>
            <View style={{ gap: 7 }}>
              {REPORT_REASONS.map((item) => {
                const active = reason === item;
                return (
                  <TouchableOpacity
                    key={item}
                    activeOpacity={0.85}
                    onPress={() => setReason(item)}
                    style={[styles.reasonRow, active && styles.reasonRowActive]}
                  >
                    <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                      {item}
                    </Text>
                    {active ? <Check size={14} color="#F5D08A" /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>Additional details (optional)</Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              placeholder="Share context for our moderation team..."
              placeholderTextColor="#5C6478"
              multiline
              maxLength={300}
              style={styles.detailsInput}
            />

            {target.targetName ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setAlsoBlock((v) => !v)}
                style={[styles.blockToggle, alsoBlock && styles.blockToggleActive]}
              >
                <ShieldBan size={15} color={alsoBlock ? '#F87171' : '#94A3B8'} />
                <Text style={[styles.blockToggleText, alsoBlock && { color: '#F8FAFC' }]}>
                  Also block {target.targetName} (hide posts, rooms &amp; messages)
                </Text>
              </TouchableOpacity>
            ) : null}

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.9}
            disabled={submitting}
            onPress={() => void handleSubmit()}
            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
          >
            {submitting ? (
              <ActivityIndicator color="#05060A" />
            ) : (
              <Text style={styles.submitText}>Submit report</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  title: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '800', flexShrink: 1 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#171A26',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  reasonRowActive: {
    borderColor: 'rgba(245,208,138,0.45)',
    backgroundColor: 'rgba(245,208,138,0.1)',
  },
  reasonText: { color: '#CBD5E1', fontSize: 13.5, fontWeight: '600' },
  reasonTextActive: { color: '#F8FAFC', fontWeight: '700' },
  detailsInput: {
    backgroundColor: '#171A26',
    color: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 13.5,
  },
  blockToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#171A26',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
  },
  blockToggleActive: {
    backgroundColor: 'rgba(248,113,113,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.35)',
  },
  blockToggleText: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600', flex: 1 },
  errorText: { color: '#F87171', fontSize: 12, fontWeight: '600' },
  submitBtn: {
    backgroundColor: '#F5D08A',
    paddingVertical: 14,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  submitText: { color: '#05060A', fontSize: 14.5, fontWeight: '800' },
});
