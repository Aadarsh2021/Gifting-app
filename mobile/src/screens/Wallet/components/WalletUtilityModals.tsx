import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Camera, ShieldCheck, UserCheck, X } from 'lucide-react-native';
import { AppDialogCard, AppDialogConfig } from '../../../components/AppDialog';
import { PublicProfileData } from '../../../components/UserProfileModal';
import { verifySelfieKycApi } from '../../../services/api';
import { isUuid } from '../../../services/supabase';
import { COLORS } from '../../../theme/tokens';
import { Room } from '../../../types';
import type { WalletTransaction } from '../../../store/useAppStore';
import { walletStyles as styles } from '../styles';

interface SharedSheetProps {
  modalMaxWidth: number;
  height: number;
  horizontalPad: number;
  bottomInset: number;
}

export function TransactionLedgerModal({
  visible,
  onClose,
  transactions,
  modalMaxWidth,
  height,
  horizontalPad,
  bottomInset,
}: SharedSheetProps & {
  visible: boolean;
  onClose: () => void;
  transactions: WalletTransaction[];
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              maxWidth: modalMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.78), 540),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(bottomInset + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>History</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {transactions.map((tx) => (
              <View key={tx.id} style={styles.txRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {tx.title}
                  </Text>
                  <Text style={styles.txTime}>{tx.time}</Text>
                </View>
                <Text
                  style={[
                    styles.txAmt,
                    tx.kind === 'credit' && { color: '#F5D08A' },
                    tx.kind === 'payout' && { color: '#34D399' },
                    tx.kind === 'debit' && { color: '#FB7185' },
                  ]}
                >
                  {tx.amount}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function FollowingRoomsModal({
  listModal,
  onClose,
  followingIds,
  rooms,
  onToggleFollow,
  onViewProfile,
  onJoinRoom,
  modalMaxWidth,
  height,
  horizontalPad,
  bottomInset,
}: SharedSheetProps & {
  listModal: 'following' | 'rooms' | null;
  onClose: () => void;
  followingIds: string[];
  rooms: Room[];
  onToggleFollow: (person: string) => void;
  onViewProfile: (p: PublicProfileData) => void;
  onJoinRoom: (room: Room) => void;
}) {
  return (
    <Modal visible={!!listModal} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              maxWidth: modalMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.78), 540),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(bottomInset + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {listModal === 'following'
                ? `Following (${followingIds.length})`
                : `Live rooms (${rooms.length})`}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {listModal === 'following' ? (
              followingIds.length === 0 ? (
                <Text style={styles.emptyListText}>You aren&apos;t following anyone yet.</Text>
              ) : (
                followingIds.map((person) => (
                  <View key={person} style={styles.txRow}>
                    <TouchableOpacity
                      style={styles.personRow}
                      onPress={() => {
                        onClose();
                        onViewProfile({ name: person });
                      }}
                    >
                      <UserCheck size={16} color="#34D399" />
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {person}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.unfollowBtn} onPress={() => onToggleFollow(person)}>
                      <Text style={styles.unfollowText}>Unfollow</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )
            ) : (
              rooms.map((rm) => (
                <TouchableOpacity
                  key={rm.id}
                  style={styles.txRow}
                  onPress={() => {
                    onClose();
                    onJoinRoom(rm);
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                      {rm.title}
                    </Text>
                    <Text style={styles.txTime} numberOfLines={1}>
                      {rm.host} · {rm.lang} · {rm.listeners} listening
                    </Text>
                  </View>
                  <Text style={styles.joinLink}>Join →</Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function ReferralModal({
  visible,
  onClose,
  referralCode,
  friendCode,
  setFriendCode,
  redeemedReferral,
  onRedeem,
  setDialog,
  sheetDialog,
  setSheetDialog,
  modalMaxWidth,
  height,
  horizontalPad,
  bottomInset,
}: SharedSheetProps & {
  visible: boolean;
  onClose: () => void;
  referralCode: string;
  friendCode: string;
  setFriendCode: (v: string) => void;
  redeemedReferral: boolean;
  onRedeem: (code: string) => Promise<boolean>;
  setDialog: (d: AppDialogConfig | null) => void;
  sheetDialog: AppDialogConfig | null;
  setSheetDialog: (d: AppDialogConfig | null) => void;
}) {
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
              maxWidth: modalMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.78), 460),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(bottomInset + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Invite &amp; earn</Text>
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
            contentContainerStyle={{ gap: 12 }}
          >
            <View style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTime}>Your invite code</Text>
                <Text style={[styles.txTitle, { color: '#F5D08A', fontSize: 16 }]}>{referralCode}</Text>
              </View>
              <TouchableOpacity
                style={styles.unfollowBtn}
                onPress={() =>
                  setSheetDialog({
                    title: 'Code Ready',
                    message: `Share ${referralCode} with friends to earn +250 coins each.`,
                    tone: 'gold',
                    confirmLabel: 'Got it',
                  })
                }
              >
                <Text style={styles.unfollowText}>Share</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Redeem a friend&apos;s code</Text>
            <TextInput
              value={friendCode}
              onChangeText={setFriendCode}
              placeholder="e.g. INDIGO101"
              placeholderTextColor="#5C6478"
              autoCapitalize="characters"
              style={styles.fieldInput}
            />
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, redeemedReferral && { opacity: 0.55 }]}
            disabled={redeemedReferral}
            onPress={async () => {
              const ok = await onRedeem(friendCode);
              if (!ok) {
                setSheetDialog({
                  title: 'Invalid Code',
                  message: 'Enter at least 4 characters.',
                  tone: 'danger',
                  confirmLabel: 'OK',
                });
                return;
              }
              onClose();
              setDialog({
                title: 'Bonus Added',
                message: '+250 coins credited to your wallet.',
                tone: 'success',
                confirmLabel: 'Nice',
              });
            }}
          >
            <Text style={styles.saveBtnText}>
              {redeemedReferral ? 'Bonus claimed' : 'Claim +250 coins'}
            </Text>
          </TouchableOpacity>
        </View>
        {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={() => setSheetDialog(null)} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SelfieKycModal({
  visible,
  onClose,
  userId,
  kycStatus,
  strikes,
  appealNote,
  setAppealNote,
  appealStatus,
  onUpdateKycStatus,
  onSubmitSelfieKyc,
  onSubmitAppeal,
  setDialog,
  sheetDialog,
  setSheetDialog,
  modalMaxWidth,
  height,
  horizontalPad,
  bottomInset,
}: SharedSheetProps & {
  visible: boolean;
  onClose: () => void;
  userId?: string;
  kycStatus?: string;
  strikes: number;
  appealNote: string;
  setAppealNote: (v: string) => void;
  appealStatus: string;
  onUpdateKycStatus: (status: string) => void;
  onSubmitSelfieKyc: () => void;
  onSubmitAppeal: (note: string) => void;
  setDialog: (d: AppDialogConfig | null) => void;
  sheetDialog: AppDialogConfig | null;
  setSheetDialog: (d: AppDialogConfig | null) => void;
}) {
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
              maxWidth: modalMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.82), 520),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(bottomInset + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>KYC &amp; Safety</Text>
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
            contentContainerStyle={{ gap: 11 }}
          >
            <View style={styles.txRow}>
              <Camera size={18} color="#34D399" />
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>
                  Selfie verification · {kycStatus === 'verified' ? 'Verified' : 'Pending'}
                </Text>
                <Text style={styles.txTime}>Required for UPI payouts</Text>
              </View>
              {kycStatus !== 'verified' ? (
                <TouchableOpacity
                  style={styles.unfollowBtn}
                  onPress={async () => {
                    if (userId && isUuid(userId)) {
                      try {
                        const res = await verifySelfieKycApi();
                        onUpdateKycStatus(res.kycStatus);
                        setSheetDialog({
                          title: res.kycStatus === 'verified' ? 'Verified' : 'Submitted',
                          message:
                            res.kycStatus === 'verified'
                              ? 'Selfie verification complete.'
                              : 'Selfie KYC submitted for review.',
                          tone: res.kycStatus === 'verified' ? 'success' : 'info',
                          confirmLabel: 'Done',
                        });
                        return;
                      } catch (err) {
                        setSheetDialog({
                          title: 'Verification Failed',
                          message: err instanceof Error ? err.message : 'Could not verify KYC right now.',
                          tone: 'danger',
                          confirmLabel: 'OK',
                        });
                        return;
                      }
                    }
                    onSubmitSelfieKyc();
                    setSheetDialog({
                      title: 'Verified',
                      message: 'Selfie verification complete.',
                      tone: 'success',
                      confirmLabel: 'Done',
                    });
                  }}
                >
                  <Text style={styles.joinLink}>Verify</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.txRow}>
              <ShieldCheck size={18} color="#F5D08A" />
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>Account strikes · {strikes}/3</Text>
                <Text style={styles.txTime}>Appeal any moderation decision</Text>
              </View>
            </View>

            <Text style={styles.fieldLabel}>Submit appeal</Text>
            <TextInput
              value={appealNote}
              onChangeText={setAppealNote}
              placeholder="Describe what happened..."
              placeholderTextColor="#5C6478"
              style={styles.fieldInput}
            />
          </ScrollView>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() => {
              if (!appealNote.trim()) {
                setSheetDialog({
                  title: 'Enter Details',
                  message: 'Please describe your appeal reason.',
                  tone: 'danger',
                  confirmLabel: 'OK',
                });
                return;
              }
              onSubmitAppeal(appealNote);
              setAppealNote('');
              onClose();
              setDialog({
                title: 'Appeal Submitted',
                message: 'We will review it within 24 hours.',
                tone: 'success',
                confirmLabel: 'Done',
              });
            }}
          >
            <Text style={styles.saveBtnText}>
              {appealStatus === 'submitted' ? 'Appeal in review' : 'Submit appeal'}
            </Text>
          </TouchableOpacity>
        </View>
        {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={() => setSheetDialog(null)} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}
